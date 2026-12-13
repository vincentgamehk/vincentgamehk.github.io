import {
  canUnitSeeTarget,
  createInitialCaptureZones,
  createInitialPickups,
  getMapDef,
  isPointInStealth,
  pointHitsObstacle,
  resolveCircleObstacleCollision,
  SPAWN_POINTS,
  TEAM_BASE_SPAWNS,
  TEAM_IDS,
  TEAMS,
} from './ArenaMap.js';
import { BOT_NAMES, createBotBrain, DIFFICULTY_PRESETS, stepBotAI } from './BotAI.js';
import { SKINS } from './Skins.js';
import { WEAPONS, WEAPON_LIST } from './Weapons.js';

export const MATCH_DURATION_SEC = 180;
export const FFA_TARGET_COMBATANTS = 8; 
export const TEAM_SIZE = 4; 
export const TARGET_TOTAL_COMBATANTS = FFA_TARGET_COMBATANTS; 
export const PLAYER_RADIUS = 0.72;
export const BASE_MOVE_SPEED = 9.4;
export const DASH_DURATION_SEC = 0.35;
export const DASH_COOLDOWN_SEC = 1.45;
export const DASH_SPEED_MULT = 2.35;
export const RESPAWN_DELAY_SEC = 0.5;
export const SPAWN_PROTECT_SEC = 1.5;
export const STEALTH_REVEAL_SEC = 1.2;

export const TURRET_MAX_HP = 140;
export const TURRET_DAMAGE = 8;
export const TURRET_FIRE_INTERVAL = 0.75;
export const TURRET_RANGE = 11.0;

export const OOC_REGEN_DELAY_SEC = 4.5;
export const OOC_REGEN_HP_PER_SEC = 12;

export class GameSimulation {
  constructor(config = {}) {
    this.matchId = config.matchId ?? 1;
    this.gameMode = config.gameMode ?? 'ffa'; 
    this.mapId = config.mapId ?? 'neon_plaza';
    this.mapDef = getMapDef(this.mapId);
    this.difficulty = config.difficulty ?? 'casual';
    this.durationSec = config.durationSec ?? MATCH_DURATION_SEC;
    this.remainingSec = this.durationSec;
    this.elapsedSec = 0;
    this.paused = false;
    this.ended = false;

    const defaultCap = this.isTeamMode() ? TEAM_IDS.length * TEAM_SIZE : FFA_TARGET_COMBATANTS;
    this.targetCombatants = config.targetCombatants ?? defaultCap;

    this.combatants = new Map();
    this.projectiles = [];
    this.orbitals = [];
    this.decoys = [];
    this.pickups = createInitialPickups(this.mapDef);
    this.captureZones = this.gameMode === 'domination' ? createInitialCaptureZones(this.mapDef) : [];
    this.teamScores = { cyan: 0, crimson: 0, gold: 0 };
    this.teamKills = { cyan: 0, crimson: 0, gold: 0 };
    this.killFeed = [];
    this.events = [];

    this.botBrains = new Map();
    this.inputs = new Map();
    this.nextProjectileId = 1;
    this.nextKillFeedId = 1;
    this.nextOrbitalId = 1;
    this.nextDecoyId = 1;
    this.botCounter = 1;
  }

  isTeamMode() {
    return this.gameMode === 'tdm' || this.gameMode === 'domination';
  }

  addHumanPlayer(id, name, weaponId, skinId, isFriend = false, preferredTeam = null) {
    const team = this.isTeamMode() ? (preferredTeam ?? 'cyan') : null;
    const spawn = this.pickInitialSpawn(team, id);
    const weapon = WEAPONS[weaponId] ?? WEAPONS.vanguard;
    const player = {
      id,
      name: String(name || 'Runner').trim().slice(0, 16) || 'Runner',
      isBot: false,
      isHumanFriend: isFriend,
      team,
      x: spawn.x,
      z: spawn.z,
      vx: 0,
      vz: 0,
      aimAngle: 0,
      hp: 100,
      maxHp: 100,
      shield: 25,
      maxShield: 50,
      orbitShields: 0, 
      alive: true,
      respawnTimer: 0,
      spawnProtectTimer: SPAWN_PROTECT_SEC,
      weaponId: weapon.id,
      skinId,
      ammo: weapon.magSize,
      reloadingTimer: 0,
      fireCooldown: 0,
      dashTimer: 0,
      dashCooldown: 0,
      dashDirX: 1,
      dashDirZ: 0,
      kills: 0,
      deaths: 0,
      score: 0,
      streak: 0,
      overclockTimer: 0,
      overdriveTimer: 0, 
      regenTimer: 0, 
      slowTimer: 0, 
      droneTimer: 0,
      droneFireCooldown: 0,
      inStealth: false,
      revealTimer: 0,
      isCrown: false,
      hitFlashTimer: 0,
      lastDamageBy: null,
      timeSinceDamaged: OOC_REGEN_DELAY_SEC,
      oocRegenActive: false,
    };
    this.combatants.set(id, player);
    this.reconcileBotBackfill();
    return player;
  }

  removeCombatant(id) {
    this.combatants.delete(id);
    this.inputs.delete(id);
    this.botBrains.delete(id);
    this.reconcileBotBackfill();
    this.updateCrownLeader();
  }

  reconcileBotBackfill() {
    if (this.isTeamMode()) {
      for (const teamId of TEAM_IDS) {
        const members = Array.from(this.combatants.values()).filter((c) => c.team === teamId);
        const bots = members.filter((c) => c.isBot);
        const humans = members.length - bots.length;
        const desiredBots = Math.max(0, TEAM_SIZE - humans);
        while (bots.length > desiredBots) {
          const b = bots.pop();
          if (b) {
            this.combatants.delete(b.id);
            this.botBrains.delete(b.id);
          }
        }
        let currentCount = humans + bots.length;
        while (currentCount < TEAM_SIZE) {
          this.spawnBot(teamId);
          currentCount++;
        }
      }
      return;
    }

    const all = Array.from(this.combatants.values());
    const bots = all.filter((c) => c.isBot);
    const humansCount = all.length - bots.length;
    const desiredBots = Math.max(0, this.targetCombatants - humansCount);

    while (bots.length > desiredBots) {
      const bot = bots.pop();
      if (bot) {
        this.combatants.delete(bot.id);
        this.botBrains.delete(bot.id);
      }
    }
    while (this.combatants.size < this.targetCombatants) {
      this.spawnBot(null);
    }
  }

  spawnBot(team) {
    const idx = this.botCounter++;
    const id = `bot_${idx}`;
    const spawn = this.pickInitialSpawn(team, id);
    const weapon = WEAPON_LIST[idx % WEAPON_LIST.length];
    const skin = SKINS[(idx * 3) % SKINS.length];
    const bot = {
      id,
      name: BOT_NAMES[idx % BOT_NAMES.length],
      isBot: true,
      isHumanFriend: false,
      team,
      x: spawn.x,
      z: spawn.z,
      vx: 0,
      vz: 0,
      aimAngle: 0,
      hp: 100,
      maxHp: 100,
      shield: 0,
      maxShield: 50,
      orbitShields: 0,
      alive: true,
      respawnTimer: 0,
      spawnProtectTimer: SPAWN_PROTECT_SEC,
      weaponId: weapon.id,
      skinId: skin.id,
      ammo: weapon.magSize,
      reloadingTimer: 0,
      fireCooldown: 0,
      dashTimer: 0,
      dashCooldown: 0,
      dashDirX: 1,
      dashDirZ: 0,
      kills: 0,
      deaths: 0,
      score: 0,
      streak: 0,
      overclockTimer: 0,
      overdriveTimer: 0,
      regenTimer: 0,
      slowTimer: 0,
      droneTimer: 0,
      droneFireCooldown: 0,
      inStealth: false,
      revealTimer: 0,
      isCrown: false,
      hitFlashTimer: 0,
      lastDamageBy: null,
      timeSinceDamaged: OOC_REGEN_DELAY_SEC,
      oocRegenActive: false,
    };
    this.combatants.set(id, bot);
    this.botBrains.set(id, createBotBrain(idx, this.difficulty));
  }

  setPlayerInput(id, input) {
    this.inputs.set(id, input);
  }

  emitEmoji(senderId, emojiId) {
    const actor = this.combatants.get(senderId);
    if (!actor) return;
    this.events.push({ type: 'emoji', x: actor.x, z: actor.z, actorId: senderId, emojiId });
  }

  consumeEvents() {
    const copy = this.events;
    this.events = [];
    return copy;
  }

  canZoneBeRespawnPoint(zone, team) {
    if (!zone || !team) return false;
    if (zone.owner !== team) return false;
    if (zone.contested) return false;
    if (zone.progress < 0.999) return false; 
    
    for (const c of this.combatants.values()) {
      if (c.alive && c.team !== team && Math.hypot(c.x - zone.x, c.z - zone.z) <= zone.radius) {
        return false;
      }
    }
    return true;
  }

  step(rawDt) {
    if (this.paused || this.ended) return;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    this.elapsedSec += dt;
    this.remainingSec = Math.max(0, this.remainingSec - dt);
    if (this.remainingSec <= 0) {
      this.ended = true;
      return;
    }

    const list = Array.from(this.combatants.values());
    const preset = DIFFICULTY_PRESETS[this.difficulty] ?? DIFFICULTY_PRESETS.casual;

    
    for (const p of this.pickups) {
      if (p.readyPulseTimer > 0) p.readyPulseTimer = Math.max(0, p.readyPulseTimer - dt);
      if (!p.active) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          p.active = true;
          p.respawnTimer = 0;
          p.readyPulseTimer = 1.6;
          this.events.push({ type: 'pickup_ready', x: p.x, z: p.z, actorId: '', kind: p.kind });
        }
      }
    }

    
    for (let i = this.decoys.length - 1; i >= 0; i--) {
      const dec = this.decoys[i];
      dec.life -= dt;
      if (dec.life <= 0) {
        this.decoys.splice(i, 1);
        continue;
      }
      const res = resolveCircleObstacleCollision(dec.x + dec.vx * dt, dec.z + dec.vz * dt, 0.65, this.mapDef);
      if (res.collided) {
        dec.vx *= -1;
        dec.vz *= -1;
      }
      dec.x = res.x;
      dec.z = res.z;
    }

    
    for (const c of list) {
      if (!c.alive) {
        c.respawnTimer -= dt;
        if (c.respawnTimer <= 0) {
          this.respawnCombatant(c);
        }
        continue;
      }

      if (c.spawnProtectTimer > 0) c.spawnProtectTimer = Math.max(0, c.spawnProtectTimer - dt);
      if (c.fireCooldown > 0) c.fireCooldown = Math.max(0, c.fireCooldown - dt);
      if (c.dashCooldown > 0) c.dashCooldown = Math.max(0, c.dashCooldown - dt);
      if (c.hitFlashTimer > 0) c.hitFlashTimer = Math.max(0, c.hitFlashTimer - dt);
      if (c.overclockTimer > 0) c.overclockTimer = Math.max(0, c.overclockTimer - dt);
      if (c.overdriveTimer > 0) c.overdriveTimer = Math.max(0, c.overdriveTimer - dt);
      if (c.slowTimer > 0) c.slowTimer = Math.max(0, c.slowTimer - dt);
      if (c.revealTimer > 0) c.revealTimer = Math.max(0, c.revealTimer - dt);

      if (c.regenTimer > 0) {
        c.regenTimer = Math.max(0, c.regenTimer - dt);
        c.hp = Math.min(c.maxHp, c.hp + 10 * dt);
      }

      
      c.timeSinceDamaged = (c.timeSinceDamaged ?? OOC_REGEN_DELAY_SEC) + dt;
      if (c.timeSinceDamaged >= OOC_REGEN_DELAY_SEC && c.hp < c.maxHp) {
        c.oocRegenActive = true;
        c.hp = Math.min(c.maxHp, c.hp + OOC_REGEN_HP_PER_SEC * dt);
      } else {
        c.oocRegenActive = false;
      }

      const weapon = WEAPONS[c.weaponId];
      if (c.reloadingTimer > 0) {
        c.reloadingTimer -= dt;
        if (c.reloadingTimer <= 0) {
          c.reloadingTimer = 0;
          c.ammo = weapon.magSize;
        }
      }

      const input = c.isBot
        ? stepBotAI(c, this.botBrains.get(c.id), list, this.pickups, this.mapDef, this.elapsedSec, dt, {
            difficulty: this.difficulty,
            decoys: this.decoys,
            captureZones: this.captureZones,
            gameMode: this.gameMode,
          })
        : (this.inputs.get(c.id) ?? {
            moveX: 0,
            moveZ: 0,
            aimAngle: c.aimAngle,
            firing: false,
            dash: false,
            reload: false,
          });

      c.aimAngle = input.aimAngle;

      if (input.reload && c.reloadingTimer <= 0 && c.ammo < weapon.magSize) {
        c.reloadingTimer = weapon.reloadMs / 1000;
      }

      if (input.dash && c.dashCooldown <= 0 && c.dashTimer <= 0) {
        const mag = Math.hypot(input.moveX, input.moveZ);
        if (mag > 0.1) {
          c.dashDirX = input.moveX / mag;
          c.dashDirZ = input.moveZ / mag;
        } else {
          c.dashDirX = Math.cos(c.aimAngle);
          c.dashDirZ = Math.sin(c.aimAngle);
        }
        c.dashTimer = DASH_DURATION_SEC;
        c.dashCooldown = DASH_COOLDOWN_SEC;
        this.events.push({ type: 'dash', x: c.x, z: c.z, actorId: c.id });
      }

      const boostMult = c.overclockTimer > 0 || c.overdriveTimer > 0 ? 1.24 : 1.0;
      const slowMult = c.slowTimer > 0 ? 0.55 : 1.0;
      const botSpeedMult = c.isBot ? preset.moveMult : 1.0;

      let targetVx = 0;
      let targetVz = 0;
      if (c.dashTimer > 0) {
        c.dashTimer = Math.max(0, c.dashTimer - dt);
        const dashSpeed = BASE_MOVE_SPEED * weapon.moveSpeedMult * DASH_SPEED_MULT * boostMult * botSpeedMult;
        targetVx = c.dashDirX * dashSpeed;
        targetVz = c.dashDirZ * dashSpeed;
      } else {
        const len = Math.hypot(input.moveX, input.moveZ);
        if (len > 0.01) {
          const nx = input.moveX / Math.max(1, len);
          const nz = input.moveZ / Math.max(1, len);
          const speed = BASE_MOVE_SPEED * weapon.moveSpeedMult * boostMult * slowMult * botSpeedMult;
          targetVx = nx * speed;
          targetVz = nz * speed;
        }
      }

      const blend = c.dashTimer > 0 ? 0.55 : Math.min(1, dt * 15);
      c.vx += (targetVx - c.vx) * blend;
      c.vz += (targetVz - c.vz) * blend;

      const resolved = resolveCircleObstacleCollision(c.x + c.vx * dt, c.z + c.vz * dt, PLAYER_RADIUS, this.mapDef);
      c.x = resolved.x;
      c.z = resolved.z;

      
      c.inStealth = Boolean(isPointInStealth(c.x, c.z, this.mapDef));

      
      for (const pad of this.mapDef.jumpPads) {
        if (Math.hypot(c.x - pad.x, c.z - pad.z) <= pad.radius) {
          c.vx = pad.boostX;
          c.vz = pad.boostZ;
          c.dashTimer = 0.16;
          const bLen = Math.hypot(pad.boostX, pad.boostZ);
          c.dashDirX = pad.boostX / bLen;
          c.dashDirZ = pad.boostZ / bLen;
        }
      }

      
      for (const p of this.pickups) {
        if (!p.active) continue;
        if (Math.hypot(c.x - p.x, c.z - p.z) < 1.45) {
          this.applyPowerUp(c, p, list);
        }
      }

      
      if (input.firing && c.fireCooldown <= 0 && c.reloadingTimer <= 0) {
        if (c.ammo > 0) {
          this.fireWeapon(c);
        } else {
          c.reloadingTimer = weapon.reloadMs / 1000;
        }
      }

      
      if (c.droneTimer > 0) {
        c.droneTimer = Math.max(0, c.droneTimer - dt);
        c.droneFireCooldown -= dt;
        if (c.droneFireCooldown <= 0) {
          const target = this.findNearestVisibleEnemy(c, 15);
          if (target) {
            const ang = Math.atan2(target.z - c.z, target.x - c.x);
            this.spawnProjectile(c.id, c.team, 'twinpulse', c.x, c.z, ang, 12, 34, 0.5, false, false, '#00ff9d');
            c.droneFireCooldown = 0.34;
          } else {
            c.droneFireCooldown = 0.15;
          }
        }
      }
    }

    
    if (this.gameMode === 'domination') {
      this.stepDominationZones(dt, list);
    }

    
    this.stepProjectiles(dt, list);
    this.stepOrbitals(dt, list);
  }

  applyPowerUp(c, pickup, allList) {
    const weapon = WEAPONS[c.weaponId];
    pickup.active = false;
    pickup.respawnTimer = pickup.maxRespawn;
    this.events.push({ type: 'pickup', x: pickup.x, z: pickup.z, actorId: c.id, kind: pickup.kind });

    if (pickup.kind === 'orbit_shield') {
      c.orbitShields = 3; 
    } else if (pickup.kind === 'pulse_nova') {
      
      this.events.push({ type: 'pulse_nova', x: c.x, z: c.z, actorId: c.id });
      this.projectiles = this.projectiles.filter((pr) => {
        if (pr.ownerId === c.id || (c.team && pr.team === c.team)) return true;
        return Math.hypot(pr.x - c.x, pr.z - c.z) > 8.5;
      });
      for (const other of allList) {
        if (!other.alive || other.id === c.id) continue;
        if (c.team && other.team === c.team) continue;
        const d = Math.hypot(other.x - c.x, other.z - c.z);
        if (d <= 7.5 && d > 0.01) {
          other.vx += ((other.x - c.x) / d) * 22;
          other.vz += ((other.z - c.z) / d) * 22;
          if (other.spawnProtectTimer <= 0) {
            this.applyDamage(other, c.id, 45, c.weaponId, false);
          }
        }
      }
    } else if (pickup.kind === 'overdrive') {
      c.ammo = weapon.magSize;
      c.reloadingTimer = 0;
      c.overdriveTimer = 6.0;
    } else if (pickup.kind === 'holo_decoy') {
      const side = c.aimAngle + (Math.random() < 0.5 ? 0.65 : -0.65);
      this.decoys.push({
        id: `decoy_${this.nextDecoyId++}`,
        ownerId: c.id,
        team: c.team,
        skinId: c.skinId,
        x: c.x + Math.cos(side) * 1.4,
        z: c.z + Math.sin(side) * 1.4,
        vx: Math.cos(side) * 7.5,
        vz: Math.sin(side) * 7.5,
        aimAngle: side,
        hp: 60,
        maxHp: 60,
        life: 8.0,
      });
    } else if (pickup.kind === 'nano_regen') {
      c.hp = Math.min(c.maxHp, c.hp + 40);
      c.regenTimer = 5.0;
    }
  }

  stepDominationZones(dt, list) {
    for (const zone of this.captureZones) {
      
      if (zone.owner && zone.progress >= 1.0 && !zone.contested) {
        this.teamScores[zone.owner] += dt;
      }

      
      const counts = { cyan: 0, crimson: 0, gold: 0 };
      for (const c of list) {
        if (!c.alive || !c.team) continue;
        if (Math.hypot(c.x - zone.x, c.z - zone.z) <= zone.radius) {
          counts[c.team] += 1;
        }
      }
      const presentTeams = TEAM_IDS.filter((tid) => counts[tid] > 0);

      if (presentTeams.length > 1) {
        zone.contested = true;
      } else if (presentTeams.length === 1) {
        zone.contested = false;
        const capTeam = presentTeams[0];
        const rate = 0.28 + (counts[capTeam] - 1) * 0.08;

        if (zone.owner && zone.owner !== capTeam) {
          
          zone.progress = Math.max(0, zone.progress - rate * dt);
          if (zone.progress <= 0) {
            zone.owner = null;
            zone.risingTeam = capTeam;
            zone.turret = null; 
            this.events.push({ type: 'zone_neutral', x: zone.x, z: zone.z, actorId: capTeam, zoneId: zone.id });
          }
        } else if (!zone.owner) {
          if (zone.risingTeam && zone.risingTeam !== capTeam && zone.progress > 0) {
            zone.progress = Math.max(0, zone.progress - rate * dt);
            if (zone.progress <= 0) zone.risingTeam = capTeam;
          } else {
            zone.risingTeam = capTeam;
            zone.progress = Math.min(1.0, zone.progress + rate * dt);
            if (zone.progress >= 1.0) {
              zone.owner = capTeam;
              zone.turret = { hp: TURRET_MAX_HP, maxHp: TURRET_MAX_HP, fireCooldown: 0.4, aimAngle: 0 };
              this.events.push({ type: 'zone_captured', x: zone.x, z: zone.z, actorId: capTeam, zoneId: zone.id });
            }
          }
        } else if (zone.owner === capTeam && zone.progress < 1.0) {
          
          zone.progress = Math.min(1.0, zone.progress + rate * dt);
        }
      } else {
        zone.contested = false;
      }

      
      if (zone.owner && zone.turret && zone.turret.hp > 0) {
        zone.turret.fireCooldown = Math.max(0, zone.turret.fireCooldown - dt);
        if (zone.turret.fireCooldown <= 0) {
          const fakeObserver = { id: `turret_${zone.id}`, team: zone.owner, x: zone.x, z: zone.z };
          let nearest = null;
          let bestD = TURRET_RANGE;
          for (const c of list) {
            if (!c.alive || c.team === zone.owner || c.spawnProtectTimer > 0) continue;
            if (!canUnitSeeTarget(fakeObserver, c, this.mapDef)) continue;
            const d = Math.hypot(c.x - zone.x, c.z - zone.z);
            if (d < bestD) {
              bestD = d;
              nearest = c;
            }
          }
          if (nearest) {
            const ang = Math.atan2(nearest.z - zone.z, nearest.x - zone.x);
            zone.turret.aimAngle = ang;
            this.spawnProjectile(
              `turret_${zone.id}`,
              zone.owner,
              'vanguard',
              zone.x + Math.cos(ang) * 0.9,
              zone.z + Math.sin(ang) * 0.9,
              ang,
              TURRET_DAMAGE,
              28,
              0.45,
              false,
              false,
              TEAMS[zone.owner].color,
            );
            zone.turret.fireCooldown = TURRET_FIRE_INTERVAL;
          }
        }
      }
    }
  }

  fireWeapon(c) {
    const weapon = WEAPONS[c.weaponId];
    const preset = DIFFICULTY_PRESETS[this.difficulty] ?? DIFFICULTY_PRESETS.casual;
    c.ammo -= 1;
    const fireRateMult = c.overclockTimer > 0 || c.overdriveTimer > 0 ? 0.72 : 1.0;
    c.fireCooldown = (weapon.fireRateMs / 1000) * fireRateMult;
    if (c.spawnProtectTimer > 0) c.spawnProtectTimer = 0;

    
    if (c.inStealth) c.revealTimer = Math.max(c.revealTimer, STEALTH_REVEAL_SEC);

    const muzzleX = c.x + Math.cos(c.aimAngle) * 0.95;
    const muzzleZ = c.z + Math.sin(c.aimAngle) * 0.95;
    const dmgScale = c.isBot ? preset.damageMult : 1.0;

    const fireBolt = (angleOffset, colorOverride = null, damageFactor = 1.0) => {
      const spread = (Math.random() - 0.5) * weapon.spreadRad;
      const angle = c.aimAngle + spread + angleOffset;
      const crit = Math.random() < weapon.critChance;
      const dmg = Math.max(4, Math.round(weapon.damage * damageFactor * dmgScale * (crit ? weapon.critMult : 1)));
      const maxLife = weapon.range / weapon.projectileSpeed;
      this.spawnProjectile(
        c.id,
        c.team,
        weapon.id,
        muzzleX,
        muzzleZ,
        angle,
        dmg,
        weapon.projectileSpeed,
        maxLife,
        crit,
        weapon.piercing,
        colorOverride ?? weapon.accentColor,
      );
    };

    for (let i = 0; i < weapon.pellets; i++) {
      fireBolt(0);
    }

    
    if (c.overdriveTimer > 0) {
      fireBolt(-0.14, '#ffd700', 0.65);
      fireBolt(0.14, '#ffd700', 0.65);
    }

    this.events.push({ type: 'shoot', x: muzzleX, z: muzzleZ, actorId: c.id, weaponId: weapon.id });

    if (c.ammo <= 0) {
      c.reloadingTimer = weapon.reloadMs / 1000;
    }
  }

  spawnProjectile(ownerId, team, weaponId, x, z, angle, damage, speed, life, crit, piercing, color) {
    this.projectiles.push({
      id: this.nextProjectileId++,
      ownerId,
      team,
      weaponId,
      x,
      z,
      vx: Math.cos(angle) * speed,
      vz: Math.sin(angle) * speed,
      damage,
      crit,
      piercing,
      hitIds: [],
      color,
      life,
    });
  }

  stepProjectiles(dt, list) {
    const aliveList = list.filter((c) => c.alive);
    const remaining = [];

    for (const proj of this.projectiles) {
      proj.life -= dt;
      if (proj.life <= 0) continue;

      const nextX = proj.x + proj.vx * dt;
      const nextZ = proj.z + proj.vz * dt;
      if (pointHitsObstacle(nextX, nextZ, this.mapDef)) continue;

      proj.x = nextX;
      proj.z = nextZ;

      let consumed = false;

      
      for (let i = this.decoys.length - 1; i >= 0; i--) {
        const dec = this.decoys[i];
        if (dec.ownerId === proj.ownerId || (proj.team && dec.team === proj.team)) continue;
        if (Math.hypot(dec.x - proj.x, dec.z - proj.z) <= 0.95) {
          dec.hp -= proj.damage;
          consumed = !proj.piercing;
          if (dec.hp <= 0) {
            
            this.events.push({ type: 'decoy_pop', x: dec.x, z: dec.z, actorId: dec.ownerId });
            for (const other of aliveList) {
              if (other.id === dec.ownerId || (dec.team && other.team === dec.team)) continue;
              if (Math.hypot(other.x - dec.x, other.z - dec.z) <= 6.0) {
                other.slowTimer = Math.max(other.slowTimer, 2.5);
              }
            }
            this.decoys.splice(i, 1);
          }
          break;
        }
      }
      if (consumed) continue;

      
      if (this.gameMode === 'domination') {
        for (const z of this.captureZones) {
          if (!z.owner || !z.turret || z.turret.hp <= 0) continue;
          if (proj.team && proj.team === z.owner) continue;
          if (Math.hypot(z.x - proj.x, z.z - proj.z) <= 1.05) {
            z.turret.hp = Math.max(0, z.turret.hp - proj.damage);
            this.events.push({ type: 'hit', x: z.x, z: z.z, actorId: proj.ownerId, targetId: `turret_${z.id}`, damage: proj.damage, crit: false });
            if (z.turret.hp <= 0) {
              this.events.push({ type: 'turret_destroyed', x: z.x, z: z.z, actorId: proj.ownerId, zoneId: z.id });
            }
            consumed = !proj.piercing;
            break;
          }
        }
      }
      if (consumed) continue;

      
      for (const target of aliveList) {
        if (target.id === proj.ownerId || proj.hitIds.includes(target.id)) continue;
        if (proj.team && target.team && proj.team === target.team) continue; 
        if (target.spawnProtectTimer > 0) continue;

        const dist = Math.hypot(target.x - proj.x, target.z - proj.z);
        const hitRadius = target.orbitShields > 0 ? PLAYER_RADIUS + 0.65 : PLAYER_RADIUS + 0.25;
        if (dist <= hitRadius) {
          proj.hitIds.push(target.id);

          
          if (target.orbitShields > 0) {
            target.orbitShields -= 1;
            this.events.push({
              type: 'shield_block',
              x: target.x,
              z: target.z,
              actorId: target.id,
              remaining: target.orbitShields,
            });
            consumed = true;
            break;
          }

          this.applyDamage(target, proj.ownerId, proj.damage, proj.weaponId, proj.crit);
          if (!proj.piercing) {
            consumed = true;
            break;
          }
        }
      }

      if (!consumed) remaining.push(proj);
    }

    this.projectiles = remaining;
  }

  stepOrbitals(dt, list) {
    const remaining = [];
    for (const orb of this.orbitals) {
      if (!orb.detonated) {
        orb.fuseTimer -= dt;
        if (orb.fuseTimer <= 0) {
          orb.detonated = true;
          this.events.push({ type: 'orbital_boom', x: orb.x, z: orb.z, actorId: orb.ownerId });
          for (const target of list) {
            if (!target.alive || target.id === orb.ownerId || target.spawnProtectTimer > 0) continue;
            if (orb.team && target.team === orb.team) continue;
            if (Math.hypot(target.x - orb.x, target.z - orb.z) <= orb.radius) {
              if (target.orbitShields > 0) {
                target.orbitShields -= 1;
                this.events.push({ type: 'shield_block', x: target.x, z: target.z, actorId: target.id, remaining: target.orbitShields });
              } else {
                this.applyDamage(target, orb.ownerId, 135, 'railjack', true);
              }
            }
          }
        }
        remaining.push(orb);
      } else {
        orb.lingerTimer -= dt;
        if (orb.lingerTimer > 0) remaining.push(orb);
      }
    }
    this.orbitals = remaining;
  }

  applyDamage(target, attackerId, damage, weaponId, crit) {
    target.hitFlashTimer = 0.12;
    target.lastDamageBy = attackerId;
    target.timeSinceDamaged = 0; 
    target.oocRegenActive = false;
    if (target.inStealth) target.revealTimer = Math.max(target.revealTimer, STEALTH_REVEAL_SEC);

    let rem = damage;
    if (target.shield > 0) {
      const absorbed = Math.min(target.shield, rem);
      target.shield -= absorbed;
      rem -= absorbed;
    }
    target.hp = Math.max(0, target.hp - rem);

    this.events.push({
      type: 'hit',
      x: target.x,
      z: target.z,
      actorId: attackerId,
      targetId: target.id,
      damage,
      crit,
    });

    if (target.hp <= 0) {
      this.handleKill(target, attackerId, weaponId, crit);
    }
  }

  handleKill(victim, killerId, weaponId, crit) {
    victim.alive = false;
    victim.deaths += 1;
    victim.streak = 0;
    victim.overclockTimer = 0;
    victim.overdriveTimer = 0;
    victim.regenTimer = 0;
    victim.droneTimer = 0;
    victim.orbitShields = 0;
    victim.respawnTimer = RESPAWN_DELAY_SEC;

    const killer = this.combatants.get(killerId);
    const wasCrown = victim.isCrown;
    if (killer) {
      killer.kills += 1;
      killer.streak += 1;
      const bountyPoints = wasCrown ? 250 : 100;
      const critBonus = crit ? 25 : 0;
      killer.score += bountyPoints + critBonus;

      if (killer.team) {
        this.teamKills[killer.team] += 1;
        if (this.gameMode === 'tdm') {
          this.teamScores[killer.team] += 1;
        }
      }

      this.killFeed.unshift({
        id: this.nextKillFeedId++,
        killerName: killer.name,
        victimName: victim.name,
        weaponId,
        crit,
        crownBounty: wasCrown,
        timestamp: this.elapsedSec,
      });
      if (this.killFeed.length > 5) this.killFeed.pop();

      this.events.push({
        type: 'kill',
        x: victim.x,
        z: victim.z,
        actorId: killer.id,
        targetId: victim.id,
        weaponId,
        crit,
        crownBounty: wasCrown,
      });

      this.triggerStreakReward(killer);
    }

    this.updateCrownLeader();
  }

  triggerStreakReward(killer) {
    let streakType = null;
    if (killer.streak === 3) {
      killer.overclockTimer = 8.0;
      streakType = 'overclock';
    } else if (killer.streak === 5) {
      killer.droneTimer = 15.0;
      killer.droneFireCooldown = 0.2;
      streakType = 'drone';
    } else if (killer.streak >= 7 && killer.streak % 7 === 0) {
      streakType = 'orbital';
      const target = this.findNearestVisibleEnemy(killer, 28);
      const tx = target ? target.x : killer.x + Math.cos(killer.aimAngle) * 10;
      const tz = target ? target.z : killer.z + Math.sin(killer.aimAngle) * 10;
      this.orbitals.push({
        id: this.nextOrbitalId++,
        ownerId: killer.id,
        team: killer.team,
        x: tx,
        z: tz,
        radius: 5.5,
        fuseTimer: 1.2,
        detonated: false,
        lingerTimer: 0.7,
      });
      this.events.push({ type: 'orbital_warn', x: tx, z: tz, actorId: killer.id });
    }

    if (streakType) {
      this.events.push({
        type: 'streak',
        x: killer.x,
        z: killer.z,
        actorId: killer.id,
        streak: killer.streak,
        streakType,
      });
    }
  }

  updateCrownLeader() {
    let best = null;
    for (const c of this.combatants.values()) {
      c.isCrown = false;
      if (!best || c.score > best.score) best = c;
    }
    if (best && best.score > 0) best.isCrown = true;
  }

  findNearestVisibleEnemy(actor, maxRange) {
    let nearest = null;
    let bestDist = maxRange;
    for (const c of this.combatants.values()) {
      if (c.id === actor.id || !c.alive) continue;
      if (actor.team && c.team === actor.team) continue;
      if (!canUnitSeeTarget(actor, c, this.mapDef)) continue;
      const d = Math.hypot(c.x - actor.x, c.z - actor.z);
      if (d < bestDist) {
        bestDist = d;
        nearest = c;
      }
    }
    return nearest;
  }

  respawnCombatant(c) {
    let spawn = this.pickInitialSpawn(c.team, c.id);

    
    if (this.gameMode === 'domination' && c.team) {
      const safeZones = this.captureZones.filter((z) => this.canZoneBeRespawnPoint(z, c.team));
      if (safeZones.length > 0) {
        const chosen = safeZones[Math.floor(Math.random() * safeZones.length)];
        const ang = Math.random() * Math.PI * 2;
        const resolved = resolveCircleObstacleCollision(
          chosen.x + Math.cos(ang) * 2.2,
          chosen.z + Math.sin(ang) * 2.2,
          PLAYER_RADIUS,
          this.mapDef,
        );
        spawn = { x: resolved.x, z: resolved.z };
      }
    }

    const weapon = WEAPONS[c.weaponId];
    c.x = spawn.x;
    c.z = spawn.z;
    c.vx = 0;
    c.vz = 0;
    c.hp = c.maxHp;
    c.shield = c.isBot ? 0 : 25;
    c.orbitShields = 0;
    c.ammo = weapon.magSize;
    c.reloadingTimer = 0;
    c.dashTimer = 0;
    c.alive = true;
    c.spawnProtectTimer = SPAWN_PROTECT_SEC;
    c.revealTimer = 0;
    c.lastDamageBy = null;
    c.timeSinceDamaged = OOC_REGEN_DELAY_SEC;
    c.oocRegenActive = false;
  }

  pickInitialSpawn(team, ignoreId) {
    const pool = team && TEAM_BASE_SPAWNS[team] ? TEAM_BASE_SPAWNS[team] : SPAWN_POINTS;
    let bestSpawn = pool[0];
    let bestMinDist = -1;
    for (const sp of pool) {
      let minDist = Infinity;
      for (const c of this.combatants.values()) {
        if (c.id === ignoreId || !c.alive) continue;
        const d = Math.hypot(c.x - sp.x, c.z - sp.z);
        if (d < minDist) minDist = d;
      }
      if (minDist > bestMinDist) {
        bestMinDist = minDist;
        bestSpawn = sp;
      }
    }
    return bestSpawn;
  }

  getTeamFlagCounts() {
    const counts = { cyan: 0, crimson: 0, gold: 0 };
    for (const z of this.captureZones) {
      if (z.owner && z.progress >= 0.999) {
        counts[z.owner] += 1;
      }
    }
    return counts;
  }

  getTeamStandings() {
    const flagCounts = this.getTeamFlagCounts();
    return TEAM_IDS.map((id) => ({
      id,
      flags: flagCounts[id],
      controlScore: Math.round(this.teamScores[id]),
      kills: this.teamKills[id],
    })).sort((a, b) => {
      if (this.gameMode === 'domination') {
        
        if (b.flags !== a.flags) return b.flags - a.flags;
        if (b.controlScore !== a.controlScore) return b.controlScore - a.controlScore;
        return b.kills - a.kills;
      }
      if (b.kills !== a.kills) return b.kills - a.kills;
      return b.controlScore - a.controlScore;
    });
  }

  getLeaderboard() {
    return Array.from(this.combatants.values()).sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.kills - a.kills;
    });
  }

  buildSummary(selfId) {
    const board = this.getLeaderboard();
    const selfIndex = board.findIndex((c) => c.id === selfId);
    const self = board[selfIndex];
    const rank = selfIndex >= 0 ? selfIndex + 1 : board.length;

    let winnerId = board[0]?.id ?? selfId;
    let winnerName = board[0]?.name ?? 'Runner';
    let teamStandings = null;
    let winningTeamId = null;

    if (this.isTeamMode()) {
      teamStandings = this.getTeamStandings();
      winningTeamId = teamStandings[0].id;
      winnerId = winningTeamId;
      winnerName = TEAMS[winningTeamId].nameEn;
    }

    const wonTeam = winningTeamId && self?.team === winningTeamId;
    const rankBonus = this.isTeamMode() ? (wonTeam ? 85 : 25) : rank === 1 ? 80 : rank <= 3 ? 40 : 15;
    const coinsEarned = Math.max(20, (self ? self.kills * 12 : 0) + rankBonus);

    return {
      matchId: this.matchId,
      gameMode: this.gameMode,
      winnerId,
      winnerName,
      winningTeamId,
      teamStandings,
      leaderboard: board.slice(0, 8).map((c) => ({
        id: c.id,
        name: c.name,
        team: c.team,
        isBot: c.isBot,
        kills: c.kills,
        deaths: c.deaths,
        score: c.score,
        isSelf: c.id === selfId,
      })),
      selfRank: rank,
      selfKills: self?.kills ?? 0,
      selfDeaths: self?.deaths ?? 0,
      coinsEarned,
    };
  }
}

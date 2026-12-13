import { ARENA_HALF_SIZE, canUnitSeeTarget, pointHitsObstacle } from './ArenaMap.js';

export const DIFFICULTY_PRESETS = {
  casual: {
    id: 'casual',
    moveMult: 0.84,
    damageMult: 0.65,
    accuracyMult: 0.52,
    reactionSec: 0.52,
    burstSec: 0.95,
    pauseSec: 0.65,
  },
  normal: {
    id: 'normal',
    moveMult: 0.92,
    damageMult: 0.85,
    accuracyMult: 0.72,
    reactionSec: 0.34,
    burstSec: 1.25,
    pauseSec: 0.42,
  },
  pro: {
    id: 'pro',
    moveMult: 1.0,
    damageMult: 1.0,
    accuracyMult: 0.9,
    reactionSec: 0.16,
    burstSec: 1.8,
    pauseSec: 0.25,
  },
};

export const BOT_NAMES = [
  'Kaze_99',
  'VoxelViper',
  'NeonReaper',
  'DriftKing',
  'HexNova',
  'SlideGod',
  'ByteSniper',
  'PixelGhost',
  'PulseZero',
  'ArcRunner',
  'FluxBlade',
  'VoltApex',
];

const NAV_CELL = 2.0;
const NAV_SIZE = Math.round((ARENA_HALF_SIZE * 2) / NAV_CELL); 
const navGridCache = new Map();

function worldToCell(val) {
  return Math.max(0, Math.min(NAV_SIZE - 1, Math.floor((val + ARENA_HALF_SIZE) / NAV_CELL)));
}

function cellToWorld(idx) {
  return -ARENA_HALF_SIZE + (idx + 0.5) * NAV_CELL;
}

function getNavGrid(mapDef) {
  const key = mapDef.id ?? 'default';
  let grid = navGridCache.get(key);
  if (grid) return grid;

  grid = new Uint8Array(NAV_SIZE * NAV_SIZE);
  const pad = 1.15; 
  for (let cz = 0; cz < NAV_SIZE; cz++) {
    const wz = cellToWorld(cz);
    for (let cx = 0; cx < NAV_SIZE; cx++) {
      const wx = cellToWorld(cx);
      const nearBoundary = Math.abs(wx) > ARENA_HALF_SIZE - 1.2 || Math.abs(wz) > ARENA_HALF_SIZE - 1.2;
      grid[cz * NAV_SIZE + cx] = nearBoundary || pointHitsObstacle(wx, wz, mapDef, pad) ? 1 : 0;
    }
  }
  navGridCache.set(key, grid);
  return grid;
}

function findNearestWalkableCell(grid, cx, cz) {
  if (grid[cz * NAV_SIZE + cx] === 0) return { cx, cz };
  for (let r = 1; r <= 5; r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx >= 0 && nx < NAV_SIZE && nz >= 0 && nz < NAV_SIZE && grid[nz * NAV_SIZE + nx] === 0) {
          return { cx: nx, cz: nz };
        }
      }
    }
  }
  return { cx, cz };
}

function hasClearCorridor(x1, z1, x2, z2, mapDef, pad = 0.95) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.5) return true;
  const steps = Math.max(2, Math.ceil(dist / 1.1));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (pointHitsObstacle(x1 + dx * t, z1 + dz * t, mapDef, pad)) {
      return false;
    }
  }
  return true;
}

function computeNavPath(startX, startZ, goalX, goalZ, mapDef) {
  if (hasClearCorridor(startX, startZ, goalX, goalZ, mapDef, 0.98)) {
    return [{ x: goalX, z: goalZ }];
  }

  const grid = getNavGrid(mapDef);
  const s = findNearestWalkableCell(grid, worldToCell(startX), worldToCell(startZ));
  const g = findNearestWalkableCell(grid, worldToCell(goalX), worldToCell(goalZ));
  const startIdx = s.cz * NAV_SIZE + s.cx;
  const goalIdx = g.cz * NAV_SIZE + g.cx;
  if (startIdx === goalIdx) return [{ x: goalX, z: goalZ }];

  const total = NAV_SIZE * NAV_SIZE;
  const gScore = new Float32Array(total).fill(1e9);
  const fScore = new Float32Array(total).fill(1e9);
  const cameFrom = new Int16Array(total).fill(-1);
  const closed = new Uint8Array(total);
  const open = [startIdx];

  gScore[startIdx] = 0;
  fScore[startIdx] = Math.hypot(g.cx - s.cx, g.cz - s.cz);

  const dirs = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, 1.414],
    [-1, 1, 1.414],
    [1, -1, 1.414],
    [-1, -1, 1.414],
  ];

  let expanded = 0;
  let reached = false;
  let bestNode = startIdx;
  let bestH = fScore[startIdx];

  while (open.length > 0 && expanded < 420) {
    let bestPos = 0;
    for (let i = 1; i < open.length; i++) {
      if (fScore[open[i]] < fScore[open[bestPos]]) bestPos = i;
    }
    const curr = open[bestPos];
    open[bestPos] = open[open.length - 1];
    open.pop();

    if (closed[curr]) continue;
    closed[curr] = 1;
    expanded++;

    if (curr === goalIdx) {
      reached = true;
      break;
    }

    const cx = curr % NAV_SIZE;
    const cz = (curr - cx) / NAV_SIZE;
    const hNow = Math.hypot(g.cx - cx, g.cz - cz);
    if (hNow < bestH) {
      bestH = hNow;
      bestNode = curr;
    }

    for (let d = 0; d < 8; d++) {
      const [ox, oz, cost] = dirs[d];
      const nx = cx + ox;
      const nz = cz + oz;
      if (nx < 0 || nx >= NAV_SIZE || nz < 0 || nz >= NAV_SIZE) continue;
      const nIdx = nz * NAV_SIZE + nx;
      if (closed[nIdx] || grid[nIdx] === 1) continue;
      
      if (ox !== 0 && oz !== 0) {
        if (grid[cz * NAV_SIZE + nx] === 1 || grid[nz * NAV_SIZE + cx] === 1) continue;
      }
      const tentative = gScore[curr] + cost;
      if (tentative < gScore[nIdx]) {
        cameFrom[nIdx] = curr;
        gScore[nIdx] = tentative;
        fScore[nIdx] = tentative + Math.hypot(g.cx - nx, g.cz - nz);
        open.push(nIdx);
      }
    }
  }

  let trace = reached ? goalIdx : bestNode;
  const rawNodes = [];
  while (trace !== -1 && trace !== startIdx) {
    const cx = trace % NAV_SIZE;
    const cz = (trace - cx) / NAV_SIZE;
    rawNodes.push({ x: cellToWorld(cx), z: cellToWorld(cz) });
    trace = cameFrom[trace];
  }
  rawNodes.reverse();
  if (reached) {
    rawNodes.push({ x: goalX, z: goalZ });
  }
  return rawNodes.length > 0 ? rawNodes : [{ x: goalX, z: goalZ }];
}

function sampleOpenPatrolPoint(mapDef) {
  for (let attempt = 0; attempt < 16; attempt++) {
    const x = (Math.random() - 0.5) * 56;
    const z = (Math.random() - 0.5) * 56;
    if (!pointHitsObstacle(x, z, mapDef, 1.5)) {
      return { x, z };
    }
  }
  return { x: 0, z: 0 };
}

function pickClearestEscapeDir(x, z, mapDef, preferAngle = 0) {
  let bestX = 0;
  let bestZ = 1;
  let bestScore = -1;
  for (let i = 0; i < 12; i++) {
    const ang = preferAngle + (i / 12) * Math.PI * 2;
    const dx = Math.cos(ang);
    const dz = Math.sin(ang);
    let clearance = 0;
    for (let step = 1; step <= 8; step++) {
      const px = x + dx * step * 1.1;
      const pz = z + dz * step * 1.1;
      if (
        Math.abs(px) > ARENA_HALF_SIZE - 1.5 ||
        Math.abs(pz) > ARENA_HALF_SIZE - 1.5 ||
        pointHitsObstacle(px, pz, mapDef, 0.95)
      ) {
        break;
      }
      clearance = step;
    }
    const score = clearance + (i === 0 ? 0.15 : 0);
    if (score > bestScore) {
      bestScore = score;
      bestX = dx;
      bestZ = dz;
    }
  }
  return { x: bestX, z: bestZ };
}

function steerAroundWalls(x, z, moveX, moveZ, mapDef, brain) {
  const mag = Math.hypot(moveX, moveZ);
  if (mag < 0.05) return { moveX, moveZ };
  const ux = moveX / mag;
  const uz = moveZ / mag;

  const probeNear = 1.65;
  const probeMid = 2.6;
  const blockedAhead =
    Math.abs(x + ux * probeNear) > ARENA_HALF_SIZE - 1.3 ||
    Math.abs(z + uz * probeNear) > ARENA_HALF_SIZE - 1.3 ||
    pointHitsObstacle(x + ux * probeNear, z + uz * probeNear, mapDef, 0.92);

  if (!blockedAhead) return { moveX, moveZ };

  
  const baseAng = Math.atan2(uz, ux);
  const candidates = [
    baseAng + 0.72 * brain.strafeDir,
    baseAng - 0.72 * brain.strafeDir,
    baseAng + 1.38 * brain.strafeDir,
    baseAng - 1.38 * brain.strafeDir,
    baseAng + 2.15 * brain.strafeDir,
    baseAng - 2.15 * brain.strafeDir,
  ];
  for (const ang of candidates) {
    const cx = Math.cos(ang);
    const cz = Math.sin(ang);
    const tx = x + cx * probeMid;
    const tz = z + cz * probeMid;
    if (
      Math.abs(tx) < ARENA_HALF_SIZE - 1.5 &&
      Math.abs(tz) < ARENA_HALF_SIZE - 1.5 &&
      !pointHitsObstacle(x + cx * 1.4, z + cz * 1.4, mapDef, 0.9) &&
      !pointHitsObstacle(tx, tz, mapDef, 0.85)
    ) {
      return { moveX: cx, moveZ: cz };
    }
  }

  brain.strafeDir *= -1;
  const esc = pickClearestEscapeDir(x, z, mapDef, baseAng + Math.PI * 0.5);
  return { moveX: esc.x, moveZ: esc.z };
}

function steerToGoal(bot, brain, goalX, goalZ, mapDef) {
  const directDist = Math.hypot(goalX - bot.x, goalZ - bot.z);
  if (directDist < 0.4) return { moveX: 0, moveZ: 0 };

  
  const goalMoved = Math.hypot(goalX - brain.navGoalX, goalZ - brain.navGoalZ) > 3.2;
  if (brain.navRepathTimer <= 0 || goalMoved || brain.navPath.length === 0) {
    brain.navPath = computeNavPath(bot.x, bot.z, goalX, goalZ, mapDef);
    brain.navGoalX = goalX;
    brain.navGoalZ = goalZ;
    brain.navRepathTimer = 0.42;
  }

  
  while (brain.navPath.length > 1) {
    const wp = brain.navPath[0];
    const nextWp = brain.navPath[1];
    if (
      Math.hypot(wp.x - bot.x, wp.z - bot.z) < 1.55 ||
      hasClearCorridor(bot.x, bot.z, nextWp.x, nextWp.z, mapDef, 0.95)
    ) {
      brain.navPath.shift();
    } else {
      break;
    }
  }

  const next = brain.navPath[0] ?? { x: goalX, z: goalZ };
  const dx = next.x - bot.x;
  const dz = next.z - bot.z;
  const d = Math.hypot(dx, dz) || 1;
  return steerAroundWalls(bot.x, bot.z, dx / d, dz / d, mapDef, brain);
}

export function createBotBrain(index, difficulty = 'casual') {
  const preset = DIFFICULTY_PRESETS[difficulty] ?? DIFFICULTY_PRESETS.casual;
  return {
    intent: 'PATROL',
    strafeDir: index % 2 === 0 ? 1 : -1,
    strafeTimer: 1.0 + (index % 3) * 0.4,
    waypointX: ((index * 17) % 44) - 22,
    waypointZ: ((index * 23) % 44) - 22,
    waypointTimer: 1.6,
    accuracySkill: Math.min(0.95, preset.accuracyMult + (index % 3) * 0.04),
    reactionTimer: preset.reactionSec,
    burstTimer: preset.burstSec,
    burstResting: false,
    lockedTargetId: null,
    
    navPath: [],
    navGoalX: 0,
    navGoalZ: 0,
    navRepathTimer: 0,
    lastCheckX: null,
    lastCheckZ: null,
    stuckCheckTimer: 0.35,
    unstickTimer: 0,
    unstickX: 0,
    unstickZ: 0,
  };
}

function hasLineOfSight(x1, z1, x2, z2, mapDef) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const dist = Math.hypot(dx, dz);
  const steps = Math.max(2, Math.ceil(dist / 1.4));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (pointHitsObstacle(x1 + dx * t, z1 + dz * t, mapDef)) {
      return false;
    }
  }
  return true;
}

export function stepBotAI(
  bot,
  brain,
  allCombatants,
  pickups,
  mapDef,
  elapsedMatchSec,
  dt,
  options = {},
) {
  const difficulty = options.difficulty ?? 'casual';
  const preset = DIFFICULTY_PRESETS[difficulty] ?? DIFFICULTY_PRESETS.casual;
  const decoys = options.decoys ?? [];
  const captureZones = options.captureZones ?? [];
  const gameMode = options.gameMode ?? 'ffa';

  brain.strafeTimer -= dt;
  brain.waypointTimer -= dt;
  brain.navRepathTimer -= dt;

  
  if (brain.lastCheckX === null) {
    brain.lastCheckX = bot.x;
    brain.lastCheckZ = bot.z;
  }
  brain.stuckCheckTimer -= dt;
  if (brain.stuckCheckTimer <= 0) {
    const moved = Math.hypot(bot.x - brain.lastCheckX, bot.z - brain.lastCheckZ);
    brain.lastCheckX = bot.x;
    brain.lastCheckZ = bot.z;
    brain.stuckCheckTimer = 0.35;

    if (moved < 0.38 && brain.intent !== 'HOLD_ZONE') {
      const esc = pickClearestEscapeDir(bot.x, bot.z, mapDef, Math.random() * Math.PI * 2);
      brain.unstickX = esc.x;
      brain.unstickZ = esc.z;
      brain.unstickTimer = 0.72;
      brain.strafeDir *= -1;
      brain.navPath = [];
      brain.navRepathTimer = 0;
      const fresh = sampleOpenPatrolPoint(mapDef);
      brain.waypointX = fresh.x;
      brain.waypointZ = fresh.z;
      brain.waypointTimer = 2.6;
    }
  }

  if (brain.strafeTimer <= 0) {
    brain.strafeDir *= -1;
    brain.strafeTimer = 0.9 + Math.random() * 1.1;
  }

  
  brain.burstTimer -= dt;
  if (brain.burstTimer <= 0) {
    brain.burstResting = !brain.burstResting;
    brain.burstTimer = brain.burstResting ? preset.pauseSec : preset.burstSec;
  }

  
  if (brain.unstickTimer > 0) {
    brain.unstickTimer -= dt;
    const escDir = steerAroundWalls(bot.x, bot.z, brain.unstickX, brain.unstickZ, mapDef, brain);
    return {
      moveX: escDir.moveX,
      moveZ: escDir.moveZ,
      aimAngle: Math.atan2(escDir.moveZ, escDir.moveX),
      firing: false,
      dash: false,
      reload: bot.ammo < 4,
    };
  }

  
  if (bot.hp < 46) {
    const goodPickup = pickups.find(
      (p) => p.active && (p.kind === 'nano_regen' || p.kind === 'orbit_shield'),
    );
    if (goodPickup) {
      brain.intent = 'SEEK_SUPPLY';
      const d = Math.hypot(goodPickup.x - bot.x, goodPickup.z - bot.z) || 1;
      const steer = steerToGoal(bot, brain, goodPickup.x, goodPickup.z, mapDef);
      return {
        moveX: steer.moveX,
        moveZ: steer.moveZ,
        aimAngle: Math.atan2(steer.moveZ || goodPickup.z - bot.z, steer.moveX || goodPickup.x - bot.x),
        firing: false,
        dash: d > 8 && bot.dashCooldown <= 0 && hasClearCorridor(bot.x, bot.z, goodPickup.x, goodPickup.z, mapDef, 0.95),
        reload: bot.ammo <= 2,
      };
    }
  }

  
  let target = null;
  let bestScore = Infinity;

  
  for (const dec of decoys) {
    if (bot.team && dec.team && bot.team === dec.team) continue;
    if (dec.ownerId === bot.id) continue;
    const d = Math.hypot(dec.x - bot.x, dec.z - bot.z);
    if (d < 22 && hasLineOfSight(bot.x, bot.z, dec.x, dec.z, mapDef)) {
      const score = d * 0.55;
      if (score < bestScore) {
        bestScore = score;
        target = { id: dec.id, x: dec.x, z: dec.z, vx: dec.vx, vz: dec.vz, isCrown: false, isDecoy: true };
      }
    }
  }

  for (const other of allCombatants) {
    if (other.id === bot.id || !other.alive) continue;
    if (bot.team && other.team && bot.team === other.team) continue;
    
    if (!canUnitSeeTarget(bot, other, mapDef)) continue;

    const d = Math.hypot(other.x - bot.x, other.z - bot.z);
    if (d < 23 && hasLineOfSight(bot.x, bot.z, other.x, other.z, mapDef)) {
      const crownBias = other.isCrown ? 0.78 : 1.0;
      const score = d * crownBias;
      if (score < bestScore) {
        bestScore = score;
        target = other;
      }
    }
  }

  
  if (!target && gameMode === 'domination') {
    for (const z of captureZones) {
      if (z.owner && z.owner !== bot.team && z.turret && z.turret.hp > 0) {
        const d = Math.hypot(z.x - bot.x, z.z - bot.z);
        if (d < 16 && hasLineOfSight(bot.x, bot.z, z.x, z.z, mapDef)) {
          target = { id: `turret_${z.id}`, x: z.x, z: z.z, vx: 0, vz: 0, isCrown: false };
          break;
        }
      }
    }
  }

  if (target) {
    if (brain.lockedTargetId !== target.id) {
      brain.lockedTargetId = target.id;
      brain.reactionTimer = preset.reactionSec;
    } else if (brain.reactionTimer > 0) {
      brain.reactionTimer = Math.max(0, brain.reactionTimer - dt);
    }

    const dx = target.x - bot.x;
    const dz = target.z - bot.z;
    const dist = Math.hypot(dx, dz) || 1;
    const warmupFactor = elapsedMatchSec < 12 ? 0.72 : 1.0;
    const idealAngle = Math.atan2(dz, dx);
    const jitter = (1 - brain.accuracySkill * warmupFactor) * 0.42;
    const aimAngle = idealAngle + (Math.random() - 0.5) * jitter;

    const preferredRange = bot.weaponId === 'breacher' ? 6.5 : bot.weaponId === 'railjack' ? 16 : 11.5;
    let forward = 0;
    if (dist > preferredRange + 2) forward = 1;
    else if (dist < preferredRange - 2.5) forward = -0.7;

    const dirX = dx / dist;
    const dirZ = dz / dist;
    const perpX = -dirZ * brain.strafeDir;
    const perpZ = dirX * brain.strafeDir;

    const desiredX = dirX * forward + perpX * 0.85;
    const desiredZ = dirZ * forward + perpZ * 0.85;
    const safeMove = steerAroundWalls(bot.x, bot.z, desiredX, desiredZ, mapDef, brain);

    brain.intent = target.isCrown ? 'HUNT_CROWN' : 'ENGAGE';
    const canFire =
      bot.spawnProtectTimer <= 0 &&
      brain.reactionTimer <= 0 &&
      !brain.burstResting &&
      Math.random() < brain.accuracySkill * warmupFactor;

    return {
      moveX: safeMove.moveX,
      moveZ: safeMove.moveZ,
      aimAngle,
      firing: canFire,
      dash: dist > 8 && dist < 16 && bot.dashCooldown <= 0 && Math.random() < 0.025,
      reload: bot.ammo <= 0,
    };
  }

  
  brain.lockedTargetId = null;

  
  if (gameMode === 'domination' && captureZones.length > 0) {
    let bestZone = null;
    let bestZScore = Infinity;
    for (const z of captureZones) {
      if (z.owner === bot.team && !z.contested && z.progress >= 1.0) continue;
      const d = Math.hypot(z.x - bot.x, z.z - bot.z);
      const priority = z.owner === null ? 0.75 : z.contested ? 0.7 : 1.0;
      const sc = d * priority;
      if (sc < bestZScore) {
        bestZScore = sc;
        bestZone = z;
      }
    }
    if (bestZone) {
      const zx = bestZone.x - bot.x;
      const zz = bestZone.z - bot.z;
      const zd = Math.hypot(zx, zz) || 1;
      if (zd < bestZone.radius * 0.55) {
        brain.intent = 'HOLD_ZONE';
        const orbitMove = steerAroundWalls(
          bot.x,
          bot.z,
          Math.cos(elapsedMatchSec * 2 + bot.x) * 0.55,
          Math.sin(elapsedMatchSec * 2 + bot.z) * 0.55,
          mapDef,
          brain,
        );
        return {
          moveX: orbitMove.moveX,
          moveZ: orbitMove.moveZ,
          aimAngle: Math.atan2(zz, zx) + elapsedMatchSec * 0.5,
          firing: false,
          dash: false,
          reload: bot.ammo < 6,
        };
      }
      brain.intent = 'CAPTURE_ZONE';
      const steer = steerToGoal(bot, brain, bestZone.x, bestZone.z, mapDef);
      return {
        moveX: steer.moveX,
        moveZ: steer.moveZ,
        aimAngle: Math.atan2(steer.moveZ || zz, steer.moveX || zx),
        firing: false,
        dash: zd > 14 && bot.dashCooldown <= 0 && Math.random() < 0.02 && hasClearCorridor(bot.x, bot.z, bestZone.x, bestZone.z, mapDef, 0.95),
        reload: bot.ammo < 5,
      };
    }
  }

  
  brain.intent = 'PATROL';
  if (
    brain.waypointTimer <= 0 ||
    Math.hypot(brain.waypointX - bot.x, brain.waypointZ - bot.z) < 2.2 ||
    pointHitsObstacle(brain.waypointX, brain.waypointZ, mapDef, 1.3)
  ) {
    const pt = sampleOpenPatrolPoint(mapDef);
    brain.waypointX = pt.x;
    brain.waypointZ = pt.z;
    brain.waypointTimer = 2.8 + Math.random() * 1.8;
    brain.navPath = [];
  }

  const wDist = Math.hypot(brain.waypointX - bot.x, brain.waypointZ - bot.z) || 1;
  const steer = steerToGoal(bot, brain, brain.waypointX, brain.waypointZ, mapDef);
  return {
    moveX: steer.moveX,
    moveZ: steer.moveZ,
    aimAngle: Math.atan2(steer.moveZ || brain.waypointZ - bot.z, steer.moveX || brain.waypointX - bot.x),
    firing: false,
    dash: wDist > 13 && bot.dashCooldown <= 0 && Math.random() < 0.012 && hasClearCorridor(bot.x, bot.z, brain.waypointX, brain.waypointZ, mapDef, 0.95),
    reload: bot.ammo < 4,
  };
}

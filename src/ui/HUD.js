import { t } from '../i18n/translations.js';
import { ARENA_HALF_SIZE, canUnitSeeTarget, getMapDef, TEAM_IDS, TEAMS } from '../shared/ArenaMap.js';
import { WEAPONS } from '../shared/Weapons.js';

export class HUD {
  constructor(container, onEmoji, onLeaveMatch, onOpenHelp, onToggleBgm, onToggleSfx) {
    this.streakTimer = 0;
    this.onboard = { moved: false, shot: false, dashed: false, elapsed: 0 };
    this.root = document.createElement('div');
    this.root.className = 'hud-layer';
    this.root.style.display = 'none';
    this.root.innerHTML = `
      <div class="hud-top">
        <div>
          <canvas class="radar-canvas" width="108" height="108"></canvas>
          <div class="killfeed"></div>
        </div>
        <div class="hud-center-top">
          <div class="hud-timer-box">
            <div class="hud-timer" id="hud-timer">03:00</div>
            <div id="hud-team-scores" style="display:none;gap:8px;font-size:12px;font-weight:900;"></div>
          </div>
          <div class="dom-flags-bar" id="hud-flags-bar" style="display:none;"></div>
          <div class="room-badge" id="hud-room-badge" style="display:none;font-size:11px;padding:3px 9px;"></div>
        </div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:5px;">
          <div class="hud-leaderboard" id="hud-lb"></div>
          <div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end;">
            <button class="cyber-btn interactive" id="hud-bgm-btn" data-ui-interactive="true" style="padding:4px 8px;font-size:11px;">🎵</button>
            <button class="cyber-btn interactive" id="hud-sfx-btn" data-ui-interactive="true" style="padding:4px 8px;font-size:11px;">🔊</button>
            <button class="cyber-btn interactive" id="hud-help-btn" data-ui-interactive="true" style="padding:4px 9px;font-size:12px;">?</button>
            <button class="cyber-btn interactive" id="hud-exit-btn" data-ui-interactive="true" style="padding:4px 10px;font-size:11px;">LOBBY</button>
          </div>
        </div>
      </div>

      <div class="streak-toast" id="hud-streak-toast" style="display:none;"></div>
      <div class="streak-toast" id="hud-respawn" style="display:none;top:45%;background:rgba(2,6,23,0.9);border:1px solid #ff2a85;">RESPAWNING...</div>

      <div class="hud-bottom">
        <div class="onboard-strip" id="hud-onboard" style="display:none;"></div>
        <div class="emoji-bar" data-ui-interactive="true">
          <button class="emoji-btn" data-emoji="thumbs">👍</button>
          <button class="emoji-btn" data-emoji="fire">🔥</button>
          <button class="emoji-btn" data-emoji="skull">💀</button>
          <button class="emoji-btn" data-emoji="laugh">😂</button>
          <button class="emoji-btn" data-emoji="target">🎯</button>
        </div>
        <div class="vitals-panel">
          <div>
            <div style="display:flex;justify-content:space-between;font-size:10px;font-weight:800;">
              <span style="color:#00ff9d;">HP</span>
              <span id="hud-orbit-shields" style="color:#00f0ff;"></span>
            </div>
            <div class="bar-track"><div class="bar-fill" id="hud-hp" style="background:#00ff9d;width:100%;"></div></div>
            <div class="bar-track" style="height:5px;margin-top:3px;"><div class="bar-fill" id="hud-shield" style="background:#38bdf8;width:50%;"></div></div>
          </div>
          <div style="text-align:center;min-width:58px;">
            <div style="font-size:10px;color:#94a3b8;font-weight:700;">AMMO</div>
            <div id="hud-ammo" style="font-size:15px;font-weight:900;color:#00f0ff;">28/28</div>
          </div>
          <div>
            <div style="font-size:10px;color:#00f0ff;font-weight:800;">DASH</div>
            <div class="bar-track" style="width:62px;"><div class="bar-fill" id="hud-dash" style="background:#00f0ff;width:100%;"></div></div>
          </div>
        </div>
      </div>

      <div class="modal-overlay" id="hud-pause-overlay" style="display:none;z-index:35;">
        <div class="modal-box" style="max-width:340px;text-align:center;">
          <h2 id="hud-pause-text" style="margin:0;color:#00f0ff;">PAUSED</h2>
        </div>
      </div>
    `;
    container.appendChild(this.root);

    this.radarCanvas = this.root.querySelector('.radar-canvas');
    this.killfeedEl = this.root.querySelector('.killfeed');
    this.timerEl = this.root.querySelector('#hud-timer');
    this.teamScoresEl = this.root.querySelector('#hud-team-scores');
    this.flagsBarEl = this.root.querySelector('#hud-flags-bar');
    this.roomBadgeEl = this.root.querySelector('#hud-room-badge');
    this.leaderboardEl = this.root.querySelector('#hud-lb');
    this.hpFillEl = this.root.querySelector('#hud-hp');
    this.shieldFillEl = this.root.querySelector('#hud-shield');
    this.orbitShieldsEl = this.root.querySelector('#hud-orbit-shields');
    this.ammoEl = this.root.querySelector('#hud-ammo');
    this.dashFillEl = this.root.querySelector('#hud-dash');
    this.respawnBannerEl = this.root.querySelector('#hud-respawn');
    this.streakToastEl = this.root.querySelector('#hud-streak-toast');
    this.onboardEl = this.root.querySelector('#hud-onboard');
    this.pauseOverlayEl = this.root.querySelector('#hud-pause-overlay');
    this.bgmBtn = this.root.querySelector('#hud-bgm-btn');
    this.sfxBtn = this.root.querySelector('#hud-sfx-btn');
    this.exitBtn = this.root.querySelector('#hud-exit-btn');

    this.exitBtn.addEventListener('click', onLeaveMatch);
    this.bgmBtn.addEventListener('click', () => onToggleBgm?.());
    this.sfxBtn.addEventListener('click', () => onToggleSfx?.());
    this.root.querySelector('#hud-help-btn').addEventListener('click', () => onOpenHelp?.());
    this.root.querySelectorAll('.emoji-btn').forEach((btn) => {
      btn.addEventListener('click', () => onEmoji(btn.dataset.emoji));
    });
  }

  syncAudioButtons(bgmMuted, sfxMuted, lang) {
    this.bgmBtn.textContent = bgmMuted ? t(lang, 'bgmOff') : t(lang, 'bgmOn');
    this.bgmBtn.classList.toggle('audio-off', bgmMuted);
    this.sfxBtn.textContent = sfxMuted ? t(lang, 'sfxOff') : t(lang, 'sfxOn');
    this.sfxBtn.classList.toggle('audio-off', sfxMuted);
  }

  setVisible(visible, roomCode, lang, resetOnboard = false) {
    this.root.style.display = visible ? 'block' : 'none';
    this.exitBtn.textContent = t(lang, 'backToLobby');
    this.respawnBannerEl.textContent = t(lang, 'respawning');
    if (resetOnboard) {
      this.onboard = { moved: false, shot: false, dashed: false, elapsed: 0 };
    }
    if (roomCode) {
      this.roomBadgeEl.style.display = 'inline-flex';
      this.roomBadgeEl.textContent = `ROOM: ${roomCode}`;
    } else {
      this.roomBadgeEl.style.display = 'none';
    }
  }

  recordAction(type) {
    if (type === 'move') this.onboard.moved = true;
    else if (type === 'shoot') this.onboard.shot = true;
    else if (type === 'dash') this.onboard.dashed = true;
  }

  setPausedOverlay(paused, lang) {
    this.pauseOverlayEl.style.display = paused ? 'flex' : 'none';
    const textEl = this.pauseOverlayEl.querySelector('#hud-pause-text');
    if (textEl) textEl.textContent = t(lang, 'pausedOverlay');
  }

  handleEvents(events, selfId, lang) {
    for (const ev of events) {
      if (ev.type === 'streak' && ev.actorId === selfId) {
        const msg =
          ev.streakType === 'overclock'
            ? t(lang, 'overclockReady')
            : ev.streakType === 'drone'
              ? t(lang, 'droneReady')
              : t(lang, 'orbitalReady');
        this.streakToastEl.textContent = msg;
        this.streakToastEl.style.display = 'block';
        this.streakTimer = 2.6;
      }
    }
  }

  update(state, lang, dt) {
    if (this.streakTimer > 0) {
      this.streakTimer -= dt;
      if (this.streakTimer <= 0) this.streakToastEl.style.display = 'none';
    }

    
    this.onboard.elapsed += dt;
    const allDone = this.onboard.moved && this.onboard.shot && this.onboard.dashed;
    if (this.onboard.elapsed < 9 && !allDone) {
      this.onboardEl.style.display = 'flex';
      this.onboardEl.innerHTML = `
        <span class="onboard-item ${this.onboard.moved ? 'done' : ''}">${this.onboard.moved ? '✓ ' : ''}${t(lang, 'onboardMove')}</span>
        <span class="onboard-item ${this.onboard.shot ? 'done' : ''}">${this.onboard.shot ? '✓ ' : ''}${t(lang, 'onboardShoot')}</span>
        <span class="onboard-item ${this.onboard.dashed ? 'done' : ''}">${this.onboard.dashed ? '✓ ' : ''}${t(lang, 'onboardDash')}</span>
      `;
    } else {
      this.onboardEl.style.display = 'none';
    }

    const mins = Math.floor(state.remainingSec / 60);
    const secs = Math.floor(state.remainingSec % 60);
    this.timerEl.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    this.timerEl.classList.toggle('urgent', state.remainingSec <= 30);

    
    if (state.gameMode === 'domination' || state.gameMode === 'tdm') {
      this.teamScoresEl.style.display = 'flex';
      const flagCounts = { cyan: 0, crimson: 0, gold: 0 };
      for (const z of state.captureZones ?? []) {
        if (z.owner && z.progress >= 0.999) flagCounts[z.owner] += 1;
      }
      this.teamScoresEl.innerHTML = TEAM_IDS.map((tid) => {
        const val = state.gameMode === 'domination' ? `🚩${flagCounts[tid]}` : `${state.teamKills?.[tid] ?? 0}`;
        return `<span style="color:${TEAMS[tid].color};">${t(lang, `team_${tid}`)} ${val}</span>`;
      }).join('<span style="color:#475569;">|</span>');
    } else {
      this.teamScoresEl.style.display = 'none';
    }

    if (state.gameMode === 'domination' && state.captureZones?.length) {
      this.flagsBarEl.style.display = 'flex';
      this.flagsBarEl.innerHTML = state.captureZones
        .map((z) => {
          const col = z.contested ? '#ffffff' : z.owner ? TEAMS[z.owner].color : '#64748b';
          const bg = z.owner ? `${TEAMS[z.owner].color}33` : 'rgba(15,23,42,0.9)';
          return `<span class="flag-pill" style="border-color:${col};background:${bg};color:${col};">${z.id}</span>`;
        })
        .join('');
    } else {
      this.flagsBarEl.style.display = 'none';
    }

    const self = state.combatants.find((c) => c.id === state.selfId);
    if (self) {
      this.hpFillEl.style.width = `${Math.max(0, (self.hp / self.maxHp) * 100)}%`;
      this.shieldFillEl.style.width = `${Math.max(0, (self.shield / self.maxShield) * 100)}%`;
      const isHealing = Boolean(self.oocRegenActive || self.regenTimer > 0);
      const shieldsText = self.orbitShields > 0 ? '🛡️'.repeat(self.orbitShields) : '';
      this.orbitShieldsEl.textContent = isHealing ? `${shieldsText} ✚`.trim() : shieldsText;
      this.orbitShieldsEl.style.color = isHealing ? '#00ff9d' : '#00f0ff';
      const magSize = WEAPONS[self.weaponId].magSize;
      this.ammoEl.textContent = self.reloadingTimer > 0 ? 'RLD' : `${self.ammo}/${magSize}`;
      const dashReady = Math.max(0, 1 - self.dashCooldown / 1.45) * 100;
      this.dashFillEl.style.width = `${dashReady}%`;
      this.respawnBannerEl.style.display = self.alive ? 'none' : 'block';
    }

    
    const sorted = [...state.combatants].sort((a, b) => b.score - a.score || b.kills - a.kills).slice(0, 5);
    this.leaderboardEl.innerHTML = sorted
      .map((c, idx) => {
        const tc = c.team ? TEAMS[c.team].color : null;
        return `
      <div class="lb-row ${c.id === state.selfId ? 'self' : ''}">
        <span style="${tc && c.id !== state.selfId ? `color:${tc};` : ''}">${idx + 1}. ${c.isCrown ? '👑 ' : ''}${escapeHtml(c.name)}</span>
        <span>${c.score}</span>
      </div>`;
      })
      .join('');

    this.killfeedEl.innerHTML = (state.killFeed ?? [])
      .slice(0, 4)
      .map(
        (kf) => `
      <div class="killfeed-row">
        <span style="color:#00f0ff;">${escapeHtml(kf.killerName)}</span>
        <span style="color:#94a3b8;"> ➔ </span>
        <span style="color:${kf.crownBounty ? '#ffd700' : '#f8fafc'};">${escapeHtml(kf.victimName)}${kf.crownBounty ? ' 👑' : ''}</span>
      </div>`,
      )
      .join('');

    this.drawRadar(state, self);
  }

  drawRadar(state, selfUnit) {
    const ctx = this.radarCanvas.getContext('2d');
    if (!ctx) return;
    const mapDef = getMapDef(state.mapId);
    const size = 108;
    ctx.clearRect(0, 0, size, size);
    const mapToRadar = (val) => ((val + ARENA_HALF_SIZE) / (ARENA_HALF_SIZE * 2)) * size;

    
    ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
    for (const b of mapDef.obstacles) {
      const rx = mapToRadar(b.x - b.width / 2);
      const rz = mapToRadar(b.z - b.depth / 2);
      ctx.fillRect(rx, rz, (b.width / (ARENA_HALF_SIZE * 2)) * size, (b.depth / (ARENA_HALF_SIZE * 2)) * size);
    }

    
    ctx.fillStyle = mapDef.stealthKind === 'foliage' ? 'rgba(0, 255, 157, 0.22)' : 'rgba(148, 163, 184, 0.22)';
    for (const st of mapDef.stealthZones) {
      ctx.beginPath();
      ctx.arc(mapToRadar(st.x), mapToRadar(st.z), (st.radius / (ARENA_HALF_SIZE * 2)) * size, 0, Math.PI * 2);
      ctx.fill();
    }

    
    for (const z of state.captureZones ?? []) {
      const rx = mapToRadar(z.x);
      const rz = mapToRadar(z.z);
      ctx.strokeStyle = z.owner ? TEAMS[z.owner].color : '#94a3b8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(rx, rz, 5, 0, Math.PI * 2);
      ctx.stroke();
    }

    
    for (const c of state.combatants) {
      if (!c.alive) continue;
      if (selfUnit && !canUnitSeeTarget(selfUnit, c, mapDef)) continue;
      const rx = mapToRadar(c.x);
      const rz = mapToRadar(c.z);
      ctx.beginPath();
      ctx.arc(rx, rz, c.id === state.selfId ? 3.5 : 2.3, 0, Math.PI * 2);
      ctx.fillStyle =
        c.id === state.selfId
          ? '#00f0ff'
          : c.team
            ? TEAMS[c.team].color
            : c.isCrown
              ? '#ffd700'
              : '#ff2a85';
      ctx.fill();
    }
  }
}

export function showMatchSummaryModal(container, summary, lang, onDoubleCoinsAd, onPlayAgain, onLobby) {
  const existing = container.querySelector('#summary-modal');
  if (existing) existing.remove();

  let coins = summary.coinsEarned;
  let doubled = false;

  const modal = document.createElement('div');
  modal.id = 'summary-modal';
  modal.className = 'modal-overlay interactive';
  modal.dataset.uiInteractive = 'true';

  const render = () => {
    const teamStandingsHtml = summary.teamStandings
      ? `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:7px;">
          ${summary.teamStandings
            .map(
              (ts, idx) => `
            <div class="cyber-card" style="padding:8px;text-align:center;border-color:${TEAMS[ts.id].color};">
              <div style="font-size:11px;font-weight:900;color:${TEAMS[ts.id].color};">${idx === 0 ? '🏆 ' : ''}${t(lang, `team_${ts.id}`)}</div>
              <div style="font-size:18px;font-weight:900;">${summary.gameMode === 'domination' ? `🚩 ${ts.flags}` : `${ts.kills} K`}</div>
              <div style="font-size:10px;color:#94a3b8;">${ts.kills}K • ${ts.controlScore}pts</div>
            </div>`,
            )
            .join('')}
        </div>`
      : '';

    modal.innerHTML = `
      <div class="modal-box" data-ui-interactive="true">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <h2 style="margin:0;color:#00f0ff;letter-spacing:1px;">${t(lang, 'matchOver')}</h2>
          <span style="color:#ffd700;font-weight:800;">🏆 ${
            summary.winningTeamId ? t(lang, `team_${summary.winningTeamId}`) : escapeHtml(summary.winnerName)
          }</span>
        </div>
        ${teamStandingsHtml}
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;text-align:center;">
          <div class="cyber-card" style="padding:8px;"><div style="font-size:10px;color:#94a3b8;">${t(lang, 'rankLabel')}</div><div style="font-size:20px;font-weight:900;">#${summary.selfRank}</div></div>
          <div class="cyber-card" style="padding:8px;"><div style="font-size:10px;color:#94a3b8;">${t(lang, 'killsLabel')}</div><div style="font-size:20px;font-weight:900;color:#00ff9d;">${summary.selfKills}</div></div>
          <div class="cyber-card" style="padding:8px;"><div style="font-size:10px;color:#94a3b8;">${t(lang, 'coinsEarned')}</div><div style="font-size:20px;font-weight:900;color:#ffd700;">+${coins} ◈</div></div>
        </div>
        <button class="cyber-btn accent-gold" id="btn-double-coins" ${doubled ? 'disabled' : ''}>
          ${doubled ? `✓ +${coins} ◈` : t(lang, 'doubleCoinsAd')}
        </button>
        <div style="display:flex;gap:10px;">
          <button class="cyber-btn primary" id="btn-play-again" style="flex:1;">${t(lang, 'playAgain')}</button>
          <button class="cyber-btn" id="btn-summary-lobby" style="flex:1;">${t(lang, 'backToLobby')}</button>
        </div>
      </div>
    `;

    modal.querySelector('#btn-double-coins')?.addEventListener('click', async () => {
      if (doubled) return;
      const ok = await onDoubleCoinsAd();
      if (ok) {
        doubled = true;
        coins = summary.coinsEarned * 2;
        render();
      }
    });
    modal.querySelector('#btn-play-again')?.addEventListener('click', () => { modal.remove(); onPlayAgain(); });
    modal.querySelector('#btn-summary-lobby')?.addEventListener('click', () => { modal.remove(); onLobby(); });
  };

  render();
  container.appendChild(modal);
}

function escapeHtml(str) {
  return String(str).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

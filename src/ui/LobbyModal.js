import { t } from '../i18n/translations.js';
import { ShowcaseRenderer } from '../render/ShowcaseRenderer.js';
import { build4399ControlsHtml } from '../security/InviteGate.js';
import { MAP_LIST } from '../shared/ArenaMap.js';
import { RARITY_COLORS, SKINS } from '../shared/Skins.js';
import { WEAPON_LIST } from '../shared/Weapons.js';

export function nextQualityMode(current) {
  return current === 'auto' ? 'high' : current === 'high' ? 'lite' : 'auto';
}

export class LobbyModal {
  constructor(container, initialSave, actions) {
    this.container = container;
    this.save = initialSave;
    this.actions = actions;
    this.showcase = null;
    this.roomCode = null;
    this.friends = [];
    this.roomStatusText = '';
    this.trialWeapon = null;
    this.copiedFeedback = false;

    this.root = document.createElement('div');
    this.root.className = 'lobby-backdrop interactive';
    this.root.dataset.uiInteractive = 'true';
    container.appendChild(this.root);
    this.render();
  }

  setVisible(visible) {
    this.root.style.display = visible ? 'flex' : 'none';
    if (visible) this.render();
    else if (this.showcase) {
      this.showcase.dispose();
      this.showcase = null;
    }
  }

  updateState(params) {
    this.save = params.save;
    this.roomCode = params.roomCode;
    this.friends = params.friends;
    if (params.roomStatusText !== undefined) this.roomStatusText = params.roomStatusText;
    if (params.trialWeapon !== undefined) this.trialWeapon = params.trialWeapon;
    if (this.root.style.display !== 'none') this.render();
  }

  buildGuideMarkup(lang, compact = false) {
    return build4399ControlsHtml(lang, compact);
  }

  buildFriendsMarkup(lang) {
    if (this.roomCode) {
      return `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <span class="room-badge">${this.roomCode}</span>
          <div style="display:flex;gap:5px;">
            <button class="cyber-btn" data-act="copy">${this.copiedFeedback ? t(lang, 'copied') : t(lang, 'copyInvite')}</button>
            <button class="cyber-btn accent-pink" data-act="leave">${t(lang, 'leaveRoom')}</button>
          </div>
        </div>
        <div style="font-size:11px;color:#00ff9d;font-weight:700;">${t(lang, 'friendsOnline')} (${this.friends.length}/8)</div>
        <div style="display:flex;flex-direction:column;gap:3px;max-height:74px;overflow-y:auto;">
          ${this.friends.map((f) => `<div style="font-size:11px;padding:3px 6px;background:rgba(2,6,23,0.65);border-radius:5px;">${f.isHost ? '👑 ' : '★ '}${escapeHtml(f.name)}</div>`).join('')}
        </div>`;
    }
    return `
      <button class="cyber-btn accent-pink" data-act="create">${t(lang, 'createRoom')}</button>
      <div class="room-row">
        <input class="cyber-input" data-act="code-input" maxlength="6" placeholder="${t(lang, 'roomCodePlaceholder')}" style="text-transform:uppercase;max-width:94px;" />
        <button class="cyber-btn" data-act="join" style="flex:1;">${t(lang, 'joinRoom')}</button>
      </div>
      ${this.roomStatusText ? `<div style="font-size:11px;color:#fbbf24;">${escapeHtml(this.roomStatusText)}</div>` : `<div style="font-size:11px;color:#94a3b8;">${t(lang, 'aiBackfillNote')}</div>`}
    `;
  }

  buildLoadoutMarkup(lang) {
    return `
      <div class="weapon-list">
        ${WEAPON_LIST.map((w) => {
          const unlocked = this.save.unlockedWeapons.includes(w.id) || this.trialWeapon === w.id;
          const equipped = this.save.equippedWeapon === w.id;
          const wName = t(lang, `weapon_${w.id}_name`);
          const wDesc = t(lang, `weapon_${w.id}_desc`);
          return `
            <div class="weapon-item ${equipped ? 'active' : ''}">
              <div style="font-weight:800;font-size:12px;color:${w.accentColor};">${wName}</div>
              <div style="font-size:10px;color:#94a3b8;min-height:24px;">${wDesc}</div>
              ${
                unlocked
                  ? `<button class="cyber-btn" data-equip-weapon="${w.id}" ${equipped ? 'disabled' : ''}>
                      ${equipped ? t(lang, 'equipped') : this.trialWeapon === w.id ? t(lang, 'trialActive') : t(lang, 'equip')}
                    </button>`
                  : `<div style="display:flex;flex-direction:column;gap:4px;">
                      <button class="cyber-btn" data-unlock-weapon="${w.id}" ${this.save.coins < w.unlockCost ? 'disabled' : ''}>
                        ${t(lang, 'unlockBtn')} (${w.unlockCost}◈)
                      </button>
                      <button class="cyber-btn accent-pink" data-trial-weapon="${w.id}" style="font-size:10px;padding:4px;">
                        ${t(lang, 'trialWeaponAd')}
                      </button>
                    </div>`
              }
            </div>`;
        }).join('')}
      </div>
      <div class="skin-strip">
        ${this.save.unlockedSkins
          .map((sid) => {
            const s = SKINS.find((sk) => sk.id === sid);
            if (!s) return '';
            const active = this.save.equippedSkin === s.id;
            return `<button class="skin-chip ${active ? 'active' : ''}" data-skin-id="${s.id}" style="color:${RARITY_COLORS[s.rarity]};">
              ${lang === 'zh' ? s.nameZh : s.nameEn}
            </button>`;
          })
          .join('')}
      </div>
      <button class="cyber-btn accent-gold" data-act="crates">${t(lang, 'cratesTitle')} • ${t(lang, 'openCrate')}</button>
    `;
  }

  openMobileDrawer(kind) {
    const lang = this.save.language;
    const existing = this.container.querySelector('#lobby-drawer-modal');
    if (existing) existing.remove();
    const modal = document.createElement('div');
    modal.id = 'lobby-drawer-modal';
    modal.className = 'modal-overlay interactive';
    modal.dataset.uiInteractive = 'true';

    const title = kind === 'loadout' ? t(lang, 'weaponsTitle') : kind === 'guide' ? t(lang, 'guideTitle') : t(lang, 'friendsMode');
    const body = kind === 'loadout' ? this.buildLoadoutMarkup(lang) : kind === 'guide' ? this.buildGuideMarkup(lang) : this.buildFriendsMarkup(lang);

    modal.innerHTML = `
      <div class="modal-box" style="max-height:90vh;overflow-y:auto;" data-ui-interactive="true">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <h3 style="margin:0;color:#00f0ff;">${title}</h3>
          <button class="cyber-btn" id="drawer-close">✕</button>
        </div>
        ${body}
      </div>
    `;
    modal.querySelector('#drawer-close').addEventListener('click', () => modal.remove());
    this.bindSubActions(modal, () => modal.remove());
    this.container.appendChild(modal);
  }

  bindSubActions(scope, onCloseDrawer = null) {
    scope.querySelectorAll('[data-act="create"]').forEach((el) => el.addEventListener('click', () => { onCloseDrawer?.(); this.actions.onCreateRoom(); }));
    scope.querySelectorAll('[data-act="leave"]').forEach((el) => el.addEventListener('click', () => { onCloseDrawer?.(); this.actions.onLeaveRoom(); }));
    scope.querySelectorAll('[data-act="join"]').forEach((el) => el.addEventListener('click', () => {
      const inp = scope.querySelector('[data-act="code-input"]');
      if (inp?.value.trim()) { onCloseDrawer?.(); this.actions.onJoinRoom(inp.value.trim().toUpperCase()); }
    }));
    scope.querySelectorAll('[data-act="copy"]').forEach((el) => el.addEventListener('click', async () => {
      if (!this.roomCode) return;
      const url = `${window.location.origin}${window.location.pathname}?room=${this.roomCode}`;
      try { await navigator.clipboard.writeText(url); } catch {}
      this.copiedFeedback = true;
      this.render();
      setTimeout(() => { this.copiedFeedback = false; if (this.root.style.display !== 'none') this.render(); }, 1500);
    }));
    scope.querySelectorAll('[data-act="crates"]').forEach((el) => el.addEventListener('click', () => { onCloseDrawer?.(); this.actions.onOpenCrates(); }));
    scope.querySelectorAll('[data-skin-id]').forEach((el) => el.addEventListener('click', () => {
      if (el.dataset.skinId) { this.actions.onSelectSkin(el.dataset.skinId); onCloseDrawer?.(); }
    }));
    scope.querySelectorAll('[data-equip-weapon]').forEach((el) => el.addEventListener('click', () => {
      if (el.dataset.equipWeapon) { this.actions.onSelectWeapon(el.dataset.equipWeapon); onCloseDrawer?.(); }
    }));
    scope.querySelectorAll('[data-unlock-weapon]').forEach((el) => el.addEventListener('click', () => {
      if (el.dataset.unlockWeapon) { this.actions.onUnlockWeapon(el.dataset.unlockWeapon); onCloseDrawer?.(); }
    }));
    scope.querySelectorAll('[data-trial-weapon]').forEach((el) => el.addEventListener('click', async () => {
      if (el.dataset.trialWeapon) { onCloseDrawer?.(); await this.actions.onTrialWeaponAd(el.dataset.trialWeapon); }
    }));
  }

  render() {
    const lang = this.save.language;
    const qualityKey = this.save.quality === 'high' ? 'qualityHigh' : this.save.quality === 'lite' ? 'qualityLite' : 'qualityAuto';

    if (this.showcase) {
      this.showcase.dispose();
      this.showcase = null;
    }

    this.root.innerHTML = `
      <div class="lobby-topbar">
        <div>
          <h1 class="brand-title">${t(lang, 'title')}</h1>
          <div class="brand-sub">${t(lang, 'subtitle')}</div>
        </div>
        <div class="topbar-pills">
          <div class="coin-pill">${this.save.coins} ◈</div>
          <button class="cyber-btn" id="btn-quality">${t(lang, 'qualityLabel')}: ${t(lang, qualityKey)}</button>
          <button class="cyber-btn ${this.save.bgmMuted ? 'audio-off' : ''}" id="btn-bgm">${this.save.bgmMuted ? t(lang, 'bgmOff') : t(lang, 'bgmOn')}</button>
          <button class="cyber-btn ${this.save.sfxMuted ? 'audio-off' : ''}" id="btn-sfx">${this.save.sfxMuted ? t(lang, 'sfxOff') : t(lang, 'sfxOn')}</button>
          <button class="cyber-btn" id="btn-lang">${lang === 'en' ? 'EN ➔ 繁中' : '繁中 ➔ EN'}</button>
        </div>
      </div>

      <div class="lobby-grid">
        <!-- LEFT COLUMN (Desktop Only — 4399 Pure Controls Guide + Friend Room) -->
        <div class="cyber-card lobby-side-col">
          ${this.buildGuideMarkup(lang, true)}
          <div style="border-top:1px solid rgba(148,163,184,0.2);padding-top:8px;display:flex;flex-direction:column;gap:6px;">
            <div class="card-title">${t(lang, 'friendsMode')}</div>
            ${this.buildFriendsMarkup(lang)}
          </div>
        </div>

        <!-- CENTER C-POSITION HERO STAGE (Immediate Focal Point!) -->
        <div class="cyber-card center-hero-card">
          <div class="showcase-wrap">
            <canvas id="lobby-showcase-canvas"></canvas>
          </div>
          <div class="center-controls-col" style="display:flex;flex-direction:column;gap:7px;">
            <input class="cyber-input" id="input-nickname" maxlength="16" value="${escapeAttr(this.save.nickname)}" placeholder="${t(lang, 'nicknamePlaceholder')}" />

            <!-- Mode Selector Pills -->
            <div class="pill-row">
              ${['domination', 'tdm', 'ffa']
                .map(
                  (m) => `<button class="pill-btn ${this.save.selectedMode === m ? 'active' : ''}" data-mode="${m}">${t(lang, `mode_${m}`)}</button>`,
                )
                .join('')}
            </div>

            <!-- 3 Maps Selector Pills -->
            <div class="pill-row">
              ${MAP_LIST.map(
                (mp) => `<button class="pill-btn ${this.save.selectedMap === mp.id ? 'active' : ''}" data-map="${mp.id}">${lang === 'zh' ? mp.nameZh : mp.nameEn}</button>`,
              ).join('')}
            </div>

            <!-- AI Difficulty Pills -->
            <div class="pill-row">
              ${['casual', 'normal', 'pro']
                .map(
                  (d) => `<button class="pill-btn ${this.save.difficulty === d ? 'active' : ''}" data-diff="${d}">${t(lang, `diff_${d}`)}</button>`,
                )
                .join('')}
            </div>

            <!-- BIG EYE-CATCHING CENTER HERO PLAY BUTTON -->
            <button class="cyber-btn hero-play" id="btn-solo-play">${t(lang, 'playNow')}</button>
          </div>
        </div>

        <!-- RIGHT COLUMN (Desktop Only — Loadout, Skins & Crates) -->
        <div class="cyber-card lobby-side-col">
          <div class="card-title">${t(lang, 'weaponsTitle')}</div>
          ${this.buildLoadoutMarkup(lang)}
        </div>
      </div>

      <!-- Compact / Mobile Landscape Bottom 3-Tab Bar -->
      <div class="mobile-tabbar">
        <button class="cyber-btn accent-gold" id="tab-loadout">${t(lang, 'tabLoadout')}</button>
        <button class="cyber-btn" id="tab-guide">${t(lang, 'tabGuide')}</button>
        <button class="cyber-btn accent-pink" id="tab-friends">${t(lang, 'tabFriends')}</button>
      </div>

      <div class="desktop-hint" style="text-align:center;font-size:11px;color:#94a3b8;">
        ${t(lang, 'controlsHint')}
      </div>
    `;

    const canvas = this.root.querySelector('#lobby-showcase-canvas');
    if (canvas) {
      this.showcase = new ShowcaseRenderer(canvas);
      this.showcase.setItem(this.save.equippedWeapon, this.save.equippedSkin);
    }

    this.root.querySelector('#btn-quality')?.addEventListener('click', this.actions.onCycleQuality);
    this.root.querySelector('#btn-bgm')?.addEventListener('click', this.actions.onToggleBgm);
    this.root.querySelector('#btn-sfx')?.addEventListener('click', this.actions.onToggleSfx);
    this.root.querySelector('#btn-lang')?.addEventListener('click', this.actions.onToggleLanguage);
    this.root.querySelector('#btn-solo-play')?.addEventListener('click', this.actions.onSoloPlay);

    const nickInput = this.root.querySelector('#input-nickname');
    nickInput?.addEventListener('input', () => this.actions.onChangeNickname(nickInput.value));

    this.root.querySelectorAll('[data-mode]').forEach((el) => el.addEventListener('click', () => this.actions.onSelectMode(el.dataset.mode)));
    this.root.querySelectorAll('[data-map]').forEach((el) => el.addEventListener('click', () => this.actions.onSelectMap(el.dataset.map)));
    this.root.querySelectorAll('[data-diff]').forEach((el) => el.addEventListener('click', () => this.actions.onSelectDifficulty(el.dataset.diff)));

    this.root.querySelector('#tab-loadout')?.addEventListener('click', () => this.openMobileDrawer('loadout'));
    this.root.querySelector('#tab-guide')?.addEventListener('click', () => this.openMobileDrawer('guide'));
    this.root.querySelector('#tab-friends')?.addEventListener('click', () => this.openMobileDrawer('friends'));

    this.bindSubActions(this.root);
  }
}

function escapeHtml(str) {
  return String(str).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function escapeAttr(str) {
  return escapeHtml(str).replaceAll('"', '&quot;');
}

import { AudioManager } from './audio/AudioManager.js';
import { t } from './i18n/translations.js';
import { InputManager } from './input/InputManager.js';
import { NetworkClient } from './net/NetworkClient.js';
import { SceneRenderer } from './render/SceneRenderer.js';
import { PortalAdapter } from './sdk/PortalAdapter.js';
import {
  extractInviteKeyFromUrl,
  isInviteGateRequired,
  showControlsModal,
  showInviteLockScreen,
  showVincentWelcomeModal,
  verifyInviteKey,
} from './security/InviteGate.js';
import { GameSimulation, MATCH_DURATION_SEC } from './shared/Simulation.js';
import { WEAPONS } from './shared/Weapons.js';
import { SafeStorage } from './storage/SafeStorage.js';
import { openCrateModal } from './ui/CrateModal.js';
import { HUD, showMatchSummaryModal } from './ui/HUD.js';
import { LobbyModal, nextQualityMode } from './ui/LobbyModal.js';

const appEl = document.getElementById('app');
const canvasHost = document.createElement('div');
canvasHost.id = 'game-canvas-host';
appEl.appendChild(canvasHost);

const storage = new SafeStorage();
let save = storage.loadSave();

const audio = new AudioManager();
audio.setBgmMuted(save.bgmMuted);
audio.setSfxMuted(save.sfxMuted);

const renderer = new SceneRenderer(canvasHost, save.quality);
renderer.setMap(save.selectedMap);

let mode = 'lobby';
let sim = null;
let selfId = 'local_player';
let trialWeapon = null;
let activeRoomCode = null;
let activeFriends = [];
let latestNetSnapshot = null;
let verifiedInviteKey = extractInviteKeyFromUrl();
let adActive = false;
let helpPaused = false;
let portraitLocked = false;
let tabHidden = typeof document !== 'undefined' ? document.hidden : false;

const rotateOverlay = document.createElement('div');
rotateOverlay.className = 'rotate-lock-overlay';
rotateOverlay.innerHTML = `
  <div class="rotate-icon">📱</div>
  <h2 id="rot-title" style="margin:0;color:#00f0ff;"></h2>
  <p id="rot-sub" style="margin:0;font-size:13px;color:#cbd5e1;max-width:340px;line-height:1.5;"></p>
`;
appEl.appendChild(rotateOverlay);

function isTouchTabletOrMobile() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const ua = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  const ipadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return coarse || ua || ipadOS;
}

function updateOrientationLock() {
  const mustLock = isTouchTabletOrMobile() && window.innerHeight > window.innerWidth;
  portraitLocked = mustLock;
  rotateOverlay.style.display = mustLock ? 'flex' : 'none';
  rotateOverlay.querySelector('#rot-title').textContent = t(save.language, 'rotateTitle');
  rotateOverlay.querySelector('#rot-sub').textContent = t(save.language, 'rotateSub');
  syncPauseAndMuteState();
}

function showMockAdOverlay(kind) {
  return new Promise((resolve) => {
    const existing = appEl.querySelector('#mock-ad-overlay');
    if (existing) existing.remove();
    const isZh = save.language === 'zh';
    const SKIP_AFTER_SEC = 5;
    let remaining = SKIP_AFTER_SEC;
    let finished = false;
    let timerId = null;

    const overlay = document.createElement('div');
    overlay.id = 'mock-ad-overlay';
    overlay.className = 'modal-overlay interactive';
    overlay.style.zIndex = '65';
    overlay.dataset.uiInteractive = 'true';
    overlay.innerHTML = `
      <div class="modal-box" style="max-width:720px;width:92vw;padding:12px;gap:10px;" data-ui-interactive="true">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <span style="font-size:12px;font-weight:800;color:#ffd700;letter-spacing:0.6px;">
            🎬 ${isZh ? '官方宣傳廣告 • FRAG RUSH 爽殺狂潮' : 'FEATURED TRAILER • FRAG RUSH'} (${kind.toUpperCase()})
          </span>
          <button class="cyber-btn" id="ad-skip-btn" disabled style="min-width:130px;padding:6px 12px;font-size:12px;">
            ${isZh ? `${remaining} 秒後可跳過` : `Skip in ${remaining}s`}
          </button>
        </div>
        <div style="position:relative;width:100%;aspect-ratio:16/9;background:#020617;border-radius:10px;overflow:hidden;border:1px solid rgba(0,240,255,0.45);display:flex;align-items:center;justify-content:center;">
          <video id="ad-trailer-video" src="./assets/video/trailer_ad_16x9.mp4" playsinline webkit-playsinline preload="auto" style="width:100%;height:100%;object-fit:cover;display:block;"></video>
          <div id="ad-video-fallback" style="display:none;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:24px;text-align:center;background:radial-gradient(circle,#0f1f42,#020617);position:absolute;inset:0;">
            <div style="font-size:28px;font-weight:900;color:#00f0ff;letter-spacing:1.5px;">FRAG RUSH 爽殺狂潮</div>
            <div style="font-size:13px;color:#fbbf24;font-weight:700;">${isZh ? '3D 三隊 5 據點大混戰 • 熱血宣傳時段' : '3D 3-Team 5-Flag Arena Action'}</div>
          </div>
          <button class="cyber-btn" id="ad-sound-btn" style="position:absolute;left:10px;bottom:10px;padding:4px 9px;font-size:11px;background:rgba(2,6,23,0.78);">🔊</button>
        </div>
      </div>
    `;
    appEl.appendChild(overlay);

    const videoEl = overlay.querySelector('#ad-trailer-video');
    const fallbackEl = overlay.querySelector('#ad-video-fallback');
    const skipBtn = overlay.querySelector('#ad-skip-btn');
    const soundBtn = overlay.querySelector('#ad-sound-btn');

    const cleanupAndResolve = () => {
      if (finished) return;
      finished = true;
      if (timerId) window.clearInterval(timerId);
      try {
        videoEl.pause();
        videoEl.removeAttribute('src');
        videoEl.load();
      } catch {}
      overlay.remove();
      resolve(true);
    };

    const syncSoundIcon = () => {
      soundBtn.textContent = videoEl.muted ? '🔇' : '🔊';
    };

    soundBtn.addEventListener('click', () => {
      videoEl.muted = !videoEl.muted;
      syncSoundIcon();
    });

    skipBtn.addEventListener('click', () => {
      if (remaining <= 0) cleanupAndResolve();
    });

    videoEl.addEventListener('ended', cleanupAndResolve);
    videoEl.addEventListener('error', () => {
      videoEl.style.display = 'none';
      soundBtn.style.display = 'none';
      fallbackEl.style.display = 'flex';
    });

    
    videoEl.muted = Boolean(save.bgmMuted && save.sfxMuted);
    syncSoundIcon();
    const playPromise = videoEl.play?.();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        videoEl.muted = true;
        syncSoundIcon();
        videoEl.play?.().catch(() => {});
      });
    }

    timerId = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        window.clearInterval(timerId);
        timerId = null;
        skipBtn.disabled = false;
        skipBtn.classList.add('primary');
        skipBtn.textContent = isZh ? '跳過廣告 ⏭️' : 'SKIP AD ⏭️';
      } else {
        skipBtn.textContent = isZh ? `${remaining} 秒後可跳過` : `Skip in ${remaining}s`;
      }
    }, 1000);
  });
}

function syncPauseAndMuteState() {
  const shouldPause = adActive || tabHidden || portraitLocked || helpPaused;
  audio.setExternalPause(adActive || tabHidden || portraitLocked);
  if (mode === 'solo' && sim) {
    sim.paused = shouldPause;
  }
  if (mode !== 'lobby') {
    hud.setPausedOverlay(tabHidden && !adActive && !portraitLocked, save.language);
  }
}

const portal = new PortalAdapter(
  undefined,
  {
    onAdStarted: () => {
      adActive = true;
      input.clearAll();
      syncPauseAndMuteState();
    },
    onAdFinished: () => {
      adActive = false;
      syncPauseAndMuteState();
    },
  },
  showMockAdOverlay,
);
void portal.init();

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    tabHidden = document.hidden;
    if (tabHidden) input.clearAll();
    syncPauseAndMuteState();
  });
}

const input = new InputManager((emojiId) => {
  if (mode === 'solo' && sim) sim.emitEmoji(selfId, emojiId);
  else if (mode === 'online') net.sendEmoji(emojiId);
});
input.mountTouchControls(appEl);

function openInMatchHelp() {
  helpPaused = true;
  syncPauseAndMuteState();
  showControlsModal(appEl, save.language, () => {
    helpPaused = false;
    syncPauseAndMuteState();
  });
}

function toggleBgm() {
  audio.unlock();
  save.bgmMuted = !save.bgmMuted;
  audio.setBgmMuted(save.bgmMuted);
  storage.save(save);
  hud.syncAudioButtons(save.bgmMuted, save.sfxMuted, save.language);
  lobby.updateState({ save, roomCode: activeRoomCode, friends: activeFriends, trialWeapon });
}

function toggleSfx() {
  audio.unlock();
  save.sfxMuted = !save.sfxMuted;
  audio.setSfxMuted(save.sfxMuted);
  if (!save.sfxMuted) audio.playSfx('ui_click', 0, 0);
  storage.save(save);
  hud.syncAudioButtons(save.bgmMuted, save.sfxMuted, save.language);
  lobby.updateState({ save, roomCode: activeRoomCode, friends: activeFriends, trialWeapon });
}

const hud = new HUD(
  appEl,
  (emojiId) => {
    audio.unlock();
    if (mode === 'solo' && sim) sim.emitEmoji(selfId, emojiId);
    else if (mode === 'online') net.sendEmoji(emojiId);
  },
  () => void exitToLobby(),
  openInMatchHelp,
  toggleBgm,
  toggleSfx,
);
hud.syncAudioButtons(save.bgmMuted, save.sfxMuted, save.language);

const net = new NetworkClient({
  onRoomJoined: (roomCode, playerId, _hostId, friends, mapId) => {
    activeRoomCode = roomCode;
    selfId = playerId;
    activeFriends = friends;
    if (mapId) renderer.setMap(mapId);
    portal.updateRoom({ roomId: roomCode, isJoinable: true });
    enterOnlineMatch();
  },
  onRoomUpdate: (roomCode, _hostId, friends) => {
    activeRoomCode = roomCode;
    activeFriends = friends;
    hud.setVisible(mode === 'online', activeRoomCode, save.language);
    lobby.updateState({ save, roomCode, friends });
  },
  onSnapshot: (snap) => {
    latestNetSnapshot = snap;
    renderer.handleEvents(snap.events, selfId);
    playEventAudio(snap.events);
    hud.handleEvents(snap.events, selfId, save.language);
  },
  onEmoji: (senderId, _senderName, emojiId) => {
    const actor = latestNetSnapshot?.combatants.find((c) => c.id === senderId);
    if (actor) renderer.spawnEmojiBubble(actor.x, actor.z, emojiId);
  },
  onMatchEnd: (summary) => handleMatchFinished(summary),
  onError: (_code, msg) => lobby.updateState({ save, roomCode: activeRoomCode, friends: activeFriends, roomStatusText: msg }),
  onDisconnect: () => {
    if (mode === 'online') void exitToLobby();
    lobby.updateState({ save, roomCode: null, friends: [], roomStatusText: t(save.language, 'roomOfflineNote') });
  },
});

const lobby = new LobbyModal(appEl, save, {
  onSoloPlay: () => {
    audio.unlock();
    audio.playSfx('ui_click', 0, 0);
    try { window.screen?.orientation?.lock?.('landscape')?.catch?.(() => {}); } catch {}
    startSoloMatch();
  },
  onCreateRoom: async () => {
    audio.unlock();
    audio.playSfx('ui_click', 0, 0);
    lobby.updateState({ save, roomCode: null, friends: [], roomStatusText: t(save.language, 'roomConnecting') });
    try {
      await net.connect(NetworkClient.resolveDefaultUrl(verifiedInviteKey));
      net.createRoom(save.nickname, save.equippedWeapon, save.equippedSkin, save.selectedMap, save.selectedMode, save.difficulty);
    } catch {
      lobby.updateState({ save, roomCode: null, friends: [], roomStatusText: t(save.language, 'roomOfflineNote') });
    }
  },
  onJoinRoom: async (code) => {
    audio.unlock();
    audio.playSfx('ui_click', 0, 0);
    lobby.updateState({ save, roomCode: null, friends: [], roomStatusText: t(save.language, 'roomConnecting') });
    try {
      await net.connect(NetworkClient.resolveDefaultUrl(verifiedInviteKey));
      net.joinRoom(code, save.nickname, save.equippedWeapon, save.equippedSkin);
    } catch {
      lobby.updateState({ save, roomCode: null, friends: [], roomStatusText: t(save.language, 'roomOfflineNote') });
    }
  },
  onLeaveRoom: () => {
    net.leaveRoom();
    activeRoomCode = null;
    activeFriends = [];
    lobby.updateState({ save, roomCode: null, friends: [], roomStatusText: '' });
  },
  onSelectMode: (m) => {
    audio.unlock(); audio.playSfx('ui_click', 0, 0);
    save.selectedMode = m; storage.save(save);
    lobby.updateState({ save, roomCode: activeRoomCode, friends: activeFriends, trialWeapon });
  },
  onSelectMap: (mp) => {
    audio.unlock(); audio.playSfx('ui_click', 0, 0);
    save.selectedMap = mp; storage.save(save);
    renderer.setMap(mp);
    lobbyBackdropSim = new GameSimulation({ matchId: 0, mapId: mp, gameMode: 'domination', durationSec: 99999 });
    lobby.updateState({ save, roomCode: activeRoomCode, friends: activeFriends, trialWeapon });
  },
  onSelectDifficulty: (d) => {
    audio.unlock(); audio.playSfx('ui_click', 0, 0);
    save.difficulty = d; storage.save(save);
    lobby.updateState({ save, roomCode: activeRoomCode, friends: activeFriends, trialWeapon });
  },
  onSelectWeapon: (id) => {
    audio.unlock(); audio.playSfx('ui_click', 0, 0);
    save.equippedWeapon = id; storage.save(save);
    lobby.updateState({ save, roomCode: activeRoomCode, friends: activeFriends, trialWeapon });
  },
  onUnlockWeapon: (id) => {
    audio.unlock();
    const cost = WEAPONS[id].unlockCost;
    if (save.coins >= cost && !save.unlockedWeapons.includes(id)) {
      save.coins -= cost;
      save.unlockedWeapons.push(id);
      save.equippedWeapon = id;
      storage.save(save);
      audio.playSfx('crate_win', 0, 0);
      lobby.updateState({ save, roomCode: activeRoomCode, friends: activeFriends, trialWeapon });
    }
  },
  onTrialWeaponAd: async (id) => {
    audio.unlock();
    const ok = await portal.showRewardedAd('trial_weapon');
    if (ok) {
      trialWeapon = id;
      save.equippedWeapon = id;
      lobby.updateState({ save, roomCode: activeRoomCode, friends: activeFriends, trialWeapon });
    }
  },
  onSelectSkin: (skinId) => {
    audio.unlock(); audio.playSfx('ui_click', 0, 0);
    save.equippedSkin = skinId; storage.save(save);
    lobby.updateState({ save, roomCode: activeRoomCode, friends: activeFriends, trialWeapon });
  },
  onOpenCrates: () => {
    audio.unlock(); audio.playSfx('ui_click', 0, 0);
    openCrateModal(appEl, {
      lang: save.language,
      coins: save.coins,
      unlockedSkins: save.unlockedSkins,
      onSpendCoins: (amt) => {
        if (save.coins < amt) return false;
        save.coins -= amt; storage.save(save);
        return true;
      },
      onFreeAdCrate: () => portal.showRewardedAd('free_crate'),
      onGrantSkin: (skin, refund) => {
        if (refund > 0) save.coins += refund;
        else if (!save.unlockedSkins.includes(skin.id)) save.unlockedSkins.push(skin.id);
        save.equippedSkin = skin.id;
        storage.save(save);
      },
      onTickSound: () => audio.playSfx('crate_tick', 0, 0),
      onWinSound: () => audio.playSfx('crate_win', 0, 0),
      onClose: () => lobby.updateState({ save, roomCode: activeRoomCode, friends: activeFriends, trialWeapon }),
    });
  },
  onChangeNickname: (name) => {
    save.nickname = name;
    storage.save(save);
  },
  onToggleLanguage: () => {
    audio.unlock();
    save.language = save.language === 'en' ? 'zh' : 'en';
    storage.save(save);
    updateOrientationLock();
    hud.syncAudioButtons(save.bgmMuted, save.sfxMuted, save.language);
    lobby.updateState({ save, roomCode: activeRoomCode, friends: activeFriends, trialWeapon });
  },
  onCycleQuality: () => {
    audio.unlock();
    save.quality = nextQualityMode(save.quality);
    renderer.quality.setMode(save.quality);
    storage.save(save);
    lobby.updateState({ save, roomCode: activeRoomCode, friends: activeFriends, trialWeapon });
  },
  onToggleBgm: toggleBgm,
  onToggleSfx: toggleSfx,
});

function startSoloMatch() {
  mode = 'solo';
  selfId = 'local_player';
  activeRoomCode = null;
  latestNetSnapshot = null;
  renderer.setMap(save.selectedMap);

  sim = new GameSimulation({
    matchId: save.matchesPlayed + 1,
    mapId: save.selectedMap,
    gameMode: save.selectedMode,
    difficulty: save.difficulty,
    durationSec: MATCH_DURATION_SEC,
  });
  sim.addHumanPlayer(selfId, save.nickname, save.equippedWeapon, save.equippedSkin, false, 'cyan');

  lobby.setVisible(false);
  hud.setVisible(true, null, save.language, true);
  hud.syncAudioButtons(save.bgmMuted, save.sfxMuted, save.language);
  input.activeInMatch = true;
  input.setTouchControlsVisible(true);
  portal.gameplayStart();
  audio.playBattleBgm();
  audio.setBgmPlaybackRate(1.0);
  syncPauseAndMuteState();
}

function enterOnlineMatch() {
  mode = 'online';
  sim = null;
  latestNetSnapshot = null;
  lobby.setVisible(false);
  hud.setVisible(true, activeRoomCode, save.language, true);
  hud.syncAudioButtons(save.bgmMuted, save.sfxMuted, save.language);
  input.activeInMatch = true;
  input.setTouchControlsVisible(true);
  portal.gameplayStart();
  audio.playBattleBgm();
}

async function exitToLobby() {
  portal.gameplayStop();
  input.activeInMatch = false;
  input.clearAll();
  input.setTouchControlsVisible(false);
  if (mode === 'online') {
    net.leaveRoom();
    activeRoomCode = null;
    activeFriends = [];
  }
  sim = null;
  mode = 'lobby';
  hud.setVisible(false, null, save.language);
  hud.setPausedOverlay(false, save.language);
  lobby.setVisible(true);
  lobby.updateState({ save, roomCode: null, friends: [], trialWeapon });
  audio.playLobbyBgm();
}

function handleMatchFinished(summary) {
  portal.gameplayStop();
  input.activeInMatch = false;
  input.clearAll();
  input.setTouchControlsVisible(false);

  
  audio.advanceBattleTrack();

  save.matchesPlayed += 1;
  save.coins += summary.coinsEarned;
  if (summary.selfKills > save.bestKills) save.bestKills = summary.selfKills;
  if (trialWeapon && !save.unlockedWeapons.includes(trialWeapon)) {
    save.equippedWeapon = save.unlockedWeapons[0] ?? 'vanguard';
    trialWeapon = null;
  }
  storage.save(save);

  showMatchSummaryModal(
    appEl,
    summary,
    save.language,
    async () => {
      const ok = await portal.showRewardedAd('double_coins');
      if (ok) { save.coins += summary.coinsEarned; storage.save(save); }
      return ok;
    },
    async () => {
      await portal.showMidgameAd(save.matchesPlayed);
      if (mode === 'solo') startSoloMatch();
      else enterOnlineMatch();
    },
    async () => {
      await portal.showMidgameAd(save.matchesPlayed);
      await exitToLobby();
    },
  );
}

function playEventAudio(events) {
  for (const ev of events) {
    const isSelf = ev.actorId === selfId;
    if (ev.type === 'shoot' && ev.weaponId && isSelf) {
      audio.playSfx(ev.weaponId, 0, 0.06);
    } else if (ev.type === 'hit' && isSelf) {
      audio.playSfx(ev.crit ? 'headshot' : 'hitmarker', 0, 0.04);
    } else if (ev.type === 'dash' && isSelf) {
      audio.playSfx('dash', 0, 0.05);
    } else if (ev.type === 'shield_block' && isSelf) {
      audio.playSfx('hitmarker', 0, 0.02);
    } else if (ev.type === 'pickup_ready' || (ev.type === 'pickup' && isSelf) || ev.type === 'zone_captured') {
      audio.playSfx('streak', 0, 0.04);
    } else if (ev.type === 'streak' && isSelf) {
      audio.playSfx('streak', 0, 0.02);
      portal.happyTime();
    } else if (ev.type === 'kill' && isSelf) {
      audio.playSfx('headshot', 0, 0.03);
    }
  }
}

function bootEntryFlow() {
  updateOrientationLock();
  const afterUnlocked = () => {
    
    showVincentWelcomeModal(appEl, save.language, () => {
      audio.unlock();
      audio.playLobbyBgm();
      const inviteRoom = portal.getInviteRoomCode();
      if (inviteRoom) {
        void net
          .connect(NetworkClient.resolveDefaultUrl(verifiedInviteKey))
          .then(() => net.joinRoom(inviteRoom, save.nickname, save.equippedWeapon, save.equippedSkin))
          .catch(() => lobby.updateState({ save, roomCode: null, friends: [], roomStatusText: t(save.language, 'roomOfflineNote') }));
      }
    });
  };

  if (isInviteGateRequired() && !verifyInviteKey(verifiedInviteKey)) {
    showInviteLockScreen(appEl, save.language, (key) => {
      verifiedInviteKey = key;
      afterUnlocked();
    });
  } else {
    afterUnlocked();
  }
}

bootEntryFlow();

window.addEventListener('resize', () => {
  renderer.resize(window.innerWidth, window.innerHeight);
  updateOrientationLock();
});

let lobbyBackdropSim = new GameSimulation({ matchId: 0, mapId: save.selectedMap, gameMode: 'domination', durationSec: 99999 });

let lastFrameTime = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
  lastFrameTime = now;

  if (mode === 'solo' && sim) {
    const self = sim.combatants.get(selfId);
    const screenPos = self
      ? renderer.projectToScreen(self.x, 0.9, self.z)
      : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    if (!sim.paused && input.activeInMatch) {
      const playerInput = input.sampleInput(screenPos.x, screenPos.y, self?.aimAngle ?? 0);
      if (Math.hypot(playerInput.moveX, playerInput.moveZ) > 0.1) hud.recordAction('move');
      if (playerInput.firing) hud.recordAction('shoot');
      if (playerInput.dash) hud.recordAction('dash');
      sim.setPlayerInput(selfId, playerInput);
    }
    sim.step(dt);

    const events = sim.consumeEvents();
    renderer.handleEvents(events, selfId);
    playEventAudio(events);
    hud.handleEvents(events, selfId, save.language);

    const renderState = {
      selfId,
      mapId: sim.mapId,
      gameMode: sim.gameMode,
      remainingSec: sim.remainingSec,
      combatants: Array.from(sim.combatants.values()),
      projectiles: sim.projectiles,
      orbitals: sim.orbitals,
      decoys: sim.decoys,
      pickups: sim.pickups,
      captureZones: sim.captureZones,
      teamScores: sim.teamScores,
      teamKills: sim.teamKills,
      killFeed: sim.killFeed,
    };
    hud.update(renderState, save.language, dt);
    audio.setBgmPlaybackRate(sim.remainingSec <= 30 || (self?.streak ?? 0) >= 3 ? 1.07 : 1.0);
    renderer.renderFrame(renderState, dt);

    if (sim.ended && input.activeInMatch) {
      handleMatchFinished(sim.buildSummary(selfId));
    }
  } else if (mode === 'online' && latestNetSnapshot) {
    const self = latestNetSnapshot.combatants.find((c) => c.id === selfId);
    const screenPos = self
      ? renderer.projectToScreen(self.x, 0.9, self.z)
      : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    if (!adActive && !tabHidden && !portraitLocked && input.activeInMatch) {
      const playerInput = input.sampleInput(screenPos.x, screenPos.y, self?.aimAngle ?? 0);
      net.sendInput(playerInput);
    }
    const renderState = { ...latestNetSnapshot, selfId };
    hud.update(renderState, save.language, dt);
    renderer.renderFrame(renderState, dt);
  } else {
    lobbyBackdropSim.step(dt);
    lobbyBackdropSim.consumeEvents();
    renderer.renderFrame(
      {
        selfId: '',
        mapId: lobbyBackdropSim.mapId,
        gameMode: lobbyBackdropSim.gameMode,
        combatants: Array.from(lobbyBackdropSim.combatants.values()),
        projectiles: lobbyBackdropSim.projectiles,
        orbitals: lobbyBackdropSim.orbitals,
        decoys: lobbyBackdropSim.decoys,
        pickups: lobbyBackdropSim.pickups,
        captureZones: lobbyBackdropSim.captureZones,
      },
      dt,
    );
  }
}

requestAnimationFrame(loop);

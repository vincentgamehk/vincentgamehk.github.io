
const INVITE_SALT = 'nbio_v56_salt_';

export const DEFAULT_INVITE_HASH = 'db59ae6394c889fcb3c47b19d8ecf5fbca09c35798819fbfe95c99e975c8f970';
export const SHORT_INVITE_HASH = 'e9ba6fd2033004d6273a98edb1a56b13b40c3a3600e024c5e8002bbe4c37bbb4';

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256Hex(message) {
  const bytes = new TextEncoder().encode(String(message));
  const bitLen = bytes.length * 8;
  const padLen = ((56 - ((bytes.length + 1) % 64)) + 64) % 64;
  const total = bytes.length + 1 + padLen + 8;
  const buf = new Uint8Array(total);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(total - 8, Math.floor(bitLen / 0x100000000), false);
  dv.setUint32(total - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const w = new Uint32Array(64);
  const rotr = (v, n) => (v >>> n) | (v << (32 - n));

  for (let off = 0; off < total; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map((v) => v.toString(16).padStart(8, '0')).join('');
}

export function verifyInviteKey(rawKey, expectedHash = null) {
  if (!rawKey || typeof rawKey !== 'string') return false;
  const normalized = rawKey.trim();
  if (!normalized) return false;
  const hashRaw = sha256Hex(`${INVITE_SALT}:${normalized}`);
  if (expectedHash) return hashRaw === expectedHash;
  if (hashRaw === DEFAULT_INVITE_HASH || hashRaw === SHORT_INVITE_HASH) return true;
  const hashLower = sha256Hex(`${INVITE_SALT}:${normalized.toLowerCase()}`);
  return hashLower === SHORT_INVITE_HASH;
}

export function extractInviteKeyFromUrl() {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('k') || params.get('key');
    if (fromUrl) {
      try {
        if (verifyInviteKey(fromUrl)) window.sessionStorage?.setItem('fragrush_vip_key', fromUrl.trim());
      } catch {}
      return fromUrl;
    }
    try {
      return window.sessionStorage?.getItem('fragrush_vip_key') ?? null;
    } catch {
      return null;
    }
  } catch {
    return null;
  }
}

export function isInviteGateRequired() {
  if (typeof window === 'undefined') return false;
  if (window.__REQUIRE_INVITE_KEY__ === true) return true;
  if (window.__REQUIRE_INVITE_KEY__ === false) return false;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('locked') === '1') return true;
  } catch {}
  const host = window.location.hostname || '';
  if (!host || host === 'localhost' || host === '127.0.0.1' || window.location.protocol === 'file:') {
    return false;
  }
  return true;
}

export function build4399ControlsHtml(lang, compact = false) {
  const isZh = lang === 'zh';
  return `
    <div class="guide-4399 ${compact ? 'compact' : ''}">
      <div class="guide-4399-hdr">
        <span class="guide-4399-bar"></span>
        <span>${isZh ? '操作指南' : 'CONTROLS GUIDE'}</span>
      </div>

      <div class="guide-4399-row">
        <span class="guide-4399-badge">💻 ${isZh ? '電腦' : 'PC'}</span>
        <div class="guide-4399-items">
          <span class="g4-pair">
            <span class="key4399">W</span><span class="key4399">A</span><span class="key4399">S</span><span class="key4399">D</span>
            <span class="key4399-lbl">${isZh ? '移動' : 'Move'}</span>
          </span>
          <span class="g4-pair">
            <span class="key4399 wide">🖱️ ${isZh ? '左鍵' : 'LMB'}</span>
            <span class="key4399-lbl">${isZh ? '瞄準射擊' : 'Aim & Fire'}</span>
          </span>
          <span class="g4-pair">
            <span class="key4399 wide">Space</span>
            <span class="key4399-lbl">${isZh ? '滑鏟衝刺' : 'Slide-Dash'}</span>
          </span>
          <span class="g4-pair">
            <span class="key4399">R</span>
            <span class="key4399-lbl">${isZh ? '換彈' : 'Reload'}</span>
          </span>
          <span class="g4-pair">
            <span class="key4399 wide">1-5</span>
            <span class="key4399-lbl">${isZh ? '表情' : 'Emoji'}</span>
          </span>
        </div>
      </div>

      <div class="guide-4399-row">
        <span class="guide-4399-badge">📱 ${isZh ? '手機/iPad' : 'Touch'}</span>
        <div class="guide-4399-items">
          <span class="g4-pair">
            <span class="key4399 wide">🕹️ ${isZh ? '左搖桿' : 'Left Stick'}</span>
            <span class="key4399-lbl">${isZh ? '移動' : 'Move'}</span>
          </span>
          <span class="g4-pair">
            <span class="key4399 wide">🎯 ${isZh ? '右搖桿' : 'Right Stick'}</span>
            <span class="key4399-lbl">${isZh ? '瞄準射擊' : 'Aim & Fire'}</span>
          </span>
          <span class="g4-pair">
            <span class="key4399 wide">⚡ DASH</span>
            <span class="key4399-lbl">${isZh ? '滑鏟（橫屏）' : 'Dash (Landscape)'}</span>
          </span>
        </div>
      </div>
    </div>
  `;
}

export function showControlsModal(container, lang, onClose) {
  const existing = container.querySelector('#controls-help-modal');
  if (existing) existing.remove();

  const modal = document.createElement('div');
  modal.id = 'controls-help-modal';
  modal.className = 'modal-overlay interactive';
  modal.style.zIndex = '75';
  modal.dataset.uiInteractive = 'true';

  const isZh = lang === 'zh';
  modal.innerHTML = `
    <div class="modal-box" style="max-width:520px;" data-ui-interactive="true">
      ${build4399ControlsHtml(lang, false)}
      <button class="cyber-btn primary" id="btn-close-controls" style="width:100%;">
        ${isZh ? '繼續戰鬥' : 'RESUME BATTLE'}
      </button>
    </div>
  `;
  modal.querySelector('#btn-close-controls').addEventListener('click', () => {
    modal.remove();
    onClose?.();
  });
  container.appendChild(modal);
}

export function showInviteLockScreen(container, lang, onUnlocked) {
  const existing = container.querySelector('#invite-lock-modal');
  if (existing) existing.remove();

  const modal = document.createElement('div');
  modal.id = 'invite-lock-modal';
  modal.className = 'modal-overlay interactive';
  modal.style.zIndex = '80';
  modal.dataset.uiInteractive = 'true';

  const isZh = lang === 'zh';
  modal.innerHTML = `
    <div class="modal-box" style="max-width:420px;text-align:center;" data-ui-interactive="true">
      <div style="font-size:36px;">🔒</div>
      <h2 style="margin:0;color:#00f0ff;">${isZh ? '私人內部封測 — 需要邀請密匙' : 'PRIVATE PLAYTEST — INVITE KEY REQUIRED'}</h2>
      <p style="margin:0;font-size:13px;color:#cbd5e1;line-height:1.5;">
        ${
          isZh
            ? '《FRAG RUSH 爽殺狂潮》屬 Vincent 私人內部試玩版，請使用專屬邀請連結進入，或於下方輸入邀請密匙。'
            : 'FRAG RUSH is a private closed playtest by Vincent. Please open your invite link or enter the secret key below.'
        }
      </p>
      <input class="cyber-input" id="invite-key-input" type="password" placeholder="${isZh ? '輸入邀請密匙...' : 'Enter secret key...'}" />
      <div id="invite-key-err" style="font-size:12px;color:#ff2a85;min-height:16px;"></div>
      <button class="cyber-btn primary" id="invite-key-submit">${isZh ? '驗證並進入試玩' : 'UNLOCK PLAYTEST'}</button>
    </div>
  `;

  const inputEl = modal.querySelector('#invite-key-input');
  const errEl = modal.querySelector('#invite-key-err');
  const submit = () => {
    const val = inputEl.value.trim();
    if (verifyInviteKey(val)) {
      modal.remove();
      onUnlocked(val);
    } else {
      errEl.textContent = isZh ? '密匙不正確，請確認 Vincent 傳畀你嘅連結！' : 'Invalid invite key.';
    }
  };

  modal.querySelector('#invite-key-submit').addEventListener('click', submit);
  inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submit();
  });

  container.appendChild(modal);
}

export function showVincentWelcomeModal(container, lang, onAccept) {
  const existing = container.querySelector('#vincent-welcome-modal');
  if (existing) existing.remove();

  const modal = document.createElement('div');
  modal.id = 'vincent-welcome-modal';
  modal.className = 'modal-overlay interactive';
  modal.style.zIndex = '75';
  modal.dataset.uiInteractive = 'true';

  const isZh = lang === 'zh';
  modal.innerHTML = `
    <div class="modal-box welcome-box" data-ui-interactive="true">
      <div class="welcome-header">
        <div>
          <div class="welcome-kicker">FRAG RUSH 爽殺狂潮</div>
          <h2 class="welcome-title">
            ${isZh ? '🎉 恭喜你見證 Vincent 小弟嘅第一個遊戲作品！' : '🎉 Welcome to Vincent’s First Game!'}
          </h2>
        </div>
        <span class="welcome-vip-badge">VIP 封測</span>
      </div>

      <p class="welcome-intro">
        ${
          isZh
            ? '講明先唔客氣：整呢隻 Game 最主要目的就係靠大家衝人氣、投廣告、賺大錢 💸！今次特登發密匙連結請你嚟試玩，幫手試手感同捉 Bug，玩完記得畀意見！'
            : 'Full honesty: the main goal of this game is traffic, ads, and making money 💸! You were invited as a VIP playtester — jump in, have fun, and tell Vincent what you think!'
        }
      </p>

      <div class="welcome-rules">
        <div class="welcome-rules-title">⚠️ ${isZh ? '試玩守則' : 'PLAYTEST RULES'}</div>
        <ol class="welcome-rules-list">
          <li>${isZh ? '私人內部試玩版本，請勿隨便將邀請連結外洩。' : 'Private invite-only build — do not share your invite link publicly.'}</li>
          <li>${
            isZh
              ? '<b>嚴禁擅自更改遊戲代碼、開掛或攻擊伺服器</b>，否則必定會被 Vincent 小弟追究（溫馨提示：佢真係好小氣架 😤）！'
              : '<b>Do not tamper with code, cheat, or attack our servers</b> — Vincent WILL hold you accountable (he holds grudges 😤)!'
          }</li>
          <li>${isZh ? '遊戲玩法留畀你自己落場發掘，玩完歡迎直接向 Vincent 反映意見。' : 'Discover all arena mechanics yourself — send any bug reports straight to Vincent!'}</li>
        </ol>
      </div>

      ${build4399ControlsHtml(lang, false)}

      <button class="cyber-btn primary welcome-accept-btn" id="btn-accept-rules">
        ${isZh ? '本人已明白並承諾遵守以上規則' : 'I Understand & Agree to Follow All Rules'}
      </button>
    </div>
  `;

  modal.querySelector('#btn-accept-rules').addEventListener('click', () => {
    modal.remove();
    onAccept();
  });

  container.appendChild(modal);
}

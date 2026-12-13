import { t } from '../i18n/translations.js';
import { DUPLICATE_REFUND, RARITY_COLORS, rollCrateSkin, SKINS } from '../shared/Skins.js';

export const CRATE_COST = 150;

export function openCrateModal(container, opts) {
  const existing = container.querySelector('#crate-modal');
  if (existing) existing.remove();

  let currentCoins = opts.coins;
  let spinning = false;
  let resultBanner = '';

  const modal = document.createElement('div');
  modal.id = 'crate-modal';
  modal.className = 'modal-overlay interactive';
  modal.dataset.uiInteractive = 'true';

  const render = () => {
    modal.innerHTML = `
      <div class="modal-box" data-ui-interactive="true">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <h2 style="margin:0;color:#00f0ff;">${t(opts.lang, 'cratesTitle')}</h2>
          <div class="coin-pill" id="crate-coins">${currentCoins} ◈</div>
        </div>

        <div class="roulette-viewport">
          <div class="roulette-marker"></div>
          <div class="roulette-track" id="crate-track">
            ${SKINS.slice(0, 12)
              .map(
                (s) => `
              <div class="roulette-slot" style="border-color:${RARITY_COLORS[s.rarity]};">
                <div style="color:${RARITY_COLORS[s.rarity]};font-size:10px;">${t(opts.lang, `rarity_${s.rarity}`)}</div>
                <div>${opts.lang === 'zh' ? s.nameZh : s.nameEn}</div>
              </div>`,
              )
              .join('')}
          </div>
        </div>

        <div id="crate-result" style="min-height:28px;text-align:center;font-weight:900;color:#ffd700;">
          ${resultBanner}
        </div>

        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <button class="cyber-btn primary" id="btn-spin-coins" style="flex:1;" ${spinning || currentCoins < CRATE_COST ? 'disabled' : ''}>
            ${t(opts.lang, 'openCrate')}
          </button>
          <button class="cyber-btn accent-pink" id="btn-spin-ad" style="flex:1;" ${spinning ? 'disabled' : ''}>
            ${t(opts.lang, 'freeAdCrate')}
          </button>
        </div>

        <button class="cyber-btn" id="btn-crate-close" ${spinning ? 'disabled' : ''}>${t(opts.lang, 'backToLobby')}</button>
      </div>
    `;

    modal.querySelector('#btn-spin-coins')?.addEventListener('click', () => {
      if (spinning || currentCoins < CRATE_COST) return;
      if (!opts.onSpendCoins(CRATE_COST)) return;
      currentCoins -= CRATE_COST;
      runSpin();
    });

    modal.querySelector('#btn-spin-ad')?.addEventListener('click', async () => {
      if (spinning) return;
      const ok = await opts.onFreeAdCrate();
      if (ok) runSpin();
    });

    modal.querySelector('#btn-crate-close')?.addEventListener('click', () => {
      if (spinning) return;
      modal.remove();
      opts.onClose();
    });
  };

  const runSpin = () => {
    spinning = true;
    resultBanner = '';
    const winner = rollCrateSkin();
    const totalSlots = 36;
    const winIndex = 29;

    const strip = [];
    for (let i = 0; i < totalSlots; i++) {
      strip.push(i === winIndex ? winner : SKINS[Math.floor(Math.random() * SKINS.length)]);
    }

    const track = modal.querySelector('#crate-track');
    if (track) {
      track.innerHTML = strip
        .map(
          (s) => `
        <div class="roulette-slot" style="border-color:${RARITY_COLORS[s.rarity]};">
          <div style="color:${RARITY_COLORS[s.rarity]};font-size:10px;">${t(opts.lang, `rarity_${s.rarity}`)}</div>
          <div>${opts.lang === 'zh' ? s.nameZh : s.nameEn}</div>
        </div>`,
        )
        .join('');
    }

    const slotWidth = 116;
    const viewportHalf = (modal.querySelector('.roulette-viewport')?.clientWidth ?? 480) / 2;
    const targetOffset = -(winIndex * slotWidth + 54 - viewportHalf + (Math.random() - 0.5) * 28);

    const startTime = performance.now();
    const duration = 2600;
    let lastSlotTick = -1;

    const tickFrame = (now) => {
      const p = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - p, 3.2);
      const x = targetOffset * eased;
      if (track) track.style.transform = `translateX(${x}px)`;

      const currentSlot = Math.floor(Math.abs(x - viewportHalf) / slotWidth);
      if (currentSlot !== lastSlotTick) {
        lastSlotTick = currentSlot;
        opts.onTickSound();
      }

      if (p < 1) {
        requestAnimationFrame(tickFrame);
      } else {
        spinning = false;
        opts.onWinSound();
        const isDuplicate = opts.unlockedSkins.includes(winner.id);
        const refund = isDuplicate ? DUPLICATE_REFUND[winner.rarity] : 0;
        if (isDuplicate) currentCoins += refund;
        else opts.unlockedSkins.push(winner.id);

        const sName = opts.lang === 'zh' ? winner.nameZh : winner.nameEn;
        resultBanner = isDuplicate
          ? `${t(opts.lang, 'duplicateRefund')}: ${sName} (+${refund} ◈)`
          : `${t(opts.lang, 'unlockedSkin')}: ${sName}!`;

        opts.onGrantSkin(winner, refund);
        render();
      }
    };

    requestAnimationFrame(tickFrame);
  };

  render();
  container.appendChild(modal);
}

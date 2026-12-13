const BLOCKED_SCROLL_KEYS = new Set([
  'Space',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Tab',
  ' ',
]);

export function shouldPreventScrollKey(key, code, activeTagName = '') {
  const tag = String(activeTagName || '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return false;
  return BLOCKED_SCROLL_KEYS.has(code) || BLOCKED_SCROLL_KEYS.has(key);
}

export class InputManager {
  constructor(onEmoji) {
    this.keys = new Set();
    this.mouseDown = false;
    this.mouseX = 0;
    this.mouseY = 0;
    this.dashQueued = false;
    this.reloadQueued = false;
    this.emojiCallback = onEmoji;

    this.isTouchActive = false;
    this.moveJoy = { active: false, id: -1, originX: 0, originY: 0, dx: 0, dy: 0 };
    this.aimJoy = { active: false, id: -1, originX: 0, originY: 0, dx: 0, dy: 0 };
    this.touchDashQueued = false;
    this.touchReloadQueued = false;

    this.touchOverlayEl = null;
    this.leftKnobEl = null;
    this.rightKnobEl = null;
    this.activeInMatch = false;

    this.bindEvents();
  }

  bindEvents() {
    if (typeof window === 'undefined') return;

    window.addEventListener(
      'keydown',
      (e) => {
        if (this.activeInMatch && shouldPreventScrollKey(e.key, e.code, document.activeElement?.tagName)) {
          e.preventDefault();
        }
        const tag = (document.activeElement?.tagName ?? '').toUpperCase();
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;

        const code = e.code;
        this.keys.add(code);
        if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
          this.dashQueued = true;
        }
        if (code === 'KeyR') {
          this.reloadQueued = true;
        }
        if (this.activeInMatch && this.emojiCallback) {
          if (code === 'Digit1' || code === 'KeyZ') this.emojiCallback('thumbs');
          else if (code === 'Digit2' || code === 'KeyX') this.emojiCallback('fire');
          else if (code === 'Digit3' || code === 'KeyC') this.emojiCallback('skull');
          else if (code === 'Digit4' || code === 'KeyV') this.emojiCallback('laugh');
          else if (code === 'Digit5' || code === 'KeyB') this.emojiCallback('target');
        }
      },
      { passive: false },
    );

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.clearAll();
    });

    window.addEventListener('mousedown', (e) => {
      if (e.button === 0 && this.activeInMatch) {
        const target = e.target;
        if (target?.closest?.('[data-ui-interactive="true"]')) return;
        this.mouseDown = true;
      }
    });

    window.addEventListener('mouseup', () => {
      this.mouseDown = false;
    });

    window.addEventListener('mousemove', (e) => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
    });
  }

  clearAll() {
    this.keys.clear();
    this.mouseDown = false;
    this.dashQueued = false;
    this.reloadQueued = false;
    this.moveJoy.active = false;
    this.aimJoy.active = false;
  }

  mountTouchControls(container) {
    if (this.touchOverlayEl) return;
    const isCoarse =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window);
    this.isTouchActive = Boolean(isCoarse);

    const el = document.createElement('div');
    el.className = 'touch-controls';
    el.style.display = this.isTouchActive ? 'block' : 'none';
    el.innerHTML = `
      <div class="joy-zone joy-left" data-ui-interactive="true">
        <div class="joy-base"><div class="joy-knob" id="joy-left-knob"></div></div>
      </div>
      <div class="joy-zone joy-right" data-ui-interactive="true">
        <div class="joy-base"><div class="joy-knob" id="joy-right-knob"></div></div>
      </div>
      <button class="touch-btn touch-dash" id="touch-dash-btn" data-ui-interactive="true">DASH</button>
      <button class="touch-btn touch-reload" id="touch-reload-btn" data-ui-interactive="true">R</button>
    `;
    container.appendChild(el);
    this.touchOverlayEl = el;
    this.leftKnobEl = el.querySelector('#joy-left-knob');
    this.rightKnobEl = el.querySelector('#joy-right-knob');

    const leftZone = el.querySelector('.joy-left');
    const rightZone = el.querySelector('.joy-right');
    const dashBtn = el.querySelector('#touch-dash-btn');
    const reloadBtn = el.querySelector('#touch-reload-btn');

    dashBtn.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.touchDashQueued = true;
    });
    reloadBtn.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.touchReloadQueued = true;
    });

    const bindJoy = (zone, joy, knob) => {
      zone.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          const t = e.changedTouches[0];
          if (!t) return;
          const rect = zone.getBoundingClientRect();
          joy.active = true;
          joy.id = t.identifier;
          joy.originX = rect.left + rect.width / 2;
          joy.originY = rect.top + rect.height / 2;
          this.updateJoyDelta(joy, t.clientX, t.clientY, knob);
        },
        { passive: false },
      );

      zone.addEventListener(
        'touchmove',
        (e) => {
          e.preventDefault();
          for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            if (t.identifier === joy.id) {
              this.updateJoyDelta(joy, t.clientX, t.clientY, knob);
            }
          }
        },
        { passive: false },
      );

      const endFn = (e) => {
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === joy.id) {
            joy.active = false;
            joy.dx = 0;
            joy.dy = 0;
            if (knob) knob.style.transform = 'translate(-50%, -50%)';
          }
        }
      };
      zone.addEventListener('touchend', endFn);
      zone.addEventListener('touchcancel', endFn);
    };

    bindJoy(leftZone, this.moveJoy, this.leftKnobEl);
    bindJoy(rightZone, this.aimJoy, this.rightKnobEl);
  }

  updateJoyDelta(joy, cx, cy, knob) {
    const maxR = 44;
    let dx = cx - joy.originX;
    let dy = cy - joy.originY;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    joy.dx = dx / maxR;
    joy.dy = dy / maxR;
    if (knob) knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  }

  setTouchControlsVisible(visible) {
    if (this.touchOverlayEl) {
      this.touchOverlayEl.style.display = visible && this.isTouchActive ? 'block' : 'none';
    }
  }

  sampleInput(selfScreenX, selfScreenY, fallbackAngle) {
    let moveX = 0;
    let moveZ = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;

    if (this.moveJoy.active) {
      moveX = this.moveJoy.dx;
      moveZ = this.moveJoy.dy;
    }

    let aimAngle = fallbackAngle;
    let firing = this.mouseDown;

    if (this.aimJoy.active) {
      const mag = Math.hypot(this.aimJoy.dx, this.aimJoy.dy);
      if (mag > 0.15) {
        aimAngle = Math.atan2(this.aimJoy.dy, this.aimJoy.dx);
        firing = mag > 0.35;
      }
    } else if (!this.isTouchActive) {
      const dx = this.mouseX - selfScreenX;
      const dy = this.mouseY - selfScreenY;
      if (Math.hypot(dx, dy) > 4) {
        aimAngle = Math.atan2(dy, dx);
      }
    }

    const dash = this.dashQueued || this.touchDashQueued;
    const reload = this.reloadQueued || this.touchReloadQueued;
    this.dashQueued = false;
    this.touchDashQueued = false;
    this.reloadQueued = false;
    this.touchReloadQueued = false;

    return { moveX, moveZ, aimAngle, firing, dash, reload };
  }
}

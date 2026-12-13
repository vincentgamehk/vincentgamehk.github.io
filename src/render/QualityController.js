export function detectMobileDevice() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const coarsePointer = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const uaMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  return coarsePointer || uaMobile;
}

export function clampPixelRatio(rawDpr, isMobile) {
  const safeDpr = Number.isFinite(rawDpr) && rawDpr > 0 ? rawDpr : 1;
  return Math.min(safeDpr, isMobile ? 1.5 : 2.0);
}

export class AdaptiveQualityController {
  constructor(mode = 'auto', isMobile = detectMobileDevice()) {
    this.mode = mode;
    this.isMobile = isMobile;
    this.latchedDowngrade = false;
    this.lowFpsDuration = 0;
    this.frameCount = 0;
    this.accumTime = 0;
    this.currentFps = 60;
    this.bloomEnabled = this.computeBloomState();
  }

  setMode(mode) {
    this.mode = mode;
    if (mode !== 'auto') {
      this.latchedDowngrade = false;
      this.lowFpsDuration = 0;
    }
    this.bloomEnabled = this.computeBloomState();
  }

  recordFrame(dt) {
    if (dt <= 0) return this.bloomEnabled;
    this.frameCount += 1;
    this.accumTime += dt;

    if (this.accumTime >= 0.5) {
      this.currentFps = Math.round(this.frameCount / this.accumTime);
      if (this.mode === 'auto' && !this.isMobile && !this.latchedDowngrade) {
        if (this.currentFps < 45) {
          this.lowFpsDuration += this.accumTime;
          if (this.lowFpsDuration >= 2.0) {
            this.latchedDowngrade = true;
          }
        } else {
          this.lowFpsDuration = Math.max(0, this.lowFpsDuration - this.accumTime);
        }
      }
      this.frameCount = 0;
      this.accumTime = 0;
      this.bloomEnabled = this.computeBloomState();
    }

    return this.bloomEnabled;
  }

  computeBloomState() {
    if (this.mode === 'high') return true;
    if (this.mode === 'lite') return false;
    return !this.isMobile && !this.latchedDowngrade;
  }
}

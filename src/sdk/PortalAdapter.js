export class PortalAdapter {
  constructor(platform = undefined, hooks = {}, adOverlayHandler = undefined) {
    this.platform = platform ?? PortalAdapter.detectPlatform();
    this.hooks = hooks;
    this.adOverlayHandler = adOverlayHandler;
  }

  static detectPlatform() {
    if (typeof window !== 'undefined') {
      if (window.__PORTAL_PLATFORM__) return window.__PORTAL_PLATFORM__;
      if (window.PokiSDK) return 'poki';
      if (window.CrazyGames?.SDK) return 'crazygames';
    }
    return 'local';
  }

  async init() {
    const w = typeof window !== 'undefined' ? window : undefined;
    try {
      if (this.platform === 'poki' && w?.PokiSDK) await w.PokiSDK.init();
      else if (this.platform === 'crazygames' && w?.CrazyGames?.SDK) await w.CrazyGames.SDK.init();
    } catch {
      
    }
  }

  gameplayStart() {
    const w = typeof window !== 'undefined' ? window : undefined;
    try {
      if (this.platform === 'poki') w?.PokiSDK?.gameplayStart();
      else if (this.platform === 'crazygames') w?.CrazyGames?.SDK?.game.gameplayStart();
    } catch {}
  }

  gameplayStop() {
    const w = typeof window !== 'undefined' ? window : undefined;
    try {
      if (this.platform === 'poki') w?.PokiSDK?.gameplayStop();
      else if (this.platform === 'crazygames') w?.CrazyGames?.SDK?.game.gameplayStop();
    } catch {}
  }

  happyTime() {
    const w = typeof window !== 'undefined' ? window : undefined;
    try {
      if (this.platform === 'crazygames') w?.CrazyGames?.SDK?.game.happytime();
    } catch {}
  }

  async showMidgameAd(completedMatches) {
    if (completedMatches <= 1) return false;
    return this.runAd('midgame');
  }

  async showRewardedAd(rewardType) {
    return this.runAd('rewarded', rewardType);
  }

  async runAd(kind, rewardType = undefined) {
    const w = typeof window !== 'undefined' ? window : undefined;
    this.hooks.onAdStarted?.(kind, rewardType);
    let success = false;
    try {
      if (this.platform === 'poki' && w?.PokiSDK) {
        if (kind === 'midgame') {
          await w.PokiSDK.commercialBreak();
          success = true;
        } else {
          success = await w.PokiSDK.rewardedBreak();
        }
      } else if (this.platform === 'crazygames' && w?.CrazyGames?.SDK) {
        success = await new Promise((resolve) => {
          w.CrazyGames.SDK.ad.requestAd(kind, {
            adFinished: () => resolve(true),
            adError: () => resolve(false),
          });
        });
      } else if (this.adOverlayHandler) {
        success = await this.adOverlayHandler(kind, rewardType);
      } else {
        success = true;
      }
    } catch {
      success = false;
    } finally {
      this.hooks.onAdFinished?.(kind, success);
    }
    return success;
  }

  updateRoom(info) {
    const w = typeof window !== 'undefined' ? window : undefined;
    try {
      if (this.platform === 'crazygames') {
        w?.CrazyGames?.SDK?.game.updateRoom({
          roomId: info.roomId,
          isJoinable: info.isJoinable,
          inviteParams: { room: info.roomId },
        });
      }
    } catch {}
  }

  getInviteRoomCode() {
    if (typeof window === 'undefined') return null;
    try {
      if (this.platform === 'crazygames') {
        const cgRoom = window.CrazyGames?.SDK?.game.getInviteParam('room');
        if (cgRoom) return cgRoom.toUpperCase();
      }
      const params = new URLSearchParams(window.location.search);
      const room = params.get('room');
      return room ? room.trim().toUpperCase() : null;
    } catch {
      return null;
    }
  }
}

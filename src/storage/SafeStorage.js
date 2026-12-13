const DEFAULT_SAVE = {
  nickname: 'NeonRunner',
  coins: 200,
  bestKills: 0,
  matchesPlayed: 0,
  equippedWeapon: 'vanguard',
  unlockedWeapons: ['vanguard'],
  equippedSkin: 'cyber_cadet',
  unlockedSkins: ['cyber_cadet'],
  selectedMap: 'neon_plaza',
  selectedMode: 'domination',
  difficulty: 'casual',
  language: 'zh',
  quality: 'auto',
  bgmMuted: false,
  sfxMuted: false,
};

export class SafeStorage {
  constructor(key = 'neon_blitz_io_save_v2', storageOverride = undefined) {
    this.key = key;
    this.memoryFallback = new Map();
    if (storageOverride !== undefined) {
      this.storageRef = storageOverride;
    } else {
      try {
        this.storageRef = typeof window !== 'undefined' ? window.localStorage : null;
      } catch {
        this.storageRef = null;
      }
    }
  }

  getItem(k) {
    try {
      if (this.storageRef) return this.storageRef.getItem(k);
    } catch {}
    return this.memoryFallback.get(k) ?? null;
  }

  setItem(k, val) {
    this.memoryFallback.set(k, val);
    try {
      if (this.storageRef) this.storageRef.setItem(k, val);
    } catch {}
  }

  loadSave() {
    const raw = this.getItem(this.key);
    if (!raw) {
      return {
        ...DEFAULT_SAVE,
        unlockedWeapons: [...DEFAULT_SAVE.unlockedWeapons],
        unlockedSkins: [...DEFAULT_SAVE.unlockedSkins],
      };
    }
    try {
      const parsed = JSON.parse(raw);
      return {
        nickname: typeof parsed.nickname === 'string' && parsed.nickname.trim() ? parsed.nickname : DEFAULT_SAVE.nickname,
        coins: typeof parsed.coins === 'number' && parsed.coins >= 0 ? parsed.coins : DEFAULT_SAVE.coins,
        bestKills: typeof parsed.bestKills === 'number' && parsed.bestKills >= 0 ? parsed.bestKills : 0,
        matchesPlayed: typeof parsed.matchesPlayed === 'number' && parsed.matchesPlayed >= 0 ? parsed.matchesPlayed : 0,
        equippedWeapon: parsed.equippedWeapon ?? 'vanguard',
        unlockedWeapons: Array.isArray(parsed.unlockedWeapons) && parsed.unlockedWeapons.length > 0 ? parsed.unlockedWeapons : ['vanguard'],
        equippedSkin: typeof parsed.equippedSkin === 'string' ? parsed.equippedSkin : 'cyber_cadet',
        unlockedSkins: Array.isArray(parsed.unlockedSkins) && parsed.unlockedSkins.length > 0 ? parsed.unlockedSkins : ['cyber_cadet'],
        selectedMap: ['neon_plaza', 'orbital_foundry', 'cryo_lab'].includes(parsed.selectedMap) ? parsed.selectedMap : 'neon_plaza',
        selectedMode: ['ffa', 'tdm', 'domination'].includes(parsed.selectedMode) ? parsed.selectedMode : 'domination',
        difficulty: ['casual', 'normal', 'pro'].includes(parsed.difficulty) ? parsed.difficulty : 'casual',
        language: parsed.language === 'en' ? 'en' : 'zh',
        quality: parsed.quality === 'high' || parsed.quality === 'lite' ? parsed.quality : 'auto',
        bgmMuted: typeof parsed.bgmMuted === 'boolean' ? parsed.bgmMuted : Boolean(parsed.muted),
        sfxMuted: typeof parsed.sfxMuted === 'boolean' ? parsed.sfxMuted : Boolean(parsed.muted),
      };
    } catch {
      return {
        ...DEFAULT_SAVE,
        unlockedWeapons: [...DEFAULT_SAVE.unlockedWeapons],
        unlockedSkins: [...DEFAULT_SAVE.unlockedSkins],
      };
    }
  }

  save(data) {
    this.setItem(this.key, JSON.stringify(data));
  }
}

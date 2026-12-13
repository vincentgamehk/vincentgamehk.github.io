export const RARITY_WEIGHTS = {
  common: 50,
  rare: 30,
  epic: 14,
  legendary: 5,
  contraband: 1,
};

export const RARITY_COLORS = {
  common: '#94a3b8',
  rare: '#38bdf8',
  epic: '#c084fc',
  legendary: '#fbbf24',
  contraband: '#ff2a85',
};

export const DUPLICATE_REFUND = {
  common: 40,
  rare: 90,
  epic: 180,
  legendary: 350,
  contraband: 750,
};

export const SKINS = [
  { id: 'cyber_cadet', nameEn: 'Cyber Cadet', nameZh: '賽博新兵', rarity: 'common', primaryColor: '#1e293b', secondaryColor: '#334155', emissiveColor: '#00f0ff', weaponTrimColor: '#00f0ff' },
  { id: 'slate_runner', nameEn: 'Slate Runner', nameZh: '石板跑者', rarity: 'common', primaryColor: '#27272a', secondaryColor: '#52525b', emissiveColor: '#38bdf8', weaponTrimColor: '#38bdf8' },
  { id: 'cobalt_unit', nameEn: 'Cobalt Unit', nameZh: '鈷藍機體', rarity: 'common', primaryColor: '#172554', secondaryColor: '#1e40af', emissiveColor: '#60a5fa', weaponTrimColor: '#93c5fd' },
  { id: 'emerald_guard', nameEn: 'Emerald Guard', nameZh: '翡翠哨兵', rarity: 'common', primaryColor: '#064e3b', secondaryColor: '#065f46', emissiveColor: '#34d399', weaponTrimColor: '#6ee7b7' },
  { id: 'amber_scout', nameEn: 'Amber Scout', nameZh: '琥珀偵察', rarity: 'common', primaryColor: '#451a03', secondaryColor: '#78350f', emissiveColor: '#fbbf24', weaponTrimColor: '#fcd34d' },
  { id: 'crimson_rook', nameEn: 'Crimson Rook', nameZh: '緋紅戰車', rarity: 'common', primaryColor: '#450a0a', secondaryColor: '#7f1d1d', emissiveColor: '#f87171', weaponTrimColor: '#fca5a5' },
  { id: 'ash_striker', nameEn: 'Ash Striker', nameZh: '灰燼突擊', rarity: 'common', primaryColor: '#3f3f46', secondaryColor: '#71717a', emissiveColor: '#e4e4e7', weaponTrimColor: '#ffffff' },
  { id: 'violet_drone', nameEn: 'Violet Drone', nameZh: '紫羅蘭蜂', rarity: 'common', primaryColor: '#2e1065', secondaryColor: '#4c1d95', emissiveColor: '#a78bfa', weaponTrimColor: '#c4b5fd' },
  { id: 'neon_viper', nameEn: 'Neon Viper', nameZh: '霓虹毒蛇', rarity: 'rare', primaryColor: '#022c22', secondaryColor: '#14532d', emissiveColor: '#00ff9d', weaponTrimColor: '#00ff9d' },
  { id: 'ice_breaker', nameEn: 'Ice Breaker', nameZh: '破冰先鋒', rarity: 'rare', primaryColor: '#0c4a6e', secondaryColor: '#0284c7', emissiveColor: '#7dd3fc', weaponTrimColor: '#e0f2fe' },
  { id: 'volt_surge', nameEn: 'Volt Surge', nameZh: '高壓電湧', rarity: 'rare', primaryColor: '#1e1b4b', secondaryColor: '#312e81', emissiveColor: '#facc15', weaponTrimColor: '#fde047' },
  { id: 'magenta_ghost', nameEn: 'Magenta Ghost', nameZh: '洋紅幽靈', rarity: 'rare', primaryColor: '#4a044e', secondaryColor: '#701a75', emissiveColor: '#f472b6', weaponTrimColor: '#f9a8d4' },
  { id: 'hazard_ops', nameEn: 'Hazard Ops', nameZh: '生化警戒', rarity: 'rare', primaryColor: '#18181b', secondaryColor: '#ca8a04', emissiveColor: '#facc15', weaponTrimColor: '#fde047' },
  { id: 'arctic_fox', nameEn: 'Arctic Fox', nameZh: '極地銀狐', rarity: 'rare', primaryColor: '#cbd5e1', secondaryColor: '#64748b', emissiveColor: '#00f0ff', weaponTrimColor: '#0ea5e9' },
  { id: 'plasma_ronin', nameEn: 'Plasma Ronin', nameZh: '電漿浪人', rarity: 'epic', primaryColor: '#09090b', secondaryColor: '#6d28d9', emissiveColor: '#e879f9', weaponTrimColor: '#f0abfc' },
  { id: 'inferno_core', nameEn: 'Inferno Core', nameZh: '煉獄核心', rarity: 'epic', primaryColor: '#1c1917', secondaryColor: '#991b1b', emissiveColor: '#ff5500', weaponTrimColor: '#fb923c' },
  { id: 'abyss_walker', nameEn: 'Abyss Walker', nameZh: '深淵行者', rarity: 'epic', primaryColor: '#020617', secondaryColor: '#0f172a', emissiveColor: '#22d3ee', weaponTrimColor: '#67e8f9' },
  { id: 'synth_knight', nameEn: 'Synth Knight', nameZh: '合成騎士', rarity: 'epic', primaryColor: '#3b0764', secondaryColor: '#be185d', emissiveColor: '#fb7185', weaponTrimColor: '#fda4af' },
  { id: 'titanium_rex', nameEn: 'Titanium Rex', nameZh: '鈦金暴龍', rarity: 'epic', primaryColor: '#334155', secondaryColor: '#0f766e', emissiveColor: '#2dd4bf', weaponTrimColor: '#99f6e4' },
  { id: 'solar_sovereign', nameEn: 'Solar Sovereign', nameZh: '烈陽君主', rarity: 'legendary', primaryColor: '#27272a', secondaryColor: '#b45309', emissiveColor: '#ffd700', weaponTrimColor: '#fef08a', animatedGlow: true },
  { id: 'quantum_phantom', nameEn: 'Quantum Phantom', nameZh: '量子幻影', rarity: 'legendary', primaryColor: '#09090b', secondaryColor: '#1e1b4b', emissiveColor: '#00ffff', weaponTrimColor: '#a5f3fc', animatedGlow: true },
  { id: 'crimson_shogun', nameEn: 'Crimson Shogun', nameZh: '赤紅將軍', rarity: 'legendary', primaryColor: '#18181b', secondaryColor: '#9f1239', emissiveColor: '#ff2a55', weaponTrimColor: '#fda4af', animatedGlow: true },
  { id: 'omega_singularity', nameEn: 'Omega Singularity', nameZh: '歐米茄奇點', rarity: 'contraband', primaryColor: '#050508', secondaryColor: '#4c1d95', emissiveColor: '#ff00aa', weaponTrimColor: '#00ffff', animatedGlow: true },
  { id: 'hyperion_prism', nameEn: 'Hyperion Prism', nameZh: '海伯利安稜鏡', rarity: 'contraband', primaryColor: '#0a0a12', secondaryColor: '#0e7490', emissiveColor: '#00ff88', weaponTrimColor: '#ffdd00', animatedGlow: true },
];

export const SKIN_MAP = Object.fromEntries(SKINS.map((s) => [s.id, s]));

export function rollCrateSkin(rng = Math.random) {
  const totalWeight = Object.values(RARITY_WEIGHTS).reduce((a, b) => a + b, 0);
  let r = rng() * totalWeight;
  let chosenRarity = 'common';
  for (const [rarity, weight] of Object.entries(RARITY_WEIGHTS)) {
    if (r < weight) {
      chosenRarity = rarity;
      break;
    }
    r -= weight;
  }
  const pool = SKINS.filter((s) => s.rarity === chosenRarity);
  return pool[Math.floor(rng() * pool.length)] ?? SKINS[0];
}

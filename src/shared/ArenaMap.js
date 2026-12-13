export const ARENA_HALF_SIZE = 36;

export const TEAMS = {
  cyan: { id: 'cyan', nameEn: 'CYAN DRAGONS', nameZh: '青龍隊', color: '#00f0ff', darkColor: '#0284c7' },
  crimson: { id: 'crimson', nameEn: 'CRIMSON FURY', nameZh: '赤焰隊', color: '#ff2a55', darkColor: '#be123c' },
  gold: { id: 'gold', nameEn: 'SOLAR GOLD', nameZh: '耀金隊', color: '#fbbf24', darkColor: '#b45309' },
};

export const TEAM_IDS = ['cyan', 'crimson', 'gold'];

export const MAPS = {
  neon_plaza: {
    id: 'neon_plaza',
    nameEn: 'Neon Plaza',
    nameZh: '霓虹核心廣場',
    descEn: 'Cyber night plaza • Neon Foliage stealth',
    descZh: '賽博夜城廣場 • 霓虹草叢隱身',
    stealthKind: 'foliage',
    highContrastUI: false,
    theme: {
      sky: '#060a16',
      fog: '#060a16',
      floorBase: '#090f1e',
      floorAlt: '#0e172c',
      floorGrid: 'rgba(0, 240, 255, 0.34)',
      wallBase: '#18233c',
      wallBorder: '#2e4066',
      wallAccent: '#00f0ff',
      ambientLight: [0.38, 0.44, 0.56],
      skylineColors: ['#0f1c38', '#151233', '#0a2234'],
      skylineGlow: ['#00f0ff', '#ff2a85', '#b84dff'],
    },
    obstacles: [
      { id: 'np_c1', x: -7.5, z: -7.5, width: 3.0, depth: 3.0, height: 3.6, emissive: '#00f0ff', shape: 'pillar' },
      { id: 'np_c2', x: 7.5, z: -7.5, width: 3.0, depth: 3.0, height: 3.6, emissive: '#ff2a85', shape: 'pillar' },
      { id: 'np_c3', x: -7.5, z: 7.5, width: 3.0, depth: 3.0, height: 3.6, emissive: '#ff2a85', shape: 'pillar' },
      { id: 'np_c4', x: 7.5, z: 7.5, width: 3.0, depth: 3.0, height: 3.6, emissive: '#00f0ff', shape: 'pillar' },
      { id: 'np_mn', x: 0, z: -18, width: 7.5, depth: 2.4, height: 2.6, emissive: '#b84dff', shape: 'bunker' },
      { id: 'np_ms', x: 0, z: 18, width: 7.5, depth: 2.4, height: 2.6, emissive: '#b84dff', shape: 'bunker' },
      { id: 'np_mw', x: -24, z: 0, width: 2.4, depth: 7.5, height: 2.6, emissive: '#00ff9d', shape: 'bunker' },
      { id: 'np_me', x: 24, z: 0, width: 2.4, depth: 7.5, height: 2.6, emissive: '#00ff9d', shape: 'bunker' },
      { id: 'np_q1', x: -12, z: -25, width: 4.5, depth: 2.2, height: 2.4, emissive: '#38bdf8', shape: 'crate' },
      { id: 'np_q2', x: 12, z: -25, width: 4.5, depth: 2.2, height: 2.4, emissive: '#f472b6', shape: 'crate' },
      { id: 'np_q3', x: -26, z: 22, width: 4.5, depth: 2.2, height: 2.4, emissive: '#f472b6', shape: 'crate' },
      { id: 'np_q4', x: 26, z: 22, width: 4.5, depth: 2.2, height: 2.4, emissive: '#38bdf8', shape: 'crate' },
    ],
    stealthZones: [
      { id: 'st_1', x: -13, z: -2, radius: 3.6, kind: 'foliage' },
      { id: 'st_2', x: 13, z: -2, radius: 3.6, kind: 'foliage' },
      { id: 'st_3', x: 0, z: -11.5, radius: 3.4, kind: 'foliage' },
      { id: 'st_4', x: 0, z: 11.5, radius: 3.4, kind: 'foliage' },
      { id: 'st_5', x: -25, z: -18, radius: 3.5, kind: 'foliage' },
      { id: 'st_6', x: 25, z: 10, radius: 3.5, kind: 'foliage' },
    ],
    jumpPads: [
      { id: 'jp1', x: -11, z: -16, radius: 1.7, boostX: 14, boostZ: 14 },
      { id: 'jp2', x: 11, z: -16, radius: 1.7, boostX: -14, boostZ: 14 },
      { id: 'jp3', x: -11, z: 16, radius: 1.7, boostX: 14, boostZ: -14 },
      { id: 'jp4', x: 11, z: 16, radius: 1.7, boostX: -14, boostZ: -14 },
    ],
    captureZones: [
      { id: 'A', x: -18, z: -11, radius: 3.9 },
      { id: 'B', x: 18, z: -11, radius: 3.9 },
      { id: 'C', x: 0, z: 0, radius: 4.3 },
      { id: 'D', x: -17, z: 15, radius: 3.9 },
      { id: 'E', x: 17, z: 15, radius: 3.9 },
    ],
    pickupSpawns: [
      { id: 'pk_shd1', kind: 'orbit_shield', x: -11, z: 4 },
      { id: 'pk_shd2', kind: 'orbit_shield', x: 11, z: -4 },
      { id: 'pk_nova', kind: 'pulse_nova', x: 0, z: -24 },
      { id: 'pk_over', kind: 'overdrive', x: 0, z: 24 },
      { id: 'pk_decoy', kind: 'holo_decoy', x: -27, z: 8 },
      { id: 'pk_regen', kind: 'nano_regen', x: 27, z: -8 },
    ],
  },

  orbital_foundry: {
    id: 'orbital_foundry',
    nameEn: 'Orbital Foundry',
    nameZh: '軌道熔爐工廠',
    descEn: 'Industrial steel corridors • Steam Vent stealth',
    descZh: '工業熔岩長廊 • 高壓蒸氣隱身',
    stealthKind: 'steam',
    highContrastUI: false,
    theme: {
      sky: '#140c08',
      fog: '#140c08',
      floorBase: '#1b1715',
      floorAlt: '#241f1c',
      floorGrid: 'rgba(255, 138, 0, 0.34)',
      wallBase: '#2d2622',
      wallBorder: '#57483e',
      wallAccent: '#ff7b00',
      ambientLight: [0.48, 0.38, 0.32],
      skylineColors: ['#291d16', '#332018', '#1f1916'],
      skylineGlow: ['#ff6a00', '#fbbf24', '#ff2a55'],
    },
    obstacles: [
      { id: 'of_l1', x: -10, z: 0, width: 2.8, depth: 9.0, height: 3.2, emissive: '#ff7b00', shape: 'bunker' },
      { id: 'of_r1', x: 10, z: 0, width: 2.8, depth: 9.0, height: 3.2, emissive: '#ff7b00', shape: 'bunker' },
      { id: 'of_tn', x: 0, z: -13, width: 9.0, depth: 2.6, height: 2.8, emissive: '#fbbf24', shape: 'bunker' },
      { id: 'of_ts', x: 0, z: 13, width: 9.0, depth: 2.6, height: 2.8, emissive: '#fbbf24', shape: 'bunker' },
      { id: 'of_p1', x: -24, z: -19, width: 3.4, depth: 3.4, height: 4.0, emissive: '#ff4500', shape: 'pillar' },
      { id: 'of_p2', x: 24, z: -19, width: 3.4, depth: 3.4, height: 4.0, emissive: '#ff4500', shape: 'pillar' },
      { id: 'of_p3', x: -24, z: 22, width: 3.4, depth: 3.4, height: 4.0, emissive: '#fbbf24', shape: 'pillar' },
      { id: 'of_p4', x: 24, z: 22, width: 3.4, depth: 3.4, height: 4.0, emissive: '#fbbf24', shape: 'pillar' },
      { id: 'of_s1', x: -26, z: 2, width: 4.0, depth: 2.4, height: 2.4, emissive: '#ff7b00', shape: 'crate' },
      { id: 'of_s2', x: 26, z: 2, width: 4.0, depth: 2.4, height: 2.4, emissive: '#ff7b00', shape: 'crate' },
    ],
    stealthZones: [
      { id: 'st_f1', x: -5, z: -6.5, radius: 3.4, kind: 'steam' },
      { id: 'st_f2', x: 5, z: 6.5, radius: 3.4, kind: 'steam' },
      { id: 'st_f3', x: -18, z: 2, radius: 3.7, kind: 'steam' },
      { id: 'st_f4', x: 18, z: 2, radius: 3.7, kind: 'steam' },
      { id: 'st_f5', x: 0, z: -21, radius: 3.5, kind: 'steam' },
    ],
    jumpPads: [
      { id: 'jpf1', x: -16, z: -20, radius: 1.7, boostX: 15, boostZ: 12 },
      { id: 'jpf2', x: 16, z: -20, radius: 1.7, boostX: -15, boostZ: 12 },
      { id: 'jpf3', x: -15, z: 23, radius: 1.7, boostX: 14, boostZ: -15 },
      { id: 'jpf4', x: 15, z: 23, radius: 1.7, boostX: -14, boostZ: -15 },
    ],
    captureZones: [
      { id: 'A', x: -18, z: -11, radius: 3.9 },
      { id: 'B', x: 18, z: -11, radius: 3.9 },
      { id: 'C', x: 0, z: 0, radius: 4.3 },
      { id: 'D', x: -17, z: 15, radius: 3.9 },
      { id: 'E', x: 17, z: 15, radius: 3.9 },
    ],
    pickupSpawns: [
      { id: 'pk_shd1', kind: 'orbit_shield', x: 0, z: -7.5 },
      { id: 'pk_shd2', kind: 'orbit_shield', x: 0, z: 7.5 },
      { id: 'pk_nova', kind: 'pulse_nova', x: -24, z: -6 },
      { id: 'pk_over', kind: 'overdrive', x: 24, z: -6 },
      { id: 'pk_decoy', kind: 'holo_decoy', x: -10, z: 21 },
      { id: 'pk_regen', kind: 'nano_regen', x: 10, z: -21 },
    ],
  },

  cryo_lab: {
    id: 'cryo_lab',
    nameEn: 'Cryo Lab',
    nameZh: '極地量子實驗室',
    descEn: 'Bright ice-tech CQB • Cryo Mist stealth',
    descZh: '明亮潔白近戰室 • 液氮冰霧隱身',
    stealthKind: 'cryo_mist',
    highContrastUI: true,
    theme: {
      sky: '#cbd5e1',
      fog: '#cbd5e1',
      floorBase: '#e2e8f0',
      floorAlt: '#cbd5e1',
      floorGrid: 'rgba(14, 116, 144, 0.35)',
      wallBase: '#94a3b8',
      wallBorder: '#334155',
      wallAccent: '#0284c7',
      ambientLight: [0.68, 0.74, 0.82],
      skylineColors: ['#94a3b8', '#64748b', '#cbd5e1'],
      skylineGlow: ['#0284c7', '#38bdf8', '#6366f1'],
    },
    obstacles: [
      { id: 'cl_c1', x: -6.5, z: 0, width: 2.6, depth: 5.5, height: 3.2, emissive: '#0284c7', shape: 'pillar' },
      { id: 'cl_c2', x: 6.5, z: 0, width: 2.6, depth: 5.5, height: 3.2, emissive: '#0284c7', shape: 'pillar' },
      { id: 'cl_n1', x: -9, z: -15, width: 5.2, depth: 2.4, height: 2.8, emissive: '#6366f1', shape: 'bunker' },
      { id: 'cl_n2', x: 9, z: -15, width: 5.2, depth: 2.4, height: 2.8, emissive: '#6366f1', shape: 'bunker' },
      { id: 'cl_s1', x: -9, z: 15, width: 5.2, depth: 2.4, height: 2.8, emissive: '#0ea5e9', shape: 'bunker' },
      { id: 'cl_s2', x: 9, z: 15, width: 5.2, depth: 2.4, height: 2.8, emissive: '#0ea5e9', shape: 'bunker' },
      { id: 'cl_w1', x: -24, z: -2, width: 3.0, depth: 6.5, height: 3.0, emissive: '#38bdf8', shape: 'pillar' },
      { id: 'cl_e1', x: 24, z: -2, width: 3.0, depth: 6.5, height: 3.0, emissive: '#38bdf8', shape: 'pillar' },
      { id: 'cl_k1', x: -24, z: 22, width: 4.0, depth: 2.4, height: 2.4, emissive: '#0284c7', shape: 'crate' },
      { id: 'cl_k2', x: 24, z: 22, width: 4.0, depth: 2.4, height: 2.4, emissive: '#0284c7', shape: 'crate' },
    ],
    stealthZones: [
      { id: 'st_c1', x: 0, z: -9.5, radius: 3.5, kind: 'cryo_mist' },
      { id: 'st_c2', x: 0, z: 9.5, radius: 3.5, kind: 'cryo_mist' },
      { id: 'st_c3', x: -13, z: 4, radius: 3.6, kind: 'cryo_mist' },
      { id: 'st_c4', x: 13, z: 4, radius: 3.6, kind: 'cryo_mist' },
      { id: 'st_c5', x: -14, z: -22, radius: 3.3, kind: 'cryo_mist' },
      { id: 'st_c6', x: 14, z: -22, radius: 3.3, kind: 'cryo_mist' },
    ],
    jumpPads: [
      { id: 'jpc1', x: -11, z: -7, radius: 1.7, boostX: 13, boostZ: 13 },
      { id: 'jpc2', x: 11, z: -7, radius: 1.7, boostX: -13, boostZ: 13 },
      { id: 'jpc3', x: -11, z: 22, radius: 1.7, boostX: 12, boostZ: -14 },
      { id: 'jpc4', x: 11, z: 22, radius: 1.7, boostX: -12, boostZ: -14 },
    ],
    captureZones: [
      { id: 'A', x: -18, z: -11, radius: 3.9 },
      { id: 'B', x: 18, z: -11, radius: 3.9 },
      { id: 'C', x: 0, z: 0, radius: 4.3 },
      { id: 'D', x: -17, z: 15, radius: 3.9 },
      { id: 'E', x: 17, z: 15, radius: 3.9 },
    ],
    pickupSpawns: [
      { id: 'pk_shd1', kind: 'orbit_shield', x: -13, z: -3 },
      { id: 'pk_shd2', kind: 'orbit_shield', x: 13, z: -3 },
      { id: 'pk_nova', kind: 'pulse_nova', x: 0, z: -22 },
      { id: 'pk_over', kind: 'overdrive', x: 0, z: 22 },
      { id: 'pk_decoy', kind: 'holo_decoy', x: -27, z: -17 },
      { id: 'pk_regen', kind: 'nano_regen', x: 27, z: -17 },
    ],
  },
};

export const MAP_LIST = [MAPS.neon_plaza, MAPS.orbital_foundry, MAPS.cryo_lab];

export function getMapDef(mapId) {
  return MAPS[mapId] ?? MAPS.neon_plaza;
}

export const TEAM_BASE_SPAWNS = {
  cyan: [
    { x: -30, z: -30 },
    { x: -24, z: -31 },
    { x: -31, z: -24 },
    { x: -18, z: -31 },
  ],
  crimson: [
    { x: 30, z: -30 },
    { x: 24, z: -31 },
    { x: 31, z: -24 },
    { x: 18, z: -31 },
  ],
  gold: [
    { x: 0, z: 31 },
    { x: -8, z: 31 },
    { x: 8, z: 31 },
    { x: 0, z: 27 },
  ],
};

export const SPAWN_POINTS = [
  { x: -30, z: -30 },
  { x: 30, z: -30 },
  { x: -30, z: 30 },
  { x: 30, z: 30 },
  { x: 0, z: -31 },
  { x: 0, z: 31 },
  { x: -31, z: 0 },
  { x: 31, z: 0 },
];

export const PICKUP_COOLDOWNS = {
  orbit_shield: 14,
  pulse_nova: 16,
  overdrive: 16,
  holo_decoy: 15,
  nano_regen: 12,
};

export function createInitialPickups(mapDef = MAPS.neon_plaza) {
  return mapDef.pickupSpawns.map((p) => ({
    id: p.id,
    kind: p.kind,
    x: p.x,
    z: p.z,
    active: true,
    respawnTimer: 0,
    maxRespawn: PICKUP_COOLDOWNS[p.kind] ?? 14,
    readyPulseTimer: 0,
  }));
}

export function createInitialCaptureZones(mapDef = MAPS.neon_plaza) {
  return mapDef.captureZones.map((z) => ({
    id: z.id,
    x: z.x,
    z: z.z,
    radius: z.radius,
    owner: null, 
    risingTeam: null,
    progress: 0, 
    contested: false,
    turret: null, 
  }));
}

export function isPointInStealth(x, z, mapDef = MAPS.neon_plaza) {
  for (const st of mapDef.stealthZones) {
    if (Math.hypot(x - st.x, z - st.z) <= st.radius) {
      return st;
    }
  }
  return null;
}

export const STEALTH_PROXIMITY_REVEAL = 3.5;

export function canUnitSeeTarget(observer, target, mapDef = MAPS.neon_plaza) {
  if (!target.alive) return false;
  if (!observer || observer.id === target.id) return true;
  if (observer.team && target.team && observer.team === target.team) return true;
  if (!isPointInStealth(target.x, target.z, mapDef)) return true;
  if ((target.revealTimer ?? 0) > 0) return true;
  return Math.hypot(observer.x - target.x, observer.z - target.z) < STEALTH_PROXIMITY_REVEAL;
}

export function resolveCircleObstacleCollision(x, z, radius, mapDef = MAPS.neon_plaza) {
  let rx = Math.max(-ARENA_HALF_SIZE + radius, Math.min(ARENA_HALF_SIZE - radius, x));
  let rz = Math.max(-ARENA_HALF_SIZE + radius, Math.min(ARENA_HALF_SIZE - radius, z));
  let collided = rx !== x || rz !== z;

  for (const box of mapDef.obstacles) {
    const halfW = box.width * 0.5;
    const halfD = box.depth * 0.5;
    const closestX = Math.max(box.x - halfW, Math.min(rx, box.x + halfW));
    const closestZ = Math.max(box.z - halfD, Math.min(rz, box.z + halfD));
    const dx = rx - closestX;
    const dz = rz - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      collided = true;
      const dist = Math.sqrt(distSq);
      if (dist > 0.0001) {
        const push = radius - dist;
        rx += (dx / dist) * push;
        rz += (dz / dist) * push;
      } else {
        const penLeft = Math.abs(rx - (box.x - halfW));
        const penRight = Math.abs(box.x + halfW - rx);
        const penTop = Math.abs(rz - (box.z - halfD));
        const penBottom = Math.abs(box.z + halfD - rz);
        const minPen = Math.min(penLeft, penRight, penTop, penBottom);
        if (minPen === penLeft) rx = box.x - halfW - radius;
        else if (minPen === penRight) rx = box.x + halfW + radius;
        else if (minPen === penTop) rz = box.z - halfD - radius;
        else rz = box.z + halfD + radius;
      }
    }
  }
  return { x: rx, z: rz, collided };
}

export function pointHitsObstacle(x, z, mapDef = MAPS.neon_plaza, pad = 0) {
  if (Math.abs(x) >= ARENA_HALF_SIZE - pad || Math.abs(z) >= ARENA_HALF_SIZE - pad) {
    return true;
  }
  for (const box of mapDef.obstacles) {
    if (
      x >= box.x - box.width * 0.5 - pad &&
      x <= box.x + box.width * 0.5 + pad &&
      z >= box.z - box.depth * 0.5 - pad &&
      z <= box.z + box.depth * 0.5 + pad
    ) {
      return true;
    }
  }
  return false;
}

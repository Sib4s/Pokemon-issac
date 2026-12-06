import { EvolutionStage, ItemDef, ItemId, PlayerStats } from './types';

// Calibrated 3-floor XP curve:
// Lv.5 Charmeleon (~360 XP) reached near end of Floor 1 / start of Floor 2
// Lv.10 Charizard (~1350 XP) reached in first half of Floor 3 (enables lava flight)
export const LEVEL_XP_THRESHOLDS: number[] = [
  0,    // Lv 1
  55,   // Lv 2
  130,  // Lv 3
  230,  // Lv 4
  360,  // Lv 5 -> Charmeleon
  515,  // Lv 6
  695,  // Lv 7
  895,  // Lv 8
  1115, // Lv 9
  1350, // Lv 10 -> Charizard
  1640, // Lv 11
  1980, // Lv 12
  2380, // Lv 13
  2850, // Lv 14
  3400, // Lv 15
];

export function getLevelFromXp(xp: number): number {
  let lvl = 1;
  for (let i = 1; i < LEVEL_XP_THRESHOLDS.length; i++) {
    if (xp >= LEVEL_XP_THRESHOLDS[i]) {
      lvl = i + 1;
    } else {
      break;
    }
  }
  return lvl;
}

export function getEvolutionStage(level: number): EvolutionStage {
  if (level >= 10) return 'charizard';
  if (level >= 5) return 'charmeleon';
  return 'charmander';
}

export const ITEM_CATALOG: Record<ItemId, ItemDef> = {
  charcoal: {
    id: 'charcoal',
    name: 'Carbón Vegetal',
    subtitle: '+35% Daño · Llamas más grandes',
    description: 'Potencia el daño de todas las brasas y añade combustión residual.',
    rarity: 'comun',
    color: '#F97316',
    accent: '#FDE047',
    shopPrice: 14,
  },
  choice_specs: {
    id: 'choice_specs',
    name: 'Gafas Elegidas',
    subtitle: 'Disparo Doble · +20% Daño',
    description: 'Lanza dos brasas en paralelo con cada ataque a costa de un leve enfriamiento.',
    rarity: 'epico',
    color: '#A855F7',
    accent: '#E9D5FF',
    shopPrice: 22,
  },
  scope_lens: {
    id: 'scope_lens',
    name: 'Periscopio',
    subtitle: '+25% Crítico · +25% Alcance',
    description: 'Tus brasas viajan más lejos y asestan golpes críticos explosivos.',
    rarity: 'raro',
    color: '#38BDF8',
    accent: '#BAE6FD',
    shopPrice: 16,
  },
  quick_claw: {
    id: 'quick_claw',
    name: 'Garra Rápida',
    subtitle: '+30% Cadencia · +15% Velocidad',
    description: 'Aumenta notablemente la cadencia de disparo y la agilidad al esquivar.',
    rarity: 'comun',
    color: '#FACC15',
    accent: '#FEF08A',
    shopPrice: 15,
  },
  dragon_fang: {
    id: 'dragon_fang',
    name: 'Colmillo Dragón',
    subtitle: 'Brasas Perforantes · +25% Daño',
    description: 'Los proyectiles atraviesan múltiples enemigos en fila sin detenerse.',
    rarity: 'epico',
    color: '#EC4899',
    accent: '#FBCFE8',
    shopPrice: 20,
  },
  leftovers: {
    id: 'leftovers',
    name: 'Restos',
    subtitle: '+2 Corazones Máx. · Curación por sala',
    description: 'Aumenta la vitalidad máxima y recupera 1 corazón al limpiar salas de combate.',
    rarity: 'raro',
    color: '#22C55E',
    accent: '#BBF7D0',
    shopPrice: 18,
  },
  flame_orb: {
    id: 'flame_orb',
    name: 'Llamasfera',
    subtitle: 'Quemadura Intensa · +20% Cadencia',
    description: 'Prende fuego a los enemigos con daño continuo e incrementa tu ritmo de ataque.',
    rarity: 'raro',
    color: '#EF4444',
    accent: '#FCA5A5',
    shopPrice: 16,
  },
  focus_sash: {
    id: 'focus_sash',
    name: 'Banda Focus',
    subtitle: 'Resiste 1 golpe letal · +1 Corazón',
    description: 'Evita una derrota segura una vez por piso dejándote en pie con invulnerabilidad.',
    rarity: 'epico',
    color: '#F59E0B',
    accent: '#FDE68A',
    shopPrice: 20,
  },
  bright_powder: {
    id: 'bright_powder',
    name: 'Polvo Brillo',
    subtitle: 'Brasas Teledirigidas · +12% Esquiva',
    description: 'Tus brasas se curvan suavemente hacia el enemigo más cercano.',
    rarity: 'epico',
    color: '#14B8A6',
    accent: '#99F6E4',
    shopPrice: 22,
  },
  wide_lens: {
    id: 'wide_lens',
    name: 'Lupa Ancha',
    subtitle: 'Disparo Abanico · +20% Vel. Proyectil',
    description: 'Añade proyectiles en abanico y acelera el vuelo de tus disparos.',
    rarity: 'raro',
    color: '#60A5FA',
    accent: '#DBEAFE',
    shopPrice: 18,
  },
};

export const ALL_ITEM_IDS = Object.keys(ITEM_CATALOG) as ItemId[];

export function recalculateStats(
  level: number,
  items: ItemId[],
  focusSashConsumed = false
): PlayerStats {
  const stage = getEvolutionStage(level);

  let maxHp = 6 + (level - 1) * 1;
  let damage = 3.5 + (level - 1) * 0.55;
  let fireRate = 3.2 + (level - 1) * 0.14;
  let shotSpeed = 320 + (level - 1) * 8;
  let moveSpeed = 186 + (level - 1) * 3;
  let range = 275 + (level - 1) * 10;
  let critChance = 0.08 + (level - 1) * 0.01;
  let piercing = false;
  let homing = false;
  let burnOnHit = false;
  let splitShots = 1;
  let dodgeChance = 0;
  let hasFocusSash = false;
  let flying = false;

  if (stage === 'charmeleon') {
    maxHp += 2;
    damage *= 1.18;
    fireRate *= 1.08;
    moveSpeed += 12;
  } else if (stage === 'charizard') {
    maxHp += 4;
    damage *= 1.38;
    fireRate *= 1.15;
    moveSpeed += 22;
    range += 45;
    flying = true;
  }

  for (const id of items) {
    switch (id) {
      case 'charcoal':
        damage *= 1.35;
        burnOnHit = true;
        break;
      case 'choice_specs':
        damage *= 1.2;
        fireRate *= 0.9;
        splitShots = Math.min(4, splitShots + 1);
        break;
      case 'scope_lens':
        critChance += 0.25;
        range *= 1.25;
        break;
      case 'quick_claw':
        fireRate *= 1.3;
        moveSpeed *= 1.15;
        break;
      case 'dragon_fang':
        piercing = true;
        damage *= 1.25;
        break;
      case 'leftovers':
        maxHp += 4;
        break;
      case 'flame_orb':
        burnOnHit = true;
        fireRate *= 1.2;
        break;
      case 'focus_sash':
        maxHp += 2;
        if (!focusSashConsumed) hasFocusSash = true;
        break;
      case 'bright_powder':
        homing = true;
        dodgeChance = Math.min(0.45, dodgeChance + 0.12);
        break;
      case 'wide_lens':
        splitShots = Math.min(4, splitShots + 1);
        shotSpeed *= 1.2;
        break;
    }
  }

  return {
    maxHp: Math.round(maxHp),
    damage: Number(damage.toFixed(2)),
    fireRate: Number(Math.min(9.5, fireRate).toFixed(2)),
    shotSpeed: Math.round(shotSpeed),
    moveSpeed: Math.round(Math.min(315, moveSpeed)),
    range: Math.round(range),
    critChance: Math.min(0.75, critChance),
    piercing,
    homing,
    burnOnHit,
    splitShots,
    dodgeChance,
    hasFocusSash,
    flying,
  };
}

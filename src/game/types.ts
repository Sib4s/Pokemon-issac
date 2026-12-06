export const TILE_SIZE = 48;
export const ROOM_COLS = 15;
export const ROOM_ROWS = 9;
export const CANVAS_W = TILE_SIZE * ROOM_COLS; // 720
export const CANVAS_H = TILE_SIZE * ROOM_ROWS; // 432

export type Direction = 'up' | 'down' | 'left' | 'right';
export type BiomeId = 'ice' | 'electric' | 'volcanic';
export type EvolutionStage = 'charmander' | 'charmeleon' | 'charizard';

export type RoomType =
  | 'start'
  | 'combat'
  | 'treasure'
  | 'shop'
  | 'secret'
  | 'super_secret'
  | 'event_ambush'
  | 'event_fog'
  | 'event_alpha'
  | 'boss';

export type TileType =
  | 'floor'
  | 'wall'
  | 'rock'
  | 'crystal'
  | 'pit'
  | 'lava'
  | 'ice'
  | 'spikes'
  | 'coil';

export type EnemyKind =
  | 'gastly'
  | 'zubat'
  | 'geodude'
  | 'shellder'
  | 'golbat'
  | 'voltorb'
  | 'magnemite'
  | 'electabuzz'
  | 'haunter'
  | 'slugma'
  | 'houndour'
  | 'rhydon'
  | 'magmar'
  | 'ember_minion';

export type BossKind = 'articuno' | 'zapdos' | 'moltres';

export type ItemId =
  | 'charcoal'
  | 'choice_specs'
  | 'scope_lens'
  | 'quick_claw'
  | 'dragon_fang'
  | 'leftovers'
  | 'flame_orb'
  | 'focus_sash'
  | 'bright_powder'
  | 'wide_lens';

export interface ItemDef {
  id: ItemId;
  name: string;
  subtitle: string;
  description: string;
  rarity: 'comun' | 'raro' | 'epico';
  color: string;
  accent: string;
  shopPrice: number;
}

export interface KeyBindings {
  moveUp: string;
  moveDown: string;
  moveLeft: string;
  moveRight: string;
  shootUp: string;
  shootDown: string;
  shootLeft: string;
  shootRight: string;
  dash: string;
  claw: string;
  bomb: string;
  special: string;
}

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  moveUp: 'KeyW',
  moveDown: 'KeyS',
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  shootUp: 'ArrowUp',
  shootDown: 'ArrowDown',
  shootLeft: 'ArrowLeft',
  shootRight: 'ArrowRight',
  dash: 'Space',
  claw: 'ShiftLeft',
  bomb: 'KeyE',
  special: 'KeyQ',
};

export interface PlayerStats {
  maxHp: number;
  damage: number;
  fireRate: number; // shots/sec
  shotSpeed: number; // px/sec
  moveSpeed: number; // px/sec
  range: number; // px
  critChance: number;
  piercing: boolean;
  homing: boolean;
  burnOnHit: boolean;
  splitShots: number; // 1 = single, 2 = twin, 3 = triple spread
  dodgeChance: number;
  hasFocusSash: boolean;
  flying: boolean;
}

export interface DoorConnection {
  dir: Direction;
  targetX: number;
  targetY: number;
  targetType: RoomType;
  isSecretWall: boolean;
  opened: boolean;
}

export interface PickupEntity {
  id: number;
  kind: 'xp' | 'heart' | 'coin' | 'bomb' | 'item' | 'shop_item' | 'trapdoor';
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  itemId?: ItemId;
  price?: number;
  bobPhase: number;
  life?: number;
}

export interface EnemyEntity {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  radius: number;
  speed: number;
  flying: boolean;
  facing: Direction;
  aiTimer: number;
  shootCooldown: number;
  shootWindup: number; // > 0 when telegraphing shot (used by Gastly Shoot-Anim)
  animTimer: number;
  hurtTimer: number;
  burnTimer: number;
  burnTick: number;
  alpha: boolean;
  xpValue: number;
  dashVx?: number;
  dashVy?: number;
  dashTimer?: number;
  phaseAlpha?: number;
}

export interface BossEntity {
  kind: BossKind;
  name: string;
  title: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  radius: number;
  phase: 1 | 2 | 3;
  attackTimer: number;
  patternIndex: number;
  stateTimer: number;
  hurtTimer: number;
  burnTimer: number;
  burnTick: number;
  telegraph?: {
    kind: 'dash' | 'beam' | 'ring' | 'feather';
    x: number;
    y: number;
    tx: number;
    ty: number;
    timer: number;
  };
}

export interface ProjectileEntity {
  id: number;
  fromPlayer: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  distTraveled: number;
  maxRange: number;
  piercing: boolean;
  homing: boolean;
  burn: boolean;
  crit: boolean;
  color: string;
  hitIds: Set<number>;
  reflected?: boolean;
  isSpecial?: boolean;
}

export interface BombEntity {
  id: number;
  x: number;
  y: number;
  fuse: number;
  maxFuse: number;
  radius: number;
}

export interface ParticleEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity?: number;
  ring?: boolean;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface RoomData {
  gx: number;
  gy: number;
  type: RoomType;
  templateId: string;
  seed: number;
  tiles: TileType[][];
  doors: Partial<Record<Direction, DoorConnection>>;
  visited: boolean;
  cleared: boolean;
  discovered: boolean;
  enemies: EnemyEntity[];
  boss: BossEntity | null;
  pickups: PickupEntity[];
  ambushWave?: number;
  fogActive?: boolean;
}

export interface FloorData {
  floorNumber: 1 | 2 | 3;
  biome: BiomeId;
  name: string;
  bossKind: BossKind;
  seed: number;
  rooms: Map<string, RoomData>;
  startKey: string;
  bossKey: string;
  currentKey: string;
}

export interface MinimapRoom {
  gx: number;
  gy: number;
  type: RoomType;
  visited: boolean;
  cleared: boolean;
  discovered: boolean;
  current: boolean;
}

export interface HUDState {
  mode: 'playing' | 'paused' | 'victory' | 'gameover';
  isLabMode: boolean;
  floorNumber: 1 | 2 | 3;
  floorName: string;
  biome: BiomeId;
  roomType: RoomType;
  roomCleared: boolean;
  hp: number;
  maxHp: number;
  level: number;
  xp: number;
  xpForCurrentLevel: number;
  xpForNextLevel: number;
  evolution: EvolutionStage;
  coins: number;
  bombs: number;
  items: ItemId[];
  stats: PlayerStats;
  cooldowns: {
    dash: number;
    dashMax: number;
    claw: number;
    clawMax: number;
    special: number;
    specialMax: number;
  };
  unlockedAbilities: {
    dash: boolean;
    claw: boolean;
    smoke: boolean;
    inferno: boolean;
  };
  boss: {
    name: string;
    title: string;
    hp: number;
    maxHp: number;
    phase: number;
  } | null;
  banner: {
    title: string;
    subtitle: string;
    accent: string;
  } | null;
  minimap: MinimapRoom[];
  runStats: {
    kills: number;
    roomsCleared: number;
    timeSec: number;
    seed: number;
  };
}

export type SpriteSlotId =
  | 'charmander'
  | 'charmeleon'
  | 'charizard'
  | 'gastly'
  | 'articuno'
  | 'zapdos'
  | 'moltres'
  | 'enemy_generic';

export interface SpriteAssetRecord {
  slotId: SpriteSlotId;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  cols: number;
  rows: number;
  fps: number;
  scale: number;
  footOffsetY: number;
  autoFlipX: boolean;
  qualityScore: number;
  verdict: 'optimo' | 'aceptable' | 'revisar';
  warnings: string[];
  updatedAt: number;
}

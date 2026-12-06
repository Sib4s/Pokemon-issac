import {
  BiomeId,
  Direction,
  ROOM_COLS,
  ROOM_ROWS,
  RoomType,
  TILE_SIZE,
  TileType,
} from './types';

export interface RoomTemplate {
  id: string;
  label: string;
  tags: ('combat' | 'start' | 'treasure' | 'shop' | 'secret' | 'boss' | 'event')[];
  // 7 rows x 13 cols inner grid:
  // '.' floor, 'R' rock, 'C' crystal/pillar, 'P' pit/lava, 'I' ice, 'S' spikes, 'T' tesla coil
  rows: string[];
}

export const ROOM_TEMPLATES: RoomTemplate[] = [
  {
    id: 'open_sanctum',
    label: 'Cámara Abierta',
    tags: ['start', 'boss', 'combat'],
    rows: [
      '.............',
      '.............',
      '.............',
      '.............',
      '.............',
      '.............',
      '.............',
    ],
  },
  {
    id: 'four_pillars',
    label: 'Cuatro Pilares',
    tags: ['combat', 'boss'],
    rows: [
      '.............',
      '..R.......R..',
      '.............',
      '.............',
      '.............',
      '..R.......R..',
      '.............',
    ],
  },
  {
    id: 'cross_fortress',
    label: 'Bastión en Cruz',
    tags: ['combat', 'event'],
    rows: [
      '.............',
      '....R...R....',
      '...R.....R...',
      '.............',
      '...R.....R...',
      '....R...R....',
      '.............',
    ],
  },
  {
    id: 'twin_chasms',
    label: 'Fosas Gemelas',
    tags: ['combat'],
    rows: [
      '.............',
      '..PPP...PPP..',
      '..P.......P..',
      '.............',
      '..P.......P..',
      '..PPP...PPP..',
      '.............',
    ],
  },
  {
    id: 'center_diamond',
    label: 'Diamante Central',
    tags: ['combat', 'event'],
    rows: [
      '.............',
      '......R......',
      '.....RCR.....',
      '....R...R....',
      '.....RCR.....',
      '......R......',
      '.............',
    ],
  },
  {
    id: 'glacier_rink',
    label: 'Pista Glacial',
    tags: ['combat'],
    rows: [
      '.............',
      '..IIIIIIIII..',
      '..I..R.R..I..',
      '..I.......I..',
      '..I..R.R..I..',
      '..IIIIIIIII..',
      '.............',
    ],
  },
  {
    id: 'spike_corridor',
    label: 'Corredor de Pinchos',
    tags: ['combat'],
    rows: [
      '.............',
      '...S..R..S...',
      '...S.....S...',
      '.....C.C.....',
      '...S.....S...',
      '...S..R..S...',
      '.............',
    ],
  },
  {
    id: 'tesla_grid',
    label: 'Red de Bobinas',
    tags: ['combat', 'event'],
    rows: [
      '.............',
      '...T.....T...',
      '......R......',
      '....R...R....',
      '......R......',
      '...T.....T...',
      '.............',
    ],
  },
  {
    id: 'lava_bridges',
    label: 'Puentes de Magma',
    tags: ['combat'],
    rows: [
      '.............',
      '.PPPPP.PPPPP.',
      '.P.........P.',
      '.............',
      '.P.........P.',
      '.PPPPP.PPPPP.',
      '.............',
    ],
  },
  {
    id: 'corner_bunkers',
    label: 'Búnkeres de Esquina',
    tags: ['combat', 'event'],
    rows: [
      '.............',
      '.RR.......RR.',
      '.R...CCC...R.',
      '.............',
      '.R...CCC...R.',
      '.RR.......RR.',
      '.............',
    ],
  },
  {
    id: 'diagonal_slalom',
    label: 'Slalom Diagonal',
    tags: ['combat'],
    rows: [
      '.............',
      '..R..........',
      '...R....C....',
      '......R......',
      '....C....R...',
      '..........R..',
      '.............',
    ],
  },
  {
    id: 'island_arena',
    label: 'Isla Central',
    tags: ['combat', 'event'],
    rows: [
      '.............',
      '...PP...PP...',
      '..P.......P..',
      '.....R.R.....',
      '..P.......P..',
      '...PP...PP...',
      '.............',
    ],
  },
  {
    id: 'broken_columns',
    label: 'Columnas Rotas',
    tags: ['combat'],
    rows: [
      '.............',
      '..C..R.R..C..',
      '.............',
      '..R.......R..',
      '.............',
      '..C..R.R..C..',
      '.............',
    ],
  },
  {
    id: 'ghost_gallery',
    label: 'Galería Espectral',
    tags: ['combat', 'event'],
    rows: [
      '.............',
      '..R.R...R.R..',
      '......P......',
      '...R..P..R...',
      '......P......',
      '..R.R...R.R..',
      '.............',
    ],
  },
  {
    id: 'treasure_pedestal',
    label: 'Altar del Tesoro',
    tags: ['treasure'],
    rows: [
      '.............',
      '..C.......C..',
      '.............',
      '.............',
      '.............',
      '..C.......C..',
      '.............',
    ],
  },
  {
    id: 'pokemart_hall',
    label: 'Sala PokéMart',
    tags: ['shop'],
    rows: [
      '.............',
      '.C.........C.',
      '.............',
      '.............',
      '.............',
      '.C.........C.',
      '.............',
    ],
  },
  {
    id: 'secret_vault',
    label: 'Cámara Secreta',
    tags: ['secret'],
    rows: [
      '.............',
      '.RR.......RR.',
      '.R.........R.',
      '.............',
      '.R.........R.',
      '.RR.......RR.',
      '.............',
    ],
  },
  {
    id: 'ambush_ring',
    label: 'Anillo de Emboscada',
    tags: ['event', 'combat'],
    rows: [
      '.............',
      '...R.....R...',
      '..R.......R..',
      '.............',
      '..R.......R..',
      '...R.....R...',
      '.............',
    ],
  },
  {
    id: 'boss_sanctum',
    label: 'Santuario del Jefe',
    tags: ['boss'],
    rows: [
      '.............',
      '.C.........C.',
      '.............',
      '.............',
      '.............',
      '.C.........C.',
      '.............',
    ],
  },
];

// Door tile positions on the outer 15x9 border
export const DOOR_TILES: Record<Direction, { col: number; row: number }> = {
  up: { col: 7, row: 0 },
  down: { col: 7, row: 8 },
  left: { col: 0, row: 4 },
  right: { col: 14, row: 4 },
};

// Enforce a 2.5-tile safe zone around all 4 door entrances so players never spawn into rocks/hazards
export function isInsideDoorSafeZone(col: number, row: number): boolean {
  const doors = Object.values(DOOR_TILES);
  for (const d of doors) {
    const dx = col - d.col;
    const dy = row - d.row;
    if (Math.hypot(dx, dy) < 2.55) {
      return true;
    }
  }
  return false;
}

export function buildRoomGrid(
  template: RoomTemplate,
  biome: BiomeId,
  roomType: RoomType
): TileType[][] {
  const grid: TileType[][] = Array.from({ length: ROOM_ROWS }, (_, r) =>
    Array.from({ length: ROOM_COLS }, (_, c) =>
      r === 0 || r === ROOM_ROWS - 1 || c === 0 || c === ROOM_COLS - 1
        ? 'wall'
        : 'floor'
    )
  );

  for (let ir = 0; ir < 7; ir++) {
    const rowStr = template.rows[ir] || '.............';
    for (let ic = 0; ic < 13; ic++) {
      const col = ic + 1;
      const row = ir + 1;
      if (isInsideDoorSafeZone(col, row)) {
        grid[row][col] = 'floor';
        continue;
      }
      const ch = rowStr[ic] || '.';
      let tile: TileType = 'floor';
      if (ch === 'R') tile = 'rock';
      else if (ch === 'C') tile = 'crystal';
      else if (ch === 'P') tile = biome === 'volcanic' ? 'lava' : 'pit';
      else if (ch === 'I') tile = biome === 'ice' ? 'ice' : biome === 'volcanic' ? 'lava' : 'floor';
      else if (ch === 'S') tile = 'spikes';
      else if (ch === 'T') tile = biome === 'electric' ? 'coil' : 'rock';

      if (roomType === 'start' || roomType === 'treasure' || roomType === 'shop') {
        if (tile === 'pit' || tile === 'lava' || tile === 'spikes' || tile === 'coil') {
          tile = 'floor';
        }
      }
      grid[row][col] = tile;
    }
  }

  return grid;
}

export function isTileWalkable(tile: TileType, flying: boolean): boolean {
  if (tile === 'wall') return false;
  if (flying) return true;
  return tile === 'floor' || tile === 'ice' || tile === 'spikes';
}

export function isTileSolidToShots(tile: TileType): boolean {
  return tile === 'wall' || tile === 'rock' || tile === 'crystal' || tile === 'coil';
}

// BFS nearest walkable pixel so loot dropped over pits/lava always slides to safe ground
export function findNearestWalkablePixel(
  tiles: TileType[][],
  px: number,
  py: number
): { x: number; y: number } {
  const startCol = Math.max(1, Math.min(ROOM_COLS - 2, Math.floor(px / TILE_SIZE)));
  const startRow = Math.max(1, Math.min(ROOM_ROWS - 2, Math.floor(py / TILE_SIZE)));

  if (isTileWalkable(tiles[startRow][startCol], false) && tiles[startRow][startCol] !== 'spikes') {
    return { x: px, y: py };
  }

  const visited = new Set<string>();
  const queue: Array<{ c: number; r: number }> = [{ c: startCol, r: startRow }];
  visited.add(`${startCol},${startRow}`);

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const t = tiles[cur.r]?.[cur.c];
    if (t && isTileWalkable(t, false) && t !== 'spikes') {
      return {
        x: (cur.c + 0.5) * TILE_SIZE,
        y: (cur.r + 0.5) * TILE_SIZE,
      };
    }
    for (const [dc, dr] of dirs) {
      const nc = cur.c + dc;
      const nr = cur.r + dr;
      if (nc >= 1 && nc <= ROOM_COLS - 2 && nr >= 1 && nr <= ROOM_ROWS - 2) {
        const key = `${nc},${nr}`;
        if (!visited.has(key)) {
          visited.add(key);
          queue.push({ c: nc, r: nr });
        }
      }
    }
  }

  return { x: 7.5 * TILE_SIZE, y: 4.5 * TILE_SIZE };
}

import { mulberry32 } from './dungeonGenerator';
import { DOOR_TILES } from './roomTemplates';
import {
  BiomeId,
  CANVAS_H,
  CANVAS_W,
  Direction,
  DoorConnection,
  ROOM_COLS,
  ROOM_ROWS,
  RoomData,
  RoomType,
  TILE_SIZE,
  TileType,
} from './types';

interface BiomePalette {
  bgVoid: string;
  floorA: string;
  floorB: string;
  floorSeam: string;
  floorHighlight: string;
  floorCrack: string;
  wallTop: string;
  wallTopHighlight: string;
  wallFace: string;
  wallFaceDark: string;
  wallBrickLine: string;
  wallTrim: string;
  rockTop: string;
  rockMid: string;
  rockDark: string;
  rockOutline: string;
  crystalTop: string;
  crystalMid: string;
  crystalDark: string;
  pitRim: string;
  pitWall: string;
  pitAbyss: string;
  torchGlow: string;
  torchCore: string;
  torchMid: string;
  accentDim: string;
}

// Strict 60-30-10 dark-floor palette so player fire & crimson/magenta enemy bullets always pop
const BIOME_PALETTES: Record<BiomeId, BiomePalette> = {
  ice: {
    bgVoid: '#090D16',
    floorA: '#162033',
    floorB: '#131C2D',
    floorSeam: '#0E1524',
    floorHighlight: '#1E2D45',
    floorCrack: '#0B101C',
    wallTop: '#243550',
    wallTopHighlight: '#364F75',
    wallFace: '#1B2940',
    wallFaceDark: '#121C2E',
    wallBrickLine: '#0D1524',
    wallTrim: '#2D4263',
    rockTop: '#54739A',
    rockMid: '#375072',
    rockDark: '#21334C',
    rockOutline: '#0D1422',
    crystalTop: '#7DD3FC',
    crystalMid: '#38BDF8',
    crystalDark: '#0369A1',
    pitRim: '#243652',
    pitWall: '#0E1726',
    pitAbyss: '#060A12',
    torchGlow: 'rgba(56, 189, 248, 0.14)',
    torchCore: '#E0F2FE',
    torchMid: '#38BDF8',
    accentDim: '#38BDF8',
  },
  electric: {
    bgVoid: '#0A0D14',
    floorA: '#181E2B',
    floorB: '#141925',
    floorSeam: '#0D111A',
    floorHighlight: '#232C3F',
    floorCrack: '#0B0F17',
    wallTop: '#2B3548',
    wallTopHighlight: '#3E4C66',
    wallFace: '#1F2737',
    wallFaceDark: '#141A26',
    wallBrickLine: '#0D111B',
    wallTrim: '#524926',
    rockTop: '#56647B',
    rockMid: '#3C4759',
    rockDark: '#242B38',
    rockOutline: '#0C1018',
    crystalTop: '#FDE047',
    crystalMid: '#CA8A04',
    crystalDark: '#713F12',
    pitRim: '#323C4F',
    pitWall: '#10141F',
    pitAbyss: '#06080E',
    torchGlow: 'rgba(250, 204, 21, 0.13)',
    torchCore: '#FEF9C3',
    torchMid: '#FACC15',
    accentDim: '#FACC15',
  },
  volcanic: {
    bgVoid: '#0C0A0C',
    floorA: '#1E181A',
    floorB: '#191416',
    floorSeam: '#110D0F',
    floorHighlight: '#292124',
    floorCrack: '#0D090B',
    wallTop: '#332629',
    wallTopHighlight: '#47363A',
    wallFace: '#251C1F',
    wallFaceDark: '#171113',
    wallBrickLine: '#100B0D',
    wallTrim: '#4A2B26',
    rockTop: '#594548',
    rockMid: '#3F3033',
    rockDark: '#261C1E',
    rockOutline: '#0F0A0B',
    crystalTop: '#64748B',
    crystalMid: '#334155',
    crystalDark: '#1E293B',
    pitRim: '#4A2B26',
    pitWall: '#241311',
    pitAbyss: '#120807',
    torchGlow: 'rgba(249, 115, 22, 0.15)',
    torchCore: '#FEF08A',
    torchMid: '#F97316',
    accentDim: '#F97316',
  },
};

interface CachedRoomCanvas {
  key: string;
  canvas: HTMLCanvasElement;
}

export class EnvironmentRenderer {
  private cache: CachedRoomCanvas | null = null;

  public invalidate() {
    this.cache = null;
  }

  private buildCacheKey(room: RoomData, biome: BiomeId): string {
    const tileHash = room.tiles.map((r) => r.join('')).join('|');
    const doorHash = (['up', 'down', 'left', 'right'] as Direction[])
      .map((d) => {
        const conn = room.doors[d];
        return conn ? `${d}:${conn.targetType}:${conn.isSecretWall ? 'S' : 'N'}:${conn.opened ? '1' : '0'}` : `${d}:0`;
      })
      .join(',');
    return `${biome}:${room.gx},${room.gy}:${room.seed}:${doorHash}:${tileHash}`;
  }

  public renderStaticAndDynamic(
    ctx: CanvasRenderingContext2D,
    room: RoomData,
    biome: BiomeId,
    time: number
  ) {
    const key = this.buildCacheKey(room, biome);
    if (!this.cache || this.cache.key !== key) {
      const off = document.createElement('canvas');
      off.width = CANVAS_W;
      off.height = CANVAS_H;
      const octx = off.getContext('2d')!;
      octx.imageSmoothingEnabled = false;
      this.bakeStaticRoom(octx, room, biome);
      this.cache = { key, canvas: off };
    }

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.cache.canvas, 0, 0);

    // Dynamic animated tiles (lava, coils, ice glint) + torches + doors + rim vignette
    this.renderAnimatedTiles(ctx, room, biome, time);
    this.renderWallTorches(ctx, room, biome, time);
    this.renderDoors(ctx, room, biome, time);
    this.renderRoomDecorOverlay(ctx, room, biome, time);
  }

  private bakeStaticRoom(
    ctx: CanvasRenderingContext2D,
    room: RoomData,
    biome: BiomeId
  ) {
    const pal = BIOME_PALETTES[biome];
    const rng = mulberry32(room.seed ^ 0x9e3779b9);

    ctx.fillStyle = pal.bgVoid;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // 1. Floor tiles with crisp pixel-art flagstones, subtle seam bevels & deterministic decals
    for (let r = 1; r < ROOM_ROWS - 1; r++) {
      for (let c = 1; c < ROOM_COLS - 1; c++) {
        const x = c * TILE_SIZE;
        const y = r * TILE_SIZE;
        const alt = (r + c) % 2 === 0;
        ctx.fillStyle = alt ? pal.floorA : pal.floorB;
        ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

        // Flagstone mortar border (2px pixel blocks)
        ctx.fillStyle = pal.floorSeam;
        ctx.fillRect(x, y, TILE_SIZE, 2);
        ctx.fillRect(x, y, 2, TILE_SIZE);

        // Subtle inner highlight top-left
        ctx.fillStyle = pal.floorHighlight;
        ctx.fillRect(x + 2, y + 2, TILE_SIZE - 6, 2);
        ctx.fillRect(x + 2, y + 2, 2, TILE_SIZE - 6);

        // Biome-specific tile detailing
        const roll = rng();
        if (biome === 'ice') {
          if (roll < 0.28) {
            // Frost fleck / hairline ice vein
            ctx.fillStyle = 'rgba(147, 197, 253, 0.14)';
            ctx.fillRect(x + 10 + Math.floor(rng() * 18), y + 12 + Math.floor(rng() * 16), 8, 2);
            ctx.fillRect(x + 14 + Math.floor(rng() * 14), y + 14 + Math.floor(rng() * 14), 4, 2);
          } else if (roll < 0.44) {
            ctx.fillStyle = pal.floorCrack;
            ctx.fillRect(x + 18, y + 20, 10, 2);
            ctx.fillRect(x + 26, y + 22, 2, 6);
          }
        } else if (biome === 'electric') {
          // Corner rivets on metal deck plates
          ctx.fillStyle = '#0B0F17';
          ctx.fillRect(x + 5, y + 5, 2, 2);
          ctx.fillRect(x + TILE_SIZE - 7, y + 5, 2, 2);
          ctx.fillRect(x + 5, y + TILE_SIZE - 7, 2, 2);
          ctx.fillRect(x + TILE_SIZE - 7, y + TILE_SIZE - 7, 2, 2);
          if (roll < 0.25) {
            // Recessed vent slits
            ctx.fillStyle = pal.floorSeam;
            for (let s = 0; s < 3; s++) {
              ctx.fillRect(x + 14, y + 16 + s * 6, 20, 2);
            }
          }
        } else {
          // Volcanic basalt stone cracks & tiny ash pebbles
          if (roll < 0.35) {
            ctx.fillStyle = pal.floorCrack;
            const cx = x + 10 + Math.floor(rng() * 16);
            const cy = y + 12 + Math.floor(rng() * 14);
            ctx.fillRect(cx, cy, 10, 2);
            ctx.fillRect(cx + 8, cy + 2, 6, 2);
          } else if (roll < 0.48) {
            ctx.fillStyle = '#2E2224';
            ctx.fillRect(x + 16, y + 28, 4, 4);
            ctx.fillRect(x + 28, y + 16, 4, 2);
          }
        }
      }
    }

    // Subtle start room floor rune / tutorial crest in center
    if (room.type === 'start') {
      this.drawStartFloorEmblem(ctx, biome);
    } else if (room.type === 'boss') {
      this.drawBossFloorEmblem(ctx, biome);
    } else if (room.type === 'shop') {
      this.drawShopFloorMat(ctx);
    } else if (room.type === 'treasure') {
      this.drawTreasureFloorCarpet(ctx);
    }

    // 2. 2.5D Perimeter Walls (Beveled top cornice, masonry facade, baseboard, drop shadows)
    this.drawPerimeterWalls(ctx, room, biome, pal, rng);

    // 3. Static Obstacles & Floor Hazards
    for (let r = 1; r < ROOM_ROWS - 1; r++) {
      for (let c = 1; c < ROOM_COLS - 1; c++) {
        const tile = room.tiles[r][c];
        if (tile === 'floor') continue;
        const x = c * TILE_SIZE;
        const y = r * TILE_SIZE;
        this.drawStaticTile(ctx, tile, x, y, biome, pal, (r * 31 + c * 17 + room.seed) % 97);
      }
    }

    // 4. Subtle Secret Wall Cracks on walls adjacent to unopened secret/super_secret rooms
    this.drawSecretWallCracks(ctx, room, pal);
  }

  private drawStartFloorEmblem(ctx: CanvasRenderingContext2D, biome: BiomeId) {
    const cx = CANVAS_W / 2;
    const cy = CANVAS_H / 2;
    ctx.save();
    ctx.strokeStyle = biome === 'ice' ? 'rgba(56,189,248,0.16)' : biome === 'electric' ? 'rgba(250,204,21,0.14)' : 'rgba(249,115,22,0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 46, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 46, cy);
    ctx.lineTo(cx - 14, cy);
    ctx.moveTo(cx + 14, cy);
    ctx.lineTo(cx + 46, cy);
    ctx.stroke();
    ctx.restore();
  }

  private drawBossFloorEmblem(ctx: CanvasRenderingContext2D, biome: BiomeId) {
    const cx = CANVAS_W / 2;
    const cy = CANVAS_H / 2;
    ctx.save();
    ctx.strokeStyle = biome === 'ice' ? 'rgba(125,211,252,0.15)' : biome === 'electric' ? 'rgba(253,224,71,0.14)' : 'rgba(239,68,68,0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawShopFloorMat(ctx: CanvasRenderingContext2D) {
    ctx.fillStyle = 'rgba(37, 99, 235, 0.16)';
    ctx.fillRect(4 * TILE_SIZE, 3.5 * TILE_SIZE, 7 * TILE_SIZE, 2 * TILE_SIZE);
    ctx.strokeStyle = 'rgba(96, 165, 250, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(4 * TILE_SIZE + 2, 3.5 * TILE_SIZE + 2, 7 * TILE_SIZE - 4, 2 * TILE_SIZE - 4);
  }

  private drawTreasureFloorCarpet(ctx: CanvasRenderingContext2D) {
    const cx = 7.5 * TILE_SIZE;
    const cy = 4.5 * TILE_SIZE;
    ctx.fillStyle = 'rgba(245, 158, 11, 0.15)';
    ctx.fillRect(cx - 44, cy - 36, 88, 72);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.38)';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - 42, cy - 34, 84, 68);
  }

  private drawPerimeterWalls(
    ctx: CanvasRenderingContext2D,
    _room: RoomData,
    biome: BiomeId,
    pal: BiomePalette,
    rng: () => number
  ) {
    // Inner wall drop shadow onto floor for strong 2.5D depth (Isaac feel)
    ctx.fillStyle = 'rgba(4, 6, 12, 0.42)';
    ctx.fillRect(TILE_SIZE, TILE_SIZE, CANVAS_W - TILE_SIZE * 2, 12); // Top wall shadow
    ctx.fillRect(TILE_SIZE, TILE_SIZE, 8, CANVAS_H - TILE_SIZE * 2); // Left wall shadow
    ctx.fillRect(CANVAS_W - TILE_SIZE - 8, TILE_SIZE, 8, CANVAS_H - TILE_SIZE * 2); // Right wall shadow

    // TOP WALL (row 0): 14px top cornice + 28px brick face + 6px baseboard trim
    for (let c = 0; c < ROOM_COLS; c++) {
      const x = c * TILE_SIZE;
      // Top ledge
      ctx.fillStyle = pal.wallTop;
      ctx.fillRect(x, 0, TILE_SIZE, 14);
      ctx.fillStyle = pal.wallTopHighlight;
      ctx.fillRect(x, 12, TILE_SIZE, 2);

      // Front masonry facade
      ctx.fillStyle = pal.wallFace;
      ctx.fillRect(x, 14, TILE_SIZE, 28);
      ctx.fillStyle = pal.wallFaceDark;
      ctx.fillRect(x, 34, TILE_SIZE, 8);

      // Baseboard trim
      ctx.fillStyle = pal.wallTrim;
      ctx.fillRect(x, 42, TILE_SIZE, 4);
      ctx.fillStyle = pal.wallBrickLine;
      ctx.fillRect(x, 46, TILE_SIZE, 2);

      // Brick / panel seams
      ctx.fillStyle = pal.wallBrickLine;
      if (biome === 'electric') {
        ctx.fillRect(x, 14, 2, 28);
        ctx.fillRect(x + 24, 14, 2, 28);
        // Subtle hazard tick on baseboard
        if (c > 0 && c < ROOM_COLS - 1 && c % 2 === 0) {
          ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
          ctx.fillRect(x + 8, 43, 12, 2);
        }
      } else {
        ctx.fillRect(x, 26, TILE_SIZE, 2);
        ctx.fillRect(x + 12, 14, 2, 12);
        ctx.fillRect(x + 36, 14, 2, 12);
        ctx.fillRect(x + 24, 26, 2, 16);
      }

      // Ice icicles along top wall ledge
      if (biome === 'ice' && c > 0 && c < ROOM_COLS - 1 && c !== 7 && rng() < 0.65) {
        const ix = x + 10 + Math.floor(rng() * 20);
        ctx.fillStyle = '#7DD3FC';
        ctx.fillRect(ix, 14, 4, 6);
        ctx.fillRect(ix + 1, 20, 2, 4);
        ctx.fillStyle = '#E0F2FE';
        ctx.fillRect(ix, 14, 2, 4);
      }
      // Volcanic ember fissure near baseboard
      if (biome === 'volcanic' && c > 0 && c < ROOM_COLS - 1 && c !== 7 && rng() < 0.35) {
        ctx.fillStyle = 'rgba(234, 88, 12, 0.35)';
        ctx.fillRect(x + 14, 38, 14, 2);
      }
    }

    // BOTTOM WALL (row 8): 6px inner shadow rim + 14px beveled top + 28px dark outer facade
    for (let c = 0; c < ROOM_COLS; c++) {
      const x = c * TILE_SIZE;
      const y = (ROOM_ROWS - 1) * TILE_SIZE;
      ctx.fillStyle = pal.wallBrickLine;
      ctx.fillRect(x, y, TILE_SIZE, 4);
      ctx.fillStyle = pal.wallTopHighlight;
      ctx.fillRect(x, y + 4, TILE_SIZE, 2);
      ctx.fillStyle = pal.wallTop;
      ctx.fillRect(x, y + 6, TILE_SIZE, 16);
      ctx.fillStyle = pal.wallFaceDark;
      ctx.fillRect(x, y + 22, TILE_SIZE, 26);

      ctx.fillStyle = pal.wallBrickLine;
      ctx.fillRect(x + 24, y + 6, 2, 16);
      ctx.fillRect(x, y + 22, TILE_SIZE, 2);
    }

    // LEFT & RIGHT SIDE WALLS (rows 1..7)
    for (let r = 1; r < ROOM_ROWS - 1; r++) {
      const y = r * TILE_SIZE;
      // Left wall (col 0)
      ctx.fillStyle = pal.wallFaceDark;
      ctx.fillRect(0, y, 24, TILE_SIZE);
      ctx.fillStyle = pal.wallTop;
      ctx.fillRect(24, y, 16, TILE_SIZE);
      ctx.fillStyle = pal.wallTopHighlight;
      ctx.fillRect(38, y, 2, TILE_SIZE);
      ctx.fillStyle = pal.wallTrim;
      ctx.fillRect(40, y, 6, TILE_SIZE);
      ctx.fillStyle = pal.wallBrickLine;
      ctx.fillRect(46, y, 2, TILE_SIZE);
      ctx.fillRect(0, y + 24, 46, 2);

      // Right wall (col 14)
      const rx = (ROOM_COLS - 1) * TILE_SIZE;
      ctx.fillStyle = pal.wallBrickLine;
      ctx.fillRect(rx, y, 2, TILE_SIZE);
      ctx.fillStyle = pal.wallTrim;
      ctx.fillRect(rx + 2, y, 6, TILE_SIZE);
      ctx.fillStyle = pal.wallTopHighlight;
      ctx.fillRect(rx + 8, y, 2, TILE_SIZE);
      ctx.fillStyle = pal.wallTop;
      ctx.fillRect(rx + 10, y, 16, TILE_SIZE);
      ctx.fillStyle = pal.wallFaceDark;
      ctx.fillRect(rx + 26, y, 22, TILE_SIZE);
      ctx.fillRect(rx + 2, y + 24, 46, 2);
    }

    // 4 Corner pillar caps for architectural solidity
    const corners = [
      [0, 0],
      [CANVAS_W - TILE_SIZE, 0],
      [0, CANVAS_H - TILE_SIZE],
      [CANVAS_W - TILE_SIZE, CANVAS_H - TILE_SIZE],
    ];
    for (const [cx, cy] of corners) {
      ctx.fillStyle = pal.wallTop;
      ctx.fillRect(cx + 4, cy + 4, TILE_SIZE - 8, TILE_SIZE - 8);
      ctx.strokeStyle = pal.wallBrickLine;
      ctx.lineWidth = 2;
      ctx.strokeRect(cx + 5, cy + 5, TILE_SIZE - 10, TILE_SIZE - 10);
      ctx.fillStyle = pal.wallTopHighlight;
      ctx.fillRect(cx + 8, cy + 8, TILE_SIZE - 16, 3);
    }
  }

  private drawStaticTile(
    ctx: CanvasRenderingContext2D,
    tile: TileType,
    x: number,
    y: number,
    biome: BiomeId,
    pal: BiomePalette,
    variant: number
  ) {
    if (tile === 'rock') {
      // 2.5D contact shadow
      ctx.fillStyle = 'rgba(4, 6, 12, 0.52)';
      ctx.fillRect(x + 6, y + 36, 36, 10);

      if (biome === 'electric') {
        // Bolted industrial crate / barrier block
        ctx.fillStyle = pal.rockOutline;
        ctx.fillRect(x + 4, y + 4, 40, 38);
        ctx.fillStyle = pal.rockDark;
        ctx.fillRect(x + 6, y + 28, 36, 12);
        ctx.fillStyle = pal.rockMid;
        ctx.fillRect(x + 6, y + 6, 36, 24);
        ctx.fillStyle = pal.rockTop;
        ctx.fillRect(x + 8, y + 8, 32, 6);
        // Cross brace & bolts
        ctx.fillStyle = pal.rockOutline;
        ctx.fillRect(x + 10, y + 16, 28, 2);
        ctx.fillRect(x + 10, y + 24, 28, 2);
        ctx.fillStyle = '#94A3B8';
        ctx.fillRect(x + 9, y + 9, 3, 3);
        ctx.fillRect(x + 36, y + 9, 3, 3);
      } else {
        // Beveled 2.5D pixel boulder (glacial granite or porous volcanic rock)
        ctx.fillStyle = pal.rockOutline;
        ctx.fillRect(x + 8, y + 4, 32, 38);
        ctx.fillRect(x + 4, y + 8, 40, 30);

        // Lower shadowed face
        ctx.fillStyle = pal.rockDark;
        ctx.fillRect(x + 6, y + 26, 36, 14);
        // Main boulder body
        ctx.fillStyle = pal.rockMid;
        ctx.fillRect(x + 6, y + 10, 36, 18);
        ctx.fillRect(x + 10, y + 6, 28, 24);
        // Top-left facet highlight
        ctx.fillStyle = pal.rockTop;
        ctx.fillRect(x + 10, y + 8, 22, 8);
        ctx.fillRect(x + 8, y + 12, 10, 8);

        // Deterministic rock crack / frost cap
        ctx.fillStyle = pal.rockOutline;
        if (variant % 2 === 0) {
          ctx.fillRect(x + 22, y + 16, 2, 10);
          ctx.fillRect(x + 24, y + 22, 8, 2);
        } else {
          ctx.fillRect(x + 16, y + 20, 12, 2);
          ctx.fillRect(x + 18, y + 14, 2, 6);
        }
        if (biome === 'ice') {
          ctx.fillStyle = '#BAE6FD';
          ctx.fillRect(x + 12, y + 8, 14, 3);
        } else if (biome === 'volcanic') {
          ctx.fillStyle = '#7C2D12';
          ctx.fillRect(x + 28, y + 28, 4, 4);
        }
      }
    } else if (tile === 'crystal') {
      // Indestructible tall 2.5D pillar/crystal
      ctx.fillStyle = 'rgba(4, 6, 12, 0.55)';
      ctx.fillRect(x + 8, y + 36, 32, 10);

      if (biome === 'ice') {
        // Faceted glacial crystal spire
        ctx.fillStyle = '#082F49';
        ctx.fillRect(x + 12, y + 4, 24, 36);
        ctx.fillRect(x + 8, y + 12, 32, 26);
        ctx.fillStyle = pal.crystalDark;
        ctx.fillRect(x + 10, y + 14, 28, 22);
        ctx.fillStyle = pal.crystalMid;
        ctx.fillRect(x + 14, y + 6, 20, 26);
        ctx.fillStyle = pal.crystalTop;
        ctx.fillRect(x + 16, y + 8, 8, 20);
        ctx.fillStyle = '#F0F9FF';
        ctx.fillRect(x + 18, y + 10, 4, 10);
      } else if (biome === 'electric') {
        // Reinforced yellow-banded generator pillar
        ctx.fillStyle = '#0B0F17';
        ctx.fillRect(x + 8, y + 4, 32, 38);
        ctx.fillStyle = '#334155';
        ctx.fillRect(x + 10, y + 6, 28, 34);
        ctx.fillStyle = pal.crystalMid;
        ctx.fillRect(x + 10, y + 12, 28, 6);
        ctx.fillRect(x + 10, y + 26, 28, 6);
        ctx.fillStyle = pal.crystalTop;
        ctx.fillRect(x + 14, y + 8, 20, 4);
      } else {
        // Dark obsidian volcanic monolith
        ctx.fillStyle = '#09070B';
        ctx.fillRect(x + 10, y + 2, 28, 40);
        ctx.fillStyle = pal.crystalDark;
        ctx.fillRect(x + 12, y + 4, 24, 36);
        ctx.fillStyle = pal.crystalMid;
        ctx.fillRect(x + 14, y + 6, 12, 30);
        ctx.fillStyle = '#94A3B8';
        ctx.fillRect(x + 16, y + 8, 4, 16);
      }
    } else if (tile === 'pit') {
      // Deep chasm with 2.5D lip & cliff depth
      ctx.fillStyle = pal.pitRim;
      ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
      ctx.fillStyle = pal.pitWall;
      ctx.fillRect(x + 3, y + 3, TILE_SIZE - 6, 14);
      ctx.fillStyle = pal.pitAbyss;
      ctx.fillRect(x + 3, y + 15, TILE_SIZE - 6, TILE_SIZE - 18);
      // Cliff strata pixel highlights
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(x + 6, y + 8, 14, 2);
      ctx.fillRect(x + 26, y + 11, 12, 2);
    } else if (tile === 'lava') {
      // Static basalt rim around animated lava
      ctx.fillStyle = pal.pitRim;
      ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
      ctx.fillStyle = '#7C2D12';
      ctx.fillRect(x + 3, y + 3, TILE_SIZE - 6, TILE_SIZE - 6);
    } else if (tile === 'ice') {
      // Reflective ice patch
      ctx.fillStyle = '#1E3A5F';
      ctx.fillRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);
      ctx.fillStyle = '#2A4E7C';
      ctx.fillRect(x + 3, y + 3, TILE_SIZE - 6, TILE_SIZE - 6);
      // Diagonal specular streaks
      ctx.fillStyle = 'rgba(186, 230, 253, 0.35)';
      ctx.fillRect(x + 8, y + 10, 12, 2);
      ctx.fillRect(x + 12, y + 12, 10, 2);
      ctx.fillRect(x + 26, y + 28, 10, 2);
      ctx.fillRect(x + 28, y + 30, 8, 2);
    } else if (tile === 'spikes') {
      // Recessed steel spike plate
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(x + 4, y + 4, 40, 40);
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(x + 6, y + 6, 36, 36);
      const pts = [
        [x + 14, y + 14],
        [x + 34, y + 14],
        [x + 14, y + 34],
        [x + 34, y + 34],
      ];
      for (const [sx, sy] of pts) {
        ctx.fillStyle = '#475569';
        ctx.fillRect(sx - 4, sy - 2, 8, 6);
        ctx.fillStyle = '#CBD5E1';
        ctx.fillRect(sx - 2, sy - 6, 4, 6);
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(sx - 1, sy - 8, 2, 4);
      }
    } else if (tile === 'coil') {
      // Base of Tesla coil (animated top arc drawn in dynamic pass)
      ctx.fillStyle = 'rgba(4, 6, 12, 0.5)';
      ctx.fillRect(x + 8, y + 34, 32, 10);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(x + 10, y + 26, 28, 14);
      ctx.fillStyle = '#475569';
      ctx.fillRect(x + 12, y + 28, 24, 10);
      // Copper coil rings
      ctx.fillStyle = '#B45309';
      ctx.fillRect(x + 16, y + 14, 16, 14);
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(x + 16, y + 16, 16, 2);
      ctx.fillRect(x + 16, y + 20, 16, 2);
      ctx.fillRect(x + 16, y + 24, 16, 2);
    }
  }

  private drawSecretWallCracks(
    ctx: CanvasRenderingContext2D,
    room: RoomData,
    pal: BiomePalette
  ) {
    (['up', 'down', 'left', 'right'] as Direction[]).forEach((dir) => {
      const conn = room.doors[dir];
      if (!conn || !conn.isSecretWall || conn.opened) return;
      const dt = DOOR_TILES[dir];
      const x = dt.col * TILE_SIZE;
      const y = dt.row * TILE_SIZE;

      // Subtle Isaac-style fissure + loose masonry chip on the inner wall face
      ctx.fillStyle = '#07090F';
      if (dir === 'up') {
        ctx.fillRect(x + 22, y + 18, 2, 8);
        ctx.fillRect(x + 24, y + 24, 4, 2);
        ctx.fillRect(x + 26, y + 26, 2, 10);
        ctx.fillRect(x + 18, y + 30, 4, 2);
        // Tiny dust chips at baseboard
        ctx.fillStyle = pal.wallTopHighlight;
        ctx.fillRect(x + 20, y + 44, 3, 2);
        ctx.fillRect(x + 28, y + 45, 2, 2);
      } else if (dir === 'down') {
        ctx.fillRect(x + 22, y + 6, 2, 6);
        ctx.fillRect(x + 24, y + 10, 4, 2);
        ctx.fillRect(x + 26, y + 12, 2, 8);
        ctx.fillStyle = pal.wallTopHighlight;
        ctx.fillRect(x + 19, y + 4, 3, 2);
      } else if (dir === 'left') {
        ctx.fillRect(x + 30, y + 20, 6, 2);
        ctx.fillRect(x + 34, y + 22, 2, 6);
        ctx.fillRect(x + 36, y + 26, 6, 2);
        ctx.fillStyle = pal.wallTopHighlight;
        ctx.fillRect(x + 42, y + 22, 2, 3);
      } else {
        ctx.fillRect(x + 12, y + 20, 6, 2);
        ctx.fillRect(x + 10, y + 22, 2, 6);
        ctx.fillRect(x + 6, y + 26, 6, 2);
        ctx.fillStyle = pal.wallTopHighlight;
        ctx.fillRect(x + 4, y + 22, 2, 3);
      }
    });
  }

  private renderAnimatedTiles(
    ctx: CanvasRenderingContext2D,
    room: RoomData,
    _biome: BiomeId,
    time: number
  ) {
    const frame4 = Math.floor(time * 5) % 4;
    for (let r = 1; r < ROOM_ROWS - 1; r++) {
      for (let c = 1; c < ROOM_COLS - 1; c++) {
        const tile = room.tiles[r][c];
        const x = c * TILE_SIZE;
        const y = r * TILE_SIZE;
        if (tile === 'lava') {
          // Deep controlled volcanic magma (contrast-safe vs bright crimson/magenta enemy shots)
          const pulse = Math.sin(time * 3 + r * 0.9 + c * 0.7) * 0.5 + 0.5;
          ctx.fillStyle = '#9A3412';
          ctx.fillRect(x + 4, y + 4, TILE_SIZE - 8, TILE_SIZE - 8);
          ctx.fillStyle = '#C2410C';
          const shift = Math.floor(pulse * 4);
          ctx.fillRect(x + 8 + shift, y + 10, 14, 6);
          ctx.fillRect(x + 20 - shift, y + 28, 16, 6);
          // Slow pixel magma bubble
          const bub = (frame4 + r + c) % 4;
          if (bub === 1 || bub === 2) {
            ctx.fillStyle = '#FB923C';
            ctx.fillRect(x + 14 + ((r * 7) % 16), y + 16 + ((c * 5) % 14), bub === 2 ? 6 : 4, bub === 2 ? 6 : 4);
            ctx.fillStyle = '#FDE047';
            ctx.fillRect(x + 15 + ((r * 7) % 16), y + 17 + ((c * 5) % 14), 2, 2);
          }
        } else if (tile === 'coil') {
          // Animated electric top orb + crackling spark
          const cx = x + 24;
          const cy = y + 12;
          ctx.fillStyle = '#38BDF8';
          ctx.fillRect(cx - 5, cy - 5, 10, 10);
          ctx.fillStyle = frame4 % 2 === 0 ? '#FEF08A' : '#E0F2FE';
          ctx.fillRect(cx - 3, cy - 3, 6, 6);
          // Crackling sparks
          if ((frame4 + c) % 2 === 0) {
            ctx.fillStyle = '#FACC15';
            ctx.fillRect(cx - 10, cy - 2, 4, 2);
            ctx.fillRect(cx + 6, cy + 1, 4, 2);
          } else {
            ctx.fillStyle = '#7DD3FC';
            ctx.fillRect(cx - 2, cy - 10, 2, 4);
            ctx.fillRect(cx + 6, cy - 6, 3, 2);
          }
        }
      }
    }
  }

  private renderWallTorches(
    ctx: CanvasRenderingContext2D,
    room: RoomData,
    biome: BiomeId,
    time: number
  ) {
    const pal = BIOME_PALETTES[biome];
    const f = Math.floor(time * 8) % 4;
    const flick = Math.sin(time * 11) * 2;

    // 4 mounted sconces on top wall (cols 3, 5, 9, 11) avoiding north door (col 7)
    const torchCols = [3, 5, 9, 11];
    for (let i = 0; i < torchCols.length; i++) {
      const col = torchCols[i];
      const tx = col * TILE_SIZE + 24;
      const ty = 26;

      // Soft ambient glow halo (kept gentle for 100% bullet readability)
      const grad = ctx.createRadialGradient(tx, ty + 6, 4, tx, ty + 6, 44 + flick);
      grad.addColorStop(0, pal.torchGlow);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(tx, ty + 6, 46, 0, Math.PI * 2);
      ctx.fill();

      // Wall bracket
      ctx.fillStyle = '#0B0D12';
      ctx.fillRect(tx - 5, ty + 2, 10, 8);
      ctx.fillStyle = '#475569';
      ctx.fillRect(tx - 4, ty + 3, 8, 5);

      if (biome === 'ice') {
        // Animated glacial crystal sconce
        const h = (f + i) % 2 === 0 ? 10 : 8;
        ctx.fillStyle = pal.torchMid;
        ctx.fillRect(tx - 3, ty + 2 - h, 6, h);
        ctx.fillStyle = pal.torchCore;
        ctx.fillRect(tx - 1, ty + 3 - h, 2, h - 2);
      } else if (biome === 'electric') {
        // Industrial neon sconce tube
        const blink = ((f + i) % 4 === 0 && room.fogActive) ? 0.5 : 1;
        ctx.save();
        ctx.globalAlpha = blink;
        ctx.fillStyle = pal.torchMid;
        ctx.fillRect(tx - 6, ty - 4, 12, 6);
        ctx.fillStyle = pal.torchCore;
        ctx.fillRect(tx - 4, ty - 2, 8, 2);
        ctx.restore();
      } else {
        // Animated volcanic fire brazier (4-frame pixel flame)
        const fOff = ((f + i) % 2 === 0) ? -1 : 1;
        ctx.fillStyle = '#DC2626';
        ctx.fillRect(tx - 4, ty - 6, 8, 8);
        ctx.fillStyle = pal.torchMid;
        ctx.fillRect(tx - 3 + fOff, ty - 9, 6, 8);
        ctx.fillStyle = pal.torchCore;
        ctx.fillRect(tx - 1, ty - 6, 2, 5);
        if ((f + i) % 4 === 0) {
          ctx.fillStyle = '#FDE047';
          ctx.fillRect(tx + fOff, ty - 12, 2, 2);
        }
      }
    }
  }

  private renderDoors(
    ctx: CanvasRenderingContext2D,
    room: RoomData,
    biome: BiomeId,
    time: number
  ) {
    const pal = BIOME_PALETTES[biome];
    const doorsOpen = room.cleared;

    (['up', 'down', 'left', 'right'] as Direction[]).forEach((dir) => {
      const conn = room.doors[dir];
      if (!conn) return;
      // Unopened secret wall looks like normal wall (with subtle crack drawn in bakeStaticRoom)
      if (conn.isSecretWall && !conn.opened) return;

      const dt = DOOR_TILES[dir];
      const cx = (dt.col + 0.5) * TILE_SIZE;
      const cy = (dt.row + 0.5) * TILE_SIZE;

      ctx.save();
      ctx.translate(cx, cy);
      if (dir === 'down') ctx.rotate(Math.PI);
      else if (dir === 'left') ctx.rotate(-Math.PI / 2);
      else if (dir === 'right') ctx.rotate(Math.PI / 2);

      this.drawOrientedDoor(ctx, conn, doorsOpen, pal, time);
      ctx.restore();
    });
  }

  private drawOrientedDoor(
    ctx: CanvasRenderingContext2D,
    conn: DoorConnection,
    roomCleared: boolean,
    pal: BiomePalette,
    time: number
  ) {
    const target: RoomType = conn.targetType;
    const isBlastedSecret = conn.isSecretWall && conn.opened;

    if (isBlastedSecret) {
      // Blasted rocky cave hole with rubble on threshold
      ctx.fillStyle = '#05070C';
      ctx.fillRect(-18, -14, 36, 38);
      ctx.fillStyle = pal.wallFaceDark;
      ctx.fillRect(-22, -16, 6, 40);
      ctx.fillRect(16, -16, 6, 40);
      ctx.fillRect(-16, -18, 32, 6);
      // Jagged blasted pixels & rubble
      ctx.fillStyle = pal.wallTop;
      ctx.fillRect(-20, -6, 6, 8);
      ctx.fillRect(14, -2, 6, 8);
      ctx.fillRect(-14, 22, 6, 4);
      ctx.fillRect(10, 23, 5, 3);
      return;
    }

    // Frame palette by destination room theme
    let frameOuter = pal.wallTopHighlight;
    let frameInner = pal.wallTop;
    let trimAccent = pal.accentDim;

    if (target === 'boss') {
      frameOuter = '#991B1B';
      frameInner = '#450A0A';
      trimAccent = '#EF4444';
    } else if (target === 'treasure') {
      frameOuter = '#F59E0B';
      frameInner = '#92400E';
      trimAccent = '#FDE047';
    } else if (target === 'shop') {
      frameOuter = '#3B82F6';
      frameInner = '#1E3A8A';
      trimAccent = '#93C5FD';
    } else if (target.startsWith('event_')) {
      frameOuter = '#A855F7';
      frameInner = '#4C1D95';
      trimAccent = '#D8B4FE';
    }

    // Outer architectural stone/metal arch
    ctx.fillStyle = '#07090F';
    ctx.fillRect(-24, -20, 48, 44);
    ctx.fillStyle = frameOuter;
    ctx.fillRect(-22, -18, 44, 42);
    ctx.fillStyle = frameInner;
    ctx.fillRect(-18, -14, 36, 38);

    // Inner doorway opening
    ctx.fillStyle = '#05070B';
    ctx.fillRect(-14, -10, 28, 34);

    if (!roomCleared) {
      // Locked iron bars / crimson seal during combat
      ctx.fillStyle = '#334155';
      ctx.fillRect(-14, -8, 28, 30);
      ctx.fillStyle = '#1E293B';
      for (let bx = -10; bx <= 10; bx += 6) {
        ctx.fillRect(bx, -8, 3, 30);
      }
      ctx.fillStyle = '#64748B';
      ctx.fillRect(-14, 4, 28, 4);
      // Lock core indicator
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(-3, 2, 6, 8);
    } else {
      // Open passage depth gradient
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(-12, 18, 24, 6);
    }

    // Themed lintel crests
    if (target === 'boss') {
      // Winged Kanto Legendary skull/crest emblem
      const pulse = Math.sin(time * 5) > 0 ? '#FCA5A5' : '#EF4444';
      ctx.fillStyle = '#1C0A0A';
      ctx.fillRect(-14, -21, 28, 10);
      ctx.fillStyle = trimAccent;
      ctx.fillRect(-12, -19, 6, 4); // left wing
      ctx.fillRect(6, -19, 6, 4);   // right wing
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(-4, -20, 8, 7);  // crest skull
      ctx.fillStyle = pulse;
      ctx.fillRect(-3, -17, 2, 2);
      ctx.fillRect(1, -17, 2, 2);
    } else if (target === 'treasure') {
      // Golden crown + cyan gem
      ctx.fillStyle = '#FDE047';
      ctx.fillRect(-10, -21, 20, 6);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(-3, -20, 6, 4);
      ctx.fillStyle = '#E0F2FE';
      ctx.fillRect(-1, -19, 2, 2);
    } else if (target === 'shop') {
      // PokéMart striped awning
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#2563EB' : '#F1F5F9';
        ctx.fillRect(-18 + i * 6, -20, 6, 7);
      }
    } else if (target.startsWith('event_')) {
      // Glowing violet rune glyph
      ctx.fillStyle = Math.sin(time * 4) > 0 ? '#E9D5FF' : '#C084FC';
      ctx.fillRect(-3, -19, 6, 6);
      ctx.fillRect(-7, -17, 2, 2);
      ctx.fillRect(5, -17, 2, 2);
    } else {
      // Biome keystone rivet
      ctx.fillStyle = trimAccent;
      ctx.fillRect(-3, -17, 6, 3);
    }
  }

  private renderRoomDecorOverlay(
    ctx: CanvasRenderingContext2D,
    room: RoomData,
    _biome: BiomeId,
    time: number
  ) {
    // Subtle corner framing vignette (never dims play area or bullets)
    const grad = ctx.createRadialGradient(
      CANVAS_W / 2,
      CANVAS_H / 2,
      CANVAS_H * 0.42,
      CANVAS_W / 2,
      CANVAS_H / 2,
      CANVAS_W * 0.62
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(4, 6, 12, 0.32)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Event Fog dark spooky shroud (when Fog event is active and uncleared)
    if (room.fogActive && !room.cleared) {
      const pulse = 0.22 + Math.sin(time * 2.4) * 0.04;
      ctx.fillStyle = `rgba(38, 18, 66, ${pulse.toFixed(3)})`;
      ctx.fillRect(TILE_SIZE, TILE_SIZE, CANVAS_W - TILE_SIZE * 2, CANVAS_H - TILE_SIZE * 2);
    }
  }
}

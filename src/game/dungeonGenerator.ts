import { ALL_ITEM_IDS, ITEM_CATALOG } from './items';
import { buildRoomGrid, ROOM_TEMPLATES } from './roomTemplates';
import {
  BiomeId,
  BossKind,
  Direction,
  FloorData,
  ItemId,
  PickupEntity,
  RoomData,
  RoomType,
  TILE_SIZE,
} from './types';

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BIOME_CONFIG: Record<1 | 2 | 3, { biome: BiomeId; name: string; boss: BossKind }> = {
  1: { biome: 'ice', name: 'Piso 1 · Caverna Glaciar', boss: 'articuno' },
  2: { biome: 'electric', name: 'Piso 2 · Central Eléctrica', boss: 'zapdos' },
  3: { biome: 'volcanic', name: 'Piso 3 · Cráter Volcánico', boss: 'moltres' },
};

const DIRS: Array<{ dir: Direction; opp: Direction; dx: number; dy: number }> = [
  { dir: 'up', opp: 'down', dx: 0, dy: -1 },
  { dir: 'down', opp: 'up', dx: 0, dy: 1 },
  { dir: 'left', opp: 'right', dx: -1, dy: 0 },
  { dir: 'right', opp: 'left', dx: 1, dy: 0 },
];

export function roomKey(gx: number, gy: number): string {
  return `${gx},${gy}`;
}

export function generateFloor(
  floorNumber: 1 | 2 | 3,
  seed: number,
  ownedItems: ItemId[],
  nextEntityId: () => number
): FloorData {
  const rng = mulberry32(seed + floorNumber * 7919);
  const cfg = BIOME_CONFIG[floorNumber];
  const targetRoomCount = 9 + floorNumber * 2; // 11, 13, 15 base rooms

  const coords = new Map<string, { gx: number; gy: number; dist: number }>();
  const start = { gx: 4, gy: 4, dist: 0 };
  coords.set(roomKey(4, 4), start);

  const frontier: Array<{ gx: number; gy: number; dist: number }> = [start];

  const neighborCount = (gx: number, gy: number) => {
    let n = 0;
    for (const d of DIRS) {
      if (coords.has(roomKey(gx + d.dx, gy + d.dy))) n++;
    }
    return n;
  };

  let guard = 0;
  while (coords.size < targetRoomCount && guard < 400) {
    guard++;
    const base = frontier[Math.floor(rng() * frontier.length)];
    const d = DIRS[Math.floor(rng() * DIRS.length)];
    const nx = base.gx + d.dx;
    const ny = base.gy + d.dy;
    if (nx < 0 || nx > 8 || ny < 0 || ny > 8) continue;
    const k = roomKey(nx, ny);
    if (coords.has(k)) continue;
    // Keep branching Isaac-like by discouraging 2x2 loops
    if (neighborCount(nx, ny) >= 2 && rng() < 0.85) continue;
    const node = { gx: nx, gy: ny, dist: base.dist + 1 };
    coords.set(k, node);
    frontier.push(node);
  }

  // Classify rooms: Start, Boss (farthest dead-end), Treasure, Shop, Event, Combat
  const allNodes = Array.from(coords.values());
  const nonStart = allNodes.filter((n) => !(n.gx === 4 && n.gy === 4));
  const deadEnds = nonStart
    .filter((n) => neighborCount(n.gx, n.gy) === 1)
    .sort((a, b) => b.dist - a.dist);
  const byDist = [...nonStart].sort((a, b) => b.dist - a.dist);

  const typeMap = new Map<string, RoomType>();
  typeMap.set(roomKey(4, 4), 'start');

  const bossNode = deadEnds[0] || byDist[0];
  const bossKey = roomKey(bossNode.gx, bossNode.gy);
  typeMap.set(bossKey, 'boss');

  const pickUnused = (preferred: typeof allNodes) => {
    for (const n of preferred) {
      const k = roomKey(n.gx, n.gy);
      if (!typeMap.has(k)) return k;
    }
    for (const n of byDist) {
      const k = roomKey(n.gx, n.gy);
      if (!typeMap.has(k)) return k;
    }
    return null;
  };

  const treasureKey = pickUnused(deadEnds.slice(1));
  if (treasureKey) typeMap.set(treasureKey, 'treasure');

  const shopKey = pickUnused(deadEnds.slice(1).reverse());
  if (shopKey) typeMap.set(shopKey, 'shop');

  const eventKinds: RoomType[] = ['event_ambush', 'event_fog', 'event_alpha'];
  const floorEvent = eventKinds[(floorNumber - 1 + Math.floor(rng() * 3)) % eventKinds.length];
  const eventKey = pickUnused(nonStart.filter((n) => n.dist >= 2));
  if (eventKey) typeMap.set(eventKey, floorEvent);

  for (const n of allNodes) {
    const k = roomKey(n.gx, n.gy);
    if (!typeMap.has(k)) typeMap.set(k, 'combat');
  }

  // Deterministic 3-tier Secret Room placement (3+ neighbors -> 2 neighbors -> 1 non-boss neighbor)
  const findSecretSpot = (minNeighbors: number, avoidBoss: boolean): { gx: number; gy: number } | null => {
    const candidates: Array<{ gx: number; gy: number; score: number }> = [];
    for (let gy = 0; gy <= 8; gy++) {
      for (let gx = 0; gx <= 8; gx++) {
        const k = roomKey(gx, gy);
        if (coords.has(k)) continue;
        let adj = 0;
        let touchesBoss = false;
        for (const d of DIRS) {
          const nk = roomKey(gx + d.dx, gy + d.dy);
          if (coords.has(nk)) {
            adj++;
            if (nk === bossKey) touchesBoss = true;
          }
        }
        if (avoidBoss && touchesBoss) continue;
        if (adj >= minNeighbors) {
          candidates.push({ gx, gy, score: adj });
        }
      }
    }
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => b.score - a.score);
    const bestScore = candidates[0].score;
    const top = candidates.filter((c) => c.score === bestScore);
    const pick = top[Math.floor(rng() * top.length)];
    return { gx: pick.gx, gy: pick.gy };
  };

  const secretSpot =
    findSecretSpot(3, true) ||
    findSecretSpot(2, true) ||
    findSecretSpot(1, true);

  if (secretSpot) {
    const sk = roomKey(secretSpot.gx, secretSpot.gy);
    coords.set(sk, { gx: secretSpot.gx, gy: secretSpot.gy, dist: 99 });
    typeMap.set(sk, 'secret');
  }

  // Super Secret room: exactly 1 normal neighbor, avoiding boss and start
  const superCandidates: Array<{ gx: number; gy: number }> = [];
  for (let gy = 0; gy <= 8; gy++) {
    for (let gx = 0; gx <= 8; gx++) {
      const k = roomKey(gx, gy);
      if (coords.has(k)) continue;
      let adj = 0;
      let validAdj = true;
      for (const d of DIRS) {
        const nk = roomKey(gx + d.dx, gy + d.dy);
        if (coords.has(nk)) {
          adj++;
          const t = typeMap.get(nk);
          if (t === 'boss' || t === 'start' || t === 'secret') validAdj = false;
        }
      }
      if (adj === 1 && validAdj) {
        superCandidates.push({ gx, gy });
      }
    }
  }
  if (superCandidates.length > 0) {
    const pick = superCandidates[Math.floor(rng() * superCandidates.length)];
    const ssk = roomKey(pick.gx, pick.gy);
    coords.set(ssk, { gx: pick.gx, gy: pick.gy, dist: 100 });
    typeMap.set(ssk, 'super_secret');
  }

  // Pool of unowned items for treasure/shop/secret
  const availableItems = ALL_ITEM_IDS.filter((id) => !ownedItems.includes(id));
  const pullItem = (): ItemId => {
    if (availableItems.length === 0) {
      return ALL_ITEM_IDS[Math.floor(rng() * ALL_ITEM_IDS.length)];
    }
    const idx = Math.floor(rng() * availableItems.length);
    return availableItems.splice(idx, 1)[0];
  };

  // Instantiate RoomData objects
  const rooms = new Map<string, RoomData>();
  const combatTemplates = ROOM_TEMPLATES.filter((t) => t.tags.includes('combat'));
  const eventTemplates = ROOM_TEMPLATES.filter((t) => t.tags.includes('event'));

  for (const [k, node] of coords.entries()) {
    const rType = typeMap.get(k) || 'combat';
    let template = ROOM_TEMPLATES[0];
    if (rType === 'start') template = ROOM_TEMPLATES.find((t) => t.id === 'open_sanctum')!;
    else if (rType === 'treasure') template = ROOM_TEMPLATES.find((t) => t.id === 'treasure_pedestal')!;
    else if (rType === 'shop') template = ROOM_TEMPLATES.find((t) => t.id === 'pokemart_hall')!;
    else if (rType === 'secret' || rType === 'super_secret') template = ROOM_TEMPLATES.find((t) => t.id === 'secret_vault')!;
    else if (rType === 'boss') template = ROOM_TEMPLATES.find((t) => t.id === 'boss_sanctum')!;
    else if (rType.startsWith('event_')) {
      template = eventTemplates[Math.floor(rng() * eventTemplates.length)];
    } else {
      template = combatTemplates[Math.floor(rng() * combatTemplates.length)];
    }

    const rSeed = Math.floor(rng() * 1_000_000);
    const tiles = buildRoomGrid(template, cfg.biome, rType);
    const pickups: PickupEntity[] = [];

    if (rType === 'treasure') {
      pickups.push({
        id: nextEntityId(),
        kind: 'item',
        x: 7.5 * TILE_SIZE,
        y: 4.5 * TILE_SIZE,
        vx: 0,
        vy: 0,
        value: 1,
        itemId: pullItem(),
        bobPhase: 0,
      });
    } else if (rType === 'shop') {
      const itemA = pullItem();
      const itemB = pullItem();
      pickups.push(
        {
          id: nextEntityId(),
          kind: 'shop_item',
          x: 5 * TILE_SIZE,
          y: 4.5 * TILE_SIZE,
          vx: 0,
          vy: 0,
          value: 1,
          itemId: itemA,
          price: ITEM_CATALOG[itemA].shopPrice,
          bobPhase: 0,
        },
        {
          id: nextEntityId(),
          kind: 'shop_item',
          x: 7.5 * TILE_SIZE,
          y: 4.5 * TILE_SIZE,
          vx: 0,
          vy: 0,
          value: 1,
          itemId: itemB,
          price: ITEM_CATALOG[itemB].shopPrice,
          bobPhase: 1.5,
        },
        {
          id: nextEntityId(),
          kind: 'shop_item',
          x: 10 * TILE_SIZE,
          y: 4.5 * TILE_SIZE,
          vx: 0,
          vy: 0,
          value: 2, // Full heart pack
          price: 6,
          bobPhase: 3,
        }
      );
    } else if (rType === 'secret') {
      pickups.push(
        {
          id: nextEntityId(),
          kind: 'item',
          x: 7.5 * TILE_SIZE,
          y: 4.5 * TILE_SIZE,
          vx: 0,
          vy: 0,
          value: 1,
          itemId: pullItem(),
          bobPhase: 0,
        },
        {
          id: nextEntityId(),
          kind: 'coin',
          x: 5.5 * TILE_SIZE,
          y: 4.5 * TILE_SIZE,
          vx: 0,
          vy: 0,
          value: 5,
          bobPhase: 1,
        },
        {
          id: nextEntityId(),
          kind: 'bomb',
          x: 9.5 * TILE_SIZE,
          y: 4.5 * TILE_SIZE,
          vx: 0,
          vy: 0,
          value: 2,
          bobPhase: 2,
        }
      );
    } else if (rType === 'super_secret') {
      pickups.push(
        {
          id: nextEntityId(),
          kind: 'item',
          x: 6.5 * TILE_SIZE,
          y: 4.5 * TILE_SIZE,
          vx: 0,
          vy: 0,
          value: 1,
          itemId: pullItem(),
          bobPhase: 0,
        },
        {
          id: nextEntityId(),
          kind: 'heart',
          x: 8.5 * TILE_SIZE,
          y: 4.5 * TILE_SIZE,
          vx: 0,
          vy: 0,
          value: 4,
          bobPhase: 1.5,
        }
      );
    }

    const isPassive =
      rType === 'start' ||
      rType === 'treasure' ||
      rType === 'shop' ||
      rType === 'secret' ||
      rType === 'super_secret';

    rooms.set(k, {
      gx: node.gx,
      gy: node.gy,
      type: rType,
      templateId: template.id,
      seed: rSeed,
      tiles,
      doors: {},
      visited: rType === 'start',
      cleared: isPassive,
      discovered: rType === 'start',
      enemies: [],
      boss: null,
      pickups,
      ambushWave: rType === 'event_ambush' ? 1 : undefined,
      fogActive: rType === 'event_fog',
    });
  }

  // Link adjacent rooms with doors (secret connections start sealed as secret walls)
  for (const room of rooms.values()) {
    for (const d of DIRS) {
      const nk = roomKey(room.gx + d.dx, room.gy + d.dy);
      const neighbor = rooms.get(nk);
      if (!neighbor) continue;
      const involvesSecret =
        room.type === 'secret' ||
        room.type === 'super_secret' ||
        neighbor.type === 'secret' ||
        neighbor.type === 'super_secret';

      room.doors[d.dir] = {
        dir: d.dir,
        targetX: neighbor.gx,
        targetY: neighbor.gy,
        targetType: neighbor.type,
        isSecretWall: involvesSecret,
        opened: !involvesSecret,
      };
    }
  }

  // Mark start's normal neighbors as discovered on minimap
  const startRoom = rooms.get(roomKey(4, 4))!;
  for (const conn of Object.values(startRoom.doors)) {
    if (conn && !conn.isSecretWall) {
      const n = rooms.get(roomKey(conn.targetX, conn.targetY));
      if (n) n.discovered = true;
    }
  }

  return {
    floorNumber,
    biome: cfg.biome,
    name: cfg.name,
    bossKind: cfg.boss,
    seed,
    rooms,
    startKey: roomKey(4, 4),
    bossKey,
    currentKey: roomKey(4, 4),
  };
}

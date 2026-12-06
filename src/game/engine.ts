import { audio } from './audio';
import { drawBossSprite, drawEnemySprite, drawPlayerSprite, CharmanderAnimState } from './defaultSprites';
import { generateFloor, roomKey } from './dungeonGenerator';
import { EnvironmentRenderer } from './environmentRenderer';
import {
  ALL_ITEM_IDS,
  getEvolutionStage,
  getLevelFromXp,
  ITEM_CATALOG,
  LEVEL_XP_THRESHOLDS,
  recalculateStats,
} from './items';
import {
  buildRoomGrid,
  DOOR_TILES,
  findNearestWalkablePixel,
  isInsideDoorSafeZone,
  isTileSolidToShots,
  isTileWalkable,
  ROOM_TEMPLATES,
} from './roomTemplates';
import {
  BiomeId,
  BombEntity,
  BossEntity,
  BossKind,
  CANVAS_H,
  CANVAS_W,
  DEFAULT_KEY_BINDINGS,
  Direction,
  EnemyEntity,
  EnemyKind,
  FloatingText,
  FloorData,
  HUDState,
  ItemId,
  KeyBindings,
  MinimapRoom,
  ParticleEntity,
  PickupEntity,
  PlayerStats,
  ProjectileEntity,
  ROOM_COLS,
  ROOM_ROWS,
  RoomData,
  TILE_SIZE,
} from './types';

const KEYBIND_STORAGE_KEY = 'kanto_sanctum_keybinds_v1';

export function loadKeyBindings(): KeyBindings {
  try {
    const raw = localStorage.getItem(KEYBIND_STORAGE_KEY);
    if (raw) {
      return { ...DEFAULT_KEY_BINDINGS, ...JSON.parse(raw) };
    }
  } catch {
    // Ignore
  }
  return { ...DEFAULT_KEY_BINDINGS };
}

export function saveKeyBindings(kb: KeyBindings) {
  try {
    localStorage.setItem(KEYBIND_STORAGE_KEY, JSON.stringify(kb));
  } catch {
    // Ignore
  }
}

export class KantoSanctumEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private envRenderer = new EnvironmentRenderer();
  private onHudUpdate: (hud: HUDState) => void;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private accumulator = 0;
  private readonly fixedDt = 1 / 60;
  private elapsed = 0;
  private hudEmitTimer = 0;

  private keys = new Set<string>();
  private keyBindings: KeyBindings = loadKeyBindings();
  private mode: HUDState['mode'] = 'playing';
  private isLabMode = false;

  private nextId = 1;
  private runSeed = 1337;
  private floor!: FloorData;

  // Player state
  private px = CANVAS_W / 2;
  private py = CANVAS_H / 2;
  private pvx = 0;
  private pvy = 0;
  private pFacing: Direction = 'down';
  private hp = 6;
  private xp = 0;
  private level = 1;
  private coins = 6;
  private bombsCount = 3;
  private items: ItemId[] = [];
  private focusSashUsedThisFloor = false;
  private stats: PlayerStats = recalculateStats(1, []);

  // Timers & combat feel
  private shootCooldown = 0;
  private attackAnimTimer = 0;
  private invulnTimer = 0;
  private painAnimTimer = 0;
  private dashTimer = 0;
  private dashCooldown = 0;
  private dashVx = 0;
  private dashVy = 0;
  private clawCooldown = 0;
  private clawVisualTimer = 0;
  private clawAngle = 0;
  private specialCooldown = 0;
  private smokeTimer = 0;
  private faintTimer = 0;
  private isFainting = false;
  private screenShake = 0;
  private hitStop = 0;
  private roomTransitionCooldown = 0;
  private coilTickTimer = 0;

  // Active room transient entities
  private projectiles: ProjectileEntity[] = [];
  private bombs: BombEntity[] = [];
  private particles: ParticleEntity[] = [];
  private texts: FloatingText[] = [];

  // Banner & run stats
  private banner: { title: string; subtitle: string; accent: string; timer: number } | null = null;
  private runKills = 0;
  private runRoomsCleared = 0;
  private runTime = 0;

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (hud: HUDState) => void) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.onHudUpdate = onHudUpdate;
    this.bindEvents();
  }

  private allocId = () => this.nextId++;

  public setKeyBindings(kb: KeyBindings) {
    this.keyBindings = { ...kb };
    saveKeyBindings(this.keyBindings);
  }

  public getKeyBindings(): KeyBindings {
    return { ...this.keyBindings };
  }

  public startNewRun(labMode = false, customSeed?: number) {
    this.isLabMode = labMode;
    this.runSeed = customSeed ?? Math.floor(100000 + Math.random() * 899999);
    this.mode = 'playing';
    this.items = [];
    this.xp = labMode ? 360 : 0;
    this.level = getLevelFromXp(this.xp);
    this.focusSashUsedThisFloor = false;
    this.stats = recalculateStats(this.level, this.items, false);
    this.hp = this.stats.maxHp;
    this.coins = labMode ? 99 : 6;
    this.bombsCount = labMode ? 25 : 3;
    this.runKills = 0;
    this.runRoomsCleared = 0;
    this.runTime = 0;
    this.isFainting = false;
    this.faintTimer = 0;
    this.keys.clear();

    this.loadFloor(1);
    if (labMode) {
      this.showBanner('MODO LABORATORIO', 'Prueba salas, biomas, Gastly y objetos en vivo', '#38BDF8', 2.8);
    } else {
      this.showBanner('PISO 1 · CAVERNA GLACIAR', 'Derrota a Articuno para descender', '#38BDF8', 3.0);
    }
    this.emitHud();
    this.startLoop();
  }

  private loadFloor(floorNum: 1 | 2 | 3) {
    this.focusSashUsedThisFloor = false;
    this.stats = recalculateStats(this.level, this.items, false);
    this.floor = generateFloor(floorNum, this.runSeed, this.items, this.allocId);
    this.envRenderer.invalidate();
    this.projectiles = [];
    this.bombs = [];
    this.particles = [];
    this.texts = [];
    this.px = CANVAS_W / 2;
    this.py = CANVAS_H / 2 + 10;
    this.pvx = 0;
    this.pvy = 0;
  }

  public setPaused(paused: boolean) {
    if (this.mode === 'gameover' || this.mode === 'victory') return;
    this.mode = paused ? 'paused' : 'playing';
    this.keys.clear();
    this.emitHud();
  }

  public destroy() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
  }

  // ==========================================
  // LAB MODE CONTROLS
  // ==========================================
  public setLabFloor(floorNum: 1 | 2 | 3) {
    this.loadFloor(floorNum);
    const accent = floorNum === 1 ? '#38BDF8' : floorNum === 2 ? '#FACC15' : '#F97316';
    this.showBanner(this.floor.name.toUpperCase(), 'Bioma cargado en Laboratorio', accent, 2.2);
    this.emitHud();
  }

  public loadLabTemplate(templateId: string) {
    const tpl = ROOM_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    const room = this.currentRoom();
    room.templateId = tpl.id;
    room.tiles = buildRoomGrid(tpl, this.floor.biome, 'combat');
    room.enemies = [];
    room.boss = null;
    room.cleared = true;
    this.envRenderer.invalidate();
    this.px = CANVAS_W / 2;
    this.py = CANVAS_H / 2 + 12;
    this.showBanner(tpl.label.toUpperCase(), 'Plantilla de sala aplicada', '#A855F7', 1.8);
    this.emitHud();
  }

  public spawnLabEnemy(kind: EnemyKind) {
    const room = this.currentRoom();
    room.cleared = false;
    const pos = this.findSafeEnemySpawn(room);
    room.enemies.push(this.createEnemy(kind, pos.x, pos.y, false));
    this.emitHud();
  }

  public spawnLabBoss(kind: BossKind) {
    const room = this.currentRoom();
    room.enemies = [];
    room.cleared = false;
    room.boss = this.createBoss(kind);
    this.showBanner(room.boss.name.toUpperCase(), room.boss.title, '#EF4444', 2.4);
    this.emitHud();
  }

  public giveLabItem(itemId: ItemId) {
    this.collectItem(itemId);
    this.emitHud();
  }

  public grantLabLevel() {
    const nextIdx = Math.min(LEVEL_XP_THRESHOLDS.length - 1, this.level);
    const targetXp = LEVEL_XP_THRESHOLDS[nextIdx];
    this.addXp(Math.max(10, targetXp - this.xp));
    this.emitHud();
  }

  public revealAllSecrets() {
    for (const r of this.floor.rooms.values()) {
      r.discovered = true;
    }
    const room = this.currentRoom();
    for (const conn of Object.values(room.doors)) {
      if (conn && conn.isSecretWall) {
        conn.opened = true;
      }
    }
    this.envRenderer.invalidate();
    audio.secretReveal();
    this.showBanner('MAPA REVELADO', 'Salas secretas visibles en minimapa', '#FACC15', 2.0);
    this.emitHud();
  }

  // ==========================================
  // INPUT HANDLING
  // ==========================================
  private bindEvents() {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  private handleBlur = () => {
    this.keys.clear();
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'Escape') {
      if (this.mode === 'playing') this.setPaused(true);
      else if (this.mode === 'paused') this.setPaused(false);
      return;
    }
    if (this.mode !== 'playing' || this.isFainting) return;

    const boundCodes = Object.values(this.keyBindings);
    if (boundCodes.includes(e.code)) {
      e.preventDefault();
    }
    const firstPress = !this.keys.has(e.code);
    this.keys.add(e.code);

    if (firstPress) {
      if (e.code === this.keyBindings.dash) this.tryDash();
      else if (e.code === this.keyBindings.claw) this.tryDragonClaw();
      else if (e.code === this.keyBindings.bomb) this.tryPlaceBomb();
      else if (e.code === this.keyBindings.special) this.trySpecialAbility();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  // ==========================================
  // MAIN LOOP (60Hz FIXED TIMESTEP)
  // ==========================================
  private startLoop() {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.lastTimestamp = performance.now();
    this.accumulator = 0;

    const tick = (now: number) => {
      const rawDt = Math.min(0.1, Math.max(0, (now - this.lastTimestamp) / 1000));
      this.lastTimestamp = now;

      if (this.mode === 'playing') {
        this.accumulator += rawDt;
        while (this.accumulator >= this.fixedDt) {
          this.step(this.fixedDt);
          this.accumulator -= this.fixedDt;
        }
      }

      this.render();
      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  private currentRoom(): RoomData {
    return this.floor.rooms.get(this.floor.currentKey)!;
  }

  private showBanner(title: string, subtitle: string, accent: string, duration = 2.4) {
    this.banner = { title, subtitle, accent, timer: duration };
  }

  private step(dt: number) {
    this.elapsed += dt;
    this.runTime += dt;
    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt * 28);
    if (this.banner) {
      this.banner.timer -= dt;
      if (this.banner.timer <= 0) this.banner = null;
    }

    if (this.hitStop > 0) {
      this.hitStop = Math.max(0, this.hitStop - dt);
      return;
    }

    // Death faint animation sequence (0.65s) before Game Over screen
    if (this.isFainting) {
      this.faintTimer += dt;
      this.updateParticles(dt);
      if (this.faintTimer >= 0.65) {
        this.mode = 'gameover';
        this.emitHud();
      }
      return;
    }

    this.shootCooldown = Math.max(0, this.shootCooldown - dt);
    this.attackAnimTimer = Math.max(0, this.attackAnimTimer - dt);
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.painAnimTimer = Math.max(0, this.painAnimTimer - dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.clawCooldown = Math.max(0, this.clawCooldown - dt);
    this.clawVisualTimer = Math.max(0, this.clawVisualTimer - dt);
    this.specialCooldown = Math.max(0, this.specialCooldown - dt);
    this.smokeTimer = Math.max(0, this.smokeTimer - dt);
    this.roomTransitionCooldown = Math.max(0, this.roomTransitionCooldown - dt);

    const room = this.currentRoom();

    this.updatePlayer(dt, room);
    this.updateBombs(dt, room);
    this.updateProjectiles(dt, room);
    this.updateEnemies(dt, room);
    this.updateBoss(dt, room);
    this.updateHazards(dt, room);
    this.updatePickups(dt, room);
    this.updateParticles(dt);
    this.checkRoomCompletion(room);
    this.checkDoorTransitions(room);

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  // ==========================================
  // PLAYER MOVEMENT, CORNER SLIDING & SHOOTING
  // ==========================================
  private updatePlayer(dt: number, room: RoomData) {
    const kb = this.keyBindings;
    let mx = 0;
    let my = 0;
    if (this.keys.has(kb.moveUp)) my -= 1;
    if (this.keys.has(kb.moveDown)) my += 1;
    if (this.keys.has(kb.moveLeft)) mx -= 1;
    if (this.keys.has(kb.moveRight)) mx += 1;
    if (mx !== 0 && my !== 0) {
      const inv = 1 / Math.SQRT2;
      mx *= inv;
      my *= inv;
    }

    // Tile underfoot check (ice sliding)
    const c = Math.max(1, Math.min(ROOM_COLS - 2, Math.floor(this.px / TILE_SIZE)));
    const r = Math.max(1, Math.min(ROOM_ROWS - 2, Math.floor(this.py / TILE_SIZE)));
    const onIce = !this.stats.flying && room.tiles[r]?.[c] === 'ice';

    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.pvx = this.dashVx;
      this.pvy = this.dashVy;
      if (Math.random() < 0.7) {
        this.particles.push({
          x: this.px + (Math.random() - 0.5) * 10,
          y: this.py - 6,
          vx: (Math.random() - 0.5) * 35,
          vy: (Math.random() - 0.5) * 35,
          life: 0.25,
          maxLife: 0.25,
          size: 5,
          color: Math.random() < 0.5 ? '#F97316' : '#FDE047',
        });
      }
    } else {
      const targetVx = mx * this.stats.moveSpeed;
      const targetVy = my * this.stats.moveSpeed;
      const accel = onIce ? 4.2 : 18;
      const t = Math.min(1, accel * dt);
      this.pvx += (targetVx - this.pvx) * t;
      this.pvy += (targetVy - this.pvy) * t;
      if (Math.abs(this.pvx) < 1) this.pvx = 0;
      if (Math.abs(this.pvy) < 1) this.pvy = 0;
    }

    this.movePlayerWithCornerSlide(this.pvx * dt, this.pvy * dt, room);

    // 4-way shooting with 0.42 inertia inheritance (authentic Isaac feel)
    let sx = 0;
    let sy = 0;
    if (this.keys.has(kb.shootUp)) sy = -1;
    else if (this.keys.has(kb.shootDown)) sy = 1;
    else if (this.keys.has(kb.shootLeft)) sx = -1;
    else if (this.keys.has(kb.shootRight)) sx = 1;

    if (sx !== 0 || sy !== 0) {
      if (sy < 0) this.pFacing = 'up';
      else if (sy > 0) this.pFacing = 'down';
      else if (sx < 0) this.pFacing = 'left';
      else if (sx > 0) this.pFacing = 'right';

      if (this.shootCooldown <= 0) {
        this.firePlayerVolley(sx, sy);
        this.shootCooldown = 1 / this.stats.fireRate;
        this.attackAnimTimer = 0.22;
      }
    } else if (mx !== 0 || my !== 0) {
      if (Math.abs(my) >= Math.abs(mx)) {
        this.pFacing = my < 0 ? 'up' : 'down';
      } else {
        this.pFacing = mx < 0 ? 'left' : 'right';
      }
    }
  }

  private canOccupyPlayer(x: number, y: number, room: RoomData): boolean {
    const rad = 11;
    const pts = [
      [x - rad, y - rad],
      [x + rad, y - rad],
      [x - rad, y + rad],
      [x + rad, y + rad],
    ];
    for (const [qx, qy] of pts) {
      const col = Math.floor(qx / TILE_SIZE);
      const row = Math.floor(qy / TILE_SIZE);
      if (col < 0 || col >= ROOM_COLS || row < 0 || row >= ROOM_ROWS) return false;
      const tile = room.tiles[row][col];
      if (tile === 'wall') {
        // Allow stepping into an open doorway threshold
        if (room.cleared && this.isOpenDoorTile(room, col, row)) continue;
        return false;
      }
      if (!isTileWalkable(tile, this.stats.flying || this.dashTimer > 0)) {
        return false;
      }
    }
    return true;
  }

  private isOpenDoorTile(room: RoomData, col: number, row: number): boolean {
    for (const dir of ['up', 'down', 'left', 'right'] as Direction[]) {
      const conn = room.doors[dir];
      const dt = DOOR_TILES[dir];
      if (conn && conn.opened && dt.col === col && dt.row === row) return true;
    }
    return false;
  }

  private movePlayerWithCornerSlide(dx: number, dy: number, room: RoomData) {
    // Axis X + corner slide assist
    if (dx !== 0) {
      if (this.canOccupyPlayer(this.px + dx, this.py, room)) {
        this.px += dx;
      } else {
        let slid = false;
        for (let offset = 2; offset <= 14; offset += 2) {
          if (this.canOccupyPlayer(this.px + dx, this.py - offset, room)) {
            this.py -= Math.min(offset, Math.abs(dx) + 1.5);
            slid = true;
            break;
          }
          if (this.canOccupyPlayer(this.px + dx, this.py + offset, room)) {
            this.py += Math.min(offset, Math.abs(dx) + 1.5);
            slid = true;
            break;
          }
        }
        if (!slid) this.pvx = 0;
      }
    }

    // Axis Y + corner slide assist
    if (dy !== 0) {
      if (this.canOccupyPlayer(this.px, this.py + dy, room)) {
        this.py += dy;
      } else {
        let slid = false;
        for (let offset = 2; offset <= 14; offset += 2) {
          if (this.canOccupyPlayer(this.px - offset, this.py + dy, room)) {
            this.px -= Math.min(offset, Math.abs(dy) + 1.5);
            slid = true;
            break;
          }
          if (this.canOccupyPlayer(this.px + offset, this.py + dy, room)) {
            this.px += Math.min(offset, Math.abs(dy) + 1.5);
            slid = true;
            break;
          }
        }
        if (!slid) this.pvy = 0;
      }
    }
  }

  private firePlayerVolley(sx: number, sy: number) {
    audio.shoot();
    const count = this.stats.splitShots;
    const baseAngle = Math.atan2(sy, sx);
    const spreadStep = count === 2 ? 0.12 : 0.16;

    for (let i = 0; i < count; i++) {
      const idxOffset = i - (count - 1) / 2;
      const angle = baseAngle + idxOffset * spreadStep;
      const vx = Math.cos(angle) * this.stats.shotSpeed + this.pvx * 0.42;
      const vy = Math.sin(angle) * this.stats.shotSpeed + this.pvy * 0.42;
      const isCrit = Math.random() < this.stats.critChance;
      const dmg = this.stats.damage * (isCrit ? 1.65 : 1);

      // Parallel offset for twin shots
      const perpX = -Math.sin(baseAngle) * idxOffset * 6;
      const perpY = Math.cos(baseAngle) * idxOffset * 6;

      this.projectiles.push({
        id: this.allocId(),
        fromPlayer: true,
        x: this.px + sx * 10 + perpX,
        y: this.py - 10 + sy * 10 + perpY,
        vx,
        vy,
        radius: isCrit ? 7.5 : this.items.includes('charcoal') ? 6.8 : 5.8,
        damage: dmg,
        distTraveled: 0,
        maxRange: this.stats.range,
        piercing: this.stats.piercing,
        homing: this.stats.homing,
        burn: this.stats.burnOnHit,
        crit: isCrit,
        color: isCrit ? '#FDE047' : '#F97316',
        hitIds: new Set<number>(),
      });
    }
  }

  // ==========================================
  // ABILITIES (SPACE, SHIFT, E, Q)
  // ==========================================
  private tryDash() {
    if (this.dashCooldown > 0) return;
    const kb = this.keyBindings;
    let dx = 0, dy = 0;
    if (this.keys.has(kb.moveUp)) dy -= 1;
    if (this.keys.has(kb.moveDown)) dy += 1;
    if (this.keys.has(kb.moveLeft)) dx -= 1;
    if (this.keys.has(kb.moveRight)) dx += 1;
    if (dx === 0 && dy === 0) {
      if (this.pFacing === 'up') dy = -1;
      else if (this.pFacing === 'down') dy = 1;
      else if (this.pFacing === 'left') dx = -1;
      else dx = 1;
    } else {
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
    }

    this.dashVx = dx * 470;
    this.dashVy = dy * 470;
    this.dashTimer = 0.16;
    this.invulnTimer = Math.max(this.invulnTimer, 0.24);
    this.dashCooldown = 1.6;
    audio.dash();
  }

  private tryDragonClaw() {
    if (this.level < 3 && !this.isLabMode) return;
    if (this.clawCooldown > 0) return;

    this.clawCooldown = 2.4;
    this.clawVisualTimer = 0.22;
    this.clawAngle =
      this.pFacing === 'right' ? 0 :
      this.pFacing === 'down' ? Math.PI / 2 :
      this.pFacing === 'left' ? Math.PI : -Math.PI / 2;

    audio.claw();
    const room = this.currentRoom();
    const reach = 64;
    const dmg = this.stats.damage * 2.1;

    // Reflect enemy projectiles in arc!
    for (const p of this.projectiles) {
      if (p.fromPlayer) continue;
      const dx = p.x - this.px;
      const dy = p.y - (this.py - 10);
      if (Math.hypot(dx, dy) <= reach + 12) {
        p.fromPlayer = true;
        p.reflected = true;
        p.vx = -p.vx * 1.45;
        p.vy = -p.vy * 1.45;
        p.damage = this.stats.damage * 2.2;
        p.color = '#38BDF8';
        p.distTraveled = 0;
        p.maxRange = 420;
        this.spawnBurst(p.x, p.y, '#38BDF8', 6);
      }
    }

    // Damage enemies in slash arc
    for (const e of room.enemies) {
      const dx = e.x - this.px;
      const dy = e.y - this.py;
      const dist = Math.hypot(dx, dy);
      if (dist <= reach + e.radius) {
        const ang = Math.atan2(dy, dx);
        const diff = Math.abs(Math.atan2(Math.sin(ang - this.clawAngle), Math.cos(ang - this.clawAngle)));
        if (diff <= 1.25 || dist < 34) {
          this.damageEnemy(e, dmg, true, false);
          e.vx += Math.cos(this.clawAngle) * 180;
          e.vy += Math.sin(this.clawAngle) * 180;
        }
      }
    }

    if (room.boss) {
      const dx = room.boss.x - this.px;
      const dy = room.boss.y - this.py;
      if (Math.hypot(dx, dy) <= reach + room.boss.radius + 8) {
        this.damageBoss(room.boss, dmg, true);
      }
    }
  }

  private tryPlaceBomb() {
    if (this.bombsCount <= 0) return;
    this.bombsCount--;
    this.bombs.push({
      id: this.allocId(),
      x: this.px,
      y: this.py - 4,
      fuse: 1.35,
      maxFuse: 1.35,
      radius: 82,
    });
    this.emitHud();
  }

  private trySpecialAbility() {
    if (this.level < 5 && !this.isLabMode) return;
    if (this.specialCooldown > 0) return;

    const isInferno = this.level >= 10;
    this.specialCooldown = isInferno ? 7.5 : 6.0;
    audio.special();
    this.screenShake = isInferno ? 9 : 5;

    if (isInferno) {
      // Charizard Llamarada: 16-way piercing firestorm
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        this.projectiles.push({
          id: this.allocId(),
          fromPlayer: true,
          x: this.px,
          y: this.py - 10,
          vx: Math.cos(ang) * 340,
          vy: Math.sin(ang) * 340,
          radius: 9,
          damage: this.stats.damage * 2.2,
          distTraveled: 0,
          maxRange: 380,
          piercing: true,
          homing: false,
          burn: true,
          crit: true,
          color: '#FDE047',
          hitIds: new Set<number>(),
          isSpecial: true,
        });
      }
      this.spawnRing(this.px, this.py - 10, '#F97316', 44);
    } else {
      // Charmeleon Pantalla de Humo: clears nearby bullets + slows enemies
      this.smokeTimer = 3.5;
      this.projectiles = this.projectiles.filter((p) => {
        if (p.fromPlayer) return true;
        const d = Math.hypot(p.x - this.px, p.y - this.py);
        if (d < 170) {
          this.spawnBurst(p.x, p.y, '#94A3B8', 4);
          return false;
        }
        return true;
      });
      this.spawnRing(this.px, this.py - 10, '#94A3B8', 65);
      this.texts.push({
        x: this.px,
        y: this.py - 32,
        vy: -28,
        text: 'PANTALLA HUMO',
        color: '#CBD5E1',
        life: 0.9,
        maxLife: 0.9,
      });
    }
  }

  // ==========================================
  // BOMBS & SECRET WALL REVEAL
  // ==========================================
  private updateBombs(dt: number, room: RoomData) {
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      b.fuse -= dt;
      if (b.fuse <= 0) {
        this.explodeBomb(b, room);
        this.bombs.splice(i, 1);
      }
    }
  }

  private explodeBomb(b: BombEntity, room: RoomData) {
    audio.bombExplode();
    this.screenShake = 11;
    this.spawnRing(b.x, b.y, '#F97316', b.radius * 0.85);
    this.spawnBurst(b.x, b.y, '#FDE047', 18);

    let envChanged = false;
    // Destroy destructible rocks within blast radius
    for (let r = 1; r < ROOM_ROWS - 1; r++) {
      for (let c = 1; c < ROOM_COLS - 1; c++) {
        if (room.tiles[r][c] === 'rock') {
          const tx = (c + 0.5) * TILE_SIZE;
          const ty = (r + 0.5) * TILE_SIZE;
          if (Math.hypot(tx - b.x, ty - b.y) <= b.radius) {
            room.tiles[r][c] = 'floor';
            envChanged = true;
            this.spawnBurst(tx, ty, '#94A3B8', 8);
            if (Math.random() < 0.25) {
              room.pickups.push({
                id: this.allocId(),
                kind: Math.random() < 0.5 ? 'coin' : 'heart',
                x: tx,
                y: ty,
                vx: 0,
                vy: 0,
                value: 2,
                bobPhase: Math.random() * 6,
              });
            }
          }
        }
      }
    }

    // Blast open adjacent secret walls!
    for (const dir of ['up', 'down', 'left', 'right'] as Direction[]) {
      const conn = room.doors[dir];
      if (!conn || !conn.isSecretWall || conn.opened) continue;
      const dt = DOOR_TILES[dir];
      const dx = (dt.col + 0.5) * TILE_SIZE;
      const dy = (dt.row + 0.5) * TILE_SIZE;
      if (Math.hypot(dx - b.x, dy - b.y) <= b.radius + 26) {
        conn.opened = true;
        envChanged = true;
        const target = this.floor.rooms.get(roomKey(conn.targetX, conn.targetY));
        if (target) {
          target.discovered = true;
          const opp: Record<Direction, Direction> = { up: 'down', down: 'up', left: 'right', right: 'left' };
          const back = target.doors[opp[dir]];
          if (back) back.opened = true;
        }
        audio.secretReveal();
        this.showBanner('¡SALA SECRETA DESCUBIERTA!', 'Un pasaje oculto se ha abierto en el muro', '#FACC15', 2.4);
      }
    }

    if (envChanged) {
      this.envRenderer.invalidate();
    }

    // Damage enemies & boss
    const bombDmg = 28 + this.level * 4;
    for (const e of room.enemies) {
      if (Math.hypot(e.x - b.x, e.y - b.y) <= b.radius + e.radius) {
        this.damageEnemy(e, bombDmg, true, true);
      }
    }
    if (room.boss && Math.hypot(room.boss.x - b.x, room.boss.y - b.y) <= b.radius + room.boss.radius) {
      this.damageBoss(room.boss, bombDmg, true);
    }
    if (Math.hypot(this.px - b.x, this.py - b.y) <= b.radius * 0.72) {
      this.damagePlayer(1);
    }
  }

  // ==========================================
  // PROJECTILES
  // ==========================================
  private updateProjectiles(dt: number, room: RoomData) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];

      // Gentle homing curve for Bright Powder
      if (p.fromPlayer && p.homing) {
        let bestDist = 180;
        let tx = 0, ty = 0, found = false;
        for (const e of room.enemies) {
          const d = Math.hypot(e.x - p.x, e.y - p.y);
          if (d < bestDist) {
            bestDist = d;
            tx = e.x;
            ty = e.y - 10;
            found = true;
          }
        }
        if (room.boss) {
          const d = Math.hypot(room.boss.x - p.x, room.boss.y - p.y);
          if (d < bestDist) {
            tx = room.boss.x;
            ty = room.boss.y;
            found = true;
          }
        }
        if (found) {
          const speed = Math.hypot(p.vx, p.vy) || 260;
          const curAng = Math.atan2(p.vy, p.vx);
          const desAng = Math.atan2(ty - p.y, tx - p.x);
          let diff = desAng - curAng;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const nextAng = curAng + Math.max(-4.5 * dt, Math.min(4.5 * dt, diff));
          p.vx = Math.cos(nextAng) * speed;
          p.vy = Math.sin(nextAng) * speed;
        }
      }

      const slowFactor = !p.fromPlayer && this.smokeTimer > 0 ? 0.52 : 1;
      const stepX = p.vx * dt * slowFactor;
      const stepY = p.vy * dt * slowFactor;
      p.x += stepX;
      p.y += stepY;
      p.distTraveled += Math.hypot(stepX, stepY);

      if (p.distTraveled >= p.maxRange) {
        this.spawnBurst(p.x, p.y, p.color, 4);
        this.projectiles.splice(i, 1);
        continue;
      }

      const col = Math.floor(p.x / TILE_SIZE);
      const row = Math.floor(p.y / TILE_SIZE);
      const tile = room.tiles[row]?.[col];
      if (!tile || isTileSolidToShots(tile)) {
        this.spawnBurst(p.x, p.y, p.color, 5);
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.fromPlayer) {
        let consumed = false;
        for (const e of room.enemies) {
          if (p.hitIds.has(e.id)) continue;
          if (Math.hypot(e.x - p.x, e.y - 10 - p.y) <= e.radius + p.radius) {
            p.hitIds.add(e.id);
            this.damageEnemy(e, p.damage, p.crit, p.burn);
            this.spawnBurst(p.x, p.y, p.color, 5);
            if (!p.piercing) {
              consumed = true;
              break;
            }
          }
        }
        if (!consumed && room.boss && !p.hitIds.has(-999)) {
          if (Math.hypot(room.boss.x - p.x, room.boss.y - p.y) <= room.boss.radius + p.radius) {
            p.hitIds.add(-999);
            this.damageBoss(room.boss, p.damage, p.crit);
            if (p.burn) room.boss.burnTimer = 3.0;
            this.spawnBurst(p.x, p.y, p.color, 6);
            if (!p.piercing) consumed = true;
          }
        }
        if (consumed) {
          this.projectiles.splice(i, 1);
        }
      } else {
        if (Math.hypot(this.px - p.x, this.py - 10 - p.y) <= 10 + p.radius) {
          this.damagePlayer(1);
          this.spawnBurst(p.x, p.y, '#EF4444', 6);
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  // ==========================================
  // ENEMIES (INCLUDING GASTLY!)
  // ==========================================
  private createEnemy(kind: EnemyKind, x: number, y: number, alpha: boolean): EnemyEntity {
    const floorScale = 1 + (this.floor.floorNumber - 1) * 0.42;
    const alphaMult = alpha ? 2.1 : 1;

    const baseStats: Record<EnemyKind, { hp: number; speed: number; flying: boolean; xp: number; radius: number }> = {
      gastly:       { hp: 13, speed: 78,  flying: true,  xp: 22, radius: 14 },
      zubat:        { hp: 10, speed: 105, flying: true,  xp: 16, radius: 13 },
      geodude:      { hp: 18, speed: 62,  flying: false, xp: 20, radius: 14 },
      shellder:     { hp: 16, speed: 54,  flying: false, xp: 20, radius: 13 },
      golbat:       { hp: 18, speed: 118, flying: true,  xp: 26, radius: 14 },
      voltorb:      { hp: 14, speed: 122, flying: false, xp: 24, radius: 13 },
      magnemite:    { hp: 17, speed: 84,  flying: true,  xp: 26, radius: 13 },
      electabuzz:   { hp: 25, speed: 92,  flying: false, xp: 34, radius: 15 },
      haunter:      { hp: 20, speed: 88,  flying: true,  xp: 32, radius: 14 },
      slugma:       { hp: 22, speed: 64,  flying: false, xp: 30, radius: 14 },
      houndour:     { hp: 21, speed: 115, flying: false, xp: 32, radius: 14 },
      rhydon:       { hp: 34, speed: 70,  flying: false, xp: 40, radius: 16 },
      magmar:       { hp: 28, speed: 80,  flying: false, xp: 38, radius: 15 },
      ember_minion: { hp: 10, speed: 96,  flying: true,  xp: 12, radius: 12 },
    };

    const st = baseStats[kind];
    const maxHp = Math.round(st.hp * floorScale * alphaMult);
    return {
      id: this.allocId(),
      kind,
      x,
      y,
      vx: 0,
      vy: 0,
      hp: maxHp,
      maxHp,
      radius: alpha ? st.radius + 3 : st.radius,
      speed: st.speed * (alpha ? 1.12 : 1),
      flying: st.flying,
      facing: 'down',
      aiTimer: Math.random() * 1.2,
      shootCooldown: 0.9 + Math.random() * 1.1,
      shootWindup: 0,
      animTimer: Math.random() * 10,
      hurtTimer: 0,
      burnTimer: 0,
      burnTick: 0,
      alpha,
      xpValue: Math.round(st.xp * (alpha ? 2.2 : 1)),
      phaseAlpha: 1,
    };
  }

  private findSafeEnemySpawn(room: RoomData): { x: number; y: number } {
    for (let tries = 0; tries < 60; tries++) {
      const c = 2 + Math.floor(Math.random() * (ROOM_COLS - 4));
      const r = 2 + Math.floor(Math.random() * (ROOM_ROWS - 4));
      if (isInsideDoorSafeZone(c, r)) continue;
      if (!isTileWalkable(room.tiles[r][c], false)) continue;
      const x = (c + 0.5) * TILE_SIZE;
      const y = (r + 0.5) * TILE_SIZE;
      if (Math.hypot(x - this.px, y - this.py) < 110) continue;
      return { x, y };
    }
    return { x: CANVAS_W / 2, y: CANVAS_H / 2 };
  }

  private spawnEnemiesForRoom(room: RoomData) {
    if (room.cleared || room.enemies.length > 0 || room.boss) return;

    if (room.type === 'boss') {
      room.boss = this.createBoss(this.floor.bossKind);
      this.showBanner(room.boss.name.toUpperCase(), room.boss.title, '#EF4444', 2.6);
      return;
    }

    const pools: Record<BiomeId, EnemyKind[]> = {
      ice: ['gastly', 'zubat', 'geodude', 'shellder', 'gastly', 'golbat'],
      electric: ['gastly', 'magnemite', 'voltorb', 'haunter', 'electabuzz', 'gastly'],
      volcanic: ['slugma', 'houndour', 'rhydon', 'magmar'],
    };

    const count =
      room.type === 'event_ambush' ? 4 :
      room.type === 'event_fog' ? 4 + this.floor.floorNumber :
      room.type === 'event_alpha' ? 2 :
      3 + this.floor.floorNumber + Math.floor(Math.random() * 2);

    if (room.type === 'event_fog') {
      this.showBanner('EVENTO · NIEBLA FANTASMA', 'Gastly y espectros acechan entre rocas', '#C084FC', 2.4);
    } else if (room.type === 'event_ambush') {
      this.showBanner('EVENTO · EMBOSCADA', 'Sobrevive a 2 oleadas para botín extra', '#F97316', 2.4);
    } else if (room.type === 'event_alpha') {
      this.showBanner('EVENTO · GUARDIÁN ALFA', 'Enemigo gigante con objeto garantizado', '#FACC15', 2.4);
    }

    for (let i = 0; i < count; i++) {
      const pos = this.findSafeEnemySpawn(room);
      let kind: EnemyKind;
      let isAlpha = false;
      if (room.type === 'event_fog') {
        kind = i % 3 === 2 ? 'haunter' : 'gastly';
      } else if (room.type === 'event_alpha' && i === 0) {
        kind = this.floor.biome === 'volcanic' ? 'magmar' : 'gastly';
        isAlpha = true;
      } else {
        const list = pools[this.floor.biome];
        kind = list[Math.floor(Math.random() * list.length)];
      }
      room.enemies.push(this.createEnemy(kind, pos.x, pos.y, isAlpha));
    }
  }

  private updateEnemies(dt: number, room: RoomData) {
    const smokeSlow = this.smokeTimer > 0 ? 0.55 : 1;

    for (let i = room.enemies.length - 1; i >= 0; i--) {
      const e = room.enemies[i];
      e.animTimer += dt;
      e.hurtTimer = Math.max(0, e.hurtTimer - dt);
      e.aiTimer += dt;

      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        e.burnTick += dt;
        if (e.burnTick >= 0.5) {
          e.burnTick = 0;
          this.damageEnemy(e, 1.8 + this.level * 0.25, false, false);
          this.spawnBurst(e.x, e.y - 10, '#F97316', 3);
        }
      }

      if (e.hp <= 0) {
        this.killEnemy(e, room);
        room.enemies.splice(i, 1);
        continue;
      }

      const dx = this.px - e.x;
      const dy = this.py - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = dx / dist;
      const ny = dy / dist;

      // Update 4-directional facing toward player
      if (Math.abs(dy) > Math.abs(dx)) {
        e.facing = dy < 0 ? 'up' : 'down';
      } else {
        e.facing = dx < 0 ? 'left' : 'right';
      }

      // Enemy-specific AI
      if (e.kind === 'gastly') {
        // Gastly: floats smoothly over rocks/pits, keeps mid-range pressure & telegraphs tongue spit
        const desiredDist = 148;
        const strafeDir = e.id % 2 === 0 ? 1 : -1;
        let tvx = 0;
        let tvy = 0;

        if (e.shootWindup > 0) {
          // Hold steady while telegraphing Shoot-Anim tongue spit
          e.shootWindup -= dt;
          tvx = 0;
          tvy = 0;
          if (e.shootWindup <= 0) {
            audio.gastlySpit();
            this.fireEnemyShot(e.x, e.y - 12, nx, ny, 215, '#E879F9');
            if (e.alpha) {
              const ang = Math.atan2(ny, nx);
              this.fireEnemyShot(e.x, e.y - 12, Math.cos(ang + 0.24), Math.sin(ang + 0.24), 205, '#E879F9');
              this.fireEnemyShot(e.x, e.y - 12, Math.cos(ang - 0.24), Math.sin(ang - 0.24), 205, '#E879F9');
            }
          }
        } else {
          if (dist > desiredDist + 24) {
            tvx = nx * e.speed + -ny * e.speed * 0.35 * strafeDir;
            tvy = ny * e.speed + nx * e.speed * 0.35 * strafeDir;
          } else if (dist < desiredDist - 35) {
            tvx = -nx * e.speed * 0.75 + -ny * e.speed * 0.5 * strafeDir;
            tvy = -ny * e.speed * 0.75 + nx * e.speed * 0.5 * strafeDir;
          } else {
            tvx = -ny * e.speed * 0.8 * strafeDir;
            tvy = nx * e.speed * 0.8 * strafeDir;
          }

          e.shootCooldown -= dt * smokeSlow;
          if (e.shootCooldown <= 0 && dist < 320) {
            e.shootWindup = 0.38; // Visible Shoot-Anim telegraph!
            e.shootCooldown = (e.alpha ? 1.55 : 2.1) + Math.random() * 0.5;
          }
        }

        e.vx += (tvx * smokeSlow - e.vx) * Math.min(1, 6 * dt);
        e.vy += (tvy * smokeSlow - e.vy) * Math.min(1, 6 * dt);
      } else if (e.kind === 'shellder' || e.kind === 'magnemite' || e.kind === 'electabuzz' || e.kind === 'magmar' || e.kind === 'haunter') {
        // Ranged enemies
        const keepDist = e.kind === 'haunter' ? 155 : 135;
        const moveMult = dist > keepDist ? 1 : -0.4;
        e.vx += (nx * e.speed * moveMult * smokeSlow - e.vx) * Math.min(1, 7 * dt);
        e.vy += (ny * e.speed * moveMult * smokeSlow - e.vy) * Math.min(1, 7 * dt);

        if (e.kind === 'haunter') {
          e.phaseAlpha = 0.58 + Math.sin(e.aiTimer * 4) * 0.36;
        }

        e.shootCooldown -= dt * smokeSlow;
        if (e.shootCooldown <= 0) {
          e.shootCooldown = e.kind === 'electabuzz' ? 1.65 : 2.05;
          const tint = e.kind === 'haunter' ? '#E879F9' : '#EF4444';
          this.fireEnemyShot(e.x, e.y - 10, nx, ny, 215, tint);
          if (e.kind === 'magmar' || e.kind === 'electabuzz' || e.alpha) {
            const ang = Math.atan2(ny, nx);
            this.fireEnemyShot(e.x, e.y - 10, Math.cos(ang + 0.28), Math.sin(ang + 0.28), 200, tint);
            this.fireEnemyShot(e.x, e.y - 10, Math.cos(ang - 0.28), Math.sin(ang - 0.28), 200, tint);
          }
        }
      } else {
        // Chasers (zubat, golbat, geodude, voltorb, slugma, houndour, rhydon, ember_minion)
        const wobble = Math.sin(e.aiTimer * 5 + e.id) * 0.35;
        const wx = nx * Math.cos(wobble) - ny * Math.sin(wobble);
        const wy = nx * Math.sin(wobble) + ny * Math.cos(wobble);
        e.vx += (wx * e.speed * smokeSlow - e.vx) * Math.min(1, 7 * dt);
        e.vy += (wy * e.speed * smokeSlow - e.vy) * Math.min(1, 7 * dt);
      }

      // Move enemy respecting flying vs ground tiles
      const nextX = e.x + e.vx * dt;
      const nextY = e.y + e.vy * dt;
      if (this.canEnemyOccupy(nextX, e.y, e.flying, room)) e.x = nextX;
      else e.vx *= -0.4;
      if (this.canEnemyOccupy(e.x, nextY, e.flying, room)) e.y = nextY;
      else e.vy *= -0.4;

      // Contact damage with player
      if (Math.hypot(this.px - e.x, this.py - e.y) <= e.radius + 11) {
        this.damagePlayer(1);
      }
    }
  }

  private canEnemyOccupy(x: number, y: number, flying: boolean, room: RoomData): boolean {
    if (x < TILE_SIZE + 12 || x > CANVAS_W - TILE_SIZE - 12 || y < TILE_SIZE + 12 || y > CANVAS_H - TILE_SIZE - 12) {
      return false;
    }
    if (flying) return true; // Flying enemies (Gastly, Zubat, Magnemite, Haunter) glide over rocks & pits!
    const col = Math.floor(x / TILE_SIZE);
    const row = Math.floor(y / TILE_SIZE);
    const tile = room.tiles[row]?.[col];
    return tile ? isTileWalkable(tile, false) : false;
  }

  private fireEnemyShot(x: number, y: number, dx: number, dy: number, speed: number, color: string) {
    this.projectiles.push({
      id: this.allocId(),
      fromPlayer: false,
      x,
      y,
      vx: dx * speed,
      vy: dy * speed,
      radius: 6.2,
      damage: 1,
      distTraveled: 0,
      maxRange: 440,
      piercing: false,
      homing: false,
      burn: false,
      crit: false,
      color,
      hitIds: new Set<number>(),
    });
  }

  private damageEnemy(e: EnemyEntity, dmg: number, crit: boolean, burn: boolean) {
    e.hp -= dmg;
    e.hurtTimer = 0.16;
    if (burn) e.burnTimer = 2.8;
    audio.hitEnemy();
    this.texts.push({
      x: e.x + (Math.random() - 0.5) * 14,
      y: e.y - 22,
      vy: -36,
      text: `${Math.max(1, Math.round(dmg))}${crit ? '!' : ''}`,
      color: crit ? '#FDE047' : '#F8FAFC',
      life: 0.55,
      maxLife: 0.55,
    });
  }

  private killEnemy(e: EnemyEntity, room: RoomData) {
    audio.enemyDie();
    this.runKills++;
    this.spawnBurst(e.x, e.y - 10, e.kind === 'gastly' ? '#C084FC' : '#F97316', 12);

    // Ensure loot always lands on reachable walkable tile (BFS nearest walkable pixel)
    const safe = findNearestWalkablePixel(room.tiles, e.x, e.y);

    room.pickups.push({
      id: this.allocId(),
      kind: 'xp',
      x: safe.x,
      y: safe.y,
      vx: (Math.random() - 0.5) * 40,
      vy: (Math.random() - 0.5) * 40,
      value: e.xpValue,
      bobPhase: Math.random() * 6,
    });

    if (e.alpha) {
      const unowned = ALL_ITEM_IDS.filter((id) => !this.items.includes(id));
      const drop = unowned.length > 0 ? unowned[Math.floor(Math.random() * unowned.length)] : 'charcoal';
      room.pickups.push({
        id: this.allocId(),
        kind: 'item',
        x: safe.x,
        y: safe.y,
        vx: 0,
        vy: 0,
        value: 1,
        itemId: drop,
        bobPhase: 0,
      });
    } else {
      const roll = Math.random();
      if (roll < 0.36) {
        room.pickups.push({
          id: this.allocId(),
          kind: 'coin',
          x: safe.x + 8,
          y: safe.y,
          vx: 0,
          vy: 0,
          value: 2,
          bobPhase: Math.random() * 6,
        });
      } else if (roll < 0.52) {
        room.pickups.push({
          id: this.allocId(),
          kind: 'heart',
          x: safe.x - 8,
          y: safe.y,
          vx: 0,
          vy: 0,
          value: 2,
          bobPhase: Math.random() * 6,
        });
      } else if (roll < 0.6) {
        room.pickups.push({
          id: this.allocId(),
          kind: 'bomb',
          x: safe.x,
          y: safe.y + 8,
          vx: 0,
          vy: 0,
          value: 1,
          bobPhase: Math.random() * 6,
        });
      }
    }
  }

  // ==========================================
  // LEGENDARY KANTO BIRD BOSSES
  // ==========================================
  private createBoss(kind: BossKind): BossEntity {
    const specs: Record<BossKind, { name: string; title: string; hp: number }> = {
      articuno: { name: 'Articuno', title: 'Ave Legendaria del Hielo', hp: 165 },
      zapdos:   { name: 'Zapdos',   title: 'Ave Legendaria del Trueno', hp: 235 },
      moltres:  { name: 'Moltres',  title: 'Ave Legendaria de la Llama', hp: 310 },
    };
    const s = specs[kind];
    return {
      kind,
      name: s.name,
      title: s.title,
      x: CANVAS_W / 2,
      y: 125,
      vx: 0,
      vy: 0,
      hp: s.hp,
      maxHp: s.hp,
      radius: 26,
      phase: 1,
      attackTimer: 1.4,
      patternIndex: 0,
      stateTimer: 0,
      hurtTimer: 0,
      burnTimer: 0,
      burnTick: 0,
    };
  }

  private updateBoss(dt: number, room: RoomData) {
    const boss = room.boss;
    if (!boss) return;

    boss.hurtTimer = Math.max(0, boss.hurtTimer - dt);
    boss.stateTimer += dt;

    if (boss.burnTimer > 0) {
      boss.burnTimer -= dt;
      boss.burnTick += dt;
      if (boss.burnTick >= 0.5) {
        boss.burnTick = 0;
        this.damageBoss(boss, 2.2 + this.level * 0.3, false);
      }
    }

    const hpPct = boss.hp / boss.maxHp;
    boss.phase = hpPct <= 0.35 ? 3 : hpPct <= 0.68 ? 2 : 1;

    if (boss.hp <= 0) {
      audio.bombExplode();
      this.screenShake = 14;
      this.spawnRing(boss.x, boss.y, '#FDE047', 80);
      this.spawnBurst(boss.x, boss.y, '#F97316', 28);
      this.addXp(boss.kind === 'articuno' ? 140 : boss.kind === 'zapdos' ? 190 : 250);
      room.boss = null;
      room.cleared = true;
      this.runRoomsCleared++;

      // Boss reward item + Trapdoor (or Victory on Floor 3!)
      const unowned = ALL_ITEM_IDS.filter((id) => !this.items.includes(id));
      const reward = unowned.length > 0 ? unowned[Math.floor(Math.random() * unowned.length)] : 'charcoal';
      room.pickups.push({
        id: this.allocId(),
        kind: 'item',
        x: CANVAS_W / 2 - 54,
        y: CANVAS_H / 2 + 12,
        vx: 0,
        vy: 0,
        value: 1,
        itemId: reward,
        bobPhase: 0,
      });

      if (this.floor.floorNumber < 3 || this.isLabMode) {
        room.pickups.push({
          id: this.allocId(),
          kind: 'trapdoor',
          x: CANVAS_W / 2 + 54,
          y: CANVAS_H / 2 + 12,
          vx: 0,
          vy: 0,
          value: 1,
          bobPhase: 0,
        });
        this.showBanner(`¡${boss.name.toUpperCase()} DERROTADO!`, 'Recoge tu reliquia y baja por la trampilla', '#22C55E', 3.2);
      } else {
        this.mode = 'victory';
      }
      this.emitHud();
      return;
    }

    // Hover patrol motion
    const patrolX = CANVAS_W / 2 + Math.sin(boss.stateTimer * (1.1 + boss.phase * 0.25)) * 185;
    const patrolY = 128 + Math.cos(boss.stateTimer * 1.5) * 44;
    boss.x += (patrolX - boss.x) * Math.min(1, 2.2 * dt);
    boss.y += (patrolY - boss.y) * Math.min(1, 2.2 * dt);

    // Boss telegraphed attacks
    if (boss.telegraph) {
      boss.telegraph.timer -= dt;
      if (boss.telegraph.timer <= 0) {
        const tg = boss.telegraph;
        boss.telegraph = undefined;
        this.executeBossPattern(boss, tg.kind, room);
      }
    } else {
      boss.attackTimer -= dt;
      if (boss.attackTimer <= 0) {
        boss.attackTimer = Math.max(1.0, 2.15 - boss.phase * 0.35);
        const patterns: Array<'ring' | 'feather' | 'dash'> = ['feather', 'ring', 'dash'];
        const chosen = patterns[boss.patternIndex % patterns.length];
        boss.patternIndex++;
        boss.telegraph = {
          kind: chosen,
          x: boss.x,
          y: boss.y,
          tx: this.px,
          ty: this.py,
          timer: 0.45,
        };
      }
    }

    if (Math.hypot(this.px - boss.x, this.py - boss.y) <= boss.radius + 11) {
      this.damagePlayer(1);
    }
  }

  private executeBossPattern(boss: BossEntity, kind: 'dash' | 'beam' | 'ring' | 'feather', room: RoomData) {
    const tint = boss.kind === 'articuno' ? '#EF4444' : boss.kind === 'zapdos' ? '#E879F9' : '#EF4444';
    if (kind === 'ring') {
      const count = 8 + boss.phase * 4;
      const offset = boss.stateTimer;
      for (let i = 0; i < count; i++) {
        const a = offset + (i / count) * Math.PI * 2;
        this.fireEnemyShot(boss.x, boss.y, Math.cos(a), Math.sin(a), 195 + boss.phase * 15, tint);
      }
    } else if (kind === 'feather') {
      const base = Math.atan2(this.py - boss.y, this.px - boss.x);
      const fan = 3 + boss.phase * 2;
      for (let i = 0; i < fan; i++) {
        const a = base + (i - (fan - 1) / 2) * 0.2;
        this.fireEnemyShot(boss.x, boss.y, Math.cos(a), Math.sin(a), 245, tint);
      }
    } else {
      // Swoop dive + radial burst
      const dx = this.px - boss.x;
      const dy = this.py - boss.y;
      const len = Math.hypot(dx, dy) || 1;
      boss.x = Math.max(TILE_SIZE + 36, Math.min(CANVAS_W - TILE_SIZE - 36, boss.x + (dx / len) * 115));
      boss.y = Math.max(TILE_SIZE + 36, Math.min(CANVAS_H - TILE_SIZE - 36, boss.y + (dy / len) * 90));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        this.fireEnemyShot(boss.x, boss.y, Math.cos(a), Math.sin(a), 210, tint);
      }
      if (boss.kind === 'moltres' && boss.phase >= 2 && room.enemies.length < 2) {
        room.enemies.push(this.createEnemy('ember_minion', boss.x, boss.y + 20, false));
      }
    }
  }

  private damageBoss(boss: BossEntity, dmg: number, crit: boolean) {
    boss.hp -= dmg;
    boss.hurtTimer = 0.12;
    audio.hitEnemy();
    this.texts.push({
      x: boss.x + (Math.random() - 0.5) * 24,
      y: boss.y - 34,
      vy: -36,
      text: `${Math.max(1, Math.round(dmg))}${crit ? '!' : ''}`,
      color: crit ? '#FDE047' : '#F8FAFC',
      life: 0.55,
      maxLife: 0.55,
    });
  }

  // ==========================================
  // HAZARDS, PICKUPS, XP & PROGRESSION
  // ==========================================
  private updateHazards(dt: number, room: RoomData) {
    // Spikes damage ground player
    if (!this.stats.flying && this.dashTimer <= 0) {
      const col = Math.floor(this.px / TILE_SIZE);
      const row = Math.floor(this.py / TILE_SIZE);
      if (room.tiles[row]?.[col] === 'spikes') {
        this.damagePlayer(1);
      }
    }

    // Electric coils periodically pulse shockwaves during active combat
    if (!room.cleared && this.floor.biome === 'electric') {
      this.coilTickTimer += dt;
      if (this.coilTickTimer >= 3.2) {
        this.coilTickTimer = 0;
        for (let r = 1; r < ROOM_ROWS - 1; r++) {
          for (let c = 1; c < ROOM_COLS - 1; c++) {
            if (room.tiles[r][c] === 'coil') {
              const cx = (c + 0.5) * TILE_SIZE;
              const cy = (r + 0.5) * TILE_SIZE;
              this.spawnRing(cx, cy, '#FACC15', 34);
              for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                this.fireEnemyShot(cx, cy, dx, dy, 175, '#E879F9');
              }
            }
          }
        }
      }
    }
  }

  private updatePickups(dt: number, room: RoomData) {
    for (let i = room.pickups.length - 1; i >= 0; i--) {
      const pk = room.pickups[i];
      pk.bobPhase += dt * 4;
      pk.x += pk.vx * dt;
      pk.y += pk.vy * dt;
      pk.vx *= 0.88;
      pk.vy *= 0.88;

      const dist = Math.hypot(this.px - pk.x, this.py - pk.y);
      // Magnetic pull on XP orbs
      if (pk.kind === 'xp' && dist < 96) {
        pk.x += ((this.px - pk.x) / (dist || 1)) * 220 * dt;
        pk.y += ((this.py - pk.y) / (dist || 1)) * 220 * dt;
      }

      if (dist <= (pk.kind === 'trapdoor' ? 22 : 20)) {
        if (pk.kind === 'xp') {
          this.addXp(pk.value);
          audio.pickup('xp');
          room.pickups.splice(i, 1);
        } else if (pk.kind === 'coin') {
          this.coins += pk.value;
          audio.pickup('coin');
          this.texts.push({ x: pk.x, y: pk.y - 12, vy: -28, text: `+${pk.value}₽`, color: '#FACC15', life: 0.7, maxLife: 0.7 });
          room.pickups.splice(i, 1);
        } else if (pk.kind === 'bomb') {
          this.bombsCount += pk.value;
          audio.pickup('coin');
          this.texts.push({ x: pk.x, y: pk.y - 12, vy: -28, text: `+${pk.value} Bomba`, color: '#CBD5E1', life: 0.7, maxLife: 0.7 });
          room.pickups.splice(i, 1);
        } else if (pk.kind === 'heart') {
          if (this.hp < this.stats.maxHp) {
            this.hp = Math.min(this.stats.maxHp, this.hp + pk.value);
            audio.pickup('heart');
            this.texts.push({ x: pk.x, y: pk.y - 12, vy: -28, text: `+${pk.value} HP`, color: '#22C55E', life: 0.7, maxLife: 0.7 });
            room.pickups.splice(i, 1);
          }
        } else if (pk.kind === 'item' && pk.itemId) {
          this.collectItem(pk.itemId);
          room.pickups.splice(i, 1);
        } else if (pk.kind === 'shop_item') {
          const price = pk.price ?? 10;
          if (this.coins >= price) {
            this.coins -= price;
            if (pk.itemId) {
              this.collectItem(pk.itemId);
            } else {
              this.hp = Math.min(this.stats.maxHp, this.hp + 4);
              audio.pickup('heart');
              this.texts.push({ x: pk.x, y: pk.y - 14, vy: -28, text: 'CURADO', color: '#22C55E', life: 0.8, maxLife: 0.8 });
            }
            room.pickups.splice(i, 1);
          }
        } else if (pk.kind === 'trapdoor') {
          const nextFloor = Math.min(3, this.floor.floorNumber + 1) as 1 | 2 | 3;
          this.loadFloor(nextFloor);
          const accent = nextFloor === 2 ? '#FACC15' : '#F97316';
          const bossLabel = nextFloor === 2 ? 'Zapdos' : 'Moltres';
          this.showBanner(this.floor.name.toUpperCase(), `Derrota a ${bossLabel} en la cámara final`, accent, 3.0);
          audio.doorOpen();
          this.emitHud();
          return;
        }
      }
    }
  }

  private collectItem(id: ItemId) {
    const def = ITEM_CATALOG[id];
    const prevMax = this.stats.maxHp;
    this.items.push(id);
    this.stats = recalculateStats(this.level, this.items, this.focusSashUsedThisFloor);
    const hpGain = Math.max(0, this.stats.maxHp - prevMax);
    this.hp = Math.min(this.stats.maxHp, this.hp + hpGain);
    audio.pickup('item');
    this.showBanner(def.name.toUpperCase(), def.subtitle, def.color, 2.5);
    this.spawnRing(this.px, this.py - 12, def.color, 36);
  }

  private addXp(amount: number) {
    const prevLevel = this.level;
    const prevStage = getEvolutionStage(prevLevel);
    this.xp += amount;
    this.level = getLevelFromXp(this.xp);

    if (this.level > prevLevel) {
      const prevMax = this.stats.maxHp;
      this.stats = recalculateStats(this.level, this.items, this.focusSashUsedThisFloor);
      this.hp = Math.min(this.stats.maxHp, this.hp + Math.max(1, this.stats.maxHp - prevMax));
      const newStage = getEvolutionStage(this.level);

      if (newStage !== prevStage) {
        audio.evolve();
        this.screenShake = 8;
        this.spawnRing(this.px, this.py - 14, '#FDE047', 58);
        const label = newStage === 'charmeleon' ? 'CHARMELEON' : 'CHARIZARD';
        const sub =
          newStage === 'charmeleon'
            ? 'Nv. 5 · Desbloqueado Pantalla de Humo (Q) y +18% Daño'
            : 'Nv. 10 · ¡Vuelo sobre fosas/lava y Llamarada (Q)!';
        this.showBanner(`¡EVOLUCIÓN A ${label}!`, sub, '#F97316', 3.4);
      } else {
        audio.levelUp();
        this.texts.push({
          x: this.px,
          y: this.py - 32,
          vy: -32,
          text: `¡NIVEL ${this.level}!`,
          color: '#38BDF8',
          life: 1.0,
          maxLife: 1.0,
        });
        if (this.level === 3) {
          this.showBanner('HABILIDAD DESBLOQUEADA', 'Garra Dragón (Shift) refleja proyectiles enemigos', '#FACC15', 2.6);
        }
      }
    }
  }

  private damagePlayer(amount: number) {
    if (this.invulnTimer > 0 || this.isFainting) return;
    if (this.stats.dodgeChance > 0 && Math.random() < this.stats.dodgeChance) {
      this.texts.push({ x: this.px, y: this.py - 28, vy: -30, text: 'ESQUIVA', color: '#14B8A6', life: 0.7, maxLife: 0.7 });
      this.invulnTimer = 0.4;
      return;
    }

    if (this.hp - amount <= 0 && this.stats.hasFocusSash && !this.focusSashUsedThisFloor) {
      this.focusSashUsedThisFloor = true;
      this.stats = recalculateStats(this.level, this.items, true);
      this.hp = 1;
      this.invulnTimer = 1.6;
      this.screenShake = 8;
      audio.secretReveal();
      this.texts.push({ x: this.px, y: this.py - 30, vy: -26, text: '¡BANDA FOCUS!', color: '#FACC15', life: 1.2, maxLife: 1.2 });
      this.emitHud();
      return;
    }

    this.hp = Math.max(0, this.hp - amount);
    this.invulnTimer = 0.95;
    this.painAnimTimer = 0.35;
    this.screenShake = 7;
    this.hitStop = 0.04;
    audio.playerHurt();
    this.spawnBurst(this.px, this.py - 10, '#EF4444', 10);

    if (this.hp <= 0) {
      this.isFainting = true;
      this.faintTimer = 0;
      this.pvx = 0;
      this.pvy = 0;
    }
    this.emitHud();
  }

  private checkRoomCompletion(room: RoomData) {
    if (room.cleared) return;
    if (room.enemies.length > 0 || room.boss) return;

    // Ambush second wave
    if (room.type === 'event_ambush' && room.ambushWave === 1) {
      room.ambushWave = 2;
      this.showBanner('OLEADA 2 / 2', '¡Refuerzos entrando a la sala!', '#F97316', 1.8);
      for (let i = 0; i < 4; i++) {
        const pos = this.findSafeEnemySpawn(room);
        const kind: EnemyKind =
          this.floor.biome === 'ice' ? (i % 2 === 0 ? 'gastly' : 'golbat') :
          this.floor.biome === 'electric' ? (i % 2 === 0 ? 'gastly' : 'electabuzz') :
          i % 2 === 0 ? 'houndour' : 'magmar';
        room.enemies.push(this.createEnemy(kind, pos.x, pos.y, false));
      }
      return;
    }

    room.cleared = true;
    room.fogActive = false;
    this.runRoomsCleared++;
    audio.doorOpen();

    if (this.items.includes('leftovers') && this.hp < this.stats.maxHp) {
      this.hp = Math.min(this.stats.maxHp, this.hp + 1);
      this.texts.push({ x: this.px, y: this.py - 28, vy: -26, text: '+1 Restos', color: '#22C55E', life: 0.9, maxLife: 0.9 });
    }

    // Room clear bonus drop
    const safe = findNearestWalkablePixel(room.tiles, CANVAS_W / 2, CANVAS_H / 2);
    if (room.type === 'event_ambush' || room.type === 'event_fog') {
      room.pickups.push(
        { id: this.allocId(), kind: 'coin', x: safe.x - 16, y: safe.y, vx: 0, vy: 0, value: 4, bobPhase: 0 },
        { id: this.allocId(), kind: 'bomb', x: safe.x + 16, y: safe.y, vx: 0, vy: 0, value: 1, bobPhase: 1.5 }
      );
    } else if (Math.random() < 0.45) {
      room.pickups.push({
        id: this.allocId(),
        kind: Math.random() < 0.6 ? 'coin' : 'heart',
        x: safe.x,
        y: safe.y,
        vx: 0,
        vy: 0,
        value: 2,
        bobPhase: 0,
      });
    }
    this.emitHud();
  }

  private checkDoorTransitions(room: RoomData) {
    if (!room.cleared || this.roomTransitionCooldown > 0) return;

    for (const dir of ['up', 'down', 'left', 'right'] as Direction[]) {
      const conn = room.doors[dir];
      if (!conn || !conn.opened) continue;
      const dt = DOOR_TILES[dir];
      const dx = (dt.col + 0.5) * TILE_SIZE;
      const dy = (dt.row + 0.5) * TILE_SIZE;
      if (Math.hypot(this.px - dx, this.py - dy) < 26) {
        this.transitionToRoom(conn.targetX, conn.targetY, dir);
        return;
      }
    }
  }

  private transitionToRoom(gx: number, gy: number, enteredVia: Direction) {
    const nextKey = roomKey(gx, gy);
    const nextRoom = this.floor.rooms.get(nextKey);
    if (!nextRoom) return;

    this.floor.currentKey = nextKey;
    nextRoom.visited = true;
    nextRoom.discovered = true;
    for (const conn of Object.values(nextRoom.doors)) {
      if (conn && !conn.isSecretWall) {
        const adj = this.floor.rooms.get(roomKey(conn.targetX, conn.targetY));
        if (adj) adj.discovered = true;
      }
    }

    this.projectiles = [];
    this.bombs = [];
    this.particles = [];
    this.roomTransitionCooldown = 0.28;

    // Position player cleanly inside opposite entrance
    if (enteredVia === 'up') {
      this.px = 7.5 * TILE_SIZE;
      this.py = 7.3 * TILE_SIZE;
    } else if (enteredVia === 'down') {
      this.px = 7.5 * TILE_SIZE;
      this.py = 1.7 * TILE_SIZE;
    } else if (enteredVia === 'left') {
      this.px = 13.3 * TILE_SIZE;
      this.py = 4.5 * TILE_SIZE;
    } else {
      this.px = 1.7 * TILE_SIZE;
      this.py = 4.5 * TILE_SIZE;
    }

    this.spawnEnemiesForRoom(nextRoom);
    this.emitHud();
  }

  private spawnBurst(x: number, y: number, color: string, count: number) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 110;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.25 + Math.random() * 0.2,
        maxLife: 0.45,
        size: 3 + Math.random() * 3,
        color,
      });
    }
  }

  private spawnRing(x: number, y: number, color: string, radius: number) {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0.28,
      maxLife: 0.28,
      size: radius,
      color,
      ring: true,
    });
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.texts.splice(i, 1);
        continue;
      }
      t.y += t.vy * dt;
    }
  }

  // ==========================================
  // RENDERING PIPELINE (2.5D ENV + HIGH CONTRAST ENTITIES)
  // ==========================================
  private render() {
    const ctx = this.ctx;
    const room = this.currentRoom();

    ctx.save();
    if (this.screenShake > 0.2) {
      ctx.translate(
        Math.round((Math.random() - 0.5) * this.screenShake),
        Math.round((Math.random() - 0.5) * this.screenShake)
      );
    }

    // 1. 2.5D Pixel-Art Biome Environment (walls, flagstones, torches, secret cracks, doors, hazards)
    this.envRenderer.renderStaticAndDynamic(ctx, room, this.floor.biome, this.elapsed);

    // 2. Pickups & Pedestals
    for (const pk of room.pickups) {
      this.renderPickup(ctx, pk);
    }

    // 3. Bombs
    for (const b of this.bombs) {
      const blink = Math.sin((1 - b.fuse / b.maxFuse) * 28) > 0;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(b.x, b.y + 8, 10, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = blink ? '#EF4444' : '#1E293B';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0B0D12';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#FDE047';
      ctx.fillRect(b.x - 1, b.y - 13, 3, 5);
    }

    // 4. Depth-sorted Entities (Player + Enemies)
    const drawList: Array<{ y: number; draw: () => void }> = [];

    for (const e of room.enemies) {
      drawList.push({
        y: e.y,
        draw: () => {
          drawEnemySprite(
            ctx,
            e.kind,
            e.x,
            e.y,
            e.facing,
            e.animTimer,
            e.hurtTimer,
            e.shootWindup,
            e.alpha,
            e.phaseAlpha ?? 1
          );
          // Compact enemy HP bar when damaged
          if (e.hp < e.maxHp) {
            const bw = e.alpha ? 36 : 26;
            const bx = e.x - bw / 2;
            const by = e.y - (e.kind === 'gastly' ? 46 : 36);
            ctx.fillStyle = '#0B0D12';
            ctx.fillRect(bx - 1, by - 1, bw + 2, 5);
            ctx.fillStyle = '#EF4444';
            ctx.fillRect(bx, by, bw * Math.max(0, e.hp / e.maxHp), 3);
          }
        },
      });
    }

    drawList.push({
      y: this.py,
      draw: () => {
        const moving = Math.hypot(this.pvx, this.pvy) > 12;
        const anim: CharmanderAnimState = this.isFainting
          ? 'faint'
          : this.painAnimTimer > 0
          ? 'pain'
          : this.attackAnimTimer > 0
          ? 'attack'
          : moving
          ? 'walk'
          : 'idle';
        drawPlayerSprite(
          ctx,
          getEvolutionStage(this.level),
          this.px,
          this.py,
          this.pFacing,
          anim,
          this.elapsed,
          moving,
          this.invulnTimer > 0 && Math.floor(this.elapsed * 18) % 2 === 0,
          Math.min(1, this.faintTimer / 0.65)
        );
      },
    });

    drawList.sort((a, b) => a.y - b.y);
    for (const item of drawList) item.draw();

    // 5. Boss + Telegraph
    if (room.boss) {
      if (room.boss.telegraph) {
        ctx.save();
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.72)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(room.boss.x, room.boss.y, 44, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      drawBossSprite(
        ctx,
        room.boss.kind,
        room.boss.x,
        room.boss.y,
        this.elapsed,
        room.boss.hurtTimer,
        room.boss.phase
      );
    }

    // 6. Dragon Claw slash arc
    if (this.clawVisualTimer > 0) {
      ctx.save();
      ctx.translate(this.px, this.py - 10);
      ctx.rotate(this.clawAngle);
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, 44, -0.95, 0.95);
      ctx.stroke();
      ctx.strokeStyle = '#E0F2FE';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 40, -0.85, 0.85);
      ctx.stroke();
      ctx.restore();
    }

    // 7. Projectiles (Strict high-contrast rules!)
    for (const p of this.projectiles) {
      if (p.fromPlayer) {
        // Player fire: warm glowing outer halo + crisp bright white/yellow core
        ctx.fillStyle = p.reflected ? '#38BDF8' : p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFBEB';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * 0.52, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Enemy danger shots: ALWAYS 1px dark #0B0D12 outline + pulsing crimson/magenta fill
        const pulse = 1 + Math.sin(this.elapsed * 22 + p.id) * 0.12;
        const r = p.radius * pulse;
        ctx.fillStyle = '#0B0D12';
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FDF2F8';
        ctx.beginPath();
        ctx.arc(p.x - r * 0.25, p.y - r * 0.25, r * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 8. Particles & Floating Combat Numbers
    for (const pt of this.particles) {
      const a = Math.max(0, pt.life / pt.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      if (pt.ring) {
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * (1.25 - a * 0.45), 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = pt.color;
        ctx.fillRect(Math.round(pt.x - pt.size / 2), Math.round(pt.y - pt.size / 2), Math.round(pt.size), Math.round(pt.size));
      }
      ctx.restore();
    }

    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    for (const ft of this.texts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.fillStyle = '#0B0D12';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    ctx.restore();
  }

  private renderPickup(ctx: CanvasRenderingContext2D, pk: PickupEntity) {
    const bob = Math.sin(pk.bobPhase) * 3;
    if (pk.kind === 'trapdoor') {
      ctx.fillStyle = '#0B0D12';
      ctx.fillRect(pk.x - 20, pk.y - 20, 40, 40);
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 3;
      ctx.strokeRect(pk.x - 19, pk.y - 19, 38, 38);
      ctx.fillStyle = '#1E293B';
      for (let ly = -12; ly <= 12; ly += 8) {
        ctx.fillRect(pk.x - 10, pk.y + ly, 20, 3);
      }
      return;
    }

    if (pk.kind === 'item' || pk.kind === 'shop_item') {
      // Stone pedestal
      ctx.fillStyle = '#0B0D12';
      ctx.fillRect(pk.x - 16, pk.y + 2, 32, 12);
      ctx.fillStyle = '#475569';
      ctx.fillRect(pk.x - 14, pk.y + 4, 28, 8);
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(pk.x - 14, pk.y + 4, 28, 3);

      const def = pk.itemId ? ITEM_CATALOG[pk.itemId] : null;
      const col = def ? def.color : '#22C55E';
      const acc = def ? def.accent : '#BBF7D0';

      ctx.fillStyle = '#0B0D12';
      ctx.beginPath();
      ctx.arc(pk.x, pk.y - 10 + bob, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(pk.x, pk.y - 10 + bob, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = acc;
      ctx.beginPath();
      ctx.arc(pk.x - 2, pk.y - 12 + bob, 3.5, 0, Math.PI * 2);
      ctx.fill();

      if (pk.kind === 'shop_item' && pk.price !== undefined) {
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = this.coins >= pk.price ? '#FACC15' : '#EF4444';
        ctx.fillText(`${pk.price}₽`, pk.x, pk.y + 26);
      }
      return;
    }

    if (pk.kind === 'xp') {
      ctx.fillStyle = '#0B0D12';
      ctx.beginPath();
      ctx.arc(pk.x, pk.y + bob, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(pk.x, pk.y + bob, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#E0F2FE';
      ctx.fillRect(pk.x - 1, pk.y - 2 + bob, 2, 2);
    } else if (pk.kind === 'coin') {
      ctx.fillStyle = '#0B0D12';
      ctx.beginPath();
      ctx.arc(pk.x, pk.y + bob, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(pk.x, pk.y + bob, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FEF9C3';
      ctx.fillRect(pk.x - 1, pk.y - 3 + bob, 2, 6);
    } else if (pk.kind === 'heart') {
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(pk.x - 6, pk.y - 4 + bob, 5, 5);
      ctx.fillRect(pk.x + 1, pk.y - 4 + bob, 5, 5);
      ctx.fillRect(pk.x - 5, pk.y + bob, 10, 4);
      ctx.fillRect(pk.x - 3, pk.y + 4 + bob, 6, 2);
    } else if (pk.kind === 'bomb') {
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(pk.x, pk.y + bob, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FDE047';
      ctx.fillRect(pk.x - 1, pk.y - 10 + bob, 2, 4);
    }
  }

  private emitHud() {
    const room = this.currentRoom();
    const curLvlXp = LEVEL_XP_THRESHOLDS[Math.min(LEVEL_XP_THRESHOLDS.length - 1, this.level - 1)] ?? 0;
    const nextLvlXp = LEVEL_XP_THRESHOLDS[Math.min(LEVEL_XP_THRESHOLDS.length - 1, this.level)] ?? curLvlXp + 400;

    const minimap: MinimapRoom[] = [];
    for (const r of this.floor.rooms.values()) {
      minimap.push({
        gx: r.gx,
        gy: r.gy,
        type: r.type,
        visited: r.visited,
        cleared: r.cleared,
        discovered: r.discovered,
        current: roomKey(r.gx, r.gy) === this.floor.currentKey,
      });
    }

    this.onHudUpdate({
      mode: this.mode,
      isLabMode: this.isLabMode,
      floorNumber: this.floor.floorNumber,
      floorName: this.floor.name,
      biome: this.floor.biome,
      roomType: room.type,
      roomCleared: room.cleared,
      hp: this.hp,
      maxHp: this.stats.maxHp,
      level: this.level,
      xp: this.xp,
      xpForCurrentLevel: curLvlXp,
      xpForNextLevel: nextLvlXp,
      evolution: getEvolutionStage(this.level),
      coins: this.coins,
      bombs: this.bombsCount,
      items: [...this.items],
      stats: { ...this.stats },
      cooldowns: {
        dash: this.dashCooldown,
        dashMax: 1.6,
        claw: this.clawCooldown,
        clawMax: 2.4,
        special: this.specialCooldown,
        specialMax: this.level >= 10 ? 7.5 : 6.0,
      },
      unlockedAbilities: {
        dash: true,
        claw: this.level >= 3 || this.isLabMode,
        smoke: this.level >= 5 || this.isLabMode,
        inferno: this.level >= 10,
      },
      boss: room.boss
        ? {
            name: room.boss.name,
            title: room.boss.title,
            hp: Math.max(0, room.boss.hp),
            maxHp: room.boss.maxHp,
            phase: room.boss.phase,
          }
        : null,
      banner: this.banner
        ? {
            title: this.banner.title,
            subtitle: this.banner.subtitle,
            accent: this.banner.accent,
          }
        : null,
      minimap,
      runStats: {
        kills: this.runKills,
        roomsCleared: this.runRoomsCleared,
        timeSec: Math.floor(this.runTime),
        seed: this.runSeed,
      },
    });
  }
}

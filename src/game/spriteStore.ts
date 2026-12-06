import { SpriteAssetRecord, SpriteSlotId } from './types';

const DB_NAME = 'kanto_sanctum_sprites_v2';
const STORE_NAME = 'sprites';

class SpriteStore {
  private dbPromise: Promise<IDBDatabase> | null = null;
  private cache = new Map<SpriteSlotId, SpriteAssetRecord>();
  private images = new Map<SpriteSlotId, HTMLImageElement>();
  private listeners = new Set<() => void>();

  private openDB(): Promise<IDBDatabase> {
    if (!this.dbPromise) {
      this.dbPromise = new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') {
          reject(new Error('IndexedDB unavailable'));
          return;
        }
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'slotId' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return this.dbPromise;
  }

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    this.listeners.forEach((fn) => fn());
  }

  public async loadAll(): Promise<SpriteAssetRecord[]> {
    try {
      const db = await this.openDB();
      const records = await new Promise<SpriteAssetRecord[]>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => resolve((req.result as SpriteAssetRecord[]) || []);
        req.onerror = () => reject(req.error);
      });
      for (const rec of records) {
        this.cache.set(rec.slotId, rec);
        this.hydrateImage(rec);
      }
      this.emit();
      return records;
    } catch {
      return Array.from(this.cache.values());
    }
  }

  private hydrateImage(rec: SpriteAssetRecord) {
    const img = new Image();
    img.src = rec.dataUrl;
    this.images.set(rec.slotId, img);
  }

  public async save(rec: SpriteAssetRecord): Promise<void> {
    this.cache.set(rec.slotId, rec);
    this.hydrateImage(rec);
    try {
      const db = await this.openDB();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(rec);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Keep in-memory fallback
    }
    this.emit();
  }

  public async remove(slotId: SpriteSlotId): Promise<void> {
    this.cache.delete(slotId);
    this.images.delete(slotId);
    try {
      const db = await this.openDB();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(slotId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Ignore
    }
    this.emit();
  }

  public get(slotId: SpriteSlotId): SpriteAssetRecord | undefined {
    return this.cache.get(slotId);
  }

  public getAll(): SpriteAssetRecord[] {
    return Array.from(this.cache.values());
  }

  public getImage(slotId: SpriteSlotId): HTMLImageElement | undefined {
    const img = this.images.get(slotId);
    if (img && img.complete && img.naturalWidth > 0) return img;
    return undefined;
  }

  public drawCustomSprite(
    ctx: CanvasRenderingContext2D,
    slotId: SpriteSlotId,
    x: number,
    footY: number,
    time: number,
    facingLeft: boolean,
    rowOverride?: number
  ): boolean {
    const rec = this.cache.get(slotId);
    const img = this.getImage(slotId);
    if (!rec || !img) return false;

    const cols = Number.isFinite(rec.cols) ? Math.max(1, Math.floor(rec.cols)) : 1;
    const rows = Number.isFinite(rec.rows) ? Math.max(1, Math.floor(rec.rows)) : 1;
    const fps = Number.isFinite(rec.fps) ? Math.max(1, rec.fps) : 8;
    const scale = Number.isFinite(rec.scale) && rec.scale > 0.1 ? rec.scale : 1;
    const footOffsetY = Number.isFinite(rec.footOffsetY) ? rec.footOffsetY : 0;

    const cellW = img.naturalWidth / cols;
    const cellH = img.naturalHeight / rows;
    if (!Number.isFinite(cellW) || !Number.isFinite(cellH) || cellW <= 0 || cellH <= 0) {
      return false;
    }

    const frame = Math.floor(Math.max(0, time) * fps) % cols;
    const row = Math.min(rows - 1, Math.max(0, rowOverride ?? 0));

    const drawW = cellW * scale;
    const drawH = cellH * scale;

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(x), Math.round(footY + footOffsetY));
    if (rec.autoFlipX && facingLeft) {
      ctx.scale(-1, 1);
    }
    ctx.drawImage(
      img,
      frame * cellW,
      row * cellH,
      cellW,
      cellH,
      -drawW / 2,
      -drawH,
      drawW,
      drawH
    );
    ctx.restore();
    return true;
  }

  public exportPackJSON(): string {
    return JSON.stringify(
      {
        format: 'kanto-sanctum-sprite-pack-v1',
        exportedAt: new Date().toISOString(),
        sprites: this.getAll(),
      },
      null,
      2
    );
  }

  public async importPackJSON(jsonText: string): Promise<number> {
    const parsed = JSON.parse(jsonText);
    const list: SpriteAssetRecord[] = Array.isArray(parsed.sprites) ? parsed.sprites : [];
    let count = 0;
    for (const item of list) {
      if (item && item.slotId && item.dataUrl) {
        await this.save(item);
        count++;
      }
    }
    return count;
  }
}

export const spriteStore = new SpriteStore();

export interface SpriteAuditResult {
  qualityScore: number;
  verdict: 'optimo' | 'aceptable' | 'revisar';
  warnings: string[];
  hasTransparency: boolean;
  suggestedCols: number;
  suggestedRows: number;
}

export function auditSpriteImage(img: HTMLImageElement): SpriteAuditResult {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, w, h).data;

  let transparentPixels = 0;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 20) transparentPixels++;
  }
  const hasTransparency = transparentPixels / (w * h) > 0.05;
  const warnings: string[] = [];
  let score = 100;

  if (!hasTransparency) {
    score -= 35;
    warnings.push('Sin fondo transparente detectado (usa el botón Quitar Fondo Sólido).');
  }
  if (w < 16 || h < 16) {
    score -= 30;
    warnings.push('Resolución muy baja (< 16 px).');
  }
  if (w > 1024 || h > 1024) {
    score -= 15;
    warnings.push('Imagen muy grande (> 1024 px); ajusta la escala o recorta la hoja.');
  }

  let suggestedCols = 1;
  let suggestedRows = 1;
  if (w === 128 && h === 320) {
    suggestedCols = 4;
    suggestedRows = 10;
  } else if (w === 160 && h === 400) {
    suggestedCols = 4;
    suggestedRows = 10;
  } else if (w / h >= 2) {
    suggestedCols = Math.min(8, Math.max(2, Math.round(w / h)));
  }

  const verdict: SpriteAuditResult['verdict'] =
    score >= 80 ? 'optimo' : score >= 55 ? 'aceptable' : 'revisar';

  return {
    qualityScore: Math.max(0, score),
    verdict,
    warnings,
    hasTransparency,
    suggestedCols,
    suggestedRows,
  };
}

// Border flood-fill background remover for flat-color PNGs
export function removeSolidBackground(img: HTMLImageElement, tolerance = 28): string {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  const br = d[0], bg = d[1], bb = d[2];
  const visited = new Uint8Array(w * h);
  const stack: number[] = [0, w - 1, (h - 1) * w, h * w - 1];

  const close = (idx: number) => {
    const p = idx * 4;
    return (
      Math.abs(d[p] - br) <= tolerance &&
      Math.abs(d[p + 1] - bg) <= tolerance &&
      Math.abs(d[p + 2] - bb) <= tolerance
    );
  };

  while (stack.length > 0) {
    const idx = stack.pop()!;
    if (visited[idx]) continue;
    visited[idx] = 1;
    if (!close(idx)) continue;
    d[idx * 4 + 3] = 0;
    const x = idx % w;
    const y = Math.floor(idx / w);
    if (x > 0) stack.push(idx - 1);
    if (x < w - 1) stack.push(idx + 1);
    if (y > 0) stack.push(idx - w);
    if (y < h - 1) stack.push(idx + w);
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}

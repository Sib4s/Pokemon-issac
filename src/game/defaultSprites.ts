import { spriteStore } from './spriteStore';
import { BossKind, Direction, EnemyKind, EvolutionStage } from './types';

export const CHARMANDER_MASTER_URL = '/assets/sprites/charmander-master.png?v=pmd2';
export const GASTLY_MASTER_URL = '/assets/sprites/gastly-master.png?v=pmd2';

// Preload real PMD pixel-art master sheets: Charmander (128x320, 4x10 of 32x32) and Gastly (160x400, 4x10 of 40x40)
const charmanderSheet = new Image();
charmanderSheet.src = CHARMANDER_MASTER_URL;

const gastlySheet = new Image();
gastlySheet.src = GASTLY_MASTER_URL;

export type CharmanderAnimState = 'idle' | 'walk' | 'attack' | 'pain' | 'faint';
export type GastlyAnimState = 'walk' | 'shoot' | 'hurt';

const DIR_ROW_INDEX: Record<Direction, number> = {
  down: 0,
  right: 1,
  up: 2,
  left: 3,
};

export function drawPlayerSprite(
  ctx: CanvasRenderingContext2D,
  stage: EvolutionStage,
  x: number,
  footY: number,
  facing: Direction,
  anim: CharmanderAnimState,
  time: number,
  moving: boolean,
  invulnFlash: boolean,
  faintProgress = 0
) {
  ctx.save();
  if (invulnFlash && anim !== 'faint') {
    ctx.globalAlpha = 0.45;
  }

  // Ground shadow anchored at bottom-center feet pivot
  const shadowRx = stage === 'charizard' ? 16 : stage === 'charmeleon' ? 13 : 11;
  ctx.fillStyle = 'rgba(4, 6, 12, 0.52)';
  ctx.beginPath();
  ctx.ellipse(x, footY, shadowRx, shadowRx * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();

  // Check Sprite Studio custom override first
  const customDrawn = spriteStore.drawCustomSprite(
    ctx,
    stage,
    x,
    footY,
    moving ? time : 0,
    facing === 'left',
    DIR_ROW_INDEX[facing]
  );
  if (customDrawn) {
    ctx.restore();
    return;
  }

  // Charmander real PMD master sheet (4 cardinal directions, idle/walk/attack/pain/faint)
  if (
    stage === 'charmander' &&
    charmanderSheet.complete &&
    charmanderSheet.naturalWidth >= 128 &&
    charmanderSheet.naturalHeight >= 320
  ) {
    const dirIdx = DIR_ROW_INDEX[facing] ?? 0;
    let sx = 0;
    let sy = 0;
    const cell = 32;

    if (anim === 'faint') {
      const clamped = Math.max(0, Math.min(0.999, faintProgress));
      const f = Math.min(3, Math.floor(clamped * 4));
      sx = f * cell;
      sy = 9 * cell;
    } else if (anim === 'pain') {
      sx = dirIdx * cell;
      sy = 8 * cell;
    } else if (anim === 'attack') {
      const f = Math.floor(Math.max(0, time) * 14) % 4;
      sx = f * cell;
      sy = (4 + dirIdx) * cell;
    } else if (anim === 'walk' || moving) {
      const f = Math.floor(Math.max(0, time) * 9) % 4;
      sx = f * cell;
      sy = dirIdx * cell;
    } else {
      sx = 0;
      sy = dirIdx * cell;
    }

    ctx.imageSmoothingEnabled = false;
    const scale = 1.65;
    const dw = cell * scale;
    const dh = cell * scale;
    ctx.drawImage(
      charmanderSheet,
      sx,
      sy,
      cell,
      cell,
      Math.round(x - dw / 2),
      Math.round(footY - dh + 4),
      Math.round(dw),
      Math.round(dh)
    );
    ctx.restore();
    return;
  }

  // Procedural crisp pixel-art Charmeleon & Charizard (and Charmander fallback)
  const bob = moving ? Math.sin(time * 14) * 2 : Math.sin(time * 4) * 0.8;
  const hover = stage === 'charizard' ? -6 + Math.sin(time * 7) * 2.5 : 0;
  const cy = footY + bob + hover;
  const flip = facing === 'left' ? -1 : 1;

  ctx.translate(Math.round(x), Math.round(cy));
  if (facing === 'left' || facing === 'right') ctx.scale(flip, 1);

  if (stage === 'charizard') {
    // Wings
    const flap = Math.sin(time * 12) * 5;
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(-24, -36 + flap, 16, 18);
    ctx.fillRect(8, -36 + flap, 16, 18);
    ctx.fillStyle = '#0F766E';
    ctx.fillRect(-22, -34 + flap, 12, 14);
    ctx.fillRect(10, -34 + flap, 12, 14);
    ctx.fillStyle = '#EA580C';
    ctx.fillRect(-23, -36 + flap, 14, 3);
    ctx.fillRect(9, -36 + flap, 14, 3);
  }

  const primary = stage === 'charmeleon' ? '#DC2626' : '#F97316';
  const dark = stage === 'charmeleon' ? '#991B1B' : '#C2410C';
  const scale = stage === 'charizard' ? 1.2 : stage === 'charmeleon' ? 1.1 : 1.0;
  ctx.scale(scale, scale);

  // Tail & flame
  ctx.fillStyle = dark;
  ctx.fillRect(8, -14, 9, 4);
  ctx.fillStyle = '#EF4444';
  ctx.fillRect(15, -20 + Math.sin(time * 18) * 1.5, 6, 8);
  ctx.fillStyle = '#FDE047';
  ctx.fillRect(17, -18 + Math.sin(time * 18) * 1.5, 3, 5);

  // Body
  ctx.fillStyle = '#181014';
  ctx.fillRect(-10, -24, 20, 20);
  ctx.fillStyle = primary;
  ctx.fillRect(-8, -22, 16, 16);
  if (facing !== 'up') {
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(-5, -16, 10, 9);
  }

  // Head + horns for Charmeleon/Charizard
  ctx.fillStyle = '#181014';
  ctx.fillRect(-9, -36, 18, 14);
  ctx.fillStyle = primary;
  ctx.fillRect(-7, -34, 14, 10);
  if (stage !== 'charmander') {
    ctx.fillStyle = primary;
    ctx.fillRect(-6, -39, 4, 5);
    if (stage === 'charizard') ctx.fillRect(2, -39, 4, 5);
  }

  if (facing !== 'up') {
    ctx.fillStyle = '#0E7490';
    ctx.fillRect(-5, -31, 3, 4);
    ctx.fillRect(2, -31, 3, 4);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(-5, -31, 1, 2);
    ctx.fillRect(2, -31, 1, 2);
  }

  ctx.restore();
}

export function drawGastlySprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  footY: number,
  facing: Direction,
  anim: GastlyAnimState,
  time: number,
  alphaAura = false,
  hurtFlash = false
) {
  ctx.save();
  // Floating ethereal shadow
  ctx.fillStyle = 'rgba(15, 8, 28, 0.42)';
  ctx.beginPath();
  ctx.ellipse(x, footY, alphaAura ? 15 : 11, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (alphaAura) {
    ctx.strokeStyle = '#E879F9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, footY - 18, 22 + Math.sin(time * 7) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Check Sprite Studio custom override for Gastly
  if (spriteStore.drawCustomSprite(ctx, 'gastly', x, footY - 4, time, facing === 'left', DIR_ROW_INDEX[facing])) {
    ctx.restore();
    return;
  }

  const hoverY = Math.sin(time * 5.2 + x * 0.04) * 3.5;

  if (gastlySheet.complete && gastlySheet.naturalWidth >= 160) {
    const cell = 40;
    const dirIdx = DIR_ROW_INDEX[facing];
    let col = 0;
    let row = 0;

    if (anim === 'hurt') {
      const f = Math.floor(time * 16) % 2;
      if (dirIdx === 0) { col = f; row = 8; }
      else if (dirIdx === 1) { col = 2 + f; row = 8; }
      else if (dirIdx === 2) { col = f; row = 9; }
      else { col = 2 + f; row = 9; }
    } else if (anim === 'shoot') {
      col = Math.floor(time * 10) % 4;
      row = 4 + dirIdx;
    } else {
      col = Math.floor(time * 8) % 4;
      row = dirIdx;
    }

    ctx.imageSmoothingEnabled = false;
    const scale = alphaAura ? 1.55 : 1.25;
    const dw = cell * scale;
    const dh = cell * scale;
    if (hurtFlash) ctx.filter = 'brightness(1.85)';
    ctx.drawImage(
      gastlySheet,
      col * cell,
      row * cell,
      cell,
      cell,
      Math.round(x - dw / 2),
      Math.round(footY - dh + 2 + hoverY),
      Math.round(dw),
      Math.round(dh)
    );
    ctx.restore();
    return;
  }

  // Fallback procedural Gastly if PNG hasn't loaded yet
  const cy = footY - 18 + hoverY;
  ctx.fillStyle = 'rgba(168, 85, 247, 0.45)';
  ctx.beginPath();
  ctx.arc(x, cy, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#181024';
  ctx.beginPath();
  ctx.arc(x, cy, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(x - 6, cy - 4, 4, 3);
  ctx.fillRect(x + 2, cy - 4, 4, 3);
  ctx.restore();
}

export function drawEnemySprite(
  ctx: CanvasRenderingContext2D,
  kind: EnemyKind,
  x: number,
  footY: number,
  facing: Direction,
  time: number,
  hurtTimer: number,
  shootWindup: number,
  alpha: boolean,
  phaseAlpha = 1
) {
  if (kind === 'gastly') {
    const anim: GastlyAnimState =
      hurtTimer > 0 ? 'hurt' : shootWindup > 0 ? 'shoot' : 'walk';
    drawGastlySprite(ctx, x, footY, facing, anim, time, alpha, hurtTimer > 0);
    return;
  }

  ctx.save();
  ctx.globalAlpha = phaseAlpha;

  ctx.fillStyle = 'rgba(4, 6, 12, 0.48)';
  ctx.beginPath();
  ctx.ellipse(x, footY, alpha ? 15 : 11, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (alpha) {
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, footY - 14, 21 + Math.sin(time * 8) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }

  const bob = Math.sin(time * 9 + x * 0.05) * 2.5;
  const cy = footY - 14 + bob;
  const scale = alpha ? 1.25 : 1.0;

  ctx.translate(Math.round(x), Math.round(cy));
  ctx.scale(scale, scale);

  if (hurtTimer > 0) {
    ctx.filter = 'brightness(2)';
  }

  switch (kind) {
    case 'zubat':
    case 'golbat': {
      const wing = Math.sin(time * 18) * 6;
      const bodyCol = kind === 'golbat' ? '#4F46E5' : '#3B82F6';
      const innerCol = '#9333EA';
      ctx.fillStyle = '#0B0D12';
      ctx.fillRect(-16, -6 + wing, 10, 10);
      ctx.fillRect(6, -6 + wing, 10, 10);
      ctx.fillStyle = innerCol;
      ctx.fillRect(-14, -4 + wing, 7, 6);
      ctx.fillRect(7, -4 + wing, 7, 6);
      ctx.fillStyle = bodyCol;
      ctx.fillRect(-7, -8, 14, 14);
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(-4, -1, 8, 5);
      break;
    }
    case 'geodude':
    case 'rhydon': {
      const col = kind === 'rhydon' ? '#64748B' : '#9CA3AF';
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-12, -11, 24, 20);
      ctx.fillStyle = col;
      ctx.fillRect(-10, -9, 20, 16);
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(-6, -5, 4, 3);
      ctx.fillRect(2, -5, 4, 3);
      break;
    }
    case 'shellder': {
      ctx.fillStyle = '#1E1B4B';
      ctx.fillRect(-12, -10, 24, 18);
      ctx.fillStyle = '#7E22CE';
      ctx.fillRect(-10, -8, 20, 14);
      ctx.fillStyle = '#F43F5E';
      ctx.fillRect(-3, 4, 6, 5);
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(-5, -4, 3, 3);
      ctx.fillRect(2, -4, 3, 3);
      break;
    }
    case 'voltorb': {
      ctx.fillStyle = '#0B0D12';
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(0, 0, 10, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-5, -3, 3, 2);
      ctx.fillRect(2, -3, 3, 2);
      break;
    }
    case 'magnemite': {
      ctx.fillStyle = '#94A3B8';
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(-15, -5, 5, 4);
      ctx.fillRect(10, -5, 5, 4);
      ctx.fillStyle = '#3B82F6';
      ctx.fillRect(-15, 1, 5, 4);
      ctx.fillRect(10, 1, 5, 4);
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(-3, -3, 6, 6);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-1, -1, 2, 2);
      break;
    }
    case 'electabuzz': {
      ctx.fillStyle = '#0B0D12';
      ctx.fillRect(-12, -13, 24, 24);
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(-10, -11, 20, 20);
      ctx.fillStyle = '#18181B';
      ctx.fillRect(-8, -3, 16, 3);
      ctx.fillRect(-6, 3, 12, 3);
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(-6, -8, 4, 3);
      ctx.fillRect(2, -8, 4, 3);
      break;
    }
    case 'haunter': {
      ctx.fillStyle = '#4C1D95';
      ctx.beginPath();
      ctx.arc(0, -2, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7E22CE';
      ctx.fillRect(-16, 4, 6, 6);
      ctx.fillRect(10, 4, 6, 6);
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(-7, -6, 5, 4);
      ctx.fillRect(2, -6, 5, 4);
      ctx.fillStyle = '#F43F5E';
      ctx.fillRect(-5, 1, 10, 3);
      break;
    }
    case 'slugma':
    case 'ember_minion': {
      ctx.fillStyle = '#7C2D12';
      ctx.fillRect(-11, -8, 22, 16);
      ctx.fillStyle = '#EA580C';
      ctx.fillRect(-9, -10, 18, 16);
      ctx.fillStyle = '#FDE047';
      ctx.fillRect(-5, -6, 4, 4);
      ctx.fillRect(2, -6, 4, 4);
      break;
    }
    case 'houndour': {
      ctx.fillStyle = '#18181B';
      ctx.fillRect(-11, -10, 22, 18);
      ctx.fillStyle = '#EA580C';
      ctx.fillRect(-7, 2, 14, 5);
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(-8, -12, 16, 4);
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(-5, -5, 3, 3);
      ctx.fillRect(2, -5, 3, 3);
      break;
    }
    case 'magmar': {
      ctx.fillStyle = '#991B1B';
      ctx.fillRect(-13, -14, 26, 26);
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(-11, -12, 22, 22);
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(-6, -15, 12, 6);
      ctx.fillRect(-5, -2, 10, 8);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-5, -8, 3, 3);
      ctx.fillRect(2, -8, 3, 3);
      break;
    }
  }

  ctx.restore();
}

export function drawBossSprite(
  ctx: CanvasRenderingContext2D,
  kind: BossKind,
  x: number,
  y: number,
  time: number,
  hurtTimer: number,
  phase: 1 | 2 | 3
) {
  ctx.save();
  // Boss drop shadow
  ctx.fillStyle = 'rgba(4, 6, 12, 0.55)';
  ctx.beginPath();
  ctx.ellipse(x, y + 32, 30, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  if (spriteStore.drawCustomSprite(ctx, kind, x, y + 28, time, false, 0)) {
    ctx.restore();
    return;
  }

  const hover = Math.sin(time * 5.5) * 6;
  const flap = Math.sin(time * 10) * 10;
  ctx.translate(Math.round(x), Math.round(y + hover));
  if (hurtTimer > 0) ctx.filter = 'brightness(2)';

  // Phase aura ring
  if (phase >= 2) {
    ctx.strokeStyle =
      kind === 'articuno' ? 'rgba(56,189,248,0.55)' :
      kind === 'zapdos' ? 'rgba(250,204,21,0.55)' :
      'rgba(249,115,22,0.6)';
    ctx.lineWidth = phase === 3 ? 3 : 2;
    ctx.beginPath();
    ctx.arc(0, 0, 38 + Math.sin(time * 8) * 3, 0, Math.PI * 2);
    ctx.stroke();
  }

  const mainCol = kind === 'articuno' ? '#38BDF8' : kind === 'zapdos' ? '#FACC15' : '#F97316';
  const secCol = kind === 'articuno' ? '#1D4ED8' : kind === 'zapdos' ? '#18181B' : '#DC2626';
  const crestCol = kind === 'articuno' ? '#BAE6FD' : kind === 'zapdos' ? '#FEF08A' : '#FDE047';

  // Majestic pixel wings
  ctx.fillStyle = '#0B0D12';
  ctx.fillRect(-46, -18 + flap, 32, 22);
  ctx.fillRect(14, -18 + flap, 32, 22);
  ctx.fillStyle = secCol;
  ctx.fillRect(-44, -16 + flap, 28, 18);
  ctx.fillRect(16, -16 + flap, 28, 18);
  ctx.fillStyle = mainCol;
  ctx.fillRect(-40, -14 + flap, 22, 10);
  ctx.fillRect(18, -14 + flap, 22, 10);

  // Body & crest
  ctx.fillStyle = '#0B0D12';
  ctx.fillRect(-16, -24, 32, 42);
  ctx.fillStyle = mainCol;
  ctx.fillRect(-14, -22, 28, 38);
  ctx.fillStyle = crestCol;
  ctx.fillRect(-8, -32, 16, 12);
  ctx.fillRect(-10, -4, 20, 14);

  // Fierce eyes & beak
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(-9, -15, 5, 4);
  ctx.fillRect(4, -15, 5, 4);
  ctx.fillStyle = '#EF4444';
  ctx.fillRect(-8, -14, 3, 2);
  ctx.fillRect(5, -14, 3, 2);
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(-4, -9, 8, 6);

  ctx.restore();
}

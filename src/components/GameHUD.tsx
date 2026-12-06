import React from 'react';
import { Bomb, Coins, Flame, Heart, Pause, Shield, Sparkles, Wind } from 'lucide-react';
import { ITEM_CATALOG } from '../game/items';
import { HUDState, KeyBindings } from '../game/types';

interface GameHUDProps {
  hud: HUDState;
  keyBindings: KeyBindings;
  onOpenPause: () => void;
}

function formatKey(code: string): string {
  if (code === 'Space') return 'ESP';
  if (code === 'ShiftLeft' || code === 'ShiftRight') return 'SHIFT';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Arrow')) return code.slice(5, 8).toUpperCase();
  return code;
}

export const GameHUD: React.FC<GameHUDProps> = ({ hud, keyBindings, onOpenPause }) => {
  const fullHearts = Math.ceil(hud.maxHp / 2);
  const xpSpan = Math.max(1, hud.xpForNextLevel - hud.xpForCurrentLevel);
  const xpPct = Math.min(100, Math.max(0, ((hud.xp - hud.xpForCurrentLevel) / xpSpan) * 100));

  const stageLabel =
    hud.evolution === 'charizard'
      ? 'Charizard'
      : hud.evolution === 'charmeleon'
      ? 'Charmeleon'
      : 'Charmander';

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3 select-none">
      {/* Top Row: Vitals Left · Floor Info Center · Minimap Right */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left Vitals & XP */}
        <div className="pointer-events-auto flex flex-col gap-1.5 rounded-lg border border-[#1E2636] bg-[#0B0D12]/85 px-3 py-2 backdrop-blur-sm">
          <div className="flex items-center gap-1">
            {Array.from({ length: fullHearts }).map((_, idx) => {
              const hpForHeart = Math.max(0, Math.min(2, hud.hp - idx * 2));
              return (
                <Heart
                  key={idx}
                  className={`h-4 w-4 ${
                    hpForHeart === 2
                      ? 'fill-[#EF4444] text-[#EF4444]'
                      : hpForHeart === 1
                      ? 'fill-[#EF4444]/50 text-[#EF4444]'
                      : 'text-[#334155]'
                  }`}
                />
              );
            })}
          </div>

          {/* Evolution & XP Bar */}
          <div className="flex items-center gap-2 text-[11px]">
            <span className="font-display font-bold text-[#F97316]">{stageLabel}</span>
            <span className="text-[#475569]">·</span>
            <span className="font-mono-num font-semibold text-[#E2E8F0]">Nv. {hud.level}</span>
            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-[#1E293B]">
              <div
                className="h-full bg-[#38BDF8] transition-all duration-150"
                style={{ width: `${xpPct}%` }}
              />
            </div>
          </div>

          {/* Resources & Key Combat Stats */}
          <div className="flex items-center gap-3 font-mono-num text-[11px] text-[#CBD5E1]">
            <span className="flex items-center gap-1 text-[#FACC15]">
              <Coins className="h-3.5 w-3.5" />
              {hud.coins}
            </span>
            <span className="flex items-center gap-1 text-[#CBD5E1]">
              <Bomb className="h-3.5 w-3.5" />
              {hud.bombs}
            </span>
            <span className="text-[#475569]">·</span>
            <span>DMG {hud.stats.damage.toFixed(1)}</span>
            <span>CAD {hud.stats.fireRate.toFixed(1)}</span>
            {hud.stats.flying && <span className="text-[#38BDF8]">VUELO</span>}
          </div>

          {/* Collected Items Strip */}
          {hud.items.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 pt-0.5">
              {hud.items.map((id, idx) => {
                const def = ITEM_CATALOG[id];
                return (
                  <div
                    key={`${id}-${idx}`}
                    title={`${def.name}: ${def.subtitle}`}
                    className="h-3.5 w-3.5 rounded-sm border border-[#0B0D12]"
                    style={{ backgroundColor: def.color }}
                  />
                );
              })}
            </div>
          )}
        </div>

        {/* Top-Center Floor Name & Pause */}
        <div className="pointer-events-auto flex items-center gap-2 rounded-lg border border-[#1E2636] bg-[#0B0D12]/85 px-3 py-1.5 backdrop-blur-sm">
          <span className="font-display text-xs font-bold tracking-wide text-[#F1F5F9]">
            {hud.floorName}
          </span>
          {hud.isLabMode && (
            <>
              <span className="text-[#475569]">·</span>
              <span className="font-mono-num text-[11px] font-semibold text-[#38BDF8]">LAB</span>
            </>
          )}
          <button
            onClick={onOpenPause}
            title="Pausa y Controles (Esc)"
            className="ml-1 rounded p-1 text-[#94A3B8] transition hover:bg-[#1E293B] hover:text-white cursor-pointer"
          >
            <Pause className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Top-Right 9x9 Procedural Minimap */}
        <div className="rounded-lg border border-[#1E2636] bg-[#0B0D12]/85 p-2 backdrop-blur-sm">
          <div className="grid grid-cols-9 gap-0.5" style={{ width: '112px', height: '112px' }}>
            {Array.from({ length: 81 }).map((_, idx) => {
              const gx = idx % 9;
              const gy = Math.floor(idx / 9);
              const rm = hud.minimap.find((m) => m.gx === gx && m.gy === gy);
              if (!rm || !rm.discovered) {
                return <div key={idx} className="h-2.5 w-2.5 rounded-[1px]" />;
              }

              let bg = 'bg-[#334155]';
              if (rm.current) bg = 'bg-[#F97316] ring-1 ring-white';
              else if (rm.type === 'boss') bg = 'bg-[#EF4444]';
              else if (rm.type === 'treasure') bg = 'bg-[#FACC15]';
              else if (rm.type === 'shop') bg = 'bg-[#3B82F6]';
              else if (rm.type === 'secret' || rm.type === 'super_secret') bg = 'bg-[#A855F7]';
              else if (rm.type.startsWith('event_')) bg = 'bg-[#EC4899]';
              else if (rm.visited) bg = 'bg-[#64748B]';

              return (
                <div
                  key={idx}
                  className={`flex h-2.5 w-2.5 items-center justify-center rounded-[1px] text-[7px] font-bold text-[#0B0D12] ${bg}`}
                >
                  {rm.type === 'boss' ? '!' : rm.type === 'secret' || rm.type === 'super_secret' ? '?' : ''}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Center Room / Evolution / Item Banner */}
      {hud.banner && (
        <div className="mx-auto my-auto flex flex-col items-center rounded-lg border border-[#273248] bg-[#0B0D12]/90 px-5 py-2.5 text-center shadow-2xl backdrop-blur-sm">
          <span
            className="font-display text-base font-extrabold tracking-wider"
            style={{ color: hud.banner.accent }}
          >
            {hud.banner.title}
          </span>
          <span className="mt-0.5 text-xs text-[#CBD5E1]">{hud.banner.subtitle}</span>
        </div>
      )}

      {/* Bottom Row: Boss Bar & Ability Cooldowns */}
      <div className="flex flex-col items-center gap-2">
        {hud.boss && (
          <div className="w-full max-w-md rounded-lg border border-[#7F1D1D] bg-[#0B0D12]/90 px-3.5 py-2 backdrop-blur-sm">
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-display font-bold tracking-wide text-[#FCA5A5]">
                {hud.boss.name} · <span className="font-normal text-[#94A3B8]">{hud.boss.title}</span>
              </span>
              <span className="font-mono-num text-[11px] text-[#EF4444]">
                Fase {hud.boss.phase}/3
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded bg-[#1F1215]">
              <div
                className="h-full bg-gradient-to-r from-[#DC2626] to-[#F97316] transition-all duration-100"
                style={{ width: `${Math.max(0, (hud.boss.hp / hud.boss.maxHp) * 100)}%` }}
              />
            </div>
          </div>
        )}

        {/* Ergonomic Ability Bar */}
        <div className="flex items-center gap-2 rounded-lg border border-[#1E2636] bg-[#0B0D12]/85 px-3 py-1.5 text-[11px] backdrop-blur-sm">
          <AbilitySlot
            keyLabel={formatKey(keyBindings.dash)}
            name="Impulso"
            icon={<Wind className="h-3.5 w-3.5 text-[#F97316]" />}
            unlocked={hud.unlockedAbilities.dash}
            cd={hud.cooldowns.dash}
          />
          <AbilitySlot
            keyLabel={formatKey(keyBindings.claw)}
            name="Garra (Nv.3)"
            icon={<Shield className="h-3.5 w-3.5 text-[#38BDF8]" />}
            unlocked={hud.unlockedAbilities.claw}
            cd={hud.cooldowns.claw}
          />
          <AbilitySlot
            keyLabel={formatKey(keyBindings.bomb)}
            name={`Bomba (${hud.bombs})`}
            icon={<Bomb className="h-3.5 w-3.5 text-[#CBD5E1]" />}
            unlocked={hud.bombs > 0}
            cd={0}
          />
          <AbilitySlot
            keyLabel={formatKey(keyBindings.special)}
            name={hud.unlockedAbilities.inferno ? 'Llamarada' : 'Humo (Nv.5)'}
            icon={
              hud.unlockedAbilities.inferno ? (
                <Flame className="h-3.5 w-3.5 text-[#FDE047]" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-[#A855F7]" />
              )
            }
            unlocked={hud.unlockedAbilities.smoke}
            cd={hud.cooldowns.special}
          />
        </div>
      </div>
    </div>
  );
};

interface AbilitySlotProps {
  keyLabel: string;
  name: string;
  icon: React.ReactNode;
  unlocked: boolean;
  cd: number;
}

const AbilitySlot: React.FC<AbilitySlotProps> = ({ keyLabel, name, icon, unlocked, cd }) => {
  const ready = unlocked && cd <= 0.05;
  return (
    <div
      className={`flex items-center gap-1.5 rounded border px-2 py-1 ${
        ready
          ? 'border-[#273248] bg-[#131823] text-[#F1F5F9]'
          : 'border-[#1A2130] bg-[#0D1018] text-[#64748B]'
      }`}
    >
      {icon}
      <span className="font-mono-num text-[10px] font-bold text-[#94A3B8]">[{keyLabel}]</span>
      <span className="hidden sm:inline">{name}</span>
      {cd > 0.05 && <span className="font-mono-num text-[10px] text-[#F97316]">{cd.toFixed(1)}s</span>}
    </div>
  );
};

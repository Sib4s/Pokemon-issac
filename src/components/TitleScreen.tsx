import React from 'react';
import { FlaskConical, Flame, Layers, Play, Volume2, VolumeX } from 'lucide-react';
import { CHARMANDER_MASTER_URL, GASTLY_MASTER_URL } from '../game/defaultSprites';

interface TitleScreenProps {
  onStartRun: () => void;
  onStartLab: () => void;
  onOpenStudio: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  onStartRun,
  onStartLab,
  onOpenStudio,
  muted,
  onToggleMute,
}) => {
  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-[#0B0D12] px-6">
      {/* Subtle architectural grid backdrop */}
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'linear-gradient(to right, #1E293B 1px, transparent 1px), linear-gradient(to bottom, #1E293B 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 38%, rgba(249,115,22,0.14) 0%, rgba(11,13,18,0.88) 55%, #0B0D12 100%)',
        }}
      />

      {/* Audio toggle top-right */}
      <button
        onClick={onToggleMute}
        className="absolute right-6 top-6 z-10 flex items-center gap-2 rounded-lg border border-[#1E2636] bg-[#131823]/90 px-3 py-2 text-xs font-medium text-[#CBD5E1] transition hover:border-[#334155] hover:text-white cursor-pointer"
      >
        {muted ? <VolumeX className="h-4 w-4 text-[#94A3B8]" /> : <Volume2 className="h-4 w-4 text-[#F97316]" />}
        <span>{muted ? 'Audio Silenciado' : 'Audio Retro Activo'}</span>
      </button>

      <div className="relative z-10 flex max-w-2xl flex-col items-center text-center">
        {/* Live Sprite Showcase */}
        <div className="mb-6 flex items-end justify-center gap-8">
          <div className="flex flex-col items-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-xl border border-[#1E2636] bg-[#131823]/90 shadow-lg">
              <div
                className="pixelated h-16 w-16"
                style={{
                  backgroundImage: `url(${CHARMANDER_MASTER_URL})`,
                  backgroundSize: '256px 640px',
                  backgroundPosition: '0px 0px',
                }}
              />
            </div>
            <span className="mt-2 text-[11px] font-medium tracking-wide text-[#94A3B8]">
              Charmander
            </span>
          </div>

          <div className="flex flex-col items-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-xl border border-[#1E2636] bg-[#131823]/90 shadow-lg">
              <div
                className="pixelated h-16 w-16"
                style={{
                  backgroundImage: `url(${GASTLY_MASTER_URL})`,
                  backgroundSize: '256px 640px',
                  backgroundPosition: '0px 0px',
                }}
              />
            </div>
            <span className="mt-2 text-[11px] font-medium tracking-wide text-[#94A3B8]">
              Gastly
            </span>
          </div>
        </div>

        <p className="mb-2 font-mono-num text-xs font-medium uppercase tracking-[0.22em] text-[#F97316]">
          Roguelike 2.5D · Mazmorras Procedurales · 3 Biomas de Kanto
        </p>

        <h1 className="font-display text-5xl font-extrabold tracking-tight text-white sm:text-6xl">
          KANTO SANCTUM
        </h1>

        <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#94A3B8] sm:text-base">
          Explora cámaras 2.5D generadas al azar con Charmander, descubre muros agrietados con bombas, evoluciona hasta Charizard y vence a Articuno, Zapdos y Moltres.
        </p>

        {/* Action buttons */}
        <div className="mt-8 flex w-full flex-col gap-3 sm:flex-row sm:justify-center">
          <button
            onClick={onStartRun}
            className="flex items-center justify-center gap-2.5 rounded-lg bg-[#F97316] px-7 py-3.5 text-sm font-bold text-[#0B0D12] shadow-lg shadow-[#F97316]/20 transition hover:bg-[#FB923C] cursor-pointer"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Jugar Partida Roguelike</span>
          </button>

          <button
            onClick={onStartLab}
            className="flex items-center justify-center gap-2 rounded-lg border border-[#273248] bg-[#131823] px-5 py-3.5 text-sm font-semibold text-[#E2E8F0] transition hover:border-[#38BDF8] hover:text-white cursor-pointer"
          >
            <FlaskConical className="h-4 w-4 text-[#38BDF8]" />
            <span>Modo Laboratorio</span>
          </button>

          <button
            onClick={onOpenStudio}
            className="flex items-center justify-center gap-2 rounded-lg border border-[#273248] bg-[#131823] px-5 py-3.5 text-sm font-semibold text-[#E2E8F0] transition hover:border-[#A855F7] hover:text-white cursor-pointer"
          >
            <Layers className="h-4 w-4 text-[#A855F7]" />
            <span>Taller de Sprites</span>
          </button>
        </div>

        {/* Clean inline controls reference */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-[#1E2636] pt-5 text-xs text-[#94A3B8]">
          <span><strong className="font-mono-num text-[#E2E8F0]">WASD</strong> Mover</span>
          <span>·</span>
          <span><strong className="font-mono-num text-[#E2E8F0]">Flechas</strong> Disparar</span>
          <span>·</span>
          <span><strong className="font-mono-num text-[#E2E8F0]">Espacio</strong> Impulso Brasa</span>
          <span>·</span>
          <span><strong className="font-mono-num text-[#E2E8F0]">Shift</strong> Garra Dragón</span>
          <span>·</span>
          <span><strong className="font-mono-num text-[#E2E8F0]">E</strong> Bomba</span>
          <span>·</span>
          <span><strong className="font-mono-num text-[#E2E8F0]">Q</strong> Especial</span>
        </div>

        <div className="mt-4 flex items-center gap-2 text-[11px] text-[#64748B]">
          <Flame className="h-3.5 w-3.5 text-[#F97316]" />
          <span>Motor 2D Canvas a 60 Hz · Biomas Glaciar, Eléctrico y Volcánico</span>
        </div>
      </div>
    </div>
  );
};

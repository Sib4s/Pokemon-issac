import React, { useEffect, useState } from 'react';
import { Home, Keyboard, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { audio } from '../game/audio';
import { DEFAULT_KEY_BINDINGS, HUDState, KeyBindings } from '../game/types';

interface PauseModalProps {
  hud: HUDState;
  keyBindings: KeyBindings;
  onUpdateBindings: (kb: KeyBindings) => void;
  onResume: () => void;
  onRestart: () => void;
  onExitMenu: () => void;
}

const BIND_LABELS: Array<{ key: keyof KeyBindings; label: string }> = [
  { key: 'moveUp', label: 'Mover Arriba' },
  { key: 'moveDown', label: 'Mover Abajo' },
  { key: 'moveLeft', label: 'Mover Izquierda' },
  { key: 'moveRight', label: 'Mover Derecha' },
  { key: 'shootUp', label: 'Disparar Arriba' },
  { key: 'shootDown', label: 'Disparar Abajo' },
  { key: 'shootLeft', label: 'Disparar Izquierda' },
  { key: 'shootRight', label: 'Disparar Derecha' },
  { key: 'dash', label: 'Impulso Brasa' },
  { key: 'claw', label: 'Garra Dragón' },
  { key: 'bomb', label: 'Colocar Bomba' },
  { key: 'special', label: 'Humo / Llamarada' },
];

export const PauseModal: React.FC<PauseModalProps> = ({
  hud,
  keyBindings,
  onUpdateBindings,
  onResume,
  onRestart,
  onExitMenu,
}) => {
  const [listeningFor, setListeningFor] = useState<keyof KeyBindings | null>(null);
  const [audioPrefs, setAudioPrefs] = useState(() => audio.getPrefs());

  useEffect(() => {
    if (!listeningFor) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code !== 'Escape') {
        onUpdateBindings({ ...keyBindings, [listeningFor]: e.code });
      }
      setListeningFor(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [listeningFor, keyBindings, onUpdateBindings]);

  const isGameOver = hud.mode === 'gameover';
  const isVictory = hud.mode === 'victory';

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#07090F]/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-xl border border-[#273248] bg-[#131823] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#1E2636] pb-4">
          <div>
            <h2
              className={`font-display text-2xl font-extrabold ${
                isVictory ? 'text-[#22C55E]' : isGameOver ? 'text-[#EF4444]' : 'text-white'
              }`}
            >
              {isVictory
                ? '¡VICTORIA EN KANTO SANCTUM!'
                : isGameOver
                ? 'DERROTA EN LA MAZMORRA'
                : 'PAUSA Y CONTROLES'}
            </h2>
            <p className="mt-0.5 font-mono-num text-xs text-[#94A3B8]">
              Semilla #{hud.runStats.seed} · Bajas {hud.runStats.kills} · Salas {hud.runStats.roomsCleared} · Tiempo {hud.runStats.timeSec}s
            </p>
          </div>
          {!isGameOver && !isVictory && (
            <button
              onClick={onResume}
              className="flex items-center gap-1.5 rounded-lg bg-[#F97316] px-4 py-2 text-xs font-bold text-[#0B0D12] hover:bg-[#FB923C] cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Continuar
            </button>
          )}
        </div>

        {/* Audio Volume Row */}
        <div className="mt-4 flex items-center justify-between rounded-lg border border-[#1E2636] bg-[#0B0D12] px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-xs font-medium text-[#E2E8F0]">
            {audioPrefs.muted ? (
              <VolumeX className="h-4 w-4 text-[#94A3B8]" />
            ) : (
              <Volume2 className="h-4 w-4 text-[#F97316]" />
            )}
            <span>Efectos de Sonido Retro</span>
          </div>
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={audioPrefs.volume}
              onChange={(e) => setAudioPrefs(audio.setPrefs({ volume: Number(e.target.value), muted: false }))}
              className="w-28 accent-[#F97316]"
            />
            <button
              onClick={() => setAudioPrefs(audio.setPrefs({ muted: !audioPrefs.muted }))}
              className="rounded border border-[#273248] px-2 py-1 text-[11px] text-[#CBD5E1] hover:border-[#475569] cursor-pointer"
            >
              {audioPrefs.muted ? 'Activar' : 'Silenciar'}
            </button>
          </div>
        </div>

        {/* Key Remapping Grid (shown during pause) */}
        {!isGameOver && !isVictory && (
          <div className="mt-4">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#CBD5E1]">
                <Keyboard className="h-3.5 w-3.5 text-[#38BDF8]" />
                <span>Remapeo de Teclas (haz clic en una tecla para cambiarla)</span>
              </div>
              <button
                onClick={() => onUpdateBindings({ ...DEFAULT_KEY_BINDINGS })}
                className="text-[11px] text-[#94A3B8] hover:text-white cursor-pointer"
              >
                Restaurar por defecto
              </button>
            </div>
            <div className="grid max-h-48 grid-cols-2 gap-1.5 overflow-y-auto pr-1">
              {BIND_LABELS.map((item) => {
                const active = listeningFor === item.key;
                return (
                  <button
                    key={item.key}
                    onClick={() => setListeningFor(item.key)}
                    className={`flex items-center justify-between rounded border px-2.5 py-1.5 text-xs transition cursor-pointer ${
                      active
                        ? 'border-[#F97316] bg-[#F97316]/15 text-white'
                        : 'border-[#1E2636] bg-[#0B0D12] text-[#CBD5E1] hover:border-[#334155]'
                    }`}
                  >
                    <span>{item.label}</span>
                    <span className="font-mono-num text-[11px] font-bold text-[#F97316]">
                      {active ? 'Pulsa...' : keyBindings[item.key]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Footer actions */}
        <div className="mt-5 flex items-center justify-end gap-2 border-t border-[#1E2636] pt-4">
          <button
            onClick={onExitMenu}
            className="flex items-center gap-1.5 rounded-lg border border-[#273248] bg-[#0B0D12] px-4 py-2 text-xs font-semibold text-[#CBD5E1] hover:border-[#475569] hover:text-white cursor-pointer"
          >
            <Home className="h-3.5 w-3.5" />
            Menú Principal
          </button>
          <button
            onClick={onRestart}
            className="flex items-center gap-1.5 rounded-lg bg-[#F97316] px-4 py-2 text-xs font-bold text-[#0B0D12] hover:bg-[#FB923C] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Nueva Partida
          </button>
        </div>
      </div>
    </div>
  );
};

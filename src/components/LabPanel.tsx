import React, { useState } from 'react';
import { ChevronRight, Eye, FlaskConical, Ghost, Package, Skull, Sparkles } from 'lucide-react';
import { ALL_ITEM_IDS, ITEM_CATALOG } from '../game/items';
import { ROOM_TEMPLATES } from '../game/roomTemplates';
import { BossKind, EnemyKind, ItemId } from '../game/types';

interface LabPanelProps {
  currentFloor: 1 | 2 | 3;
  onSelectFloor: (f: 1 | 2 | 3) => void;
  onSelectTemplate: (id: string) => void;
  onSpawnEnemy: (kind: EnemyKind) => void;
  onSpawnBoss: (kind: BossKind) => void;
  onGiveItem: (id: ItemId) => void;
  onLevelUp: () => void;
  onRevealSecrets: () => void;
}

const LAB_ENEMIES: Array<{ kind: EnemyKind; label: string; highlight?: boolean }> = [
  { kind: 'gastly', label: 'Gastly (Fantasma)', highlight: true },
  { kind: 'zubat', label: 'Zubat' },
  { kind: 'geodude', label: 'Geodude' },
  { kind: 'shellder', label: 'Shellder' },
  { kind: 'voltorb', label: 'Voltorb' },
  { kind: 'magnemite', label: 'Magnemite' },
  { kind: 'electabuzz', label: 'Electabuzz' },
  { kind: 'haunter', label: 'Haunter' },
  { kind: 'houndour', label: 'Houndour' },
  { kind: 'magmar', label: 'Magmar' },
];

export const LabPanel: React.FC<LabPanelProps> = ({
  currentFloor,
  onSelectFloor,
  onSelectTemplate,
  onSpawnEnemy,
  onSpawnBoss,
  onGiveItem,
  onLevelUp,
  onRevealSecrets,
}) => {
  const [open, setOpen] = useState(true);

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="absolute right-3 top-1/2 z-20 -translate-y-1/2 flex items-center gap-1.5 rounded-l-lg border border-r-0 border-[#273248] bg-[#131823]/95 px-2.5 py-3 text-xs font-bold text-[#38BDF8] shadow-xl hover:bg-[#1E293B] cursor-pointer"
      >
        <FlaskConical className="h-4 w-4" />
        <span>LAB</span>
      </button>
    );
  }

  return (
    <aside className="flex h-full w-72 shrink-0 flex-col border-l border-[#1E2636] bg-[#0F131C] text-xs">
      <div className="flex items-center justify-between border-b border-[#1E2636] px-3.5 py-3">
        <div className="flex items-center gap-2 font-display text-sm font-bold text-[#38BDF8]">
          <FlaskConical className="h-4 w-4" />
          <span>Laboratorio de Salas</span>
        </div>
        <button
          onClick={() => setOpen(false)}
          className="rounded p-1 text-[#94A3B8] hover:bg-[#1E293B] hover:text-white cursor-pointer"
          title="Ocultar panel"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-3.5">
        {/* Biome Switcher */}
        <section>
          <p className="mb-1.5 font-semibold text-[#94A3B8]">Bioma 2.5D (3 Pisos)</p>
          <div className="grid grid-cols-3 gap-1.5">
            {([
              [1, 'Glaciar', '#38BDF8'],
              [2, 'Eléctrico', '#FACC15'],
              [3, 'Volcánico', '#F97316'],
            ] as const).map(([f, lbl, col]) => (
              <button
                key={f}
                onClick={() => onSelectFloor(f)}
                className={`rounded border px-2 py-1.5 font-semibold transition cursor-pointer ${
                  currentFloor === f
                    ? 'border-white/40 bg-[#1E293B] text-white'
                    : 'border-[#1E2636] bg-[#131823] text-[#94A3B8] hover:text-white'
                }`}
                style={currentFloor === f ? { borderColor: col, color: col } : undefined}
              >
                {lbl}
              </button>
            ))}
          </div>
        </section>

        {/* Quick Actions */}
        <section className="grid grid-cols-2 gap-1.5">
          <button
            onClick={onLevelUp}
            className="flex items-center justify-center gap-1.5 rounded border border-[#273248] bg-[#131823] px-2 py-1.5 font-semibold text-[#FDE047] hover:border-[#FDE047] cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            +1 Nivel
          </button>
          <button
            onClick={onRevealSecrets}
            className="flex items-center justify-center gap-1.5 rounded border border-[#273248] bg-[#131823] px-2 py-1.5 font-semibold text-[#C084FC] hover:border-[#C084FC] cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" />
            Revelar Mapa
          </button>
        </section>

        {/* Spawn Enemies (Gastly Featured) */}
        <section>
          <p className="mb-1.5 flex items-center gap-1.5 font-semibold text-[#94A3B8]">
            <Ghost className="h-3.5 w-3.5 text-[#C084FC]" />
            Invocar Enemigo
          </p>
          <div className="grid grid-cols-2 gap-1">
            {LAB_ENEMIES.map((en) => (
              <button
                key={en.kind}
                onClick={() => onSpawnEnemy(en.kind)}
                className={`rounded border px-2 py-1 text-left transition cursor-pointer ${
                  en.highlight
                    ? 'col-span-2 border-[#A855F7]/60 bg-[#A855F7]/15 font-bold text-[#E9D5FF] hover:bg-[#A855F7]/25'
                    : 'border-[#1E2636] bg-[#131823] text-[#CBD5E1] hover:border-[#475569] hover:text-white'
                }`}
              >
                + {en.label}
              </button>
            ))}
          </div>
        </section>

        {/* Spawn Bosses */}
        <section>
          <p className="mb-1.5 flex items-center gap-1.5 font-semibold text-[#94A3B8]">
            <Skull className="h-3.5 w-3.5 text-[#EF4444]" />
            Aves Legendarias
          </p>
          <div className="grid grid-cols-3 gap-1">
            {(['articuno', 'zapdos', 'moltres'] as BossKind[]).map((b) => (
              <button
                key={b}
                onClick={() => onSpawnBoss(b)}
                className="rounded border border-[#7F1D1D]/70 bg-[#1F1215] px-2 py-1.5 font-semibold capitalize text-[#FCA5A5] hover:border-[#EF4444] hover:text-white cursor-pointer"
              >
                {b}
              </button>
            ))}
          </div>
        </section>

        {/* Room Templates */}
        <section>
          <p className="mb-1.5 font-semibold text-[#94A3B8]">Modelos de Sala ({ROOM_TEMPLATES.length})</p>
          <div className="grid max-h-36 grid-cols-2 gap-1 overflow-y-auto pr-1">
            {ROOM_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                onClick={() => onSelectTemplate(tpl.id)}
                className="truncate rounded border border-[#1E2636] bg-[#131823] px-2 py-1 text-left text-[11px] text-[#CBD5E1] hover:border-[#38BDF8] hover:text-white cursor-pointer"
                title={tpl.label}
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </section>

        {/* Items */}
        <section>
          <p className="mb-1.5 flex items-center gap-1.5 font-semibold text-[#94A3B8]">
            <Package className="h-3.5 w-3.5 text-[#F97316]" />
            Equipar Objeto
          </p>
          <div className="grid grid-cols-2 gap-1">
            {ALL_ITEM_IDS.map((id) => {
              const def = ITEM_CATALOG[id];
              return (
                <button
                  key={id}
                  onClick={() => onGiveItem(id)}
                  className="flex items-center gap-1.5 truncate rounded border border-[#1E2636] bg-[#131823] px-2 py-1 text-left text-[11px] text-[#CBD5E1] hover:border-[#F97316] hover:text-white cursor-pointer"
                  title={def.subtitle}
                >
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: def.color }} />
                  <span className="truncate">{def.name}</span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </aside>
  );
};

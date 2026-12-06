import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Eraser,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  CHARMANDER_MASTER_URL,
  GASTLY_MASTER_URL,
} from '../game/defaultSprites';
import {
  auditSpriteImage,
  removeSolidBackground,
  SpriteAuditResult,
  spriteStore,
} from '../game/spriteStore';
import { Direction, SpriteAssetRecord, SpriteSlotId } from '../game/types';

interface SpriteStudioProps {
  onBack: () => void;
}

const SLOTS: Array<{ id: SpriteSlotId; label: string }> = [
  { id: 'charmander', label: 'Charmander (Jugador)' },
  { id: 'gastly', label: 'Gastly (Enemigo Fantasma)' },
  { id: 'charmeleon', label: 'Charmeleon (Nv. 5)' },
  { id: 'charizard', label: 'Charizard (Nv. 10)' },
  { id: 'articuno', label: 'Articuno (Jefe Piso 1)' },
  { id: 'zapdos', label: 'Zapdos (Jefe Piso 2)' },
  { id: 'moltres', label: 'Moltres (Jefe Piso 3)' },
];

const DIRS: Array<{ id: Direction; label: string; idx: number }> = [
  { id: 'down', label: 'Abajo', idx: 0 },
  { id: 'right', label: 'Derecha', idx: 1 },
  { id: 'up', label: 'Arriba', idx: 2 },
  { id: 'left', label: 'Izquierda', idx: 3 },
];

export const SpriteStudio: React.FC<SpriteStudioProps> = ({ onBack }) => {
  // Built-in master sheet inspector (Charmander & Gastly)
  const [masterTab, setMasterTab] = useState<'gastly' | 'charmander'>('gastly');
  const [masterDir, setMasterDir] = useState<number>(0);
  const [masterAnim, setMasterAnim] = useState<'walk' | 'attack' | 'hurt' | 'faint'>('walk');
  const masterCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Custom curator state
  const [slotId, setSlotId] = useState<SpriteSlotId>('gastly');
  const [savedList, setSavedList] = useState<SpriteAssetRecord[]>(() => spriteStore.getAll());
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [imgDims, setImgDims] = useState({ w: 0, h: 0 });
  const [cols, setCols] = useState(4);
  const [rows, setRows] = useState(1);
  const [fps, setFps] = useState(8);
  const [scale, setScale] = useState(1.5);
  const [footOffsetY, setFootOffsetY] = useState(0);
  const [autoFlipX, setAutoFlipX] = useState(true);
  const [audit, setAudit] = useState<SpriteAuditResult | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>('');

  const customCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const customImgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    spriteStore.loadAll().then(setSavedList);
    return spriteStore.subscribe(() => setSavedList(spriteStore.getAll()));
  }, []);

  // Animate built-in master sheet preview (Charmander 32x32 / Gastly 40x40)
  useEffect(() => {
    const canvas = masterCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    const img = new Image();
    img.src = masterTab === 'gastly' ? GASTLY_MASTER_URL : CHARMANDER_MASTER_URL;

    let raf = 0;
    const render = (now: number) => {
      const t = now / 1000;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Floor checkerboard + bottom-center pivot shadow
      ctx.fillStyle = '#131823';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#192131';
      for (let y = 0; y < canvas.height; y += 16) {
        for (let x = 0; x < canvas.width; x += 16) {
          if (((x + y) / 16) % 2 === 0) ctx.fillRect(x, y, 16, 16);
        }
      }

      const cx = canvas.width / 2;
      const footY = canvas.height - 26;
      ctx.fillStyle = 'rgba(0,0,0,0.48)';
      ctx.beginPath();
      ctx.ellipse(cx, footY, 26, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      if (img.complete && img.naturalWidth > 0) {
        const cell = masterTab === 'gastly' ? 40 : 32;
        let col = 0;
        let row = 0;

        if (masterTab === 'gastly') {
          if (masterAnim === 'hurt') {
            const f = Math.floor(t * 7) % 2;
            if (masterDir === 0) { col = f; row = 8; }
            else if (masterDir === 1) { col = 2 + f; row = 8; }
            else if (masterDir === 2) { col = f; row = 9; }
            else { col = 2 + f; row = 9; }
          } else if (masterAnim === 'attack') {
            col = Math.floor(t * 7) % 4;
            row = 4 + masterDir;
          } else {
            col = Math.floor(t * 7) % 4;
            row = masterDir;
          }
        } else {
          if (masterAnim === 'faint') {
            col = Math.floor(t * 4) % 4;
            row = 9;
          } else if (masterAnim === 'hurt') {
            col = masterDir;
            row = 8;
          } else if (masterAnim === 'attack') {
            col = Math.floor(t * 8) % 4;
            row = 4 + masterDir;
          } else {
            col = Math.floor(t * 7) % 4;
            row = masterDir;
          }
        }

        const drawSize = 112;
        const hover = masterTab === 'gastly' ? Math.sin(t * 5) * 4 : 0;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(
          img,
          col * cell,
          row * cell,
          cell,
          cell,
          Math.round(cx - drawSize / 2),
          Math.round(footY - drawSize + 10 + hover),
          drawSize,
          drawSize
        );
      }
      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [masterTab, masterDir, masterAnim]);

  // Animate custom uploaded sprite preview
  useEffect(() => {
    const canvas = customCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    let raf = 0;
    const render = (now: number) => {
      const t = now / 1000;
      ctx.fillStyle = '#0F131C';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const cx = canvas.width / 2;
      const footY = canvas.height - 24;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.beginPath();
      ctx.ellipse(cx, footY, 20, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      const img = customImgRef.current;
      if (img && img.complete && img.naturalWidth > 0) {
        const cw = img.naturalWidth / Math.max(1, cols);
        const ch = img.naturalHeight / Math.max(1, rows);
        const frame = Math.floor(t * Math.max(1, fps)) % Math.max(1, cols);
        const dw = cw * scale;
        const dh = ch * scale;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(
          img,
          frame * cw,
          0,
          cw,
          ch,
          Math.round(cx - dw / 2),
          Math.round(footY + footOffsetY - dh),
          Math.round(dw),
          Math.round(dh)
        );
      }
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [previewUrl, cols, rows, fps, scale, footOffsetY]);

  const handleFileUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      loadPreviewDataUrl(dataUrl, file.name);
    };
    reader.readAsDataURL(file);
  };

  const loadPreviewDataUrl = (dataUrl: string, name: string) => {
    const img = new Image();
    img.onload = () => {
      customImgRef.current = img;
      setPreviewUrl(dataUrl);
      setFileName(name);
      setImgDims({ w: img.naturalWidth, h: img.naturalHeight });
      const res = auditSpriteImage(img);
      setAudit(res);
      setCols(res.suggestedCols);
      setRows(res.suggestedRows);
      setStatusMsg('');
    };
    img.src = dataUrl;
  };

  const handleRemoveBg = () => {
    const img = customImgRef.current;
    if (!img) return;
    const cleanUrl = removeSolidBackground(img);
    loadPreviewDataUrl(cleanUrl, fileName || 'sprite-limpio.png');
    setStatusMsg('Fondo sólido eliminado mediante flood-fill de bordes.');
  };

  const handleSaveSlot = async () => {
    if (!previewUrl || !audit) return;
    const record: SpriteAssetRecord = {
      slotId,
      name: fileName || `${slotId}.png`,
      dataUrl: previewUrl,
      width: imgDims.w,
      height: imgDims.h,
      cols,
      rows,
      fps,
      scale,
      footOffsetY,
      autoFlipX,
      qualityScore: audit.qualityScore,
      verdict: audit.verdict,
      warnings: audit.warnings,
      updatedAt: Date.now(),
    };
    await spriteStore.save(record);
    setStatusMsg(`Guardado en el slot "${slotId}" y activo en el juego.`);
  };

  const handleExportPack = () => {
    const json = spriteStore.exportPackJSON();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kanto-sanctum-sprites.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportPack = (file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const count = await spriteStore.importPackJSON(String(reader.result || '{}'));
        setStatusMsg(`Paquete importado: ${count} sprites cargados.`);
      } catch {
        setStatusMsg('Error: el archivo JSON no es un paquete válido.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="flex h-full w-full flex-col bg-[#0B0D12] text-[#F1F5F9]">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-[#1E2636] bg-[#0F131C] px-6 py-3.5">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="flex items-center gap-1.5 rounded-lg border border-[#273248] bg-[#131823] px-3 py-1.5 text-xs font-semibold text-[#CBD5E1] hover:border-[#475569] hover:text-white cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver al Menú
          </button>
          <div>
            <h1 className="font-display text-lg font-extrabold text-white">Taller de Curación de Sprites</h1>
            <p className="text-xs text-[#94A3B8]">
              Hojas maestras pixel-art de Charmander y Gastly · Auditoría y recorte en vivo
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportPack}
            className="flex items-center gap-1.5 rounded-lg border border-[#273248] bg-[#131823] px-3 py-1.5 text-xs font-semibold text-[#CBD5E1] hover:border-[#38BDF8] hover:text-white cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#38BDF8]" />
            Exportar Pack .JSON
          </button>
          <label className="flex items-center gap-1.5 rounded-lg border border-[#273248] bg-[#131823] px-3 py-1.5 text-xs font-semibold text-[#CBD5E1] hover:border-[#A855F7] hover:text-white cursor-pointer">
            <Upload className="h-3.5 w-3.5 text-[#A855F7]" />
            Importar Pack
            <input
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && handleImportPack(e.target.files[0])}
            />
          </label>
        </div>
      </header>

      <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-6 lg:grid-cols-2">
        {/* Left: Built-in Master Sheets Inspector (Gastly & Charmander) */}
        <section className="flex flex-col rounded-xl border border-[#1E2636] bg-[#131823] p-5">
          <div className="flex items-center justify-between border-b border-[#1E2636] pb-3">
            <div>
              <h2 className="font-display text-base font-bold text-white">
                Hojas Maestras Integradas (4 Direcciones)
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Inspecciona las animaciones listas para el motor y descarga el PNG editado.
              </p>
            </div>
            <div className="flex gap-1.5">
              <button
                onClick={() => { setMasterTab('gastly'); setMasterAnim('walk'); }}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                  masterTab === 'gastly'
                    ? 'bg-[#A855F7] text-[#0B0D12]'
                    : 'border border-[#273248] bg-[#0B0D12] text-[#CBD5E1]'
                }`}
              >
                Gastly (160×400)
              </button>
              <button
                onClick={() => { setMasterTab('charmander'); setMasterAnim('walk'); }}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                  masterTab === 'charmander'
                    ? 'bg-[#F97316] text-[#0B0D12]'
                    : 'border border-[#273248] bg-[#0B0D12] text-[#CBD5E1]'
                }`}
              >
                Charmander (128×320)
              </button>
            </div>
          </div>

          <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row">
            <canvas
              ref={masterCanvasRef}
              width={180}
              height={180}
              className="pixelated rounded-lg border border-[#273248] bg-[#0B0D12]"
            />

            <div className="flex flex-1 flex-col gap-3">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                  Dirección Cardinal
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  {DIRS.map((d) => (
                    <button
                      key={d.id}
                      onClick={() => setMasterDir(d.idx)}
                      className={`rounded border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                        masterDir === d.idx
                          ? 'border-[#F97316] bg-[#F97316]/15 text-white'
                          : 'border-[#1E2636] bg-[#0B0D12] text-[#94A3B8] hover:text-white'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                  Animación
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => setMasterAnim('walk')}
                    className={`rounded border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                      masterAnim === 'walk'
                        ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-white'
                        : 'border-[#1E2636] bg-[#0B0D12] text-[#94A3B8]'
                    }`}
                  >
                    {masterTab === 'gastly' ? 'Flotar' : 'Caminar'}
                  </button>
                  <button
                    onClick={() => setMasterAnim('attack')}
                    className={`rounded border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                      masterAnim === 'attack'
                        ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-white'
                        : 'border-[#1E2636] bg-[#0B0D12] text-[#94A3B8]'
                    }`}
                  >
                    {masterTab === 'gastly' ? 'Disparar (Lengua)' : 'Ataque'}
                  </button>
                  <button
                    onClick={() => setMasterAnim('hurt')}
                    className={`rounded border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                      masterAnim === 'hurt'
                        ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-white'
                        : 'border-[#1E2636] bg-[#0B0D12] text-[#94A3B8]'
                    }`}
                  >
                    Daño
                  </button>
                  {masterTab === 'charmander' && (
                    <button
                      onClick={() => setMasterAnim('faint')}
                      className={`rounded border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                        masterAnim === 'faint'
                          ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-white'
                          : 'border-[#1E2636] bg-[#0B0D12] text-[#94A3B8]'
                      }`}
                    >
                      Derrota
                    </button>
                  )}
                </div>
              </div>

              <a
                href={masterTab === 'gastly' ? GASTLY_MASTER_URL : CHARMANDER_MASTER_URL}
                download={masterTab === 'gastly' ? 'gastly-master.png' : 'charmander-master.png'}
                className="mt-1 flex items-center justify-center gap-2 rounded-lg bg-[#1E293B] px-3 py-2 text-xs font-bold text-white hover:bg-[#334155]"
              >
                <Download className="h-3.5 w-3.5 text-[#F97316]" />
                Descargar PNG ({masterTab === 'gastly' ? 'gastly-master.png' : 'charmander-master.png'})
              </a>
            </div>
          </div>

          <div className="mt-4 rounded-lg border border-[#1E2636] bg-[#0B0D12] p-3 text-xs text-[#94A3B8]">
            {masterTab === 'gastly' ? (
              <p>
                <strong className="text-[#E9D5FF]">Estructura Gastly (4×10 celdas de 40×40 px):</strong> Filas 0–3 Flotar · Filas 4–7 Disparar telegrafiado · Filas 8–9 Daño. En combate atraviesa rocas y fosas en Pisos 1 y 2.
              </p>
            ) : (
              <p>
                <strong className="text-[#FDBA74]">Estructura Charmander (4×10 celdas de 32×32 px):</strong> Filas 0–3 Caminar · Filas 4–7 Ataque · Fila 8 Daño · Fila 9 Derrota. Pivote anclado a los pies.
              </p>
            )}
          </div>
        </section>

        {/* Right: Custom Sprite Uploader & Auditor */}
        <section className="flex flex-col rounded-xl border border-[#1E2636] bg-[#131823] p-5">
          <div className="flex items-center justify-between border-b border-[#1E2636] pb-3">
            <div>
              <h2 className="font-display text-base font-bold text-white">
                Subir y Reemplazar Sprite en Vivo
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Sube cualquier PNG, audita transparencia y guarda directamente en el juego.
              </p>
            </div>
            <label className="flex items-center gap-1.5 rounded-lg bg-[#F97316] px-3 py-1.5 text-xs font-bold text-[#0B0D12] hover:bg-[#FB923C] cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              Subir PNG
              <input
                type="file"
                accept="image/png,image/webp"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0])}
              />
            </label>
          </div>

          <div className="mt-4 flex flex-col gap-4 sm:flex-row">
            <canvas
              ref={customCanvasRef}
              width={160}
              height={160}
              className="pixelated shrink-0 rounded-lg border border-[#273248] bg-[#0B0D12]"
            />

            <div className="flex flex-1 flex-col gap-2.5 text-xs">
              <label className="flex flex-col gap-1">
                <span className="text-[#94A3B8]">Asignar a Entidad</span>
                <select
                  value={slotId}
                  onChange={(e) => setSlotId(e.target.value as SpriteSlotId)}
                  className="rounded border border-[#273248] bg-[#0B0D12] px-2.5 py-1.5 text-white"
                >
                  {SLOTS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-3 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="text-[#94A3B8]">Cols</span>
                  <input
                    type="number"
                    min={1}
                    max={16}
                    value={cols}
                    onChange={(e) => setCols(Math.max(1, Number(e.target.value)))}
                    className="rounded border border-[#273248] bg-[#0B0D12] px-2 py-1 font-mono-num text-white"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[#94A3B8]">Filas</span>
                  <input
                    type="number"
                    min={1}
                    max={16}
                    value={rows}
                    onChange={(e) => setRows(Math.max(1, Number(e.target.value)))}
                    className="rounded border border-[#273248] bg-[#0B0D12] px-2 py-1 font-mono-num text-white"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[#94A3B8]">Escala</span>
                  <input
                    type="number"
                    step={0.1}
                    min={0.5}
                    max={4}
                    value={scale}
                    onChange={(e) => setScale(Math.max(0.5, Number(e.target.value)))}
                    className="rounded border border-[#273248] bg-[#0B0D12] px-2 py-1 font-mono-num text-white"
                  />
                </label>
              </div>

              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-[#CBD5E1]">
                  <input
                    type="checkbox"
                    checked={autoFlipX}
                    onChange={(e) => setAutoFlipX(e.target.checked)}
                    className="accent-[#F97316]"
                  />
                  Espejo X automático
                </label>
                <label className="flex items-center gap-1.5 text-[#94A3B8]">
                  <span>Pies Y</span>
                  <input
                    type="number"
                    value={footOffsetY}
                    onChange={(e) => setFootOffsetY(Number(e.target.value))}
                    className="w-14 rounded border border-[#273248] bg-[#0B0D12] px-1.5 py-0.5 font-mono-num text-white"
                  />
                </label>
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  onClick={handleRemoveBg}
                  disabled={!previewUrl}
                  className="flex items-center gap-1.5 rounded border border-[#273248] bg-[#0B0D12] px-2.5 py-1.5 font-semibold text-[#CBD5E1] disabled:opacity-40 hover:border-[#38BDF8] cursor-pointer"
                >
                  <Eraser className="h-3.5 w-3.5 text-[#38BDF8]" />
                  Quitar Fondo
                </button>
                <button
                  onClick={handleSaveSlot}
                  disabled={!previewUrl}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded bg-[#22C55E] px-3 py-1.5 font-bold text-[#0B0D12] disabled:opacity-40 hover:bg-[#4ADE80] cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  Guardar en Juego
                </button>
              </div>
            </div>
          </div>

          {audit && (
            <div className="mt-3 rounded-lg border border-[#1E2636] bg-[#0B0D12] p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">
                  Auditoría: <span className="font-mono-num text-[#22C55E]">{audit.qualityScore}/100</span> ({audit.verdict.toUpperCase()})
                </span>
                <span className="font-mono-num text-[#94A3B8]">{imgDims.w}×{imgDims.h} px</span>
              </div>
              {audit.warnings.length > 0 && (
                <p className="mt-1 text-[#FACC15]">{audit.warnings.join(' · ')}</p>
              )}
            </div>
          )}

          {statusMsg && (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-[#22C55E]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {statusMsg}
            </p>
          )}

          {/* Saved custom overrides list */}
          {savedList.length > 0 && (
            <div className="mt-4 border-t border-[#1E2636] pt-3">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                Sprites Personalizados Activos ({savedList.length})
              </p>
              <div className="space-y-1.5">
                {savedList.map((rec) => (
                  <div
                    key={rec.slotId}
                    className="flex items-center justify-between rounded border border-[#1E2636] bg-[#0B0D12] px-2.5 py-1.5 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <img src={rec.dataUrl} alt={rec.name} className="pixelated h-7 w-7 rounded bg-[#131823] object-contain" />
                      <div>
                        <span className="font-semibold capitalize text-white">{rec.slotId}</span>
                        <span className="ml-2 font-mono-num text-[11px] text-[#94A3B8]">
                          {rec.cols}×{rec.rows} · {rec.width}×{rec.height}
                        </span>
                      </div>
                    </div>
                    <button
                      onClick={() => spriteStore.remove(rec.slotId)}
                      className="rounded p-1 text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#EF4444] cursor-pointer"
                      title="Restaurar sprite integrado"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

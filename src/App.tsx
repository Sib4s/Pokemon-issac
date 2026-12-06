import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameHUD } from './components/GameHUD';
import { LabPanel } from './components/LabPanel';
import { PauseModal } from './components/PauseModal';
import { SpriteStudio } from './components/SpriteStudio';
import { TitleScreen } from './components/TitleScreen';
import { audio } from './game/audio';
import { KantoSanctumEngine, loadKeyBindings } from './game/engine';
import { spriteStore } from './game/spriteStore';
import { CANVAS_H, CANVAS_W, HUDState, KeyBindings } from './game/types';

type Screen = 'title' | 'game' | 'studio';

export default function App() {
  const [screen, setScreen] = useState<Screen>('title');
  const [isLabMode, setIsLabMode] = useState(false);
  const [hud, setHud] = useState<HUDState | null>(null);
  const [keyBindings, setKeyBindings] = useState<KeyBindings>(() => loadKeyBindings());
  const [muted, setMuted] = useState(() => audio.getPrefs().muted);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<KantoSanctumEngine | null>(null);

  useEffect(() => {
    spriteStore.loadAll();
  }, []);

  useEffect(() => {
    if (screen !== 'game') {
      engineRef.current?.destroy();
      engineRef.current = null;
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new KantoSanctumEngine(canvas, (nextHud) => setHud(nextHud));
    engine.setKeyBindings(keyBindings);
    engine.startNewRun(isLabMode);
    engineRef.current = engine;

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
    // Intentionally start fresh only when entering game screen or toggling lab mode
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, isLabMode]);

  const handleUpdateBindings = useCallback((next: KeyBindings) => {
    setKeyBindings(next);
    engineRef.current?.setKeyBindings(next);
  }, []);

  const handleToggleMute = useCallback(() => {
    const next = audio.setPrefs({ muted: !muted });
    setMuted(next.muted);
  }, [muted]);

  const startGame = (lab: boolean) => {
    setIsLabMode(lab);
    setScreen('game');
  };

  if (screen === 'title') {
    return (
      <TitleScreen
        onStartRun={() => startGame(false)}
        onStartLab={() => startGame(true)}
        onOpenStudio={() => setScreen('studio')}
        muted={muted}
        onToggleMute={handleToggleMute}
      />
    );
  }

  if (screen === 'studio') {
    return <SpriteStudio onBack={() => setScreen('title')} />;
  }

  return (
    <div className="flex h-full w-full overflow-hidden bg-[#080A0F]">
      {/* Viewport-Maximized Game Stage */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden p-2">
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          className="pixelated max-h-full max-w-full rounded-lg border border-[#1E2636] shadow-2xl"
          style={{
            aspectRatio: `${CANVAS_W} / ${CANVAS_H}`,
            width: 'min(100%, calc(100vh * 720 / 432))',
            height: 'auto',
          }}
        />

        {hud && (
          <GameHUD
            hud={hud}
            keyBindings={keyBindings}
            onOpenPause={() => engineRef.current?.setPaused(true)}
          />
        )}

        {hud && (hud.mode === 'paused' || hud.mode === 'gameover' || hud.mode === 'victory') && (
          <PauseModal
            hud={hud}
            keyBindings={keyBindings}
            onUpdateBindings={handleUpdateBindings}
            onResume={() => engineRef.current?.setPaused(false)}
            onRestart={() => engineRef.current?.startNewRun(isLabMode)}
            onExitMenu={() => setScreen('title')}
          />
        )}
      </div>

      {/* Collapsible Lab Drawer */}
      {isLabMode && hud && (
        <LabPanel
          currentFloor={hud.floorNumber}
          onSelectFloor={(f) => engineRef.current?.setLabFloor(f)}
          onSelectTemplate={(id) => engineRef.current?.loadLabTemplate(id)}
          onSpawnEnemy={(kind) => engineRef.current?.spawnLabEnemy(kind)}
          onSpawnBoss={(kind) => engineRef.current?.spawnLabBoss(kind)}
          onGiveItem={(id) => engineRef.current?.giveLabItem(id)}
          onLevelUp={() => engineRef.current?.grantLabLevel()}
          onRevealSecrets={() => engineRef.current?.revealAllSecrets()}
        />
      )}
    </div>
  );
}

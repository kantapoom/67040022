import React, { useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Flame,
  Heart,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import { TouchControls } from './components/TouchControls';
import { CHARACTER_MAP, CHARACTERS } from './game/characters';
import { ZombieGameEngine } from './game/engine';
import { CharacterId, HudSnapshot, UpgradeOption } from './game/types';

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function UpgradeIcon({ icon }: { icon: UpgradeOption['icon'] }) {
  const cls = 'h-6 w-6 text-[#f5b851]';
  switch (icon) {
    case 'damage':
      return <Flame className={cls} />;
    case 'firerate':
      return <Zap className={cls} />;
    case 'hp':
      return <Heart className={cls} />;
    case 'speed':
      return <Wind className={cls} />;
    case 'multishot':
      return <Crosshair className={cls} />;
    case 'reload':
      return <RotateCcw className={cls} />;
    case 'lifesteal':
      return <Sparkles className={cls} />;
    case 'ally':
      return <Users className={cls} />;
  }
}

const INITIAL_HUD: HudSnapshot = {
  phase: 'TITLE_MENU',
  mode: 'squad',
  activeCharId: 'flora',
  squadIds: ['flora', 'momo', 'yuki', 'aoi'],
  hp: 130,
  maxHp: 130,
  shield: 0,
  ammo: 8,
  magSize: 8,
  reloading: false,
  reloadProgress: 1,
  dashReady: true,
  dashProgress: 1,
  rapidFireTimer: 0,
  score: 0,
  highScore: 0,
  wave: 1,
  highestWave: 1,
  zombiesRemaining: 0,
  zombiesTotalInWave: 0,
  kills: 0,
  combo: 0,
  comboTimer: 0,
  bossName: null,
  bossHp: 0,
  bossMaxHp: 0,
  upgradeOptions: [],
  muted: false,
  autoFire: false,
  waveBannerText: null,
  newRecord: false,
  survivedSeconds: 0,
  damageFlash: 0,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ZombieGameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [portraits, setPortraits] = useState<Partial<Record<CharacterId, string>>>({});

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new ZombieGameEngine(
      canvas,
      (snapshot) => setHud(snapshot),
      (urls) => setPortraits(urls)
    );
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const activeChar = CHARACTER_MAP[hud.activeCharId];
  const hpPct = hud.maxHp > 0 ? Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100)) : 0;
  const shieldPct = Math.max(0, Math.min(100, (hud.shield / 80) * 100));
  const bossPct =
    hud.bossMaxHp > 0 ? Math.max(0, Math.min(100, (hud.bossHp / hud.bossMaxHp) * 100)) : 0;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#161e1b] text-[#f4efe6]">
      {/* Full-viewport live game canvas */}
      <canvas
        ref={canvasRef}
        className={`fixed inset-0 block h-full w-full ${
          hud.phase === 'PLAYING' ? 'cursor-crosshair' : 'cursor-default'
        }`}
      />

      {/* ========== TITLE MENU ========== */}
      {hud.phase === 'TITLE_MENU' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0f1613]/68 p-4 backdrop-blur-[2px]">
          <div className="flex w-full max-w-4xl flex-col items-center gap-6 px-2 py-4 sm:gap-7">
            {/* Title + quiet unboxed record line */}
            <div className="flex flex-col items-center text-center">
              <h1 className="font-display text-4xl font-bold tracking-tight text-[#f8f3e9] text-balance sm:text-5xl md:text-[54px]">
                ซอมบี้ปิกเซล: 4 สาวลุยดงผีดิบ
              </h1>
              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 text-sm text-[#d6cfc0]">
                <span>
                  คะแนนสูงสุด{' '}
                  <strong className="font-mono-num font-bold text-[#f5b851]">
                    {hud.highScore.toLocaleString()}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  เวฟสูงสุด{' '}
                  <strong className="font-mono-num font-bold text-[#f4efe6]">
                    {hud.highestWave}
                  </strong>
                </span>
              </div>
            </div>

            {/* Character picker using extracted pixel sprites from user attachment */}
            <div className="grid w-full grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
              {CHARACTERS.map((ch) => {
                const selected = hud.activeCharId === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => engineRef.current?.setSelectedCharacter(ch.id)}
                    className={`btn-game group flex flex-col items-center rounded-2xl border p-4 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5b851] ${
                      selected
                        ? 'border-[#f5b851] bg-[#222f29]/95 shadow-lg'
                        : 'border-[#f4efe6]/14 bg-[#19231f]/85 hover:border-[#f4efe6]/35 hover:bg-[#1f2b26]/90'
                    }`}
                  >
                    <div className="relative mb-2 flex h-24 w-24 items-center justify-center sm:h-28 sm:w-28">
                      {portraits[ch.id] ? (
                        <img
                          src={portraits[ch.id]}
                          alt={ch.name}
                          referrerPolicy="no-referrer"
                          className={`pixelated h-full w-full object-contain transition-transform duration-150 ${
                            selected ? 'scale-105' : 'group-hover:scale-105'
                          }`}
                        />
                      ) : (
                        <div
                          className="h-16 w-16 rounded-xl opacity-50"
                          style={{ backgroundColor: ch.accent }}
                        />
                      )}
                    </div>
                    <div className="font-display text-lg font-semibold leading-tight text-[#f8f3e9]">
                      {ch.name}
                    </div>
                    <div className="mt-0.5 text-xs font-medium" style={{ color: ch.accent }}>
                      {ch.weaponName}
                    </div>
                    <div className="mt-1.5 text-[11px] leading-snug text-[#c7c0b2]">
                      {ch.weaponDesc}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Mode switcher + Primary Start button */}
            <div className="flex flex-wrap items-center justify-center gap-4">
              <div
                className="flex items-center gap-1 rounded-xl border border-[#f4efe6]/15 bg-[#18211d]/90 p-1"
                role="group"
                aria-label="เลือกโหมดการเล่น"
              >
                <button
                  type="button"
                  onClick={() => engineRef.current?.setMode('squad')}
                  className={`btn-game rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap shrink-0 ${
                    hud.mode === 'squad'
                      ? 'bg-[#31443b] text-[#f8f3e9]'
                      : 'text-[#bdb7a9] hover:text-[#f4efe6]'
                  }`}
                >
                  ทีม 4 สาว
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.setMode('solo')}
                  className={`btn-game rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap shrink-0 ${
                    hud.mode === 'solo'
                      ? 'bg-[#31443b] text-[#f8f3e9]'
                      : 'text-[#bdb7a9] hover:text-[#f4efe6]'
                  }`}
                >
                  เล่นเดี่ยว
                </button>
              </div>

              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="btn-game inline-flex h-12 items-center gap-2 rounded-xl bg-[#f5b851] px-9 font-display text-lg font-bold text-[#171d1a] shadow-lg hover:bg-[#ffc668] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#fff4d6] whitespace-nowrap shrink-0"
              >
                <Play className="h-5 w-5 fill-current" />
                เริ่มเกม
              </button>
            </div>

            {/* Subtle inline controls legend */}
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-[#cfc8b9]">
              <span>WASD เดิน</span>
              <span aria-hidden="true">·</span>
              <span>เมาส์ เล็ง/ยิง</span>
              <span aria-hidden="true">·</span>
              <span>Space แดช</span>
              <span aria-hidden="true">·</span>
              <span>R รีโหลด</span>
              <span aria-hidden="true">·</span>
              <span>1–4 สลับตัวละคร</span>
            </div>
          </div>
        </div>
      )}

      {/* ========== ACTIVE PLAY HUD ========== */}
      {(hud.phase === 'PLAYING' || hud.phase === 'PAUSED' || hud.phase === 'WAVE_UPGRADE') && (
        <>
          {/* Top-Left: Active character portrait + HP + Ammo */}
          <div className="pointer-events-none fixed left-3 top-3 z-20 flex items-start gap-3 sm:left-5 sm:top-4">
            <div
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border bg-[#19231f]/88 p-1.5 backdrop-blur-xs"
              style={{ borderColor: activeChar.accent }}
            >
              {portraits[hud.activeCharId] && (
                <img
                  src={portraits[hud.activeCharId]}
                  alt={activeChar.name}
                  referrerPolicy="no-referrer"
                  className="pixelated h-full w-full object-contain"
                />
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-baseline gap-2 text-sm leading-none">
                <span className="font-display font-semibold text-[#f8f3e9]">{activeChar.name}</span>
                <span className="font-mono-num text-xs text-[#dfd7c8]">
                  HP {hud.hp}/{hud.maxHp}
                </span>
                {hud.shield > 0 && (
                  <span className="inline-flex items-center gap-0.5 font-mono-num text-xs text-[#85c8ff]">
                    <Shield className="h-3 w-3" />
                    {hud.shield}
                  </span>
                )}
              </div>

              {/* HP Bar */}
              <div className="h-2.5 w-36 overflow-hidden rounded-full bg-[#131a17]/90 ring-1 ring-[#f4efe6]/15 sm:w-44">
                <div
                  className={`h-full transition-all duration-150 ${
                    hpPct < 30 ? 'bg-[#e04f5f]' : 'bg-[#38c172]'
                  }`}
                  style={{ width: `${hpPct}%` }}
                />
              </div>

              {hud.shield > 0 && (
                <div className="h-1.5 w-36 overflow-hidden rounded-full bg-[#131a17]/90 sm:w-44">
                  <div
                    className="h-full bg-[#5bb5f5] transition-all duration-150"
                    style={{ width: `${shieldPct}%` }}
                  />
                </div>
              )}

              {/* Ammo + Dash compact text line */}
              <div className="flex items-center gap-2 text-xs text-[#d6cfc0]">
                <span className="font-mono-num">
                  {hud.reloading
                    ? 'รีโหลด...'
                    : `กระสุน ${hud.ammo}/${hud.magSize}`}
                </span>
                <span aria-hidden="true">·</span>
                <span className={hud.dashReady ? 'text-[#f5b851]' : 'text-[#8b948e]'}>
                  {hud.dashReady ? 'แดชพร้อม' : 'แดช...'}
                </span>
                {hud.rapidFireTimer > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num text-[#ffad4a]">
                      ยิงรัว {Math.ceil(hud.rapidFireTimer)}วิ
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Top-Center: Wave & Boss HP bar */}
          <div className="pointer-events-none fixed left-1/2 top-3 z-20 flex -translate-x-1/2 flex-col items-center gap-2 sm:top-4">
            <div className="flex items-center gap-2.5 rounded-xl border border-[#f4efe6]/15 bg-[#19231f]/85 px-4 py-1.5 backdrop-blur-xs">
              <span className="font-display text-sm font-semibold text-[#f8f3e9] whitespace-nowrap">
                เวฟ <span className="font-mono-num text-[#f5b851]">{hud.wave}</span>
              </span>
              <span aria-hidden="true" className="text-[#69746e]">·</span>
              <span className="text-xs text-[#d6cfc0] whitespace-nowrap">
                เหลือ{' '}
                <span className="font-mono-num font-bold text-[#f4efe6]">
                  {hud.zombiesRemaining}
                </span>{' '}
                ตัว
              </span>
            </div>

            {hud.bossName && (
              <div className="flex w-56 flex-col items-center gap-1 rounded-xl border border-[#e04f5f]/45 bg-[#1c1618]/90 px-3 py-1.5 sm:w-72">
                <div className="flex w-full items-center justify-between text-xs">
                  <span className="font-display font-semibold text-[#ff9aa6]">{hud.bossName}</span>
                  <span className="font-mono-num text-[#f4efe6]">
                    {hud.bossHp}/{hud.bossMaxHp}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#2e1e21]">
                  <div
                    className="h-full bg-[#e04f5f] transition-all duration-150"
                    style={{ width: `${bossPct}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Top-Right: Score + Combo + Utility controls */}
          <div className="fixed right-3 top-3 z-20 flex items-start gap-3 sm:right-5 sm:top-4">
            <div className="pointer-events-none hidden flex-col items-end sm:flex">
              <div className="font-mono-num text-xl font-bold leading-none text-[#f8f3e9]">
                {hud.score.toLocaleString()}
              </div>
              <div className="mt-1 flex items-center gap-2 text-xs text-[#cfc8b9]">
                <span>กำจัด {hud.kills}</span>
                {hud.combo > 1 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-display font-semibold text-[#f5b851]">
                      คอมโบ x{hud.combo}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => engineRef.current?.toggleAutoFire()}
                title={hud.autoFire ? 'ปิดยิงอัตโนมัติ' : 'เปิดยิงอัตโนมัติ'}
                aria-label={hud.autoFire ? 'ปิดยิงอัตโนมัติ' : 'เปิดยิงอัตโนมัติ'}
                className={`btn-game flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium whitespace-nowrap shrink-0 ${
                  hud.autoFire
                    ? 'border-[#f5b851] bg-[#f5b851] text-[#171d1a]'
                    : 'border-[#f4efe6]/20 bg-[#19231f]/85 text-[#d6cfc0] hover:text-[#f8f3e9]'
                }`}
              >
                <Crosshair className="h-4 w-4" />
                <span className="hidden md:inline">ออโต้</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.toggleMute()}
                title={hud.muted ? 'เปิดเสียง' : 'ปิดเสียง'}
                aria-label={hud.muted ? 'เปิดเสียง' : 'ปิดเสียง'}
                className="btn-game flex h-10 w-10 items-center justify-center rounded-xl border border-[#f4efe6]/20 bg-[#19231f]/85 text-[#d6cfc0] hover:text-[#f8f3e9] shrink-0"
              >
                {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                title="พักเกม"
                aria-label="พักเกม"
                className="btn-game flex h-10 w-10 items-center justify-center rounded-xl border border-[#f4efe6]/20 bg-[#19231f]/85 text-[#d6cfc0] hover:text-[#f8f3e9] shrink-0"
              >
                <Pause className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Center wave announcement banner */}
          {hud.waveBannerText && hud.phase === 'PLAYING' && (
            <div className="pointer-events-none fixed left-1/2 top-24 z-20 -translate-x-1/2">
              <div className="font-display text-2xl font-bold tracking-tight text-[#f5b851] drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)] sm:text-3xl whitespace-nowrap">
                {hud.waveBannerText}
              </div>
            </div>
          )}

          {/* Bottom-Center: Compact 4-character switcher strip (1–4 keys or click) */}
          <div className="fixed bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-2xl border border-[#f4efe6]/14 bg-[#17201c]/82 p-1.5 backdrop-blur-xs">
            {CHARACTERS.map((ch, idx) => {
              const isActive = hud.activeCharId === ch.id;
              const inSquad = hud.squadIds.includes(ch.id);
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => engineRef.current?.switchCharacter(ch.id)}
                  title={`${ch.name} (${ch.weaponName})`}
                  className={`btn-game relative flex h-12 w-12 items-center justify-center rounded-xl border sm:h-14 sm:w-14 ${
                    isActive
                      ? 'border-[#f5b851] bg-[#2a3932]'
                      : inSquad
                      ? 'border-[#f4efe6]/25 bg-[#1d2723] hover:border-[#f4efe6]/50'
                      : 'border-transparent bg-[#151d1a]/75 opacity-65 hover:opacity-100'
                  }`}
                >
                  {portraits[ch.id] && (
                    <img
                      src={portraits[ch.id]}
                      alt={ch.name}
                      referrerPolicy="no-referrer"
                      className="pixelated h-10 w-10 object-contain sm:h-11 sm:w-11"
                    />
                  )}
                  <span className="pointer-events-none absolute right-1 top-0.5 font-mono-num text-[10px] font-bold text-[#d6cfc0]">
                    {idx + 1}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Mobile Touch Controls */}
          {hud.phase === 'PLAYING' && (
            <TouchControls
              onMove={(x, y) => engineRef.current?.setTouchMove(x, y)}
              onDash={() => engineRef.current?.triggerDash()}
              onReload={() => engineRef.current?.triggerReload()}
              dashReady={hud.dashReady}
            />
          )}
        </>
      )}

      {/* ========== WAVE UPGRADE CHOOSER ========== */}
      {hud.phase === 'WAVE_UPGRADE' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0f1613]/75 p-4 backdrop-blur-xs">
          <div className="flex w-full max-w-3xl flex-col items-center gap-6">
            <div className="text-center">
              <h2 className="font-display text-3xl font-bold text-[#f8f3e9] sm:text-4xl">
                ผ่านเวฟ {hud.wave} แล้ว!
              </h2>
              <p className="mt-1.5 text-sm text-[#cfc8b9]">เลือกอัปเกรด 1 อย่างก่อนเริ่มเวฟถัดไป</p>
            </div>

            <div className="grid w-full grid-cols-1 gap-3.5 sm:grid-cols-3">
              {hud.upgradeOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => engineRef.current?.selectUpgrade(opt.id)}
                  className="btn-game flex flex-col items-start gap-3 rounded-2xl border border-[#f4efe6]/18 bg-[#1d2823]/95 p-5 text-left hover:border-[#f5b851] hover:bg-[#25332d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5b851]"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#2a3932]">
                    <UpgradeIcon icon={opt.icon} />
                  </div>
                  <div>
                    <div className="font-display text-lg font-semibold text-[#f8f3e9]">
                      {opt.title}
                    </div>
                    <div className="mt-1 text-xs leading-relaxed text-[#c9c2b4]">{opt.desc}</div>
                  </div>
                  <div className="mt-auto pt-1 font-display text-sm font-semibold text-[#f5b851]">
                    {opt.statLabel}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ========== PAUSE MENU ========== */}
      {hud.phase === 'PAUSED' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0f1613]/72 p-4 backdrop-blur-xs">
          <div className="flex w-full max-w-sm flex-col items-center gap-5 rounded-2xl border border-[#f4efe6]/15 bg-[#1b2420]/95 p-7 text-center">
            <h2 className="font-display text-3xl font-bold text-[#f8f3e9]">พักเกม</h2>
            <div className="flex items-center gap-2 text-sm text-[#cfc8b9]">
              <span>เวฟ {hud.wave}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">{hud.score.toLocaleString()} คะแนน</span>
            </div>
            <div className="flex w-full flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="btn-game h-12 w-full rounded-xl bg-[#f5b851] font-display text-base font-bold text-[#171d1a] hover:bg-[#ffc668]"
              >
                เล่นต่อ
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="btn-game h-11 w-full rounded-xl border border-[#f4efe6]/20 bg-[#24302b] text-sm font-medium text-[#f4efe6] hover:bg-[#2d3b35]"
              >
                เริ่มใหม่
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToTitle()}
                className="btn-game h-11 w-full rounded-xl text-sm font-medium text-[#c9c2b4] hover:text-[#f8f3e9]"
              >
                กลับหน้าหลัก
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========== GAME OVER ========== */}
      {hud.phase === 'GAME_OVER' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0f1613]/78 p-4 backdrop-blur-xs">
          <div className="flex w-full max-w-md flex-col items-center gap-6 rounded-2xl border border-[#f4efe6]/16 bg-[#1b2420]/96 p-7 text-center">
            <div>
              <h2 className="font-display text-3xl font-bold text-[#f8f3e9] sm:text-4xl">
                จบเกม
              </h2>
              {hud.newRecord && (
                <p className="mt-1.5 font-display text-sm font-semibold text-[#f5b851]">
                  ทำลายสถิติคะแนนสูงสุดใหม่!
                </p>
              )}
            </div>

            <div className="grid w-full grid-cols-2 gap-4 border-y border-[#f4efe6]/12 py-4 text-center">
              <div>
                <div className="text-xs text-[#bdb6a7]">คะแนนรวม</div>
                <div className="mt-1 font-mono-num text-2xl font-bold text-[#f5b851]">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#bdb6a7]">เวฟที่ไปถึง</div>
                <div className="mt-1 font-mono-num text-2xl font-bold text-[#f8f3e9]">
                  {hud.wave}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#bdb6a7]">ซอมบี้ที่กำจัด</div>
                <div className="mt-1 font-mono-num text-xl font-bold text-[#f4efe6]">
                  {hud.kills}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#bdb6a7]">เวลาเอาตัวรอด</div>
                <div className="mt-1 font-mono-num text-xl font-bold text-[#f4efe6]">
                  {formatTime(hud.survivedSeconds)}
                </div>
              </div>
            </div>

            <div className="flex w-full flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="btn-game inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#f5b851] font-display text-base font-bold text-[#171d1a] hover:bg-[#ffc668] whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-4 w-4" />
                เล่นอีกครั้ง
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToTitle()}
                className="btn-game inline-flex h-12 flex-1 items-center justify-center rounded-xl border border-[#f4efe6]/22 bg-[#23302b] text-sm font-medium text-[#f4efe6] hover:bg-[#2d3b35] whitespace-nowrap shrink-0"
              >
                กลับหน้าหลัก
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

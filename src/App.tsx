import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Droplets,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Send,
  ShoppingBag,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import {
  getCupLiquidMetrics,
  getUpgradeCost,
  TEA_STRENGTHS,
  UPGRADE_DEFS,
} from './game/config';
import { TeaShopEngine } from './game/TeaShopEngine';
import type { CameraPreset, HudSnapshot } from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TeaShopEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [dockOpen, setDockOpen] = useState(true);
  const [shopOpen, setShopOpen] = useState(false);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new TeaShopEngine(el, (snap) => {
      setHud(snap);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Keyboard shortcuts (1-6, Enter, Backspace, R, H, P, M)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const eng = engineRef.current;
      if (!eng || e.repeat) return;

      if (e.key === 'h' || e.key === 'H') {
        setDockOpen((prev) => !prev);
        return;
      }
      if (e.key === 'm' || e.key === 'M') {
        eng.toggleMute();
        return;
      }
      if (e.key === 'Escape') {
        setShopOpen(false);
        return;
      }

      if (e.key === '1') eng.setPouring('dem');
      else if (e.key === '2') eng.setPouring('water');
      else if (e.key === '3') eng.addSugar();
      else if (e.key === '4') eng.addLemon();
      else if (e.key === '5') eng.setPouring('stir');
      else if (e.key === '6') eng.toggleSimit();
      else if (e.key === 'r' || e.key === 'R') eng.brewFreshDem();
      else if (e.key === 'Backspace') {
        e.preventDefault();
        eng.dumpGlass();
      } else if (e.key === 'Enter') {
        eng.serveTea();
      } else if (e.key === 'p' || e.key === 'P') {
        eng.togglePause();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const eng = engineRef.current;
      if (!eng) return;
      if (e.key === '1' || e.key === '2' || e.key === '5') {
        eng.setPouring('none');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const cupMetrics = hud ? getCupLiquidMetrics(hud.cup) : null;
  const order = hud?.activeOrder ?? null;
  const orderSpec = order ? TEA_STRENGTHS[order.strength] : null;
  const patiencePct = order
    ? Math.max(0, Math.min(100, (order.patience / order.maxPatience) * 100))
    : 100;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#1b1410] text-[#f5efe6]">
      <OfflineIndicator />

      {/* Dedicated WebGL Mount Container (never unmounted on HUD updates) */}
      <div
        ref={mountRef}
        className="absolute inset-0 w-full h-full"
        aria-label="Bi Çay 3D çay ocağı sahnesi"
      />

      {/* Title Screen Overlay — Open Viewport, Zero Clutter */}
      {hud?.phase === 'title' && (
        <div
          className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-between px-6"
          style={{
            paddingTop: 'max(2.25rem, env(safe-area-inset-top))',
            paddingBottom: 'max(2.25rem, env(safe-area-inset-bottom))',
          }}
        >
          <div className="text-center">
            <h1
              className="text-5xl sm:text-6xl font-bold tracking-tight text-[#fbf3e4] drop-shadow-[0_4px_24px_rgba(0,0,0,0.65)]"
              style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
            >
              Bi Çay
            </h1>
            <p className="mt-2 text-sm sm:text-base text-[#f0e3cf] drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)]">
              Bakır semaverden ince bellide taze Rize çayı demle, dükkanını büyüt.
            </p>
          </div>

          <div className="pointer-events-auto flex flex-col items-center gap-3">
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                onClick={() => engineRef.current?.startDay()}
                className="px-8 py-3.5 rounded-xl bg-[#a92c21] hover:bg-[#be3528] active:scale-[0.98] text-[#fff8ee] text-base font-semibold tracking-wide shadow-[0_10px_30px_rgba(0,0,0,0.45)] border border-[#e0a458]/40 transition-all cursor-pointer whitespace-nowrap"
              >
                {hud.totalServed > 0 ? `Gün ${hud.day} · Dükkanı Aç` : 'Dükkanı Aç'}
              </button>
              <PWAInstallButton variant="hero" />
            </div>
            {hud.totalServed > 0 && (
              <div className="text-xs text-[#f0e3cf]/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.8)] tabular-nums">
                Kasa {hud.money} ₺ · En iyi gün {hud.bestDayRevenue} ₺ · Toplam {hud.totalServed} çay
              </div>
            )}
          </div>
        </div>
      )}

      {/* Playing HUD — Top Left Minimal Wordmark & Unboxed Stats */}
      {hud && hud.phase !== 'title' && (
        <header className="pointer-events-none absolute safe-top safe-left z-20 flex flex-col gap-1 max-w-[calc(100vw-1rem)]">
          <div className="pointer-events-auto flex items-center gap-3 bg-[#1a130e]/85 border border-white/12 rounded-xl px-4 py-2.5 shadow-[0_6px_24px_rgba(0,0,0,0.35)]">
            <span
              className="text-lg font-bold tracking-tight text-[#f6e4c4] whitespace-nowrap"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Bi Çay
            </span>
            <span className="text-white/25" aria-hidden="true">|</span>
            <div className="flex items-center gap-2 text-xs sm:text-sm text-[#e8dcc9] tabular-nums whitespace-nowrap">
              <span>Gün {hud.day}</span>
              <span className="text-white/35" aria-hidden="true">·</span>
              <span className="font-semibold text-[#f0b756]">{hud.money} ₺</span>
              <span className="text-white/35" aria-hidden="true">·</span>
              <span>
                {hud.dayServed}/{hud.dayTarget} müşteri
              </span>
              {hud.combo >= 2 && (
                <>
                  <span className="text-white/35" aria-hidden="true">·</span>
                  <span className="text-[#f0b756] font-semibold">×{hud.combo} seri</span>
                </>
              )}
            </div>
          </div>

          {/* Subtle stock bar & hovered 3D object name */}
          <div className="flex items-center gap-3 px-2 text-xs text-[#f2e7d5] drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] tabular-nums">
            <span>Dem %{Math.round(hud.demStock)}</span>
            <span aria-hidden="true">·</span>
            <span>Su %{Math.round(hud.waterStock)}</span>
            {hud.steeping > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#f4b95a] font-medium">Demleniyor…</span>
              </>
            )}
            {hud.hoveredPart && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#ffe2a3] font-medium">{hud.hoveredPart}</span>
              </>
            )}
          </div>
        </header>
      )}

      {/* Playing HUD — Active Customer Order Card (Top Right on landscape, compact below header on narrow portrait) */}
      {hud && hud.phase === 'playing' && order && orderSpec && (
        <aside className="pointer-events-none absolute z-20 safe-right top-[5.25rem] sm:top-4 w-[198px] sm:w-[258px] bg-[#1a130e]/88 border border-white/14 rounded-xl p-3 sm:p-3.5 shadow-[0_8px_28px_rgba(0,0,0,0.4)]">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#f8ecd8] truncate">
              {order.name}
            </h2>
            <span className="text-xs text-[#d6c6b0] tabular-nums whitespace-nowrap shrink-0">
              {order.basePrice} ₺
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[#c9b8a1] leading-snug">
            “{order.greeting}”
          </p>

          <div className="mt-3 pt-2.5 border-t border-white/10 space-y-2">
            {/* Desired Tea Color & Strength */}
            <div className="flex items-center gap-2.5">
              <span
                className="w-5 h-5 rounded-md border border-white/25 shrink-0"
                style={{ backgroundColor: orderSpec.hex }}
                aria-hidden="true"
              />
              <div className="min-w-0 leading-tight">
                <div className="text-sm font-semibold text-[#fff4e0]">
                  {orderSpec.label}
                </div>
                <div className="text-[11px] text-[#c7b69f]">
                  {orderSpec.description}
                </div>
              </div>
            </div>

            {/* Secondary Order Details (unboxed text line) */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#eadcc6]">
              <span>
                {order.sugar === 0 ? 'Şekersiz' : `${order.sugar} küp şeker`}
              </span>
              {order.lemon && (
                <>
                  <span className="text-white/30" aria-hidden="true">·</span>
                  <span className="text-[#f5d86a]">Limonlu</span>
                </>
              )}
              {order.simit && (
                <>
                  <span className="text-white/30" aria-hidden="true">·</span>
                  <span className="text-[#edb06b]">+ Simit</span>
                </>
              )}
            </div>
          </div>

          {/* Thin patience bar */}
          <div className="mt-3 h-1.5 w-full rounded-full bg-white/12 overflow-hidden">
            <div
              className="h-full transition-transform duration-150 origin-left"
              style={{
                transform: `scaleX(${patiencePct / 100})`,
                backgroundColor:
                  patiencePct > 45 ? '#e09f3e' : patiencePct > 22 ? '#e07238' : '#d63e38',
              }}
            />
          </div>
          {hud.queueCount > 1 && (
            <div className="mt-1.5 text-[11px] text-[#b9a890] tabular-nums">
              Sırada {hud.queueCount - 1} müşteri daha var
            </div>
          )}
        </aside>
      )}

      {/* Serve Evaluation Feedback Banner (brief top-center) */}
      {hud?.feedback && hud.phase === 'playing' && (
        <div
          key={hud.feedback.id}
          className="pointer-events-none absolute top-20 left-1/2 -translate-x-1/2 z-20 bg-[#1a130e]/92 border border-[#e0a458]/40 rounded-xl px-4 py-2.5 shadow-[0_10px_28px_rgba(0,0,0,0.45)] text-center min-w-[210px]"
        >
          <div className="text-sm font-semibold text-[#f8e7c5]">
            {hud.feedback.verdict}
          </div>
          <div className="mt-0.5 text-xs text-[#d6c5ae] tabular-nums">
            {hud.feedback.note} · +{hud.feedback.earned + hud.feedback.tip} ₺
            {hud.feedback.tip > 0 ? ` (+${hud.feedback.tip} bahşiş)` : ''}
          </div>
        </div>
      )}

      {/* Subtle Transient Toast */}
      {hud?.toast && hud.phase === 'playing' && !hud.feedback && (
        <div className="pointer-events-none absolute top-20 left-1/2 -translate-x-1/2 z-20 bg-[#1a130e]/85 border border-white/12 rounded-lg px-3.5 py-1.5 text-xs text-[#f2e5d0] shadow-md">
          {hud.toast}
        </div>
      )}

      {/* Collapsible Unified Bottom Control Dock */}
      {hud && hud.phase === 'playing' && cupMetrics && (
        <div className="fixed safe-bottom left-1/2 -translate-x-1/2 z-20 w-[min(920px,96vw)] flex flex-col items-center">
          {/* Collapse / Expand toggle tab */}
          <button
            onClick={() => setDockOpen((v) => !v)}
            className="mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#1a130e]/85 border border-white/14 text-[11px] font-medium text-[#e7d9c4] hover:bg-[#281e16] transition-colors cursor-pointer"
            aria-expanded={dockOpen}
          >
            {dockOpen ? (
              <>
                <ChevronDown className="w-3.5 h-3.5" /> Kontrolleri Gizle
              </>
            ) : (
              <>
                <ChevronUp className="w-3.5 h-3.5" /> Tezgahı Göster
              </>
            )}
          </button>

          {dockOpen && (
            <div className="w-full bg-[#1a130e]/90 border border-white/14 rounded-2xl p-2.5 sm:p-3 shadow-[0_12px_36px_rgba(0,0,0,0.5)]">
              {/* Live Cup Status Readout Line (Unboxed, Zero-Pill) */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-2.5 mb-2.5 border-b border-white/10 text-xs">
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-4 h-4 rounded border border-white/25 shrink-0"
                    style={{ backgroundColor: cupMetrics.hex }}
                    aria-hidden="true"
                  />
                  <span className="font-semibold text-[#f8ecd8]">
                    {cupMetrics.label}
                  </span>
                  <span className="text-white/35" aria-hidden="true">·</span>
                  <span className="text-[#d6c6b0] tabular-nums">
                    Doluluk %{Math.round(cupMetrics.fill * 100)}
                  </span>
                  <span className="text-white/35" aria-hidden="true">·</span>
                  <span className="text-[#d6c6b0] tabular-nums">
                    {hud.cup.sugar === 0 ? 'Şekersiz' : `${hud.cup.sugar} şeker`}
                  </span>
                  {hud.cup.sugar > 0 && (
                    <>
                      <span className="text-white/35" aria-hidden="true">·</span>
                      <span className={hud.cup.stirred >= 45 ? 'text-[#c9de9e]' : 'text-[#f0b756]'}>
                        {hud.cup.stirred >= 45 ? 'Karıştı' : 'Karıştırılmalı'}
                      </span>
                    </>
                  )}
                  {hud.cup.lemon && (
                    <>
                      <span className="text-white/35" aria-hidden="true">·</span>
                      <span className="text-[#f5d86a]">Limon</span>
                    </>
                  )}
                  {hud.cup.hasSimit && (
                    <>
                      <span className="text-white/35" aria-hidden="true">·</span>
                      <span className="text-[#edb06b]">Simit</span>
                    </>
                  )}
                </div>

                {/* Compact utility controls: Brew, Camera, Shop, Pause, Mute */}
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => engineRef.current?.brewFreshDem()}
                    disabled={hud.steeping > 0}
                    className="px-2.5 py-1 rounded-md bg-[#33241a] hover:bg-[#463123] disabled:opacity-50 text-[#f3d6a2] border border-white/10 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    title="Çay ve suyu tazele (R)"
                  >
                    <Flame className="w-3 h-3" />
                    {hud.steeping > 0 ? 'Demleniyor' : 'Çay Demle'}
                  </button>

                  {(['counter', 'closeup', 'shop'] as CameraPreset[]).map((preset) => {
                    const labels: Record<CameraPreset, string> = {
                      counter: 'Tezgah',
                      closeup: 'Yakın',
                      shop: 'Dükkan',
                    };
                    const active = hud.cameraPreset === preset;
                    return (
                      <button
                        key={preset}
                        onClick={() => engineRef.current?.setCameraPreset(preset)}
                        className={`hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-[#e09f3e]/22 border-[#e09f3e]/60 text-[#ffe6b3]'
                            : 'bg-white/5 border-white/10 text-[#d8cab6] hover:bg-white/10'
                        }`}
                        title={`Kamera: ${labels[preset]}`}
                      >
                        {preset === 'counter' && <Camera className="w-3 h-3" />}
                        {labels[preset]}
                      </button>
                    );
                  })}

                  <button
                    onClick={() => setShopOpen(true)}
                    className="px-2 py-1 rounded-md bg-white/5 hover:bg-white/12 border border-white/10 text-[#e7d9c4] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    title="Dükkan geliştirmeleri"
                  >
                    <ShoppingBag className="w-3 h-3" />
                    Geliştir
                  </button>

                  <PWAInstallButton variant="compact" />

                  <button
                    onClick={() => engineRef.current?.togglePause()}
                    className="p-1.5 rounded-md bg-white/5 hover:bg-white/12 border border-white/10 text-[#e7d9c4] cursor-pointer"
                    aria-label="Duraklat"
                    title="Duraklat (P)"
                  >
                    <Pause className="w-3.5 h-3.5" />
                  </button>

                  <button
                    onClick={() => engineRef.current?.toggleMute()}
                    className="p-1.5 rounded-md bg-white/5 hover:bg-white/12 border border-white/10 text-[#e7d9c4] cursor-pointer"
                    aria-label={hud.muted ? 'Sesi aç' : 'Sesi kapat'}
                    title="Ses (M)"
                  >
                    {hud.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* Main Tea-Making Action Row (Hold-to-pour + Click + Serve) */}
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                <button
                  onPointerDown={() => engineRef.current?.setPouring('dem')}
                  onPointerUp={() => engineRef.current?.setPouring('none')}
                  onPointerLeave={() => {
                    if (hud.pouring === 'dem') engineRef.current?.setPouring('none');
                  }}
                  onPointerCancel={() => engineRef.current?.setPouring('none')}
                  className={`min-h-[46px] rounded-xl px-2 py-2 flex flex-col items-center justify-center border text-xs font-semibold transition-all cursor-pointer select-none ${
                    hud.pouring === 'dem'
                      ? 'bg-[#8f2116] border-[#f0b756] text-white scale-[0.97]'
                      : 'bg-[#5d1a14] hover:bg-[#732018] border-[#c46a52]/35 text-[#fce9de]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1 whitespace-nowrap">
                    <Flame className="w-3.5 h-3.5" /> Dem Dök
                  </span>
                  <span className="text-[10px] font-normal text-white/65">Basılı tut · 1</span>
                </button>

                <button
                  onPointerDown={() => engineRef.current?.setPouring('water')}
                  onPointerUp={() => engineRef.current?.setPouring('none')}
                  onPointerLeave={() => {
                    if (hud.pouring === 'water') engineRef.current?.setPouring('none');
                  }}
                  onPointerCancel={() => engineRef.current?.setPouring('none')}
                  className={`min-h-[46px] rounded-xl px-2 py-2 flex flex-col items-center justify-center border text-xs font-semibold transition-all cursor-pointer select-none ${
                    hud.pouring === 'water'
                      ? 'bg-[#2a627d] border-[#9fd4ec] text-white scale-[0.97]'
                      : 'bg-[#214559] hover:bg-[#2a566e] border-[#7ab2cc]/35 text-[#e6f3fa]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1 whitespace-nowrap">
                    <Droplets className="w-3.5 h-3.5" /> Su Dök
                  </span>
                  <span className="text-[10px] font-normal text-white/65">Basılı tut · 2</span>
                </button>

                <button
                  onClick={() => engineRef.current?.addSugar()}
                  className="min-h-[46px] rounded-xl px-2 py-2 flex flex-col items-center justify-center bg-[#2e241d] hover:bg-[#3d3027] active:scale-[0.97] border border-white/14 text-[#f6eee2] text-xs font-semibold transition-all cursor-pointer"
                >
                  <span className="whitespace-nowrap">+1 Şeker</span>
                  <span className="text-[10px] font-normal text-white/55 tabular-nums">
                    {hud.cup.sugar}/4 · 3
                  </span>
                </button>

                <button
                  onClick={() => engineRef.current?.addLemon()}
                  className={`min-h-[46px] rounded-xl px-2 py-2 flex flex-col items-center justify-center border text-xs font-semibold transition-all cursor-pointer active:scale-[0.97] ${
                    hud.cup.lemon
                      ? 'bg-[#6b5a19] border-[#f0cf4d] text-[#fff6c9]'
                      : 'bg-[#2e241d] hover:bg-[#3d3027] border-white/14 text-[#f6eee2]'
                  }`}
                >
                  <span className="whitespace-nowrap">Limon</span>
                  <span className="text-[10px] font-normal text-white/55">
                    {hud.cup.lemon ? 'Eklendi · 4' : 'Ekle · 4'}
                  </span>
                </button>

                <button
                  onPointerDown={() => engineRef.current?.setPouring('stir')}
                  onPointerUp={() => engineRef.current?.setPouring('none')}
                  onPointerLeave={() => {
                    if (hud.pouring === 'stir') engineRef.current?.setPouring('none');
                  }}
                  onPointerCancel={() => engineRef.current?.setPouring('none')}
                  className={`min-h-[46px] rounded-xl px-2 py-2 flex flex-col items-center justify-center border text-xs font-semibold transition-all cursor-pointer select-none ${
                    hud.pouring === 'stir'
                      ? 'bg-[#5c5346] border-[#f0e2c6] text-white scale-[0.97]'
                      : 'bg-[#2e241d] hover:bg-[#3d3027] border-white/14 text-[#f6eee2]'
                  }`}
                >
                  <span className="whitespace-nowrap">Karıştır</span>
                  <span className="text-[10px] font-normal text-white/55 tabular-nums">
                    %{Math.round(hud.cup.stirred)} · 5
                  </span>
                </button>

                <button
                  onClick={() => engineRef.current?.toggleSimit()}
                  className={`min-h-[46px] rounded-xl px-2 py-2 flex flex-col items-center justify-center border text-xs font-semibold transition-all cursor-pointer active:scale-[0.97] ${
                    hud.cup.hasSimit
                      ? 'bg-[#7d491c] border-[#e8a964] text-[#fff0d9]'
                      : 'bg-[#2e241d] hover:bg-[#3d3027] border-white/14 text-[#f6eee2]'
                  }`}
                >
                  <span className="whitespace-nowrap">Simit</span>
                  <span className="text-[10px] font-normal text-white/55">
                    {hud.cup.hasSimit ? 'Tabakta · 6' : 'Ekle · 6'}
                  </span>
                </button>

                <button
                  onClick={() => engineRef.current?.dumpGlass()}
                  className="min-h-[46px] rounded-xl px-2 py-2 flex flex-col items-center justify-center bg-[#2a1f1a] hover:bg-[#3a2822] active:scale-[0.97] border border-white/12 text-[#d9c3b8] text-xs font-medium transition-all cursor-pointer"
                  title="Bardağı dök ve yeniden başla"
                >
                  <span className="inline-flex items-center gap-1 whitespace-nowrap">
                    <Trash2 className="w-3.5 h-3.5" /> Dök
                  </span>
                  <span className="text-[10px] font-normal text-white/45">Temizle</span>
                </button>

                <button
                  onClick={() => engineRef.current?.serveTea()}
                  className="min-h-[46px] rounded-xl px-2 py-2 flex flex-col items-center justify-center bg-[#c88829] hover:bg-[#dba03f] active:scale-[0.97] border border-[#f5d28c]/60 text-[#1d1208] text-xs font-bold transition-all cursor-pointer shadow-[0_4px_16px_rgba(200,136,41,0.3)]"
                >
                  <span className="inline-flex items-center gap-1 whitespace-nowrap">
                    <Send className="w-3.5 h-3.5" /> Servis Et
                  </span>
                  <span className="text-[10px] font-medium text-[#2d1d0c]/80">Enter</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Pause Overlay */}
      {hud?.phase === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-xs bg-[#1e1611] border border-white/15 rounded-2xl p-6 text-center shadow-2xl">
            <h2
              className="text-2xl font-bold text-[#f7e7c8]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Mola Verildi
            </h2>
            <p className="mt-1.5 text-sm text-[#cfc0aa]">
              Semaver sıcak kalıyor, hazır olduğunda devam et.
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                onClick={() => engineRef.current?.togglePause()}
                className="w-full py-2.5 rounded-xl bg-[#a92c21] hover:bg-[#bf3427] text-white font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4" /> Devam Et
              </button>
              <button
                onClick={() => engineRef.current?.restartDay()}
                className="w-full py-2.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-[#efe2ce] font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" /> Günü Yeniden Başlat
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Day End Summary Overlay */}
      {hud?.phase === 'dayEnd' && hud.summary && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md bg-[#1e1611] border border-[#e0a458]/30 rounded-2xl p-6 shadow-2xl">
            <div className="text-xs text-[#d4a45c] font-medium">Gün Sonu Özeti</div>
            <h2
              className="mt-1 text-3xl font-bold text-[#f8ead0]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Gün {hud.summary.day} Tamamlandı
            </h2>

            <div className="mt-5 grid grid-cols-2 gap-3 border-y border-white/10 py-4 text-sm tabular-nums">
              <div>
                <div className="text-xs text-[#bfa990]">Günlük Kazanç</div>
                <div className="text-xl font-bold text-[#f0b756]">
                  {hud.summary.revenue} ₺
                </div>
              </div>
              <div>
                <div className="text-xs text-[#bfa990]">Bahşiş</div>
                <div className="text-xl font-bold text-[#f6ead4]">
                  {hud.summary.tips} ₺
                </div>
              </div>
              <div>
                <div className="text-xs text-[#bfa990]">Servis Edilen</div>
                <div className="text-lg font-semibold text-[#f6ead4]">
                  {hud.summary.served} çay · {hud.summary.perfectCount} tam kıvam
                </div>
              </div>
              <div>
                <div className="text-xs text-[#bfa990]">Kaçan / Seri</div>
                <div className="text-lg font-semibold text-[#f6ead4]">
                  {hud.summary.missed} kaçan · ×{hud.summary.bestCombo}
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-col sm:flex-row gap-2.5">
              <button
                onClick={() => setShopOpen(true)}
                className="flex-1 py-3 rounded-xl bg-white/8 hover:bg-white/14 border border-white/14 text-[#f5e7d2] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" /> Dükkanı Geliştir
              </button>
              <button
                onClick={() => {
                  setShopOpen(false);
                  engineRef.current?.nextDay();
                }}
                className="flex-1 py-3 rounded-xl bg-[#a92c21] hover:bg-[#bf3427] text-white font-semibold cursor-pointer"
              >
                Gün {hud.summary.day + 1}’e Başla
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Shop Upgrades Drawer */}
      {shopOpen && hud && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg bg-[#1e1611] border border-white/15 rounded-2xl p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  className="text-2xl font-bold text-[#f8ead0]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Dükkan Geliştirmeleri
                </h2>
                <p className="mt-0.5 text-sm text-[#cfc0aa] tabular-nums">
                  Mevcut kasa: <span className="text-[#f0b756] font-semibold">{hud.money} ₺</span>
                </p>
              </div>
              <button
                onClick={() => setShopOpen(false)}
                className="p-2 rounded-lg hover:bg-white/10 text-[#d8cab6] cursor-pointer"
                aria-label="Kapat"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-5 divide-y divide-white/10">
              {UPGRADE_DEFS.map((def) => {
                const level = hud.upgrades[def.id];
                const maxed = level >= def.maxLevel;
                const cost = getUpgradeCost(def.id, level);
                const canAfford = hud.money >= cost;
                return (
                  <div key={def.id} className="py-3.5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#f7ebd7]">
                        {def.name}{' '}
                        <span className="text-xs font-normal text-[#c2b19a] tabular-nums">
                          · Seviye {level}/{def.maxLevel}
                        </span>
                      </div>
                      <div className="text-xs text-[#c7b7a0] mt-0.5">
                        {def.description}
                      </div>
                    </div>
                    <button
                      onClick={() => engineRef.current?.buyUpgrade(def.id)}
                      disabled={maxed || !canAfford}
                      className="shrink-0 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap tabular-nums bg-[#c88829] hover:bg-[#dba03f] border-[#f5d28c]/50 text-[#1d1208] disabled:bg-white/8 disabled:border-white/10 disabled:text-[#a89a88]"
                    >
                      {maxed ? 'Tamamlandı' : `${cost} ₺ Al`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

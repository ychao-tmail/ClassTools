import { useCallback, useEffect, useMemo, useState } from 'react';
import { Volume2, VolumeX, Maximize2, Minimize2, RotateCcw, Sparkles, CircleHelp, X } from 'lucide-react';
import {
  DrawRecord,
  buildAllSeats,
  formatExcludedNumbers,
  parseExcludedInput,
  pickRandomSeat,
} from './utils/seatPool';
import { soundEngine } from './utils/sound';
import { ConfettiCanvas } from './components/ConfettiCanvas';
import { SpinWheelStage } from './components/SpinWheelStage';
import { DartboardStage } from './components/DartboardStage';
import { ResultSpotlight } from './components/ResultSpotlight';
import { SetupPanel } from './components/SetupPanel';

type DrawMode = 'wheel' | 'dart';

interface PersistedState {
  minSeat: number;
  maxSeat: number;
  excludedNumbers: number[];
  noRepeat: boolean;
  mode: DrawMode;
  soundEnabled: boolean;
  history: DrawRecord[];
}

const STORAGE_KEY = 'classroom_seat_picker_v1';

function loadInitialState(): PersistedState {
  const defaults: PersistedState = {
    minSeat: 1,
    maxSeat: 30,
    excludedNumbers: [],
    noRepeat: true,
    mode: 'wheel',
    soundEnabled: true,
    history: [],
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const minSeat = typeof parsed.minSeat === 'number' && parsed.minSeat >= 1 ? parsed.minSeat : 1;
    const maxSeat =
      typeof parsed.maxSeat === 'number' && parsed.maxSeat >= minSeat ? parsed.maxSeat : Math.max(minSeat, 30);

    return {
      minSeat,
      maxSeat,
      excludedNumbers: Array.isArray(parsed.excludedNumbers)
        ? parsed.excludedNumbers.filter((n) => typeof n === 'number' && n >= minSeat && n <= maxSeat)
        : [],
      noRepeat: typeof parsed.noRepeat === 'boolean' ? parsed.noRepeat : true,
      mode: parsed.mode === 'dart' ? 'dart' : 'wheel',
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      history: Array.isArray(parsed.history) ? parsed.history : [],
    };
  } catch {
    return defaults;
  }
}

export default function App() {
  const initial = useMemo(() => loadInitialState(), []);

  const [minSeat, setMinSeat] = useState<number>(initial.minSeat);
  const [maxSeat, setMaxSeat] = useState<number>(initial.maxSeat);
  const [excludedNumbers, setExcludedNumbers] = useState<number[]>(initial.excludedNumbers);
  const [excludedInputText, setExcludedInputText] = useState<string>(() =>
    formatExcludedNumbers(initial.excludedNumbers)
  );
  const [noRepeat, setNoRepeat] = useState<boolean>(initial.noRepeat);
  const [mode, setMode] = useState<DrawMode>(initial.mode);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(initial.soundEnabled);
  const [history, setHistory] = useState<DrawRecord[]>(initial.history);

  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const [activeTarget, setActiveTarget] = useState<{ seat: number; triggerId: number } | null>(null);
  const [highlightedWinner, setHighlightedWinner] = useState<number | null>(null);
  const [confettiKey, setConfettiKey] = useState<number>(0);
  const [projectorMode, setProjectorMode] = useState<boolean>(false);
  const [helpOpen, setHelpOpen] = useState<boolean>(false);

  // Sync sound engine
  useEffect(() => {
    soundEngine.setEnabled(soundEnabled);
  }, [soundEnabled]);

  // Persist settings & history
  useEffect(() => {
    try {
      const payload: PersistedState = {
        minSeat,
        maxSeat,
        excludedNumbers,
        noRepeat,
        mode,
        soundEnabled,
        history,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [minSeat, maxSeat, excludedNumbers, noRepeat, mode, soundEnabled, history]);

  const allSeats = useMemo(() => buildAllSeats(minSeat, maxSeat), [minSeat, maxSeat]);
  const excludedSet = useMemo(() => new Set(excludedNumbers), [excludedNumbers]);
  const drawnSeatSet = useMemo(() => new Set(history.map((h) => h.seatNumber)), [history]);

  const availablePool = useMemo(() => {
    return allSeats.filter((seat) => {
      if (excludedSet.has(seat)) return false;
      if (noRepeat && drawnSeatSet.has(seat)) return false;
      return true;
    });
  }, [allSeats, excludedSet, noRepeat, drawnSeatSet]);

  const startDrawWithPool = useCallback(
    (pool: number[]) => {
      if (isDrawing || pool.length === 0) return;
      const chosen = pickRandomSeat(pool);
      if (chosen === null) return;

      setHighlightedWinner(null);
      setIsDrawing(true);
      setActiveTarget({ seat: chosen, triggerId: Date.now() });
    },
    [isDrawing]
  );

  const handleStartDraw = useCallback(() => {
    startDrawWithPool(availablePool);
  }, [availablePool, startDrawWithPool]);

  const handleAnimationComplete = useCallback(
    (seat: number) => {
      setIsDrawing(false);
      setHighlightedWinner(seat);
      setConfettiKey((k) => k + 1);
      soundEngine.playFanfare();

      const record: DrawRecord = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        seatNumber: seat,
        mode,
        timestamp: Date.now(),
      };
      setHistory((prev) => [record, ...prev]);
    },
    [mode]
  );

  const handleChangeRange = useCallback((nextMin: number, nextMax: number) => {
    setMinSeat(nextMin);
    setMaxSeat(nextMax);
    setHighlightedWinner(null);
    setExcludedNumbers((prev) => {
      const filtered = prev.filter((n) => n >= nextMin && n <= nextMax);
      setExcludedInputText(formatExcludedNumbers(filtered));
      return filtered;
    });
  }, []);

  const handleChangeExcludedText = useCallback(
    (text: string) => {
      setExcludedInputText(text);
      const parsed = parseExcludedInput(text, minSeat, maxSeat);
      setExcludedNumbers(parsed);
    },
    [minSeat, maxSeat]
  );

  const handleToggleSeatExcluded = useCallback((seat: number) => {
    setExcludedNumbers((prev) => {
      const exists = prev.includes(seat);
      const next = exists ? prev.filter((n) => n !== seat) : [...prev, seat].sort((a, b) => a - b);
      setExcludedInputText(formatExcludedNumbers(next));
      return next;
    });
  }, []);

  const handleClearExclusions = useCallback(() => {
    setExcludedNumbers([]);
    setExcludedInputText('');
  }, []);

  const handleResetHistory = useCallback(() => {
    setHistory([]);
    setHighlightedWinner(null);
  }, []);

  const handleRemoveHistoryItem = useCallback((id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleMarkAbsentAndRedraw = useCallback(
    (absentSeat: number) => {
      if (isDrawing) return;

      const nextExcluded = excludedNumbers.includes(absentSeat)
        ? excludedNumbers
        : [...excludedNumbers, absentSeat].sort((a, b) => a - b);

      setExcludedNumbers(nextExcluded);
      setExcludedInputText(formatExcludedNumbers(nextExcluded));

      // Remove the latest draw entry for this absent student
      const nextHistory = [...history];
      const latestIdx = nextHistory.findIndex((h) => h.seatNumber === absentSeat);
      if (latestIdx !== -1) {
        nextHistory.splice(latestIdx, 1);
      }
      setHistory(nextHistory);

      const nextExcludedSet = new Set(nextExcluded);
      const nextDrawnSet = new Set(nextHistory.map((h) => h.seatNumber));
      const nextPool = allSeats.filter((s) => {
        if (nextExcludedSet.has(s)) return false;
        if (noRepeat && nextDrawnSet.has(s)) return false;
        return true;
      });

      if (nextPool.length > 0) {
        startDrawWithPool(nextPool);
      } else {
        setHighlightedWinner(null);
      }
    },
    [allSeats, excludedNumbers, history, isDrawing, noRepeat, startDrawWithPool]
  );

  const scrollToSection = (sectionId: string) => {
    if (projectorMode) {
      setProjectorMode(false);
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const excludedInRangeCount = useMemo(
    () => allSeats.filter((s) => excludedSet.has(s)).length,
    [allSeats, excludedSet]
  );

  const drawnActiveCount = useMemo(
    () => allSeats.filter((s) => !excludedSet.has(s) && drawnSeatSet.has(s)).length,
    [allSeats, excludedSet, drawnSeatSet]
  );

  return (
    <div className="min-h-screen bg-sky-100 text-slate-900 flex flex-col">
      {/* Top Bar Contract: 1-row, 3 zones */}
      <header className="sticky top-0 z-30 border-b border-sky-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#section-stage"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('section-stage');
            }}
            className="font-[var(--font-display)] text-xl font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            課堂座號抽籤器
          </a>

          {/* Zone 2: Concise single-line navigation links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => scrollToSection('section-stage')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              抽籤舞台
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('section-settings')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              座號設定
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('section-roster')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              座號盤點
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('section-history')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              抽籤紀錄
            </button>
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              使用說明
            </button>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setProjectorMode((p) => !p)}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              {projectorMode ? (
                <>
                  <Minimize2 className="h-4 w-4" />
                  <span>退出投影模式</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-4 w-4" />
                  <span>投影專注模式</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
        <div
          className={`grid gap-6 items-start ${
            projectorMode ? 'grid-cols-1 max-w-5xl mx-auto' : 'grid-cols-1 lg:grid-cols-12'
          }`}
        >
          {/* Left / Interactive Stage */}
          <section
            id="section-stage"
            className={`relative flex flex-col gap-5 rounded-2xl border border-sky-200 bg-white p-4 sm:p-6 overflow-hidden ${
              projectorMode ? 'w-full' : 'lg:col-span-7 xl:col-span-8'
            }`}
          >
            <ConfettiCanvas triggerKey={confettiKey} />

            {/* Workspace Toolbar */}
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 border-b border-sky-100 pb-4">
              {/* Mode Segmented Control */}
              <div
                className="inline-flex items-center gap-1 rounded-xl bg-slate-100 p-1"
                role="tablist"
                aria-label="抽籤動畫模式"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'wheel'}
                  disabled={isDrawing}
                  onClick={() => setMode('wheel')}
                  className={`h-9 rounded-lg px-4 text-sm font-semibold transition-all whitespace-nowrap shrink-0 ${
                    mode === 'wheel'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  } disabled:opacity-60`}
                >
                  幸運轉盤
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'dart'}
                  disabled={isDrawing}
                  onClick={() => setMode('dart')}
                  className={`h-9 rounded-lg px-4 text-sm font-semibold transition-all whitespace-nowrap shrink-0 ${
                    mode === 'dart'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  } disabled:opacity-60`}
                >
                  射飛鏢靶心
                </button>
              </div>

              {/* Unboxed Metadata + Sound Toggle */}
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2 text-sm text-slate-600 tabular-nums">
                  <span>
                    可抽 <strong className="font-bold text-slate-900">{availablePool.length}</strong> 人
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>排除 {excludedInRangeCount} 人</span>
                  {noRepeat && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>已抽 {drawnActiveCount} 人</span>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setSoundEnabled((s) => !s)}
                  aria-label={soundEnabled ? '關閉音效' : '開啟音效'}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  {soundEnabled ? (
                    <>
                      <Volume2 className="h-4 w-4 text-blue-600" />
                      <span>音效 開</span>
                    </>
                  ) : (
                    <>
                      <VolumeX className="h-4 w-4 text-slate-400" />
                      <span>音效 關</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Empty Pool Prompt */}
            {availablePool.length === 0 && !isDrawing && (
              <div className="relative z-10 flex flex-col items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:flex-row">
                <div className="text-sm text-amber-900">
                  {noRepeat && drawnActiveCount > 0 ? (
                    <span>本輪所有可抽座號皆已抽完！您可以重置已抽名單開始下一輪。</span>
                  ) : (
                    <span>目前座號範圍內的號碼已全數排除，請調整設定後再抽籤。</span>
                  )}
                </div>
                {noRepeat && drawnActiveCount > 0 && (
                  <button
                    type="button"
                    onClick={handleResetHistory}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 text-xs font-semibold text-white hover:bg-amber-700 whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>重置已抽名單</span>
                  </button>
                )}
              </div>
            )}

            {/* Main Animated Stage */}
            <div className="relative z-10 flex flex-col items-center justify-center rounded-2xl bg-sky-50/75 px-2 py-4 sm:px-4 sm:py-5">
              {mode === 'wheel' ? (
                <SpinWheelStage
                  pool={availablePool}
                  isDrawing={isDrawing}
                  activeTarget={activeTarget}
                  highlightedWinner={highlightedWinner}
                  onStartDraw={handleStartDraw}
                  onAnimationComplete={handleAnimationComplete}
                />
              ) : (
                <DartboardStage
                  pool={availablePool}
                  isDrawing={isDrawing}
                  activeTarget={activeTarget}
                  highlightedWinner={highlightedWinner}
                  onStartDraw={handleStartDraw}
                  onAnimationComplete={handleAnimationComplete}
                />
              )}
            </div>

            {/* Celebratory Result Banner */}
            <div className="relative z-10">
              <ResultSpotlight
                winner={highlightedWinner}
                mode={mode}
                isDrawing={isDrawing}
                canDrawAgain={
                  noRepeat
                    ? availablePool.length > 0
                    : availablePool.length > 0
                }
                onDrawAgain={handleStartDraw}
                onMarkAbsentAndRedraw={handleMarkAbsentAndRedraw}
              />
            </div>
          </section>

          {/* Right / Control & Roster Deck (hidden in projector focus mode) */}
          {!projectorMode && (
            <div className="lg:col-span-5 xl:col-span-4">
              <SetupPanel
                minSeat={minSeat}
                maxSeat={maxSeat}
                allSeats={allSeats}
                excludedSet={excludedSet}
                excludedInputText={excludedInputText}
                drawnSeatSet={drawnSeatSet}
                noRepeat={noRepeat}
                history={history}
                isDrawing={isDrawing}
                onChangeRange={handleChangeRange}
                onChangeExcludedText={handleChangeExcludedText}
                onToggleSeatExcluded={handleToggleSeatExcluded}
                onClearExclusions={handleClearExclusions}
                onToggleNoRepeat={() => setNoRepeat((v) => !v)}
                onResetHistory={handleResetHistory}
                onRemoveHistoryItem={handleRemoveHistoryItem}
              />
            </div>
          )}
        </div>
      </main>

      {/* Quiet Minimal Footer */}
      <footer className="border-t border-sky-200 bg-white py-4">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 text-xs text-slate-500 sm:px-6 lg:px-8">
          <span>課堂座號抽籤器 · 自動儲存班級設定於本機瀏覽器</span>
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 md:hidden"
          >
            <CircleHelp className="h-3.5 w-3.5" />
            <span>使用說明</span>
          </button>
        </div>
      </footer>

      {/* Help Modal */}
      {helpOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs"
          onClick={() => setHelpOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="help-modal-title"
          >
            <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
              <h2 id="help-modal-title" className="text-lg font-bold text-slate-900">
                課堂使用說明
              </h2>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                aria-label="關閉說明"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <ol className="mt-4 space-y-3 text-sm text-slate-600 leading-relaxed">
              <li>
                <strong className="font-semibold text-slate-900">1. 設定班級範圍：</strong>
                輸入起始與結束座號（或直接點選常見班級人數預設）。
              </li>
              <li>
                <strong className="font-semibold text-slate-900">2. 排除缺席或空號：</strong>
                可在輸入框填寫如「4, 12, 18-20」，或直接在座號盤點格中點擊座號切換排除。
              </li>
              <li>
                <strong className="font-semibold text-slate-900">3. 選擇熱鬧抽籤模式：</strong>
                支援「幸運轉盤」與「射飛鏢靶心」兩種模式，搭配即時音效與慶祝彩帶。
              </li>
              <li>
                <strong className="font-semibold text-slate-900">4. 缺席即時重抽：</strong>
                若抽中剛好請假未到的同學，可直接在結果卡片點選「標記缺席並重抽」，系統會自動排除該號並立即再抽一位。
              </li>
              <li>
                <strong className="font-semibold text-slate-900">5. 投影專注模式：</strong>
                點擊右上角「投影專注模式」可隱藏右側設定面板，讓教室投影幕畫面更清晰專注。
              </li>
            </ol>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800"
              >
                <Sparkles className="h-4 w-4" />
                <span>開始使用</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

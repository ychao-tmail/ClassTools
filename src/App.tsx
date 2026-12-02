import { useCallback, useEffect, useMemo, useState } from 'react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  ArrowLeft,
  CircleHelp,
  ExternalLink,
  LogIn,
  LogOut,
  Maximize2,
  Minimize2,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { auth, googleProvider } from './firebase';
import {
  createClassroom,
  deleteClassroom,
  deleteDrawRecord,
  ensureUserProfile,
  recordClassroomDraw,
  resetClassroomRound,
  subscribeClassrooms,
  subscribeDrawRecords,
  updateClassroomDrawPreferences,
  updateClassroomInfo,
} from './services/classroomService';
import { Classroom, ClassroomFormInput, CloudDrawRecord, DrawMode } from './types/classroom';
import {
  DrawRecord,
  buildAllSeats,
  formatExcludedNumbers,
  parseExcludedInput,
  pickRandomSeat,
} from './utils/seatPool';
import { soundEngine } from './utils/sound';
import { ClassDashboard } from './components/ClassDashboard';
import { ClassManagePage } from './components/ClassManagePage';
import { ConfettiCanvas } from './components/ConfettiCanvas';
import { DartboardStage } from './components/DartboardStage';
import { ResultSpotlight } from './components/ResultSpotlight';
import { SetupPanel } from './components/SetupPanel';
import { SpinWheelStage } from './components/SpinWheelStage';
import { UsageHistoryPage } from './components/UsageHistoryPage';

type AppView = 'dashboard' | 'manage' | 'history' | 'draw';

interface PersistedGuestState {
  minSeat: number;
  maxSeat: number;
  excludedNumbers: number[];
  noRepeat: boolean;
  mode: DrawMode;
  soundEnabled: boolean;
  history: DrawRecord[];
}

const STORAGE_KEY = 'classroom_seat_picker_v1';

function loadInitialGuestState(): PersistedGuestState {
  const defaults: PersistedGuestState = {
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
    const parsed = JSON.parse(raw) as Partial<PersistedGuestState>;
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
  const initialGuest = useMemo(() => loadInitialGuestState(), []);

  // Auth & Cloud State
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [user, setUser] = useState<User | null>(null);
  const [profileReady, setProfileReady] = useState<boolean>(false);
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string>('');

  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [classroomsLoading, setClassroomsLoading] = useState<boolean>(false);
  const [cloudRecords, setCloudRecords] = useState<CloudDrawRecord[]>([]);
  const [cloudError, setCloudError] = useState<string>('');

  // Navigation & Active Classroom
  const [view, setView] = useState<AppView>('draw');
  const [activeClassroomId, setActiveClassroomId] = useState<string | null>(null);
  const [manageEditClassroomId, setManageEditClassroomId] = useState<string | null>(null);

  // Guest Quick Draw State (preserved in localStorage)
  const [guestMinSeat, setGuestMinSeat] = useState<number>(initialGuest.minSeat);
  const [guestMaxSeat, setGuestMaxSeat] = useState<number>(initialGuest.maxSeat);
  const [guestExcludedNumbers, setGuestExcludedNumbers] = useState<number[]>(
    initialGuest.excludedNumbers
  );
  const [guestExcludedInputText, setGuestExcludedInputText] = useState<string>(() =>
    formatExcludedNumbers(initialGuest.excludedNumbers)
  );
  const [guestNoRepeat, setGuestNoRepeat] = useState<boolean>(initialGuest.noRepeat);
  const [guestMode, setGuestMode] = useState<DrawMode>(initialGuest.mode);
  const [guestHistory, setGuestHistory] = useState<DrawRecord[]>(initialGuest.history);

  // Shared Stage UI State
  const [soundEnabled, setSoundEnabled] = useState<boolean>(initialGuest.soundEnabled);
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

  // Persist Guest state
  useEffect(() => {
    try {
      const payload: PersistedGuestState = {
        minSeat: guestMinSeat,
        maxSeat: guestMaxSeat,
        excludedNumbers: guestExcludedNumbers,
        noRepeat: guestNoRepeat,
        mode: guestMode,
        soundEnabled,
        history: guestHistory,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    guestMinSeat,
    guestMaxSeat,
    guestExcludedNumbers,
    guestNoRepeat,
    guestMode,
    soundEnabled,
    guestHistory,
  ]);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setProfileReady(false);
        setClassrooms([]);
        setCloudRecords([]);
        setActiveClassroomId(null);
        setCloudError('');
        setView('draw');
        return;
      }

      setClassroomsLoading(true);
      try {
        await ensureUserProfile(nextUser);
        setProfileReady(true);
        setView((current) => (current === 'draw' ? 'dashboard' : current));
      } catch (err) {
        setCloudError(err instanceof Error ? err.message : '無法建立使用者設定檔');
        setClassroomsLoading(false);
      }
    });

    return () => unsub();
  }, []);

  // Firestore real-time listeners (strictly gated on authReady && user && profileReady)
  useEffect(() => {
    if (!authReady || !user || !profileReady) return;

    setClassroomsLoading(true);
    const unsubClasses = subscribeClassrooms(
      user.uid,
      (list) => {
        setClassrooms(list);
        setClassroomsLoading(false);
      },
      (err) => {
        setCloudError(err.message);
        setClassroomsLoading(false);
      }
    );

    const unsubRecords = subscribeDrawRecords(
      user.uid,
      (records) => {
        setCloudRecords(records);
      },
      (err) => {
        setCloudError(err.message);
      }
    );

    return () => {
      unsubClasses();
      unsubRecords();
    };
  }, [authReady, user, profileReady]);

  const activeClassroom = useMemo(
    () => (user && activeClassroomId ? classrooms.find((c) => c.id === activeClassroomId) ?? null : null),
    [activeClassroomId, classrooms, user]
  );

  // Derive active draw session values (Saved Classroom vs Guest Quick Draw)
  const currentMinSeat = activeClassroom ? activeClassroom.minSeat : guestMinSeat;
  const currentMaxSeat = activeClassroom ? activeClassroom.maxSeat : guestMaxSeat;
  const currentMode: DrawMode = activeClassroom ? activeClassroom.defaultMode : guestMode;
  const currentNoRepeat = activeClassroom ? activeClassroom.noRepeat : guestNoRepeat;

  const allSeats = useMemo(
    () => buildAllSeats(currentMinSeat, currentMaxSeat),
    [currentMinSeat, currentMaxSeat]
  );

  const excludedSet = useMemo(
    () => new Set(activeClassroom ? activeClassroom.excludedSeats : guestExcludedNumbers),
    [activeClassroom, guestExcludedNumbers]
  );

  const absentSet = useMemo(
    () => new Set(activeClassroom ? activeClassroom.absentSeats : []),
    [activeClassroom]
  );

  const drawnSeatSet = useMemo(() => {
    if (activeClassroom) {
      return new Set(activeClassroom.drawnSeats);
    }
    return new Set(guestHistory.map((h) => h.seatNumber));
  }, [activeClassroom, guestHistory]);

  const availablePool = useMemo(() => {
    return allSeats.filter((seat) => {
      if (excludedSet.has(seat)) return false;
      if (absentSet.has(seat)) return false;
      if (currentNoRepeat && drawnSeatSet.has(seat)) return false;
      return true;
    });
  }, [allSeats, excludedSet, absentSet, currentNoRepeat, drawnSeatSet]);

  const currentStageHistory: DrawRecord[] = useMemo(() => {
    if (activeClassroom) {
      return cloudRecords
        .filter((r) => r.classroomId === activeClassroom.id)
        .map((r) => ({
          id: r.id,
          seatNumber: r.seatNumber,
          mode: r.mode,
          timestamp: r.createdAtMs,
        }));
    }
    return guestHistory;
  }, [activeClassroom, cloudRecords, guestHistory]);

  const isInIframe = useMemo(() => {
    try {
      return typeof window !== 'undefined' && window.self !== window.top;
    } catch {
      return true;
    }
  }, []);

  // Auth actions
  const handleSignIn = useCallback(async () => {
    // Trigger popup immediately during synchronous user gesture before React state updates
    const popupPromise = signInWithPopup(auth, googleProvider);
    setAuthError('');
    setAuthLoading(true);
    try {
      await popupPromise;
    } catch (err) {
      const authErr = err as { code?: string; message?: string };
      const code = authErr?.code || '';
      console.error('Google sign-in error:', code, err);

      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }

      if (code === 'auth/popup-blocked') {
        setAuthError(
          isInIframe
            ? '目前預覽視窗內的登入彈窗被瀏覽器封鎖（auth/popup-blocked），請點選「在新分頁開啟並登入」，或在網址列右側允許彈出式視窗。'
            : '瀏覽器封鎖了 Google 登入彈出視窗（auth/popup-blocked），請在瀏覽器網址列允許彈出式視窗後再試一次。'
        );
      } else if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setAuthError(
          `目前網域（${host}）尚未加入 Firebase 授權網域（auth/unauthorized-domain），請至 Firebase Console 的 Authentication > Settings > Authorized domains 新增此網域。`
        );
      } else if (code === 'auth/operation-not-allowed') {
        setAuthError(
          'Firebase 專案尚未啟用 Google 登入提供者（auth/operation-not-allowed），請至 Firebase Console > Authentication > Sign-in method 開啟 Google。'
        );
      } else if (code === 'auth/network-request-failed') {
        setAuthError('網路連線失敗（auth/network-request-failed），請檢查網路連線後重試。');
      } else {
        setAuthError(
          `Google 登入未能完成（${code || authErr?.message || 'unknown'}）。建議點選「在新分頁開啟並登入」再試一次。`
        );
      }
    } finally {
      setAuthLoading(false);
    }
  }, [isInIframe]);

  const handleSignOut = useCallback(async () => {
    if (isDrawing) return;
    setProjectorMode(false);
    setHighlightedWinner(null);
    await signOut(auth);
  }, [isDrawing]);

  // Navigation helpers
  const navigateTo = useCallback(
    (nextView: AppView, classroomId: string | null = null) => {
      if (isDrawing) return;
      setProjectorMode(false);
      setHighlightedWinner(null);
      setActiveTarget(null);
      if (nextView === 'draw') {
        setActiveClassroomId(classroomId);
      }
      if (nextView !== 'manage') {
        setManageEditClassroomId(null);
      }
      setView(nextView);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [isDrawing]
  );

  // Draw Flow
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
    async (seat: number) => {
      setIsDrawing(false);
      setHighlightedWinner(seat);
      setConfettiKey((k) => k + 1);
      soundEngine.playFanfare();

      if (user && activeClassroom) {
        try {
          await recordClassroomDraw(user.uid, activeClassroom, seat, currentMode);
        } catch (err) {
          setCloudError(err instanceof Error ? err.message : '儲存抽籤紀錄失敗');
        }
      } else {
        const record: DrawRecord = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          seatNumber: seat,
          mode: guestMode,
          timestamp: Date.now(),
        };
        setGuestHistory((prev) => [record, ...prev]);
      }
    },
    [activeClassroom, currentMode, guestMode, user]
  );

  // Mode, Range, Exclusion & Reset handlers (Cloud vs Guest)
  const handleModeChange = useCallback(
    async (nextMode: DrawMode) => {
      if (isDrawing) return;
      if (user && activeClassroom) {
        await updateClassroomDrawPreferences(user.uid, activeClassroom, { defaultMode: nextMode });
      } else {
        setGuestMode(nextMode);
      }
    },
    [activeClassroom, isDrawing, user]
  );

  const handleToggleNoRepeat = useCallback(async () => {
    if (isDrawing) return;
    if (user && activeClassroom) {
      await updateClassroomDrawPreferences(user.uid, activeClassroom, {
        noRepeat: !activeClassroom.noRepeat,
      });
    } else {
      setGuestNoRepeat((v) => !v);
    }
  }, [activeClassroom, isDrawing, user]);

  const handleToggleSeat = useCallback(
    async (seat: number) => {
      if (isDrawing) return;
      if (user && activeClassroom) {
        if (activeClassroom.excludedSeats.includes(seat)) return;
        const exists = activeClassroom.absentSeats.includes(seat);
        const nextAbsent = exists
          ? activeClassroom.absentSeats.filter((s) => s !== seat)
          : [...activeClassroom.absentSeats, seat].sort((a, b) => a - b);
        await updateClassroomDrawPreferences(user.uid, activeClassroom, { absentSeats: nextAbsent });
      } else {
        setGuestExcludedNumbers((prev) => {
          const exists = prev.includes(seat);
          const next = exists ? prev.filter((n) => n !== seat) : [...prev, seat].sort((a, b) => a - b);
          setGuestExcludedInputText(formatExcludedNumbers(next));
          return next;
        });
      }
    },
    [activeClassroom, isDrawing, user]
  );

  const handleClearExclusionsOrAbsent = useCallback(async () => {
    if (isDrawing) return;
    if (user && activeClassroom) {
      await updateClassroomDrawPreferences(user.uid, activeClassroom, { absentSeats: [] });
    } else {
      setGuestExcludedNumbers([]);
      setGuestExcludedInputText('');
    }
  }, [activeClassroom, isDrawing, user]);

  const handleResetHistory = useCallback(async () => {
    if (isDrawing) return;
    setHighlightedWinner(null);
    if (user && activeClassroom) {
      await resetClassroomRound(user.uid, activeClassroom.id);
    } else {
      setGuestHistory([]);
    }
  }, [activeClassroom, isDrawing, user]);

  const handleRemoveHistoryItem = useCallback(
    async (id: string) => {
      if (isDrawing) return;
      if (user && activeClassroom) {
        await deleteDrawRecord(user.uid, id);
      } else {
        setGuestHistory((prev) => prev.filter((item) => item.id !== id));
      }
    },
    [activeClassroom, isDrawing, user]
  );

  const handleMarkAbsentAndRedraw = useCallback(
    async (absentSeat: number) => {
      if (isDrawing) return;

      if (user && activeClassroom) {
        const nextAbsent = activeClassroom.absentSeats.includes(absentSeat)
          ? activeClassroom.absentSeats
          : [...activeClassroom.absentSeats, absentSeat].sort((a, b) => a - b);
        const nextDrawn = activeClassroom.drawnSeats.filter((s) => s !== absentSeat);

        await updateClassroomDrawPreferences(user.uid, activeClassroom, {
          absentSeats: nextAbsent,
          drawnSeats: nextDrawn,
        });

        const nextAbsentSet = new Set(nextAbsent);
        const nextDrawnSet = new Set(nextDrawn);
        const nextPool = allSeats.filter((s) => {
          if (excludedSet.has(s)) return false;
          if (nextAbsentSet.has(s)) return false;
          if (activeClassroom.noRepeat && nextDrawnSet.has(s)) return false;
          return true;
        });

        if (nextPool.length > 0) {
          startDrawWithPool(nextPool);
        } else {
          setHighlightedWinner(null);
        }
        return;
      }

      // Guest mode
      const nextExcluded = guestExcludedNumbers.includes(absentSeat)
        ? guestExcludedNumbers
        : [...guestExcludedNumbers, absentSeat].sort((a, b) => a - b);

      setGuestExcludedNumbers(nextExcluded);
      setGuestExcludedInputText(formatExcludedNumbers(nextExcluded));

      const nextHistory = [...guestHistory];
      const latestIdx = nextHistory.findIndex((h) => h.seatNumber === absentSeat);
      if (latestIdx !== -1) {
        nextHistory.splice(latestIdx, 1);
      }
      setGuestHistory(nextHistory);

      const nextExcludedSet = new Set(nextExcluded);
      const nextDrawnSet = new Set(nextHistory.map((h) => h.seatNumber));
      const nextPool = allSeats.filter((s) => {
        if (nextExcludedSet.has(s)) return false;
        if (guestNoRepeat && nextDrawnSet.has(s)) return false;
        return true;
      });

      if (nextPool.length > 0) {
        startDrawWithPool(nextPool);
      } else {
        setHighlightedWinner(null);
      }
    },
    [
      activeClassroom,
      allSeats,
      excludedSet,
      guestExcludedNumbers,
      guestHistory,
      guestNoRepeat,
      isDrawing,
      startDrawWithPool,
      user,
    ]
  );

  // Guest-only range & exclusion text handlers
  const handleGuestChangeRange = useCallback((nextMin: number, nextMax: number) => {
    setGuestMinSeat(nextMin);
    setGuestMaxSeat(nextMax);
    setHighlightedWinner(null);
    setGuestExcludedNumbers((prev) => {
      const filtered = prev.filter((n) => n >= nextMin && n <= nextMax);
      setGuestExcludedInputText(formatExcludedNumbers(filtered));
      return filtered;
    });
  }, []);

  const handleGuestChangeExcludedText = useCallback(
    (text: string) => {
      setGuestExcludedInputText(text);
      const parsed = parseExcludedInput(text, guestMinSeat, guestMaxSeat);
      setGuestExcludedNumbers(parsed);
    },
    [guestMinSeat, guestMaxSeat]
  );

  // Classroom CRUD handlers
  const handleCreateClassroom = useCallback(
    async (input: ClassroomFormInput) => {
      if (!user) return;
      await createClassroom(user.uid, input);
    },
    [user]
  );

  const handleUpdateClassroom = useCallback(
    async (classroom: Classroom, input: ClassroomFormInput) => {
      if (!user) return;
      await updateClassroomInfo(user.uid, classroom, input);
    },
    [user]
  );

  const handleDeleteClassroom = useCallback(
    async (classroomId: string) => {
      if (!user) return;
      await deleteClassroom(user.uid, classroomId);
      if (activeClassroomId === classroomId) {
        setActiveClassroomId(null);
      }
    },
    [activeClassroomId, user]
  );

  const handleDeleteCloudRecord = useCallback(
    async (recordId: string) => {
      if (!user) return;
      await deleteDrawRecord(user.uid, recordId);
    },
    [user]
  );

  const excludedOrAbsentCount = useMemo(
    () => allSeats.filter((s) => excludedSet.has(s) || absentSet.has(s)).length,
    [allSeats, excludedSet, absentSet]
  );

  const drawnActiveCount = useMemo(
    () => allSeats.filter((s) => !excludedSet.has(s) && !absentSet.has(s) && drawnSeatSet.has(s)).length,
    [allSeats, excludedSet, absentSet, drawnSeatSet]
  );

  const teacherName = user?.displayName?.trim() || user?.email?.split('@')[0] || '老師';

  return (
    <div className="min-h-screen bg-sky-100 text-slate-900 flex flex-col">
      {/* Top Bar Contract: 1-row, 3 zones */}
      <header className="sticky top-0 z-30 border-b border-sky-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigateTo(user ? 'dashboard' : 'draw', null)}
            className="font-[var(--font-display)] text-xl font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 text-left"
          >
            課堂座號抽籤器
          </button>

          {/* Zone 2: Concise single-line navigation links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={() => navigateTo('dashboard')}
                  className={`hover:text-slate-900 underline-offset-4 transition-colors whitespace-nowrap shrink-0 ${
                    view === 'dashboard' ? 'text-blue-700 font-semibold underline' : 'hover:underline'
                  }`}
                >
                  我的班級
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('manage')}
                  className={`hover:text-slate-900 underline-offset-4 transition-colors whitespace-nowrap shrink-0 ${
                    view === 'manage' ? 'text-blue-700 font-semibold underline' : 'hover:underline'
                  }`}
                >
                  班級管理
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('history')}
                  className={`hover:text-slate-900 underline-offset-4 transition-colors whitespace-nowrap shrink-0 ${
                    view === 'history' ? 'text-blue-700 font-semibold underline' : 'hover:underline'
                  }`}
                >
                  使用紀錄
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('draw', null)}
                  className={`hover:text-slate-900 underline-offset-4 transition-colors whitespace-nowrap shrink-0 ${
                    view === 'draw' && !activeClassroom ? 'text-blue-700 font-semibold underline' : 'hover:underline'
                  }`}
                >
                  快速抽號
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => navigateTo('draw', null)}
                className="text-blue-700 font-semibold underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                快速抽號
              </button>
            )}
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              使用說明
            </button>
          </nav>

          {/* Zone 3: Single Primary Account Action */}
          <div className="flex items-center gap-3 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                disabled={isDrawing}
                title={`目前登入：${user.email || teacherName}，點擊登出`}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={teacherName}
                    referrerPolicy="no-referrer"
                    className="h-5 w-5 rounded-full object-cover"
                  />
                ) : null}
                <span className="max-w-[100px] truncate">{teacherName}</span>
                <LogOut className="h-4 w-4 text-slate-500" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                disabled={authLoading}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <LogIn className="h-4 w-4" />
                <span>{authLoading ? '登入中...' : 'Google 登入'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile Quick Navigation Strip */}
        {user && (
          <div className="flex items-center gap-1 overflow-x-auto border-t border-sky-100 bg-white px-4 py-2 md:hidden">
            <button
              type="button"
              onClick={() => navigateTo('dashboard')}
              className={`h-8 rounded-md px-3 text-xs font-semibold whitespace-nowrap shrink-0 ${
                view === 'dashboard' ? 'bg-sky-100 text-blue-700' : 'text-slate-600'
              }`}
            >
              我的班級
            </button>
            <button
              type="button"
              onClick={() => navigateTo('manage')}
              className={`h-8 rounded-md px-3 text-xs font-semibold whitespace-nowrap shrink-0 ${
                view === 'manage' ? 'bg-sky-100 text-blue-700' : 'text-slate-600'
              }`}
            >
              班級管理
            </button>
            <button
              type="button"
              onClick={() => navigateTo('history')}
              className={`h-8 rounded-md px-3 text-xs font-semibold whitespace-nowrap shrink-0 ${
                view === 'history' ? 'bg-sky-100 text-blue-700' : 'text-slate-600'
              }`}
            >
              使用紀錄
            </button>
            <button
              type="button"
              onClick={() => navigateTo('draw', null)}
              className={`h-8 rounded-md px-3 text-xs font-semibold whitespace-nowrap shrink-0 ${
                view === 'draw' && !activeClassroom ? 'bg-sky-100 text-blue-700' : 'text-slate-600'
              }`}
            >
              快速抽號
            </button>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
        {(authError || cloudError) && (
          <div className="mb-5 flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 sm:flex-row sm:items-center sm:justify-between">
            <span className="leading-relaxed">{authError || cloudError}</span>
            <div className="flex items-center gap-2 shrink-0">
              {authError && typeof window !== 'undefined' && (
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>在新分頁開啟並登入</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  setAuthError('');
                  setCloudError('');
                }}
                className="rounded-md p-1.5 hover:bg-rose-100"
                aria-label="關閉錯誤訊息"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* View 1: Logged-In Class Dashboard */}
        {user && view === 'dashboard' && (
          <ClassDashboard
            teacherName={teacherName}
            classrooms={classrooms}
            loading={classroomsLoading}
            onSelectClassroom={(id) => navigateTo('draw', id)}
            onOpenCreateClass={() => {
              setManageEditClassroomId(null);
              navigateTo('manage');
            }}
            onOpenManageClasses={() => navigateTo('manage')}
            onOpenQuickDraw={() => navigateTo('draw', null)}
          />
        )}

        {/* View 2: Classroom Management (Add / Edit / Delete) */}
        {user && view === 'manage' && (
          <ClassManagePage
            classrooms={classrooms}
            initialEditClassroomId={manageEditClassroomId}
            onCreateClassroom={handleCreateClassroom}
            onUpdateClassroom={handleUpdateClassroom}
            onDeleteClassroom={handleDeleteClassroom}
            onEnterClassroom={(id) => navigateTo('draw', id)}
            onBackToDashboard={() => navigateTo('dashboard')}
          />
        )}

        {/* View 3: Personal Usage History */}
        {user && view === 'history' && (
          <UsageHistoryPage
            classrooms={classrooms}
            records={cloudRecords}
            onDeleteRecord={handleDeleteCloudRecord}
            onSelectClassroom={(id) => navigateTo('draw', id)}
            onBackToDashboard={() => navigateTo('dashboard')}
          />
        )}

        {/* View 4: Draw Stage (Active Saved Classroom OR Guest Quick Draw) */}
        {(!user || view === 'draw') && (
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

              {/* Classroom Header Strip when drawing inside a saved class */}
              {user && (
                <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-sky-100 pb-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={isDrawing}
                      onClick={() => navigateTo('dashboard')}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>我的班級</span>
                    </button>
                    <div className="text-base font-bold text-slate-900">
                      {activeClassroom ? activeClassroom.name : '單機快速抽號'}
                    </div>
                  </div>
                  <span className="text-xs text-slate-500">
                    {activeClassroom ? '抽籤結果自動儲存至雲端' : '未綁定班級，僅存於本機'}
                  </span>
                </div>
              )}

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
                    aria-selected={currentMode === 'wheel'}
                    disabled={isDrawing}
                    onClick={() => handleModeChange('wheel')}
                    className={`h-9 rounded-lg px-4 text-sm font-semibold transition-all whitespace-nowrap shrink-0 ${
                      currentMode === 'wheel'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    } disabled:opacity-60`}
                  >
                    幸運轉盤
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={currentMode === 'dart'}
                    disabled={isDrawing}
                    onClick={() => handleModeChange('dart')}
                    className={`h-9 rounded-lg px-4 text-sm font-semibold transition-all whitespace-nowrap shrink-0 ${
                      currentMode === 'dart'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    } disabled:opacity-60`}
                  >
                    射飛鏢靶心
                  </button>
                </div>

                {/* Unboxed Metadata + Sound + Projector Mode */}
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2 text-sm text-slate-600 tabular-nums">
                    <span>
                      可抽 <strong className="font-bold text-slate-900">{availablePool.length}</strong> 人
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>排除 {excludedOrAbsentCount} 人</span>
                    {currentNoRepeat && (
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

                  <button
                    type="button"
                    onClick={() => setProjectorMode((p) => !p)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    {projectorMode ? (
                      <>
                        <Minimize2 className="h-4 w-4 text-slate-600" />
                        <span>退出投影</span>
                      </>
                    ) : (
                      <>
                        <Maximize2 className="h-4 w-4 text-slate-600" />
                        <span>投影專注</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Empty Pool Prompt */}
              {availablePool.length === 0 && !isDrawing && (
                <div className="relative z-10 flex flex-col items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:flex-row">
                  <div className="text-sm text-amber-900">
                    {currentNoRepeat && drawnActiveCount > 0 ? (
                      <span>本輪所有可抽座號皆已抽完！您可以重置已抽名單開始下一輪。</span>
                    ) : (
                      <span>目前座號範圍內的號碼已全數排除，請調整設定後再抽籤。</span>
                    )}
                  </div>
                  {currentNoRepeat && drawnActiveCount > 0 && (
                    <button
                      type="button"
                      onClick={handleResetHistory}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 text-xs font-semibold text-white hover:bg-amber-700 whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>重置本輪名單</span>
                    </button>
                  )}
                </div>
              )}

              {/* Main Animated Stage */}
              <div className="relative z-10 flex flex-col items-center justify-center rounded-2xl bg-sky-50/75 px-2 py-4 sm:px-4 sm:py-5">
                {currentMode === 'wheel' ? (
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
                  mode={currentMode}
                  isDrawing={isDrawing}
                  canDrawAgain={availablePool.length > 0}
                  onDrawAgain={handleStartDraw}
                  onMarkAbsentAndRedraw={handleMarkAbsentAndRedraw}
                />
              </div>
            </section>

            {/* Right / Control & Roster Deck */}
            {!projectorMode && (
              <div className="lg:col-span-5 xl:col-span-4">
                <SetupPanel
                  savedClassroom={activeClassroom}
                  minSeat={currentMinSeat}
                  maxSeat={currentMaxSeat}
                  allSeats={allSeats}
                  excludedSet={excludedSet}
                  absentSet={absentSet}
                  excludedInputText={guestExcludedInputText}
                  drawnSeatSet={drawnSeatSet}
                  noRepeat={currentNoRepeat}
                  history={currentStageHistory}
                  isDrawing={isDrawing}
                  isLoggedIn={Boolean(user)}
                  onChangeRange={handleGuestChangeRange}
                  onChangeExcludedText={handleGuestChangeExcludedText}
                  onToggleSeat={handleToggleSeat}
                  onClearExclusionsOrAbsent={handleClearExclusionsOrAbsent}
                  onToggleNoRepeat={handleToggleNoRepeat}
                  onResetHistory={handleResetHistory}
                  onRemoveHistoryItem={handleRemoveHistoryItem}
                  onEditSavedClassroom={
                    activeClassroom
                      ? () => {
                          setManageEditClassroomId(activeClassroom.id);
                          navigateTo('manage');
                        }
                      : undefined
                  }
                  onSignInPrompt={!user ? handleSignIn : undefined}
                />
              </div>
            )}
          </div>
        )}
      </main>

      {/* Quiet Minimal Footer */}
      <footer className="border-t border-sky-200 bg-white py-4">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 text-xs text-slate-500 sm:px-6 lg:px-8">
          <span>
            {user
              ? `課堂座號抽籤器 · 已登入 ${user.email || teacherName}，班級資料與紀錄同步儲存於雲端`
              : '課堂座號抽籤器 · 單機快速模式（登入 Google 帳號即可建立班級與雲端保存紀錄）'}
          </span>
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
                <strong className="font-semibold text-slate-900">1. 免登入快速抽號／Google 登入存檔：</strong>
                未登入即可直接使用單機抽號；登入 Google 帳號後，可建立專屬班級並在雲端保存所有抽籤紀錄。
              </li>
              <li>
                <strong className="font-semibold text-slate-900">2. 我的班級與班級管理：</strong>
                登入後在「我的班級」點選任一班級卡片即可進入抽號；至「班級管理」可新增、編輯或刪除班級資料。
              </li>
              <li>
                <strong className="font-semibold text-slate-900">3. 固定空號 vs 今日請假：</strong>
                編輯班級時可設定固定空號，上課當下則可直接在右側盤點格點擊座號切換「今日請假」。
              </li>
              <li>
                <strong className="font-semibold text-slate-900">4. 熱鬧抽籤與缺席重抽：</strong>
                支援「幸運轉盤」與「射飛鏢靶心」兩種模式，抽中請假同學可一鍵「標記缺席並重抽」。
              </li>
              <li>
                <strong className="font-semibold text-slate-900">5. 投影專注模式：</strong>
                抽籤舞台上方點選「投影專注」可放大轉盤或飛鏢靶心畫面，適合教室投影使用。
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

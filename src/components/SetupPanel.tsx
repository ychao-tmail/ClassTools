import { Check, Pencil, RotateCcw, X } from 'lucide-react';
import { Classroom } from '../types/classroom';
import { DrawRecord, MAX_SEAT_COUNT, formatTime } from '../utils/seatPool';

interface SetupPanelProps {
  savedClassroom: Classroom | null;
  minSeat: number;
  maxSeat: number;
  allSeats: number[];
  excludedSet: Set<number>;
  absentSet: Set<number>;
  excludedInputText: string;
  drawnSeatSet: Set<number>;
  noRepeat: boolean;
  history: DrawRecord[];
  isDrawing: boolean;
  isLoggedIn: boolean;
  onChangeRange: (min: number, max: number) => void;
  onChangeExcludedText: (text: string) => void;
  onToggleSeat: (seat: number) => void;
  onClearExclusionsOrAbsent: () => void;
  onToggleNoRepeat: () => void;
  onResetHistory: () => void;
  onRemoveHistoryItem: (id: string) => void;
  onEditSavedClassroom?: () => void;
  onSignInPrompt?: () => void;
}

const RANGE_PRESETS = [
  { label: '1–25 號', min: 1, max: 25 },
  { label: '1–30 號', min: 1, max: 30 },
  { label: '1–35 號', min: 1, max: 35 },
  { label: '1–40 號', min: 1, max: 40 },
];

export function SetupPanel({
  savedClassroom,
  minSeat,
  maxSeat,
  allSeats,
  excludedSet,
  absentSet,
  excludedInputText,
  drawnSeatSet,
  noRepeat,
  history,
  isDrawing,
  isLoggedIn,
  onChangeRange,
  onChangeExcludedText,
  onToggleSeat,
  onClearExclusionsOrAbsent,
  onToggleNoRepeat,
  onResetHistory,
  onRemoveHistoryItem,
  onEditSavedClassroom,
  onSignInPrompt,
}: SetupPanelProps) {
  const handleMinChange = (value: string) => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return;
    const clampedMin = Math.max(1, Math.min(999, Math.floor(parsed)));
    const nextMax = Math.max(clampedMin, Math.min(maxSeat, clampedMin + MAX_SEAT_COUNT - 1));
    onChangeRange(clampedMin, nextMax);
  };

  const handleMaxChange = (value: string) => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return;
    const clampedMax = Math.max(minSeat, Math.min(minSeat + MAX_SEAT_COUNT - 1, Math.floor(parsed)));
    onChangeRange(minSeat, clampedMax);
  };

  return (
    <aside className="flex flex-col gap-6 rounded-2xl border border-sky-200 bg-white p-6">
      {/* Guest sign-in nudge when not logged in */}
      {!isLoggedIn && onSignInPrompt && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3">
          <div className="text-xs text-slate-700 leading-relaxed">
            目前為單機快速抽號，登入後可開立多個班級並保存紀錄。
          </div>
          <button
            type="button"
            onClick={onSignInPrompt}
            className="h-9 shrink-0 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
          >
            Google 登入
          </button>
        </div>
      )}

      {/* Section 1: Classroom Info or Guest Range */}
      {savedClassroom ? (
        <section id="section-settings" className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">{savedClassroom.name}</h2>
              <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                座號範圍 {savedClassroom.minSeat}–{savedClassroom.maxSeat} 號 · 固定空號{' '}
                {savedClassroom.excludedSeats.length} 人
              </p>
            </div>
            {onEditSavedClassroom && (
              <button
                type="button"
                disabled={isDrawing}
                onClick={onEditSavedClassroom}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>編輯班級</span>
              </button>
            )}
          </div>
        </section>
      ) : (
        <section id="section-settings" className="flex flex-col gap-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">班級座號設定</h2>
            <span className="text-xs text-slate-500 tabular-nums">上限 {MAX_SEAT_COUNT} 號</span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-slate-600">起始座號</span>
              <input
                type="number"
                min={1}
                max={999}
                disabled={isDrawing}
                value={minSeat}
                onChange={(e) => handleMinChange(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-base font-semibold text-slate-900 tabular-nums transition-colors focus:border-blue-600 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-slate-600">結束座號</span>
              <input
                type="number"
                min={minSeat}
                max={minSeat + MAX_SEAT_COUNT - 1}
                disabled={isDrawing}
                value={maxSeat}
                onChange={(e) => handleMaxChange(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-base font-semibold text-slate-900 tabular-nums transition-colors focus:border-blue-600 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {RANGE_PRESETS.map((preset) => {
              const active = minSeat === preset.min && maxSeat === preset.max;
              return (
                <button
                  key={preset.label}
                  type="button"
                  disabled={isDrawing}
                  onClick={() => onChangeRange(preset.min, preset.max)}
                  className={`h-9 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  } disabled:opacity-50`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </section>
      )}

      <hr className="border-slate-200" />

      {/* Section 2: Excluded / Absent Seats */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-bold text-slate-900">
            {savedClassroom ? '今日請假／座號盤點' : '排除座號（缺席或空號）'}
          </span>
          {((savedClassroom && absentSet.size > 0) || (!savedClassroom && excludedSet.size > 0)) && (
            <button
              type="button"
              disabled={isDrawing}
              onClick={onClearExclusionsOrAbsent}
              className="text-xs font-medium text-blue-600 hover:text-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {savedClassroom ? '清除今日請假' : '清除全部排除'}
            </button>
          )}
        </div>

        {!savedClassroom && (
          <>
            <input
              id="excluded-input"
              type="text"
              disabled={isDrawing}
              value={excludedInputText}
              onChange={(e) => onChangeExcludedText(e.target.value)}
              placeholder="例如：4, 12, 18-20"
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none disabled:bg-slate-100"
            />
            <p className="text-xs text-slate-500">
              可用逗號、空白或連字號（如 5-8），也可直接點選下方座號切換排除狀態。
            </p>
          </>
        )}

        {savedClassroom && (
          <p className="text-xs text-slate-500">
            點擊座號可切換「今日請假」，固定空號請至編輯班級調整。
          </p>
        )}

        {/* Interactive Seat Roster Grid */}
        <div id="section-roster" className="flex flex-col gap-2.5 pt-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
            <span>白底：可抽</span>
            {savedClassroom ? (
              <>
                <span aria-hidden="true">·</span>
                <span>橘底：請假</span>
                <span aria-hidden="true">·</span>
                <span>灰刪除線：固定空號</span>
              </>
            ) : (
              <>
                <span aria-hidden="true">·</span>
                <span>刪除線：已排除</span>
              </>
            )}
            {noRepeat && (
              <>
                <span aria-hidden="true">·</span>
                <span>勾選：已抽過</span>
              </>
            )}
          </div>

          <div className="grid max-h-56 grid-cols-6 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-7 lg:grid-cols-6">
            {allSeats.map((seat) => {
              const isFixedExcluded = excludedSet.has(seat);
              const isAbsent = absentSet.has(seat);
              const isDrawn = noRepeat && drawnSeatSet.has(seat);

              const disabledSeat = isDrawing || (savedClassroom !== null && isFixedExcluded);

              return (
                <button
                  key={seat}
                  type="button"
                  disabled={disabledSeat}
                  onClick={() => onToggleSeat(seat)}
                  title={
                    savedClassroom && isFixedExcluded
                      ? `${seat} 號為固定排除空號`
                      : isAbsent
                      ? `${seat} 號目前標記今日請假，點擊恢復`
                      : isFixedExcluded
                      ? `${seat} 號目前為排除狀態，點擊恢復`
                      : savedClassroom
                      ? `點擊標記 ${seat} 號今日請假`
                      : `點擊排除 ${seat} 號`
                  }
                  className={`relative flex h-10 items-center justify-center rounded-lg border text-sm font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-600 disabled:opacity-60 ${
                    isFixedExcluded
                      ? 'border-slate-200 bg-slate-100 text-slate-400 line-through'
                      : isAbsent
                      ? 'border-amber-300 bg-amber-50 text-amber-800 line-through'
                      : isDrawn
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 bg-white text-slate-800 hover:border-blue-400 hover:bg-blue-50/50'
                  }`}
                >
                  <span>{seat}</span>
                  {isDrawn && !isFixedExcluded && !isAbsent && (
                    <Check
                      className="absolute right-0.5 top-0.5 h-3 w-3 text-emerald-600"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <hr className="border-slate-200" />

      {/* Section 3: Draw Rules */}
      <section className="flex items-center justify-between gap-4">
        <div>
          <div className="text-sm font-bold text-slate-900">不重複抽籤</div>
          <div className="text-xs text-slate-500">已抽中的同學本輪不再重複抽出</div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={noRepeat}
          disabled={isDrawing}
          onClick={onToggleNoRepeat}
          className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-50 ${
            noRepeat ? 'bg-blue-600' : 'bg-slate-300'
          }`}
        >
          <span
            className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
              noRepeat ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </section>

      <hr className="border-slate-200" />

      {/* Section 4: Drawn History */}
      <section id="section-history" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <h2 className="text-sm font-bold text-slate-900">
              {savedClassroom ? '本班抽籤紀錄' : '抽籤紀錄'}
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">共 {history.length} 筆</span>
          </div>
          {(history.length > 0 || (savedClassroom && drawnSeatSet.size > 0)) && (
            <button
              type="button"
              disabled={isDrawing}
              onClick={onResetHistory}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{savedClassroom ? '重置本輪名單' : '重置已抽名單'}</span>
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center text-xs text-slate-500">
            尚未抽取任何座號，點擊左側按鈕即可開始課堂抽籤。
          </div>
        ) : (
          <ul className="flex max-h-52 flex-col divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/50">
            {history.map((item, idx) => {
              const orderNumber = history.length - idx;
              return (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-8 text-xs font-medium text-slate-400 tabular-nums">
                      #{orderNumber}
                    </span>
                    <span className="font-[var(--font-display)] text-base font-bold text-slate-900 tabular-nums">
                      {item.seatNumber} 號
                    </span>
                    <span className="text-xs text-slate-500">
                      {item.mode === 'wheel' ? '轉盤' : '飛鏢'}
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatTime(item.timestamp)}</span>
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={isDrawing}
                    onClick={() => onRemoveHistoryItem(item.id)}
                    aria-label={`移除 ${item.seatNumber} 號紀錄`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-40"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </aside>
  );
}

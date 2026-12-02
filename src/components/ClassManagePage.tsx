import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Pencil, Plus, Trash2, Check, X } from 'lucide-react';
import { Classroom, ClassroomFormInput, DrawMode } from '../types/classroom';
import {
  MAX_SEAT_COUNT,
  buildAllSeats,
  formatExcludedNumbers,
  parseExcludedInput,
} from '../utils/seatPool';

interface ClassManagePageProps {
  classrooms: Classroom[];
  initialEditClassroomId?: string | null;
  onCreateClassroom: (input: ClassroomFormInput) => Promise<void>;
  onUpdateClassroom: (classroom: Classroom, input: ClassroomFormInput) => Promise<void>;
  onDeleteClassroom: (classroomId: string) => Promise<void>;
  onEnterClassroom: (classroomId: string) => void;
  onBackToDashboard: () => void;
}

const RANGE_PRESETS = [
  { label: '1–25 號', min: 1, max: 25 },
  { label: '1–30 號', min: 1, max: 30 },
  { label: '1–35 號', min: 1, max: 35 },
  { label: '1–40 號', min: 1, max: 40 },
];

export function ClassManagePage({
  classrooms,
  initialEditClassroomId,
  onCreateClassroom,
  onUpdateClassroom,
  onDeleteClassroom,
  onEnterClassroom,
  onBackToDashboard,
}: ClassManagePageProps) {
  const [editingId, setEditingId] = useState<string | null>(initialEditClassroomId ?? null);
  const [name, setName] = useState<string>('');
  const [minSeat, setMinSeat] = useState<number>(1);
  const [maxSeat, setMaxSeat] = useState<number>(30);
  const [excludedSeats, setExcludedSeats] = useState<number[]>([]);
  const [excludedText, setExcludedText] = useState<string>('');
  const [defaultMode, setDefaultMode] = useState<DrawMode>('wheel');
  const [noRepeat, setNoRepeat] = useState<boolean>(true);

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [formError, setFormError] = useState<string>('');
  const [statusNotice, setStatusNotice] = useState<string>('');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const editingClassroom = useMemo(
    () => classrooms.find((c) => c.id === editingId) ?? null,
    [classrooms, editingId]
  );

  // Sync form whenever editing target changes
  useEffect(() => {
    if (editingClassroom) {
      setName(editingClassroom.name);
      setMinSeat(editingClassroom.minSeat);
      setMaxSeat(editingClassroom.maxSeat);
      setExcludedSeats(editingClassroom.excludedSeats);
      setExcludedText(formatExcludedNumbers(editingClassroom.excludedSeats));
      setDefaultMode(editingClassroom.defaultMode);
      setNoRepeat(editingClassroom.noRepeat);
      setFormError('');
    }
  }, [editingClassroom]);

  useEffect(() => {
    if (initialEditClassroomId) {
      setEditingId(initialEditClassroomId);
    }
  }, [initialEditClassroomId]);

  const resetFormToCreate = () => {
    setEditingId(null);
    setName('');
    setMinSeat(1);
    setMaxSeat(30);
    setExcludedSeats([]);
    setExcludedText('');
    setDefaultMode('wheel');
    setNoRepeat(true);
    setFormError('');
  };

  const allSeats = useMemo(() => buildAllSeats(minSeat, maxSeat), [minSeat, maxSeat]);
  const excludedSet = useMemo(() => new Set(excludedSeats), [excludedSeats]);

  const handleRangeUpdate = (nextMin: number, nextMax: number) => {
    setMinSeat(nextMin);
    setMaxSeat(nextMax);
    const filtered = excludedSeats.filter((n) => n >= nextMin && n <= nextMax);
    setExcludedSeats(filtered);
    setExcludedText(formatExcludedNumbers(filtered));
  };

  const handleExcludedTextChange = (text: string) => {
    setExcludedText(text);
    setExcludedSeats(parseExcludedInput(text, minSeat, maxSeat));
  };

  const handleToggleSeat = (seat: number) => {
    const exists = excludedSeats.includes(seat);
    const next = exists
      ? excludedSeats.filter((s) => s !== seat)
      : [...excludedSeats, seat].sort((a, b) => a - b);
    setExcludedSeats(next);
    setExcludedText(formatExcludedNumbers(next));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setStatusNotice('');

    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError('請輸入班級名稱，例如「703 班」或「自然科 801」。');
      return;
    }

    setSubmitting(true);
    try {
      const payload: ClassroomFormInput = {
        name: trimmedName,
        minSeat,
        maxSeat,
        excludedSeats,
        defaultMode,
        noRepeat,
      };

      if (editingClassroom) {
        await onUpdateClassroom(editingClassroom, payload);
        setStatusNotice(`已更新「${trimmedName}」的班級設定。`);
      } else {
        await onCreateClassroom(payload);
        setStatusNotice(`已新增班級「${trimmedName}」。`);
        resetFormToCreate();
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : '儲存失敗，請稍後再試。');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async (cls: Classroom) => {
    setSubmitting(true);
    try {
      await onDeleteClassroom(cls.id);
      if (editingId === cls.id) {
        resetFormToCreate();
      }
      setPendingDeleteId(null);
      setStatusNotice(`已刪除班級「${cls.name}」。`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : '刪除失敗，請稍後再試。');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-sky-200 bg-white p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToDashboard}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>返回班級總覽</span>
          </button>
          <div>
            <h1 className="font-[var(--font-display)] text-xl font-bold text-slate-900">
              新增與管理班級
            </h1>
          </div>
        </div>

        {editingClassroom && (
          <button
            type="button"
            onClick={resetFormToCreate}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            <span>切換為新增班級</span>
          </button>
        )}
      </div>

      {statusNotice && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <div className="flex items-center gap-2">
            <Check className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>{statusNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusNotice('')}
            className="rounded-md p-1 text-emerald-700 hover:bg-emerald-100"
            aria-label="關閉提示"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Form: Create or Edit Classroom */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 flex flex-col gap-5 rounded-2xl border border-sky-200 bg-white p-6"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-lg font-bold text-slate-900">
              {editingClassroom ? `編輯班級：${editingClassroom.name}` : '新增抽號班級'}
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">
              {allSeats.length - excludedSeats.length} 位可抽同學
            </span>
          </div>

          {formError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {formError}
            </div>
          )}

          {/* Classroom Name */}
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold text-slate-800">班級名稱</span>
            <input
              type="text"
              maxLength={60}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：703 班、八年二班數學"
              className="h-11 rounded-lg border border-slate-300 bg-white px-3.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </label>

          {/* Seat Range */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-semibold text-slate-800">班級座號範圍</span>
              <span className="text-xs text-slate-500 tabular-nums">上限 {MAX_SEAT_COUNT} 號</span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-slate-600">起始座號</span>
                <input
                  type="number"
                  min={1}
                  max={999}
                  value={minSeat}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (!Number.isFinite(val)) return;
                    const nextMin = Math.max(1, Math.min(999, Math.floor(val)));
                    const nextMax = Math.max(nextMin, Math.min(maxSeat, nextMin + MAX_SEAT_COUNT - 1));
                    handleRangeUpdate(nextMin, nextMax);
                  }}
                  className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-base font-semibold tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-slate-600">結束座號</span>
                <input
                  type="number"
                  min={minSeat}
                  max={minSeat + MAX_SEAT_COUNT - 1}
                  value={maxSeat}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (!Number.isFinite(val)) return;
                    const nextMax = Math.max(
                      minSeat,
                      Math.min(minSeat + MAX_SEAT_COUNT - 1, Math.floor(val))
                    );
                    handleRangeUpdate(minSeat, nextMax);
                  }}
                  className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-base font-semibold tabular-nums focus:border-blue-600 focus:outline-none"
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
                    onClick={() => handleRangeUpdate(preset.min, preset.max)}
                    className={`h-9 rounded-lg px-3 text-xs font-medium tabular-nums transition-colors ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Fixed Excluded Seats */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <label htmlFor="manage-excluded" className="text-sm font-semibold text-slate-800">
                固定排除座號（空號或轉出）
              </label>
              {excludedSeats.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setExcludedSeats([]);
                    setExcludedText('');
                  }}
                  className="text-xs font-medium text-blue-600 hover:text-blue-800"
                >
                  清除全部
                </button>
              )}
            </div>

            <input
              id="manage-excluded"
              type="text"
              value={excludedText}
              onChange={(e) => handleExcludedTextChange(e.target.value)}
              placeholder="例如：4, 15, 28-30（或直接點選下方座號）"
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />

            <div className="grid max-h-48 grid-cols-6 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-8">
              {allSeats.map((seat) => {
                const isExcluded = excludedSet.has(seat);
                return (
                  <button
                    key={seat}
                    type="button"
                    onClick={() => handleToggleSeat(seat)}
                    className={`h-10 rounded-lg border text-sm font-semibold tabular-nums transition-colors ${
                      isExcluded
                        ? 'border-slate-200 bg-slate-100 text-slate-400 line-through'
                        : 'border-slate-200 bg-white text-slate-800 hover:border-blue-400 hover:bg-blue-50/50'
                    }`}
                  >
                    {seat}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Preferences */}
          <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <span className="text-sm font-semibold text-slate-800">預設抽籤模式</span>
              <div className="inline-flex rounded-xl bg-slate-100 p-1 w-fit">
                <button
                  type="button"
                  onClick={() => setDefaultMode('wheel')}
                  className={`h-9 rounded-lg px-4 text-xs font-semibold transition-colors ${
                    defaultMode === 'wheel'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  幸運轉盤
                </button>
                <button
                  type="button"
                  onClick={() => setDefaultMode('dart')}
                  className={`h-9 rounded-lg px-4 text-xs font-semibold transition-colors ${
                    defaultMode === 'dart'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  射飛鏢靶心
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3">
              <div>
                <div className="text-sm font-semibold text-slate-800">預設不重複抽籤</div>
                <div className="text-xs text-slate-500">抽過的座號不再重複</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={noRepeat}
                onClick={() => setNoRepeat((v) => !v)}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                  noRepeat ? 'bg-blue-600' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                    noRepeat ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            {editingClassroom && (
              <button
                type="button"
                onClick={resetFormToCreate}
                className="h-11 rounded-xl border border-slate-300 bg-white px-5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                取消編輯
              </button>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-blue-600 px-6 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:bg-slate-300"
            >
              <span>
                {submitting
                  ? '儲存中...'
                  : editingClassroom
                  ? '儲存班級修改'
                  : '建立班級'}
              </span>
            </button>
          </div>
        </form>

        {/* Existing Classrooms List */}
        <section className="lg:col-span-5 flex flex-col gap-4 rounded-2xl border border-sky-200 bg-white p-6">
          <div className="flex items-baseline justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900">現有班級列表</h2>
            <span className="text-xs text-slate-500 tabular-nums">共 {classrooms.length} 班</span>
          </div>

          {classrooms.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center text-sm text-slate-500">
              尚未開立任何班級，請從左側表單建立第一個班級。
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {classrooms.map((cls) => {
                const isEditing = editingId === cls.id;
                const isConfirmingDelete = pendingDeleteId === cls.id;

                return (
                  <li
                    key={cls.id}
                    className={`rounded-xl border p-4 transition-colors ${
                      isEditing
                        ? 'border-blue-400 bg-blue-50/40'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onEnterClassroom(cls.id)}
                          className="text-left text-base font-bold text-slate-900 hover:text-blue-700 hover:underline truncate block max-w-full"
                        >
                          {cls.name}
                        </button>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 tabular-nums">
                          <span>
                            {cls.minSeat}–{cls.maxSeat} 號
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>排除 {cls.excludedSeats.length} 人</span>
                          <span aria-hidden="true">·</span>
                          <span>{cls.defaultMode === 'wheel' ? '轉盤' : '飛鏢'}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(cls.id);
                            setPendingDeleteId(null);
                          }}
                          className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>編輯</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(cls.id)}
                          className="inline-flex h-9 items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>刪除</span>
                        </button>
                      </div>
                    </div>

                    {isConfirmingDelete && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900">
                        <span>確定要刪除「{cls.name}」嗎？此動作無法復原。</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => setPendingDeleteId(null)}
                            className="h-8 rounded-md border border-slate-300 bg-white px-2.5 font-medium text-slate-700 hover:bg-slate-50"
                          >
                            取消
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handleConfirmDelete(cls)}
                            className="h-8 rounded-md bg-rose-600 px-3 font-semibold text-white hover:bg-rose-700"
                          >
                            確認刪除
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

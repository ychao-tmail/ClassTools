import { ArrowRight, FolderPlus, Settings2, Users, Play } from 'lucide-react';
import { Classroom } from '../types/classroom';
import { buildAllSeats } from '../utils/seatPool';

interface ClassDashboardProps {
  teacherName: string;
  classrooms: Classroom[];
  loading: boolean;
  onSelectClassroom: (classroomId: string) => void;
  onOpenCreateClass: () => void;
  onOpenManageClasses: () => void;
  onOpenQuickDraw: () => void;
}

function formatDateLabel(ms: number): string {
  const d = new Date(ms);
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${month}/${day} ${hh}:${mm}`;
}

export function ClassDashboard({
  teacherName,
  classrooms,
  loading,
  onSelectClassroom,
  onOpenCreateClass,
  onOpenManageClasses,
  onOpenQuickDraw,
}: ClassDashboardProps) {
  return (
    <div className="flex flex-col gap-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-sky-200 bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-[var(--font-display)] text-2xl font-bold tracking-tight text-slate-900">
            {teacherName} 老師的抽籤班級
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            <span>共 {classrooms.length} 個已建立班級</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>點選任一班級即可直接進入課堂抽籤</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenManageClasses}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Settings2 className="h-4 w-4 text-slate-500" />
            <span>管理班級</span>
          </button>
          <button
            type="button"
            onClick={onOpenCreateClass}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0"
          >
            <FolderPlus className="h-4 w-4" />
            <span>新增班級</span>
          </button>
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-48 animate-pulse rounded-2xl border border-sky-200 bg-white/80 p-6"
            />
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && classrooms.length === 0 && (
        <div className="rounded-2xl border border-sky-200 bg-white p-8 text-center sm:p-12">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-100 text-blue-600">
            <Users className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-xl font-bold text-slate-900">尚未建立任何班級</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 leading-relaxed">
            先為您的任教班級設定座號範圍與固定排除座號，以後上課點一下班級卡片就能立刻抽籤，並自動保存紀錄。
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenCreateClass}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-blue-600 px-6 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
            >
              <FolderPlus className="h-4 w-4" />
              <span>新增第一個班級</span>
            </button>
            <button
              type="button"
              onClick={onOpenQuickDraw}
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <Play className="h-4 w-4" />
              <span>先用快速抽號</span>
            </button>
          </div>
        </div>
      )}

      {/* Classroom Cards Grid */}
      {!loading && classrooms.length > 0 && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {classrooms.map((cls) => {
            const totalRangeCount = buildAllSeats(cls.minSeat, cls.maxSeat).length;
            const excludedSet = new Set(cls.excludedSeats);
            const absentSet = new Set(cls.absentSeats);
            const drawnSet = new Set(cls.drawnSeats);

            const eligibleCount = Math.max(
              0,
              totalRangeCount -
                cls.excludedSeats.filter((s) => s >= cls.minSeat && s <= cls.maxSeat).length -
                cls.absentSeats.filter(
                  (s) => s >= cls.minSeat && s <= cls.maxSeat && !excludedSet.has(s)
                ).length
            );

            const drawnInRound = cls.noRepeat
              ? cls.drawnSeats.filter(
                  (s) =>
                    s >= cls.minSeat &&
                    s <= cls.maxSeat &&
                    !excludedSet.has(s) &&
                    !absentSet.has(s)
                ).length
              : 0;
            const remainingCount = cls.noRepeat
              ? Math.max(0, eligibleCount - drawnSet.size)
              : eligibleCount;
            const progressPct =
              cls.noRepeat && eligibleCount > 0
                ? Math.min(100, Math.round((drawnInRound / eligibleCount) * 100))
                : 0;

            return (
              <button
                key={cls.id}
                type="button"
                onClick={() => onSelectClassroom(cls.id)}
                className="group flex flex-col justify-between rounded-2xl border border-sky-200 bg-white p-6 text-left transition-all duration-150 hover:border-blue-400 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                <div className="w-full">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-[var(--font-display)] text-xl font-bold text-slate-900 group-hover:text-blue-700 transition-colors">
                      {cls.name}
                    </h2>
                    <span className="text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
                      {cls.defaultMode === 'wheel' ? '幸運轉盤' : '射飛鏢'}
                    </span>
                  </div>

                  {/* Unboxed Metadata */}
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600 tabular-nums">
                    <span>
                      座號 {cls.minSeat}–{cls.maxSeat}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>應到 {eligibleCount} 人</span>
                    {cls.excludedSeats.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>固定排除 {cls.excludedSeats.length}</span>
                      </>
                    )}
                  </div>

                  {/* Round progress or repeat status */}
                  <div className="mt-4">
                    {cls.noRepeat ? (
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums">
                          <span>本輪進度（不重複）</span>
                          <span>
                            剩餘 {remainingCount} 人 · 已抽 {drawnInRound}/{eligibleCount}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-sky-100">
                          <div
                            className="h-full rounded-full bg-blue-600 transition-all duration-300"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs text-slate-500 tabular-nums">
                        可重複抽籤模式 · 累計抽籤 {cls.totalDrawsCount} 次
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-5 flex w-full items-center justify-between border-t border-slate-100 pt-3.5 text-xs">
                  <span className="text-slate-500 tabular-nums">
                    {cls.lastDrawnSeat > 0
                      ? `上次抽中 ${cls.lastDrawnSeat} 號 · ${formatDateLabel(cls.updatedAtMs)}`
                      : `建立於 ${formatDateLabel(cls.createdAtMs)}`}
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-blue-600 group-hover:translate-x-0.5 transition-transform whitespace-nowrap shrink-0">
                    <span>進入抽籤</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

import { useMemo, useState } from 'react';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { Classroom, CloudDrawRecord } from '../types/classroom';

interface UsageHistoryPageProps {
  classrooms: Classroom[];
  records: CloudDrawRecord[];
  onDeleteRecord: (recordId: string) => Promise<void>;
  onSelectClassroom: (classroomId: string) => void;
  onBackToDashboard: () => void;
}

function formatFullDateTime(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${y}/${m}/${day} ${hh}:${mm}:${ss}`;
}

export function UsageHistoryPage({
  classrooms,
  records,
  onDeleteRecord,
  onSelectClassroom,
  onBackToDashboard,
}: UsageHistoryPageProps) {
  const [filterClassroomId, setFilterClassroomId] = useState<string>('all');

  const filteredRecords = useMemo(() => {
    if (filterClassroomId === 'all') return records;
    return records.filter((r) => r.classroomId === filterClassroomId);
  }, [filterClassroomId, records]);

  const classroomExistsSet = useMemo(
    () => new Set(classrooms.map((c) => c.id)),
    [classrooms]
  );

  return (
    <div className="flex flex-col gap-6">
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
              個人抽籤使用紀錄
            </h1>
            <p className="text-xs text-slate-500 tabular-nums">
              已同步儲存共 {records.length} 筆抽號紀錄
            </p>
          </div>
        </div>

        {/* Classroom Filter */}
        <div className="flex items-center gap-2">
          <label htmlFor="history-class-filter" className="text-xs font-medium text-slate-600">
            篩選班級：
          </label>
          <select
            id="history-class-filter"
            value={filterClassroomId}
            onChange={(e) => setFilterClassroomId(e.target.value)}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">全部班級（{records.length}）</option>
            {classrooms.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <section className="rounded-2xl border border-sky-200 bg-white overflow-hidden">
        {filteredRecords.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500">
            目前尚無符合條件的抽籤紀錄，進入任一班級抽號後就會自動記錄於此。
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-5 py-3.5">日期與時間</th>
                  <th className="px-5 py-3.5">班級</th>
                  <th className="px-5 py-3.5">中選座號</th>
                  <th className="px-5 py-3.5">抽籤方式</th>
                  <th className="px-5 py-3.5 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRecords.map((rec) => {
                  const canJumpToClass = classroomExistsSet.has(rec.classroomId);
                  return (
                    <tr key={rec.id} className="hover:bg-sky-50/40 transition-colors">
                      <td className="px-5 py-3.5 text-slate-600 tabular-nums whitespace-nowrap">
                        {formatFullDateTime(rec.createdAtMs)}
                      </td>
                      <td className="px-5 py-3.5 font-medium text-slate-900">
                        {canJumpToClass ? (
                          <button
                            type="button"
                            onClick={() => onSelectClassroom(rec.classroomId)}
                            className="text-blue-700 hover:underline font-semibold"
                          >
                            {rec.classroomName}
                          </button>
                        ) : (
                          <span className="text-slate-500">{rec.classroomName}（已刪除）</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="font-[var(--font-display)] text-base font-bold text-slate-900 tabular-nums">
                          {rec.seatNumber} 號
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-slate-600">
                        {rec.mode === 'wheel' ? '幸運轉盤' : '射飛鏢'}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteRecord(rec.id)}
                          aria-label={`刪除 ${rec.classroomName} ${rec.seatNumber} 號紀錄`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

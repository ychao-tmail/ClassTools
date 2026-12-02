import { motion, AnimatePresence } from 'motion/react';
import { RefreshCw, UserX, Trophy } from 'lucide-react';

interface ResultSpotlightProps {
  winner: number | null;
  mode: 'wheel' | 'dart';
  isDrawing: boolean;
  canDrawAgain: boolean;
  onDrawAgain: () => void;
  onMarkAbsentAndRedraw: (seat: number) => void;
}

export function ResultSpotlight({
  winner,
  mode,
  isDrawing,
  canDrawAgain,
  onDrawAgain,
  onMarkAbsentAndRedraw,
}: ResultSpotlightProps) {
  return (
    <AnimatePresence mode="wait">
      {winner !== null && !isDrawing && (
        <motion.div
          key={winner}
          initial={{ opacity: 0, scale: 0.94, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: -6 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className="w-full rounded-2xl border border-amber-200 bg-amber-50/70 p-5 sm:p-6"
          role="status"
          aria-live="polite"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-sm">
                <Trophy className="h-8 w-8" />
              </div>
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-amber-800">
                  <span>{mode === 'wheel' ? '幸運轉盤結果' : '射飛鏢命中'}</span>
                  <span aria-hidden="true">·</span>
                  <span>請以下座號同學回答或上台</span>
                </div>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <span className="font-[var(--font-display)] text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 tabular-nums">
                    {winner}
                  </span>
                  <span className="text-xl font-bold text-slate-700">號</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onMarkAbsentAndRedraw(winner)}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-600"
              >
                <UserX className="h-4 w-4 text-slate-500" />
                <span>標記缺席並重抽</span>
              </button>

              <button
                type="button"
                onClick={onDrawAgain}
                disabled={!canDrawAgain}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              >
                <RefreshCw className="h-4 w-4" />
                <span>再抽一位</span>
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

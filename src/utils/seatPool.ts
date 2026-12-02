export interface DrawRecord {
  id: string;
  seatNumber: number;
  mode: 'wheel' | 'dart';
  timestamp: number;
}

export const MAX_SEAT_COUNT = 120;

/**
 * Parses an exclusion string supporting commas, Chinese commas, spaces, and ranges (e.g., "4, 12, 18-20").
 */
export function parseExcludedInput(input: string, minSeat: number, maxSeat: number): number[] {
  const result = new Set<number>();
  const tokens = input
    .split(/[\s,，、;；]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  for (const token of tokens) {
    const rangeMatch = token.match(/^(\d+)\s*[-~～]\s*(\d+)$/);
    if (rangeMatch) {
      const a = Number(rangeMatch[1]);
      const b = Number(rangeMatch[2]);
      const low = Math.min(a, b);
      const high = Math.max(a, b);
      for (let n = low; n <= high && n - low <= MAX_SEAT_COUNT; n++) {
        if (n >= minSeat && n <= maxSeat) {
          result.add(n);
        }
      }
      continue;
    }

    if (/^\d+$/.test(token)) {
      const num = Number(token);
      if (num >= minSeat && num <= maxSeat) {
        result.add(num);
      }
    }
  }

  return Array.from(result).sort((a, b) => a - b);
}

/**
 * Formats a sorted array of numbers into a compact human-readable string.
 */
export function formatExcludedNumbers(numbers: number[]): string {
  return [...numbers].sort((a, b) => a - b).join(', ');
}

/**
 * Generates all seat numbers in [minSeat, maxSeat] clamped to MAX_SEAT_COUNT.
 */
export function buildAllSeats(minSeat: number, maxSeat: number): number[] {
  const start = Math.max(1, Math.min(minSeat, maxSeat));
  const end = Math.min(start + MAX_SEAT_COUNT - 1, Math.max(minSeat, maxSeat));
  const seats: number[] = [];
  for (let n = start; n <= end; n++) {
    seats.push(n);
  }
  return seats;
}

/**
 * Picks a uniformly random element from the pool using crypto.getRandomValues when available.
 */
export function pickRandomSeat(pool: number[]): number | null {
  if (pool.length === 0) return null;
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    const index = arr[0] % pool.length;
    return pool[index];
  }
  const index = Math.floor(Math.random() * pool.length);
  return pool[index];
}

export function formatTime(timestamp: number): string {
  const d = new Date(timestamp);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

/**
 * 自习室的两种计时：倒计时（自己定分钟数）与正计时。
 *
 * 纯函数、时间由调用方传入，方便单测，也方便用 Date.now 差值校正漂移。
 */

export const MIN_MINUTES = 5;
export const MAX_MINUTES = 120;
export const DEFAULT_MINUTES = 25;

export interface Countdown {
  remainingMs: number;
  durationMs: number;
  running: boolean;
}

export interface Stopwatch {
  elapsedMs: number;
  running: boolean;
}

export function clampMinutes(minutes: number): number {
  if (!Number.isFinite(minutes)) return DEFAULT_MINUTES;
  return Math.min(Math.max(Math.round(minutes), MIN_MINUTES), MAX_MINUTES);
}

export function createCountdown(minutes: number): Countdown {
  const safe = clampMinutes(minutes);
  return { remainingMs: safe * 60_000, durationMs: safe * 60_000, running: false };
}

export function tickCountdown(state: Countdown, deltaMs: number): Countdown {
  if (!state.running || deltaMs <= 0) return state;
  const remaining = state.remainingMs - deltaMs;
  if (remaining > 0) return { ...state, remainingMs: remaining };
  return { ...state, remainingMs: 0, running: false };
}

export function createStopwatch(): Stopwatch {
  return { elapsedMs: 0, running: false };
}

export function tickStopwatch(state: Stopwatch, deltaMs: number): Stopwatch {
  if (!state.running || deltaMs <= 0) return state;
  return { ...state, elapsedMs: state.elapsedMs + deltaMs };
}

export function formatClock(ms: number): string {
  const total = Math.max(Math.ceil(ms / 1000), 0);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

/** 正计时记分时取整到分钟；不足 5 分钟不计入，避免刷时长。 */
export function countableMinutes(elapsedMs: number): number {
  const minutes = Math.floor(elapsedMs / 60_000);
  if (minutes < MIN_MINUTES) return 0;
  return Math.min(minutes, MAX_MINUTES);
}

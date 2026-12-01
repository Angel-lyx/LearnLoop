/**
 * 番茄钟状态机。纯函数，时间由调用方传入，方便单测与校正漂移。
 *
 * 规则：专注 25 分钟 → 短休 5 分钟；每完成 4 个专注进入 15 分钟长休。
 * 一个阶段结束时自动停表，由用户点「开始」再继续，避免人离开后空转。
 */

export type Phase = "work" | "break" | "long";

export const WORK_MS = 25 * 60 * 1000;
export const BREAK_MS = 5 * 60 * 1000;
export const LONG_BREAK_MS = 15 * 60 * 1000;
export const ROUNDS_BEFORE_LONG = 4;

export interface Pomodoro {
  phase: Phase;
  remainingMs: number;
  /** 已完成的专注轮数 */
  completed: number;
  running: boolean;
}

export function durationOf(phase: Phase): number {
  if (phase === "work") return WORK_MS;
  if (phase === "break") return BREAK_MS;
  return LONG_BREAK_MS;
}

export function phaseLabel(phase: Phase): string {
  if (phase === "work") return "专注";
  if (phase === "break") return "短休";
  return "长休";
}

export function initialPomodoro(): Pomodoro {
  return { phase: "work", remainingMs: WORK_MS, completed: 0, running: false };
}

export function toggleRunning(state: Pomodoro): Pomodoro {
  return { ...state, running: !state.running };
}

/**
 * 推进 deltaMs。只有 running 时才走表；
 * 跨过 0 就切到下一阶段并停表，剩余时间按新阶段重置。
 */
export function advance(state: Pomodoro, deltaMs: number): Pomodoro {
  if (!state.running || deltaMs <= 0) return state;

  const remaining = state.remainingMs - deltaMs;
  if (remaining > 0) return { ...state, remainingMs: remaining };

  if (state.phase === "work") {
    const completed = state.completed + 1;
    const nextPhase: Phase =
      completed % ROUNDS_BEFORE_LONG === 0 ? "long" : "break";
    return {
      phase: nextPhase,
      remainingMs: durationOf(nextPhase),
      completed,
      running: false,
    };
  }

  return { ...state, phase: "work", remainingMs: WORK_MS, running: false };
}

export function formatClock(ms: number): string {
  const total = Math.max(Math.ceil(ms / 1000), 0);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

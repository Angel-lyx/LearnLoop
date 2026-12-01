/**
 * 学习精灵的前端纯逻辑：档位文案、外观插值、疲劳计时。
 *
 * 放在这里而不是组件里，是为了能直接跑单测——疲劳判定这类有时间输入的逻辑
 * 一旦揉进 useEffect，就只能靠手动点击验证。
 */

export const TIER_LABELS = ["种子", "幼苗", "小精灵", "进阶形态", "羽化"] as const;

/** 连续活跃多久算「学太久」 */
export const FOCUS_LIMIT_MS = 90 * 60 * 1000;
/** 多久没操作视为已经休息，计时归零 */
export const IDLE_RESET_MS = 5 * 60 * 1000;
/** 两次休息提醒之间的最短间隔 */
export const REMIND_COOLDOWN_MS = 30 * 60 * 1000;

export function tierLabel(tier: number): string {
  const index = Math.min(Math.max(Math.round(tier), 1), TIER_LABELS.length) - 1;
  return TIER_LABELS[index];
}

/** 同一形态内，体型 0.9 → 1.0、光晕 0.15 → 0.5，随进度连续变化 */
export function visual(progress: number): { scale: number; glow: number } {
  const clamped = Math.min(Math.max(progress, 0), 1);
  return {
    scale: Number((0.9 + 0.1 * clamped).toFixed(4)),
    glow: Number((0.15 + 0.35 * clamped).toFixed(4)),
  };
}

export function formatPoints(points: number): string {
  return String(Math.max(0, Math.round(points))).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export interface FatigueState {
  /** 本轮连续活跃的起点；null 表示还没开始计时 */
  activeSince: number | null;
  /** 最近一次真实交互的时间 */
  lastActive: number;
  /** 最近一次提醒的时间 */
  lastRemind: number | null;
}

export function initialFatigue(now: number): FatigueState {
  return { activeSince: null, lastActive: now, lastRemind: null };
}

/** 有真实交互：空闲超过阈值就从现在重新计时，避免挂着页面被算作学习。 */
export function touch(state: FatigueState, now: number): FatigueState {
  const idleTooLong = now - state.lastActive > IDLE_RESET_MS;
  const restart = idleTooLong || state.activeSince === null || now < state.lastActive;
  return {
    activeSince: restart ? now : state.activeSince,
    lastActive: now,
    lastRemind: state.lastRemind,
  };
}

export function isTired(state: FatigueState, now: number): boolean {
  if (state.activeSince === null) return false;
  if (now - state.lastActive > IDLE_RESET_MS) return false;
  return now - state.activeSince >= FOCUS_LIMIT_MS;
}

export function shouldRemind(
  state: FatigueState,
  now: number,
  enabled: boolean,
): boolean {
  if (!enabled) return false;
  if (!isTired(state, now)) return false;
  if (state.lastRemind === null) return true;
  return now - state.lastRemind >= REMIND_COOLDOWN_MS;
}

export function markReminded(state: FatigueState, now: number): FatigueState {
  return { ...state, lastRemind: now };
}

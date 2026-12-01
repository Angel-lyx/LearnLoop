import { describe, expect, it } from "vitest";

import {
  MAX_MINUTES,
  MIN_MINUTES,
  clampMinutes,
  countableMinutes,
  createCountdown,
  createStopwatch,
  formatClock,
  tickCountdown,
  tickStopwatch,
} from "./focus";

describe("倒计时", () => {
  it("按分钟设定时长", () => {
    const state = createCountdown(40);
    expect(state.durationMs).toBe(40 * 60_000);
    expect(state.remainingMs).toBe(40 * 60_000);
    expect(state.running).toBe(false);
  });

  it("分钟数会被夹在 5–120", () => {
    expect(clampMinutes(1)).toBe(MIN_MINUTES);
    expect(clampMinutes(999)).toBe(MAX_MINUTES);
    expect(clampMinutes(Number.NaN)).toBe(25);
  });

  it("暂停时不走表", () => {
    expect(tickCountdown(createCountdown(25), 1000).remainingMs).toBe(25 * 60_000);
  });

  it("走到 0 就停表", () => {
    let state = { ...createCountdown(5), running: true };
    state = tickCountdown(state, 4 * 60_000);
    expect(state.remainingMs).toBe(60_000);
    expect(state.running).toBe(true);

    state = tickCountdown(state, 60_000);
    expect(state.remainingMs).toBe(0);
    expect(state.running).toBe(false);
  });
});

describe("正计时", () => {
  it("从 0 开始累加", () => {
    let state = createStopwatch();
    expect(state.elapsedMs).toBe(0);
    state = tickStopwatch({ ...state, running: true }, 30_000);
    expect(state.elapsedMs).toBe(30_000);
  });

  it("暂停后不再累加", () => {
    const paused = tickStopwatch({ elapsedMs: 1000, running: false }, 5000);
    expect(paused.elapsedMs).toBe(1000);
  });

  it("不足 5 分钟不计入", () => {
    expect(countableMinutes(4 * 60_000)).toBe(0);
    expect(countableMinutes(5 * 60_000)).toBe(5);
    expect(countableMinutes(61 * 60_000)).toBe(61);
  });
});

describe("展示格式", () => {
  it("补零到 mm:ss", () => {
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(59_000)).toBe("00:59");
    expect(formatClock(25 * 60_000)).toBe("25:00");
    expect(formatClock(125 * 60_000)).toBe("125:00");
  });
});

import { describe, expect, it } from "vitest";

import {
  BREAK_MS,
  LONG_BREAK_MS,
  ROUNDS_BEFORE_LONG,
  WORK_MS,
  advance,
  durationOf,
  formatClock,
  initialPomodoro,
  phaseLabel,
  toggleRunning,
} from "./focus";

describe("番茄钟状态机", () => {
  it("初始是未开始的 25 分钟专注", () => {
    const state = initialPomodoro();
    expect(state.phase).toBe("work");
    expect(state.remainingMs).toBe(WORK_MS);
    expect(state.running).toBe(false);
  });

  it("暂停时不走表", () => {
    const state = initialPomodoro();
    expect(advance(state, 60_000).remainingMs).toBe(WORK_MS);
  });

  it("专注结束进入短休并停表", () => {
    let state = toggleRunning(initialPomodoro());
    state = advance(state, WORK_MS - 1000);
    expect(state.phase).toBe("work");
    expect(state.remainingMs).toBe(1000);

    state = advance(state, 1000);
    expect(state.phase).toBe("break");
    expect(state.remainingMs).toBe(BREAK_MS);
    expect(state.completed).toBe(1);
    expect(state.running).toBe(false);
  });

  it("每四轮进入长休", () => {
    let state = initialPomodoro();
    for (let round = 1; round <= ROUNDS_BEFORE_LONG; round += 1) {
      state = advance(toggleRunning(state), WORK_MS);
      const expected = round % ROUNDS_BEFORE_LONG === 0 ? "long" : "break";
      expect(state.phase).toBe(expected);
      state = advance(toggleRunning(state), durationOf(state.phase));
    }
    expect(state.completed).toBe(ROUNDS_BEFORE_LONG);
    expect(state.phase).toBe("work");
  });

  it("休息结束回到专注", () => {
    let state = advance(toggleRunning(initialPomodoro()), WORK_MS);
    state = advance(toggleRunning(state), BREAK_MS);
    expect(state.phase).toBe("work");
    expect(state.remainingMs).toBe(WORK_MS);
  });
});

describe("展示格式", () => {
  it("剩余时间补零", () => {
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(59_000)).toBe("00:59");
    expect(formatClock(WORK_MS)).toBe("25:00");
    expect(formatClock(LONG_BREAK_MS)).toBe("15:00");
  });

  it("阶段名", () => {
    expect(phaseLabel("work")).toBe("专注");
    expect(phaseLabel("break")).toBe("短休");
    expect(phaseLabel("long")).toBe("长休");
  });
});

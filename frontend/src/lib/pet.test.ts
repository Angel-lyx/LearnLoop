import { describe, expect, it } from "vitest";

import {
  FOCUS_LIMIT_MS,
  IDLE_RESET_MS,
  REMIND_COOLDOWN_MS,
  formatPoints,
  initialFatigue,
  isTired,
  markReminded,
  shouldRemind,
  tierLabel,
  touch,
  visual,
} from "./pet";

const T0 = 1_000_000_000;
const MINUTE = 60 * 1000;

describe("档位文案", () => {
  it("1–5 对应五个形态名", () => {
    expect(tierLabel(1)).toBe("种子");
    expect(tierLabel(2)).toBe("幼苗");
    expect(tierLabel(3)).toBe("小精灵");
    expect(tierLabel(4)).toBe("进阶形态");
    expect(tierLabel(5)).toBe("羽化");
  });

  it("越界时夹到两端", () => {
    expect(tierLabel(0)).toBe("种子");
    expect(tierLabel(9)).toBe("羽化");
  });
});

describe("阶段内连续插值", () => {
  it("体型从 0.9 倍平滑长到 1.0 倍", () => {
    expect(visual(0).scale).toBe(0.9);
    expect(visual(0.5).scale).toBeCloseTo(0.95, 4);
    expect(visual(1).scale).toBe(1);
  });

  it("光晕随进度增强", () => {
    expect(visual(0).glow).toBeCloseTo(0.15, 4);
    expect(visual(1).glow).toBeCloseTo(0.5, 4);
  });

  it("进度越界会被夹住", () => {
    expect(visual(-1).scale).toBe(0.9);
    expect(visual(3).scale).toBe(1);
  });
});

describe("积分格式化", () => {
  it("千分位", () => {
    expect(formatPoints(0)).toBe("0");
    expect(formatPoints(999)).toBe("999");
    expect(formatPoints(5100)).toBe("5,100");
  });
});

describe("疲劳计时", () => {
  /** 模拟「每分钟都有一次操作」，否则空闲超过 5 分钟会被判定为已休息 */
  function activeFrom(start: number, minutes: number) {
    let state = initialFatigue(start);
    for (let minute = 0; minute <= minutes; minute += 1) {
      state = touch(state, start + minute * MINUTE);
    }
    return state;
  }

  it("刚打开不算累", () => {
    expect(isTired(initialFatigue(T0), T0)).toBe(false);
  });

  it("连续活跃满 90 分钟才算累", () => {
    const state = activeFrom(T0, 89);
    expect(isTired(state, T0 + 89 * MINUTE)).toBe(false);
    expect(isTired(touch(state, T0 + 90 * MINUTE), T0 + 90 * MINUTE)).toBe(true);
  });

  it("空闲超过 5 分钟视为已经休息", () => {
    const state = touch(initialFatigue(T0), T0);
    expect(isTired(state, T0 + FOCUS_LIMIT_MS + IDLE_RESET_MS + 1)).toBe(false);
  });

  it("休息之后从当前时刻重新计时", () => {
    const long = T0 + FOCUS_LIMIT_MS + IDLE_RESET_MS + 1;
    const resumed = touch(touch(initialFatigue(T0), T0), long);
    expect(resumed.activeSince).toBe(long);
    expect(isTired(resumed, long)).toBe(false);
  });
});

describe("休息提醒", () => {
  function activeFrom(start: number, minutes: number) {
    let state = initialFatigue(start);
    for (let minute = 0; minute <= minutes; minute += 1) {
      state = touch(state, start + minute * MINUTE);
    }
    return state;
  }

  it("关闭开关时永不提醒", () => {
    const state = activeFrom(T0, 90);
    expect(shouldRemind(state, T0 + 90 * MINUTE, false)).toBe(false);
  });

  it("同一轮里 30 分钟内不重复提醒", () => {
    const at90 = T0 + 90 * MINUTE;
    let state = markReminded(activeFrom(T0, 90), at90);

    // 冷却期内一直有操作，所以仍然「累」，但不该再提醒
    for (let minute = 91; minute <= 119; minute += 1) {
      state = touch(state, T0 + minute * MINUTE);
    }
    const cooling = at90 + REMIND_COOLDOWN_MS - MINUTE;
    expect(isTired(state, cooling)).toBe(true);
    expect(shouldRemind(state, cooling, true)).toBe(false);

    const ready = at90 + REMIND_COOLDOWN_MS;
    state = touch(state, ready);
    expect(shouldRemind(state, ready, true)).toBe(true);
  });
});

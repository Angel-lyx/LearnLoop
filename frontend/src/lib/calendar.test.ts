import { describe, expect, it } from "vitest";

import {
  buildMonthGrid,
  isFuture,
  parseMonth,
  shiftMonth,
  summarize,
  type CalendarDayData,
} from "./calendar";

describe("月历格子", () => {
  it("总是 42 格", () => {
    expect(buildMonthGrid("2026-12")).toHaveLength(42);
    expect(buildMonthGrid("2028-02")).toHaveLength(42);
  });

  it("2026 年 12 月 1 日是周二，前面空一格", () => {
    const cells = buildMonthGrid("2026-12");
    expect(cells[0].date).toBeNull();
    expect(cells[1].date).toBe("2026-12-01");
    expect(cells[31].date).toBe("2026-12-31");
  });

  it("闰年二月有 29 天", () => {
    const cells = buildMonthGrid("2028-02");
    const days = cells.filter((cell) => cell.day !== null);
    expect(days).toHaveLength(29);
  });

  it("月份加减跨年正确", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(parseMonth("2030-07")).toEqual({ year: 2030, month: 7 });
  });
});

describe("过去与未来", () => {
  it("按日期字符串比较", () => {
    expect(isFuture("2026-12-05", "2026-12-01")).toBe(true);
    expect(isFuture("2026-12-01", "2026-12-01")).toBe(false);
  });
});

describe("月度汇总", () => {
  const day = (overrides: Partial<CalendarDayData>): CalendarDayData => ({
    date: "2026-12-01",
    tasks_done: 0,
    tasks_planned: 0,
    annotations: 0,
    mistakes: 0,
    focus_minutes: 0,
    exams: [],
    entries: [],
    ...overrides,
  });

  it("只统计真正发生过动作的日子", () => {
    const summary = summarize({
      "2026-12-01": day({ tasks_done: 2, focus_minutes: 25 }),
      "2026-12-02": day({ tasks_planned: 3 }),
      "2026-12-03": day({ annotations: 4 }),
    });

    expect(summary.done).toBe(2);
    expect(summary.focusMinutes).toBe(25);
    expect(summary.activeDays).toBe(2);
  });
});

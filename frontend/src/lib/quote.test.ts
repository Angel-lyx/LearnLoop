import { describe, expect, it } from "vitest";

import { localDayKey } from "./quote";

describe("每日一句的日期键", () => {
  it("凌晨按本地日期算作当天", () => {
    // 东八区 00:30 用 toISOString 会退回前一天，跨零点换句就会失效
    expect(localDayKey(new Date(2026, 0, 1, 0, 30))).toBe("2026-01-01");
  });

  it("午夜之前仍算当天", () => {
    expect(localDayKey(new Date(2026, 0, 1, 23, 59, 59))).toBe("2026-01-01");
  });

  it("跨过零点换成新的一天", () => {
    expect(localDayKey(new Date(2026, 0, 2, 0, 0))).toBe("2026-01-02");
  });

  it("月和日补零到两位", () => {
    expect(localDayKey(new Date(2026, 8, 5, 12, 0))).toBe("2026-09-05");
    expect(localDayKey(new Date(2026, 11, 31, 12, 0))).toBe("2026-12-31");
  });
});

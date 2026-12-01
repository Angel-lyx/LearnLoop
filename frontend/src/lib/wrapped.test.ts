import { describe, expect, it } from "vitest";

import type { WrappedStats } from "../types";
import { buildSlides, rangeLabel } from "./wrapped";

function stats(overrides: Partial<WrappedStats> = {}): WrappedStats {
  return {
    range: { start: "2026-09-01", end: "2027-01-15" },
    materials: 12,
    pages: 340,
    annotated_pages: 88,
    mistakes: 40,
    mastered: 25,
    tasks_done: 61,
    active_days: 33,
    longest_streak: 9,
    night_ratio: 0.31,
    top_subject: { name: "高等数学", score: 42 },
    weak_subject: { name: "大学物理", unmastered: 7 },
    empty: false,
    ...overrides,
  };
}

describe("年报卡片", () => {
  it("空账号只给一张引导卡", () => {
    const slides = buildSlides(stats({ empty: true }));
    expect(slides).toHaveLength(1);
    expect(slides[0].key).toBe("empty");
  });

  it("有数据时给出六个基础卡片", () => {
    const slides = buildSlides(stats({ top_subject: null, weak_subject: null }));
    expect(slides.map((slide) => slide.key)).toEqual([
      "materials",
      "annotations",
      "mistakes",
      "tasks",
      "streak",
      "night",
    ]);
  });

  it("深夜占比四舍五入成百分比", () => {
    const slides = buildSlides(stats());
    const night = slides.find((slide) => slide.key === "night");
    expect(night?.value).toBe("31%");
  });

  it("学科之最按存在与否追加", () => {
    const slides = buildSlides(stats());
    expect(slides.find((slide) => slide.key === "top")?.value).toBe("高等数学");
    expect(slides.find((slide) => slide.key === "weak")?.hint).toContain("7");
  });

  it("区间标签只保留月日", () => {
    expect(rangeLabel(stats())).toBe("09/01 — 01/15");
  });
});

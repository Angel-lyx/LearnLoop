import { describe, expect, it } from "vitest";

import { SCENES, dailySceneIndex, dayIndex, sceneAt } from "./focusScenes";

describe("自习室封面图库", () => {
  it("能扫描到 posters 目录里的图片", () => {
    expect(SCENES.length).toBeGreaterThan(0);
    expect(SCENES.every((url) => typeof url === "string" && url.length > 0)).toBe(true);
  });

  it("同一天取到同一张", () => {
    const morning = new Date(2026, 11, 1, 8);
    const night = new Date(2026, 11, 1, 23);
    expect(dailySceneIndex(morning)).toBe(dailySceneIndex(night));
  });

  it("相邻两天会换一张（总数大于 1 时）", () => {
    if (SCENES.length < 2) return;
    const today = dailySceneIndex(new Date(2026, 11, 1));
    const tomorrow = dailySceneIndex(new Date(2026, 11, 2));
    expect(today).not.toBe(tomorrow);
  });

  it("索引越界会绕回，负数也安全", () => {
    expect(sceneAt(0)).toBe(SCENES[0]);
    expect(sceneAt(SCENES.length)).toBe(SCENES[0]);
    expect(sceneAt(-1)).toBe(SCENES[SCENES.length - 1]);
  });

  it("日期序数是与时刻无关的整数", () => {
    expect(dayIndex(new Date(2026, 0, 1))).toBe(dayIndex(new Date(2026, 0, 1, 12)));
    expect(dayIndex(new Date(2026, 0, 2)) - dayIndex(new Date(2026, 0, 1))).toBe(1);
  });
});

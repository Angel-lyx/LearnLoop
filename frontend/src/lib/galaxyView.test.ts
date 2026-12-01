import { describe, expect, it } from "vitest";

import {
  MAX_SCALE,
  MIN_SCALE,
  clampScale,
  initialView,
  panBy,
  toWorld,
  zoomAt,
} from "./galaxy";

describe("星系缩放", () => {
  it("默认比例是 1", () => {
    expect(initialView().scale).toBe(1);
  });

  it("缩放被限制在 0.6–3.5", () => {
    expect(clampScale(0.1)).toBe(MIN_SCALE);
    expect(clampScale(9)).toBe(MAX_SCALE);
    expect(clampScale(1.5)).toBe(1.5);
  });

  it("以锚点缩放时，锚点下的内容保持不动", () => {
    const view = initialView();
    const anchor = { x: 200, y: 150 };
    const before = toWorld(view, anchor.x, anchor.y);

    const zoomed = zoomAt(view, 2, anchor.x, anchor.y);
    const after = toWorld(zoomed, anchor.x, anchor.y);

    expect(zoomed.scale).toBe(2);
    expect(after.x).toBeCloseTo(before.x, 6);
    expect(after.y).toBeCloseTo(before.y, 6);
  });

  it("缩放到上限后再放大不会越界", () => {
    const view = zoomAt(initialView(), 10, 0, 0);
    expect(view.scale).toBe(MAX_SCALE);
    expect(zoomAt(view, 10, 0, 0).scale).toBe(MAX_SCALE);
  });

  it("平移只改位置不改比例", () => {
    const moved = panBy(initialView(), 30, -20);
    expect(moved).toEqual({ scale: 1, x: 30, y: -20 });
  });
});

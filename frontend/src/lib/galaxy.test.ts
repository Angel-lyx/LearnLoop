import { describe, expect, it } from "vitest";

import { GALAXY_HEIGHT, GALAXY_WIDTH, layout, type GalaxyNode } from "./galaxy";

const subject = (id: number): GalaxyNode => ({
  id: `s${id}`,
  type: "subject",
  label: `学科 ${id}`,
  subject_id: id,
  size: 20,
  color: "#4F7CFF",
});

const satellite = (id: string, subjectId: number, type: "material" | "mistake"): GalaxyNode => ({
  id,
  type,
  label: id,
  subject_id: subjectId,
  size: 6,
  color: "#888",
});

describe("星系布局", () => {
  it("每个节点都有坐标且落在画布内", () => {
    const nodes = [subject(1), satellite("m1", 1, "material"), satellite("x1", 1, "mistake")];
    const points = layout(nodes);

    expect(Object.keys(points)).toHaveLength(3);
    for (const point of Object.values(points)) {
      expect(point.x).toBeGreaterThan(0);
      expect(point.x).toBeLessThan(GALAXY_WIDTH);
      expect(point.y).toBeGreaterThan(0);
      expect(point.y).toBeLessThan(GALAXY_HEIGHT);
    }
  });

  it("两个学科分居不同位置", () => {
    const points = layout([subject(1), subject(2)]);
    expect(points.s1.x === points.s2.x && points.s1.y === points.s2.y).toBe(false);
  });

  it("卫星环绕自己的学科", () => {
    const nodes = [subject(7), satellite("m1", 7, "material"), satellite("m2", 7, "material")];
    const points = layout(nodes);
    const center = points.s7;

    for (const id of ["m1", "m2"]) {
      const distance = Math.hypot(points[id].x - center.x, points[id].y - center.y);
      expect(distance).toBeLessThanOrEqual(70);
    }
  });

  it("没有节点时返回空映射", () => {
    expect(layout([])).toEqual({});
  });
});

// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import PetSprite from "./PetSprite";

const LABELS = ["种子", "幼苗", "小精灵", "进阶形态", "羽化"];

afterEach(cleanup);

describe("精灵形态", () => {
  it("五档都能渲染，并标注当前档位", () => {
    for (const tier of [1, 2, 3, 4, 5]) {
      const { getByRole, unmount } = render(
        <PetSprite tier={tier} progress={0.5} />,
      );
      expect(getByRole("img").getAttribute("aria-label")).toContain(
        LABELS[tier - 1],
      );
      unmount();
    }
  });

  it("羽化后按点亮数显示光翼纹路", () => {
    const { container } = render(
      <PetSprite tier={5} progress={1} lights={2} />,
    );
    expect(container.querySelectorAll('circle[fill="#FFD98A"]')).toHaveLength(2);
  });

  it("困了会换成打哈欠的标注", () => {
    const { getByRole } = render(<PetSprite tier={3} progress={0.5} tired />);
    expect(getByRole("img").getAttribute("aria-label")).toContain("打哈欠");
  });
});

describe("精灵换装", () => {
  it("没穿衣服时不会画出衣服图层", () => {
    const { container } = render(<PetSprite tier={3} progress={0.5} />);
    expect(container.querySelector('path[fill="#D96A5A"]')).toBeNull();
    expect(container.querySelector('rect[fill="url(#bg-night)"]')).toBeNull();
  });

  it("穿围巾后出现围巾图层", () => {
    const { container } = render(
      <PetSprite tier={3} progress={0.5} outfit="scarf" />,
    );
    expect(container.querySelector('path[stroke="#D96A5A"]')).toBeTruthy();
  });

  it("选背景后画出对应背景", () => {
    const { container } = render(
      <PetSprite tier={3} progress={0.5} backdrop="night" />,
    );
    expect(container.querySelector('rect[fill="url(#bg-night)"]')).toBeTruthy();
  });

  it("未选背景时不画任何背景方块", () => {
    const { container } = render(<PetSprite tier={3} progress={0.5} />);
    expect(container.querySelector('rect[fill^="url(#bg-"]')).toBeNull();
  });
});

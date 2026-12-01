// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const read = vi.fn();

vi.mock("../../lib/api", () => ({
  petApi: { read: (...args: unknown[]) => read(...args) },
}));

import { usePetStore } from "../../stores/petStore";
import type { PetData } from "../../types";
import PetHero from "./PetHero";

const sample: PetData = {
  points: 1240,
  tier: 2,
  tier_name: "幼苗",
  next_threshold: 1850,
  progress: 0.42,
  today_points: 40,
  daily_cap: 200,
  can_checkin: true,
  checked_in_today: false,
  streak_days: 3,
  stardust: 0,
  wing_lights: 0,
  outfit: null,
  backdrop: null,
  outfits: [],
  backdrops: [],
};

beforeEach(() => {
  read.mockResolvedValue(sample);
  usePetStore.setState({ data: sample, loading: false, error: null });
});

afterEach(cleanup);

describe("主页精灵主视觉", () => {
  it("展示档位、积分与今日进度", () => {
    render(<PetHero />);
    expect(screen.getByText("幼苗")).toBeTruthy();
    expect(screen.getByText("1,240 分")).toBeTruthy();
    expect(screen.getByText(/今日 \+40/)).toBeTruthy();
    expect(screen.getByText(/连续 3 天/)).toBeTruthy();
  });

  it("点精灵或按钮都会请求打开面板", () => {
    const listener = vi.fn();
    window.addEventListener("learnloop:pet-open", listener);

    render(<PetHero />);
    fireEvent.click(screen.getByLabelText("打开学习精灵"));
    fireEvent.click(screen.getByText("看看今天要做什么"));

    expect(listener).toHaveBeenCalledTimes(2);
    window.removeEventListener("learnloop:pet-open", listener);
  });
});

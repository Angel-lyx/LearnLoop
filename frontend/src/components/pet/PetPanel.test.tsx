// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ledger = vi.fn();
const evolution = vi.fn();
const today = vi.fn();
const look = vi.fn();

vi.mock("../../lib/api", () => ({
  petApi: {
    ledger: (...args: unknown[]) => ledger(...args),
    evolution: (...args: unknown[]) => evolution(...args),
    look: (...args: unknown[]) => look(...args),
  },
  tasksApi: { today: (...args: unknown[]) => today(...args), update: vi.fn() },
}));

vi.mock("react-router-dom", () => ({
  Link: ({ children }: { children: ReactElement }) => <>{children}</>,
}));

import type { PetData } from "../../types";
import PetPanel from "./PetPanel";

const sample: PetData = {
  points: 300,
  tier: 1,
  tier_name: "种子",
  next_threshold: 800,
  progress: 0.37,
  today_points: 40,
  daily_cap: 200,
  can_checkin: false,
  checked_in_today: true,
  streak_days: 2,
  stardust: 0,
  wing_lights: 0,
  outfit: null,
  backdrop: null,
  outfits: [
    { id: "scarf", name: "毛线围巾", unlock: 60, unlocked: true },
    { id: "cape", name: "小披风", unlock: 240, unlocked: true },
    { id: "hoodie", name: "连帽衫", unlock: 600, unlocked: false },
  ],
  backdrops: [
    { id: "desk", name: "书桌晨光", unlock: 120, unlocked: true },
    { id: "night", name: "夜灯星空", unlock: 360, unlocked: false },
    { id: "sakura", name: "樱花午后", unlock: 900, unlocked: false },
  ],
};

const stages = [
  { tier: 1, name: "种子", threshold: 0, reached_at: "2026-01-05T00:00:00" },
  { tier: 2, name: "幼苗", threshold: 800, reached_at: null },
  { tier: 3, name: "小精灵", threshold: 1850, reached_at: null },
  { tier: 4, name: "进阶形态", threshold: 3300, reached_at: null },
  { tier: 5, name: "羽化", threshold: 5100, reached_at: null },
];

beforeEach(() => {
  ledger.mockResolvedValue([]);
  evolution.mockResolvedValue(stages);
  today.mockResolvedValue([]);
  look.mockResolvedValue(sample);
});

afterEach(cleanup);

describe("精灵面板", () => {
  it("进化史里五个阶段的形态与名字都在", async () => {
    render(
      <PetPanel
        data={sample}
        tired={false}
        busy={false}
        error={null}
        onCheckin={() => undefined}
        onClose={() => undefined}
      />,
    );

    expect(screen.getByText("进化史")).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByText("羽化")).toBeTruthy();
    });
    for (const stage of stages) {
      expect(screen.getAllByText(stage.name).length).toBeGreaterThan(0);
    }
    // 已达成的那一档显示日期，未达成的显示还差多少分
    expect(screen.getByText("01/05")).toBeTruthy();
    expect(screen.getByText("500 分")).toBeTruthy();
  });

  it("未解锁的换装显示锁标记", async () => {
    render(
      <PetPanel
        data={sample}
        tired={false}
        busy={false}
        error={null}
        onCheckin={() => undefined}
        onClose={() => undefined}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("🔒 连帽衫")).toBeTruthy();
    });
    expect(screen.getByText("🔒 夜灯星空")).toBeTruthy();
  });
});

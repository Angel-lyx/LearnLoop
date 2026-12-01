// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const today = vi.fn();

vi.mock("../../lib/api", () => ({
  quotesApi: { today: () => today() },
}));

import QuoteCard from "./QuoteCard";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("侧栏每日一句", () => {
  it("显示当天取到的句子", async () => {
    today.mockResolvedValue({
      day: "2026-03-02",
      text: "今天先做最小的一件事。",
      source: "ai",
    });

    render(<QuoteCard />);

    expect(await screen.findByText("今天先做最小的一件事。")).toBeTruthy();
    expect(screen.getByText("每日一句")).toBeTruthy();
    expect(today).toHaveBeenCalledTimes(1);
  });

  it("接口失败时整块隐藏，不显示错误提示", async () => {
    today.mockRejectedValue(new Error("网络挂了"));

    const { container } = render(<QuoteCard />);

    // 先渲染占位骨架，失败后整块消失，侧栏不留错误框
    await waitFor(() => expect(container.innerHTML).toBe(""));
  });
});

// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const talk = vi.fn();

vi.mock("../../lib/api", () => ({
  buddyApi: { talk: (...args: unknown[]) => talk(...args) },
}));

import BuddyBubble from "./BuddyBubble";

beforeEach(() => {
  talk.mockReset();
  window.localStorage.clear();
});

afterEach(cleanup);

describe("学习搭子", () => {
  it("打开后显示人设开场白", () => {
    render(<BuddyBubble />);
    fireEvent.click(screen.getByLabelText("打开学习搭子"));
    expect(screen.getByText(/今天想先做哪件事/)).toBeTruthy();
  });

  it("发送后把回复接到对话里", async () => {
    talk.mockResolvedValue({ reply: "先做最小的一件事。", source: "ai" });
    render(<BuddyBubble />);
    fireEvent.click(screen.getByLabelText("打开学习搭子"));

    fireEvent.change(screen.getByPlaceholderText("问点什么…"), {
      target: { value: "先做哪件" },
    });
    fireEvent.click(screen.getByText("发送"));

    await waitFor(() => {
      expect(screen.getByText("先做最小的一件事。")).toBeTruthy();
    });
    expect(talk).toHaveBeenCalledWith("先做哪件", "senior", [
      { role: "user", content: "先做哪件" },
    ]);
  });

  it("接口失败时给出提示", async () => {
    talk.mockRejectedValue(new Error("别急，让我先说完这一句"));
    render(<BuddyBubble />);
    fireEvent.click(screen.getByLabelText("打开学习搭子"));

    fireEvent.change(screen.getByPlaceholderText("问点什么…"), {
      target: { value: "在吗" },
    });
    fireEvent.click(screen.getByText("发送"));

    await waitFor(() => {
      expect(screen.getByText("别急，让我先说完这一句")).toBeTruthy();
    });
  });
});

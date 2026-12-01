// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const talk = vi.fn();
const overview = vi.fn();

vi.mock("../../lib/api", () => ({
  buddyApi: { talk: (...args: unknown[]) => talk(...args) },
  friendsApi: { overview: () => overview() },
}));

import BuddyBubble from "./BuddyBubble";

beforeEach(() => {
  talk.mockReset();
  overview.mockReset();
  overview.mockResolvedValue({ friends: [], requests: [] });
  window.localStorage.clear();
});

afterEach(cleanup);

describe("学习搭子", () => {
  it("打开后显示机器人的开场白", () => {
    render(<BuddyBubble />);
    fireEvent.click(screen.getByLabelText("打开学习搭子"));
    expect(screen.getByText(/我是你的学习搭子/)).toBeTruthy();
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
    expect(talk).toHaveBeenCalledWith("先做哪件", [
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

  it("切到好友页能看到加好友入口", async () => {
    render(<BuddyBubble />);
    fireEvent.click(screen.getByLabelText("打开学习搭子"));
    fireEvent.click(screen.getByText("好友"));

    expect(screen.getByPlaceholderText("输入用户名找人")).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByText(/还没有好友/)).toBeTruthy();
    });
  });
});

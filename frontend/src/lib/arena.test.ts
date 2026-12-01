import { describe, expect, it } from "vitest";

import {
  ARENA_LIVES,
  finishByTime,
  judge,
  reveal,
  startArena,
  type ArenaItem,
} from "./arena";

function item(index: number): ArenaItem {
  return {
    key: `k${index}`,
    mistake_id: index,
    question: `题目 ${index}`,
    answer: `答案 ${index}`,
    knowledge_points: [],
  };
}

describe("闯关状态机", () => {
  it("开局 3 条命、0 连击、第一题", () => {
    const state = startArena([item(1), item(2)]);
    expect(state.lives).toBe(ARENA_LIVES);
    expect(state.combo).toBe(0);
    expect(state.index).toBe(0);
    expect(state.finished).toBe(false);
  });

  it("没翻牌不能判定", () => {
    const state = startArena([item(1)]);
    expect(judge(state, true).correct).toBe(0);
  });

  it("答对加分加连击并进入下一题", () => {
    let state = startArena([item(1), item(2)]);
    state = judge(reveal(state), true);
    expect(state.correct).toBe(1);
    expect(state.combo).toBe(1);
    expect(state.bestCombo).toBe(1);
    expect(state.index).toBe(1);
    expect(state.revealed).toBe(false);

    state = judge(reveal(state), true);
    expect(state.correct).toBe(2);
    expect(state.combo).toBe(2);
    expect(state.bestCombo).toBe(2);
    expect(state.finished).toBe(true);
  });

  it("答错扣命并清空连击", () => {
    let state = startArena([item(1), item(2), item(3)]);
    state = judge(reveal(state), true);
    expect(state.combo).toBe(1);

    state = judge(reveal(state), false);
    expect(state.lives).toBe(ARENA_LIVES - 1);
    expect(state.combo).toBe(0);
    expect(state.correct).toBe(1);
  });

  it("命耗尽直接结束", () => {
    let state = startArena([item(1), item(2), item(3), item(4)]);
    state = judge(reveal(state), false);
    state = judge(reveal(state), false);
    expect(state.finished).toBe(false);
    state = judge(reveal(state), false);
    expect(state.lives).toBe(0);
    expect(state.finished).toBe(true);
  });

  it("时间到直接结算，已答题数保留", () => {
    let state = startArena([item(1), item(2)]);
    state = judge(reveal(state), true);
    const ended = finishByTime(state);
    expect(ended.finished).toBe(true);
    expect(ended.correct).toBe(1);
  });
});

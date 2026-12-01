import { describe, expect, it } from "vitest";

import { buildDeck, isMatch, shuffle } from "./arcade";

const pairs = [
  { key: "m1", term: "极限", hint: "求 lim(x->0) sin(x)/x" },
  { key: "m2", term: "导数", hint: "求 f'(x)" },
];

describe("配对牌堆", () => {
  it("每对生成两张牌", () => {
    const deck = buildDeck(pairs);
    expect(deck).toHaveLength(4);
    expect(new Set(deck.map((card) => card.id)).size).toBe(4);
  });

  it("同对异面才算配对", () => {
    const deck = buildDeck(pairs);
    const [term, hint] = [deck[0], deck[1]];
    expect(isMatch(term, hint)).toBe(true);
    expect(isMatch(term, deck[2])).toBe(false);
    expect(isMatch(term, { ...deck[3], pairKey: term.pairKey, face: "term" })).toBe(false);
  });

  it("洗牌保留全部元素", () => {
    const deck = buildDeck(pairs);
    const shuffled = shuffle(deck);
    expect(shuffled).toHaveLength(deck.length);
    expect(new Set(shuffled.map((card) => card.id))).toEqual(
      new Set(deck.map((card) => card.id)),
    );
  });
});

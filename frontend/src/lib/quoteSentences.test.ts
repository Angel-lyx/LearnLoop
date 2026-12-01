import { describe, expect, it } from "vitest";

import { SENTENCES, dailySentence, dayOrdinal } from "./quoteSentences";

describe("每日一句句库", () => {
  it("31 句，且都有出处", () => {
    expect(SENTENCES).toHaveLength(31);
    for (const sentence of SENTENCES) {
      expect(sentence.text.trim().length).toBeGreaterThan(0);
      expect(sentence.source.trim().length).toBeGreaterThan(0);
    }
  });

  it("同一天永远是同一句", () => {
    const morning = new Date(2026, 11, 1, 7, 30);
    const night = new Date(2026, 11, 1, 23, 59);
    expect(dailySentence(morning)).toBe(dailySentence(night));
  });

  it("相邻两天不重复", () => {
    const today = new Date(2026, 11, 1);
    const tomorrow = new Date(2026, 11, 2);
    expect(dailySentence(today).text).not.toBe(dailySentence(tomorrow).text);
  });

  it("连续 31 天覆盖全部句子", () => {
    const seen = new Set<string>();
    for (let offset = 0; offset < SENTENCES.length; offset += 1) {
      seen.add(dailySentence(new Date(2026, 0, 1 + offset)).text);
    }
    expect(seen.size).toBe(SENTENCES.length);
  });

  it("日期序数按时区无关的整数天计算", () => {
    expect(dayOrdinal(new Date(2026, 0, 1))).toBe(dayOrdinal(new Date(2026, 0, 1, 23, 59)));
    expect(dayOrdinal(new Date(2026, 0, 2)) - dayOrdinal(new Date(2026, 0, 1))).toBe(1);
  });
});

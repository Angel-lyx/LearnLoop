import { describe, expect, it } from "vitest";

import {
  SENTENCES,
  dailySentence,
  dayOrdinal,
  periodOf,
  periodSentence,
  periodSentences,
} from "./quoteSentences";

describe("每日一句句库", () => {
  it("早中晚三套句库都在，且都有出处", () => {
    expect(periodSentences("morning")).toHaveLength(12);
    expect(periodSentences("afternoon")).toHaveLength(31);
    expect(periodSentences("evening")).toHaveLength(12);
    expect(SENTENCES).toHaveLength(55);
    for (const sentence of SENTENCES) {
      expect(sentence.text.trim().length).toBeGreaterThan(0);
      expect(sentence.source.trim().length).toBeGreaterThan(0);
    }
  });

  it("按小时划分早中晚", () => {
    expect(periodOf(new Date(2026, 11, 1, 5, 0))).toBe("morning");
    expect(periodOf(new Date(2026, 11, 1, 10, 59))).toBe("morning");
    expect(periodOf(new Date(2026, 11, 1, 11, 0))).toBe("afternoon");
    expect(periodOf(new Date(2026, 11, 1, 17, 59))).toBe("afternoon");
    expect(periodOf(new Date(2026, 11, 1, 18, 0))).toBe("evening");
    expect(periodOf(new Date(2026, 11, 1, 4, 59))).toBe("evening");
  });

  it("同一时段同一天永远是同一句", () => {
    const morning = new Date(2026, 11, 1, 7, 30);
    const noon = new Date(2026, 11, 1, 9, 15);
    expect(periodSentence(morning).sentence).toBe(periodSentence(noon).sentence);
    expect(periodSentence(morning).period).toBe("morning");
  });

  it("换时段就换句库", () => {
    const day = new Date(2026, 11, 1);
    const pools = new Set([
      periodSentence(new Date(day.getFullYear(), day.getMonth(), day.getDate(), 7)).sentence.text,
      periodSentence(new Date(day.getFullYear(), day.getMonth(), day.getDate(), 14)).sentence.text,
      periodSentence(new Date(day.getFullYear(), day.getMonth(), day.getDate(), 21)).sentence.text,
    ]);
    expect(pools.size).toBe(3);
  });

  it("相邻两天的同一时段不重复", () => {
    const today = periodSentence(new Date(2026, 11, 1, 8));
    const tomorrow = periodSentence(new Date(2026, 11, 2, 8));
    expect(today.sentence.text).not.toBe(tomorrow.sentence.text);
  });

  it("同一天永远是同一句（整体逻辑）", () => {
    const morning = new Date(2026, 11, 1, 7, 30);
    const night = new Date(2026, 11, 1, 23, 59);
    expect(dailySentence(morning)).toBe(dailySentence(night));
  });

  it("相邻两天不重复（整体逻辑）", () => {
    const today = new Date(2026, 11, 1);
    const tomorrow = new Date(2026, 11, 2);
    expect(dailySentence(today).text).not.toBe(dailySentence(tomorrow).text);
  });

  it("连续 55 天覆盖全部句子", () => {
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

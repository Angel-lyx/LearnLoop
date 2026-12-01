// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { periodSentence } from "../../lib/quoteSentences";
import QuoteCard from "./QuoteCard";

afterEach(cleanup);

const LABEL = { morning: "早上", afternoon: "下午", evening: "晚上" } as const;

describe("侧栏每日一句", () => {
  it("显示当前时段的句子、出处与时段标签", () => {
    const { period, sentence } = periodSentence(new Date());

    render(<QuoteCard />);

    expect(screen.getByText("每日一句")).toBeTruthy();
    expect(screen.getByText(sentence.text)).toBeTruthy();
    expect(screen.getByText(`—— ${sentence.source}`)).toBeTruthy();
    expect(screen.getByText(LABEL[period])).toBeTruthy();
  });

  it("同一时刻重复渲染结果一致", () => {
    const first = render(<QuoteCard />).container.textContent;
    cleanup();
    const second = render(<QuoteCard />).container.textContent;
    expect(second).toBe(first);
  });
});

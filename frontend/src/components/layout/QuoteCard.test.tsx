// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { dailySentence } from "../../lib/quoteSentences";
import QuoteCard from "./QuoteCard";

afterEach(cleanup);

describe("侧栏每日一句", () => {
  it("显示当天的句子、出处与标题", () => {
    const expected = dailySentence(new Date());

    render(<QuoteCard />);

    expect(screen.getByText("每日一句")).toBeTruthy();
    expect(screen.getByText(expected.text)).toBeTruthy();
    expect(screen.getByText(`—— ${expected.source}`)).toBeTruthy();
  });

  it("同一天重复渲染结果一致", () => {
    const first = render(<QuoteCard />).container.textContent;
    cleanup();
    const second = render(<QuoteCard />).container.textContent;
    expect(second).toBe(first);
  });
});

import { useEffect, useState } from "react";

import { dailySentence, type QuoteSentence } from "../../lib/quoteSentences";

/**
 * 侧栏「每日一句」。
 *
 * 句子来自内置的 31 句句库，按日期轮换：同一天打开多少次都是同一句，
 * 跨零点或标签页切回来时自动换。不请求接口，也就不怕没网、没配 Key。
 */
export default function QuoteCard() {
  const [sentence, setSentence] = useState<QuoteSentence>(() =>
    dailySentence(new Date()),
  );

  useEffect(() => {
    const refresh = () => setSentence(dailySentence(new Date()));

    // 侧栏可能一整天都开着，每分钟对一次日期，跨零点就会换
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  return (
    <figure className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-white/70 bg-white/45 px-4 py-5 backdrop-blur">
      <figcaption className="text-[10px] tracking-[0.25em] text-ink-400">
        每日一句
      </figcaption>
      <blockquote className="my-auto mt-4 whitespace-pre-wrap text-[16px] leading-[1.95] text-ink-800">
        {sentence.text}
      </blockquote>
      <div className="mt-4 text-[11px] text-ink-400">—— {sentence.source}</div>
    </figure>
  );
}

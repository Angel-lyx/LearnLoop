import { useEffect, useState } from "react";

import { periodSentence, type QuotePeriod } from "../../lib/quoteSentences";

/** 三个时段的背景：早=晨光，午=纸白，晚=夜色 */
const PERIOD_BG: Record<QuotePeriod, string> = {
  morning: "from-amber-50/95 via-orange-50/75 to-rose-50/60",
  afternoon: "from-white/70 via-stone-50/55 to-white/45",
  evening: "from-indigo-100/75 via-slate-50/60 to-violet-100/55",
};

const PERIOD_LABEL: Record<QuotePeriod, string> = {
  morning: "早上",
  afternoon: "下午",
  evening: "晚上",
};

/**
 * 侧栏「每日一句」。
 *
 * 句子来自内置句库，按「日期 + 时段」轮换：早上、下午、晚上各一套，
 * 同一天同一时段打开多少次都是同一句，跨时段或跨零点会自动换。
 * 不请求接口，也就不怕没网、没配 Key。
 */
export default function QuoteCard() {
  const [state, setState] = useState(() => periodSentence(new Date()));

  useEffect(() => {
    const refresh = () => setState(periodSentence(new Date()));

    // 侧栏可能一整天都开着，每分钟对一次时间，跨时段就会换
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  const { period, sentence } = state;

  return (
    <figure
      className={`relative flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-white/70 bg-gradient-to-br px-4 py-5 backdrop-blur ${PERIOD_BG[period]}`}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute -right-6 -top-8 h-24 w-24 rounded-full bg-white/45 blur-2xl"
      />
      <figcaption className="relative flex items-center gap-2 text-[10px] tracking-[0.25em] text-ink-400">
        <span>每日一句</span>
        <span className="rounded-full bg-white/60 px-2 py-0.5 tracking-normal text-ink-400">
          {PERIOD_LABEL[period]}
        </span>
      </figcaption>
      <blockquote className="relative my-auto mt-4 whitespace-pre-wrap text-[16px] leading-[1.95] text-ink-800">
        {sentence.text}
      </blockquote>
      <div className="relative mt-4 text-[11px] text-ink-400">
        —— {sentence.source}
      </div>
    </figure>
  );
}

import { useEffect, useRef, useState } from "react";

import { quotesApi } from "../../lib/api";
import { localDayKey } from "../../lib/quote";
import type { DailyQuote } from "../../types";

/** 侧栏底部的「每日一句」。

 * 句子由后端按「账号 + 日期」缓存，所以每次进应用只发一次请求；接口不可用时整块隐藏，
 * 不用错误提示打扰使用者——它只是点缀，不该抢复习任务的注意力。
 */
export default function QuoteCard() {
  const [quote, setQuote] = useState<DailyQuote | null>(null);
  const [failed, setFailed] = useState(false);
  const loadedOn = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const requestedOn = localDayKey(new Date());
      try {
        const data = await quotesApi.today();
        if (cancelled) return;
        loadedOn.current = requestedOn;
        setQuote(data);
        setFailed(false);
      } catch {
        if (!cancelled) setFailed(true);
      }
    }

    void load();

    // 侧栏可能一整天都开着不关，跨过零点再切回来时换一句
    function onVisibilityChange() {
      if (document.visibilityState !== "visible") return;
      if (loadedOn.current !== localDayKey(new Date())) void load();
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  if (failed) return null;

  if (!quote) {
    // 占位和正文一样高，避免加载完成后侧栏内容往下跳
    return (
      <div
        aria-hidden
        className="min-h-[86px] animate-pulse rounded-xl border border-white/60 bg-white/30"
      />
    );
  }

  return (
    <figure className="relative overflow-hidden rounded-xl border border-white/70 bg-white/45 py-3 pl-4 pr-3.5 backdrop-blur">
      <span
        aria-hidden
        className="absolute inset-y-2.5 left-0 w-[2px] rounded-full bg-gradient-to-b from-brand-400/70 to-sky-300/70"
      />
      <figcaption className="text-[10px] tracking-[0.2em] text-ink-400">
        每日一句
      </figcaption>
      <blockquote
        title={quote.text}
        className="mt-1.5 line-clamp-4 text-[12.5px] leading-[1.75] text-ink-700"
      >
        {quote.text}
      </blockquote>
    </figure>
  );
}

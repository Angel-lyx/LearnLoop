import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { statsApi } from "../lib/api";
import { buildSlides, rangeLabel } from "../lib/wrapped";
import type { WrappedStats } from "../types";

export default function WrappedPage() {
  const [data, setData] = useState<WrappedStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    statsApi
      .wrapped()
      .then(setData)
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : "统计加载失败"),
      );
  }, []);

  if (error) {
    return (
      <div className="card px-6 py-10 text-center text-sm text-ink-500">
        {error}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="card px-6 py-14 text-center text-sm text-ink-400">
        正在翻你的记录…
      </div>
    );
  }

  const slides = buildSlides(data);

  return (
    <div className="space-y-6">
      <header>
        <div className="flex items-end justify-between gap-3">
          <div>
            <h1 className="page-title">学期年报</h1>
            <p className="mt-1.5 text-sm text-ink-400">
              {rangeLabel(data)} · 只看你自己
            </p>
          </div>
          <Link to="/" className="btn btn-soft hidden sm:inline-flex">
            回主页
          </Link>
        </div>
      </header>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {slides.map((slide) => (
          <div key={slide.key} className="card card-lift p-5">
            <div className="text-xs text-ink-400">{slide.title}</div>
            <div className="mt-2 truncate text-[28px] font-bold tracking-tight text-ink-950">
              {slide.value}
            </div>
            <div className="mt-1 text-[11px] text-ink-400">{slide.hint}</div>
          </div>
        ))}
      </section>

      {data.empty ? (
        <p className="text-center text-xs text-ink-400">
          有了一点记录之后，这张年报会自己长出来。
        </p>
      ) : (
        <p className="text-center text-xs text-ink-400">
          数字来自你在这台服务器上的资料、批注、错题与任务，不会上传到别处。
        </p>
      )}
    </div>
  );
}

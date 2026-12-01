import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import { arenaApi } from "../lib/api";
import {
  ARENA_SECONDS,
  currentQuestion,
  finishByTime,
  judge,
  reveal,
  startArena,
  type ArenaItem,
  type ArenaState,
} from "../lib/arena";
import type { ArenaRunResult } from "../types";

export default function ArenaPage() {
  const [questions, setQuestions] = useState<ArenaItem[] | null>(null);
  const [state, setState] = useState<ArenaState | null>(null);
  const [seconds, setSeconds] = useState(ARENA_SECONDS);
  const [result, setResult] = useState<ArenaRunResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const saved = useRef(false);

  function begin(rows: ArenaItem[]) {
    saved.current = false;
    setQuestions(rows);
    setState(startArena(rows));
    setSeconds(ARENA_SECONDS);
    setResult(null);
  }

  useEffect(() => {
    arenaApi
      .questions(10)
      .then(begin)
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : "题目加载失败"),
      );
  }, []);

  // 倒计时
  const finished = state?.finished ?? true;
  useEffect(() => {
    if (finished) return;
    const timer = window.setInterval(() => {
      setSeconds((value) => Math.max(value - 1, 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [finished]);

  useEffect(() => {
    if (seconds === 0) {
      setState((previous) => (previous ? finishByTime(previous) : previous));
    }
  }, [seconds]);

  // 结算：只在第一次结束时提交
  useEffect(() => {
    if (!state || !state.finished || saved.current) return;
    saved.current = true;
    const payload = {
      correct: state.correct,
      total: state.questions.length,
      best_combo: state.bestCombo,
      duration_ms: Math.max(0, (ARENA_SECONDS - seconds) * 1000),
    };
    arenaApi
      .saveRun(payload)
      .then((run) => {
        setResult(run);
        window.dispatchEvent(new Event("learnloop:pet-refresh"));
      })
      .catch(() => setResult(null));
  }, [state, seconds]);

  if (error) {
    return (
      <div className="card px-6 py-10 text-center text-sm text-ink-500">
        {error}
      </div>
    );
  }

  if (!state || questions === null) {
    return (
      <div className="card px-6 py-14 text-center text-sm text-ink-400">
        正在抽取题目…
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <div className="card px-6 py-14 text-center">
        <p className="text-sm text-ink-700">还没有可以闯关的错题</p>
        <p className="mt-1 text-xs text-ink-400">
          去学科的错题本录一道，或者让 AI 生成几道变式题
        </p>
        <Link to="/subjects" className="btn btn-soft mt-4">
          去错题本
        </Link>
      </div>
    );
  }

  if (state.finished) {
    const total = state.questions.length;
    return (
      <div className="mx-auto max-w-md">
        <div className="card p-6 text-center">
          <div className="text-xs text-ink-400">本局结束</div>
          <div className="mt-2 text-3xl font-bold text-ink-950">
            {state.correct} / {total}
          </div>
          <div className="mt-1 text-xs text-ink-500">
            最高连击 {state.bestCombo}
            {result ? ` · 精灵 +${result.awarded}` : ""}
          </div>

          <div className="mt-5 flex justify-center gap-2">
            <button
              className="btn btn-soft"
              onClick={() => {
                setState(null);
                setQuestions(null);
                arenaApi.questions(10).then(begin).catch(() => setError("题目加载失败"));
              }}
            >
              再来一局
            </button>
            <Link to="/" className="btn btn-soft">
              回主页
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const question = currentQuestion(state)!;

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-3 text-sm text-ink-500">
          <span aria-label={`剩余 ${state.lives} 条命`}>
            {"❤️".repeat(state.lives)}
            <span className="text-ink-300">{"🤍".repeat(3 - state.lives)}</span>
          </span>
          <span className="text-xs">连击 ×{state.combo}</span>
        </div>
        <div className="text-sm text-ink-500">
          {state.index + 1} / {state.questions.length} · {seconds}s
        </div>
      </header>

      <div className="card p-6">
        <div className="text-xs text-ink-400">第 {state.index + 1} 题</div>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink-900">
          {question.question}
        </p>

        {question.knowledge_points.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {question.knowledge_points.map((point) => (
              <span key={point} className="chip">
                {point}
              </span>
            ))}
          </div>
        )}

        {state.revealed ? (
          <div className="mt-4 rounded-xl bg-paper-50 px-4 py-3">
            <div className="text-[11px] text-ink-400">参考答案</div>
            <p className="mt-1 whitespace-pre-wrap text-sm text-ink-800">
              {question.answer || "这道题还没有录入答案"}
            </p>
          </div>
        ) : null}

        <div className="mt-5 flex gap-2">
          {!state.revealed ? (
            <button
              className="btn btn-soft flex-1"
              onClick={() => setState((previous) => previous && reveal(previous))}
            >
              看答案
            </button>
          ) : (
            <>
              <button
                className="btn btn-soft flex-1"
                onClick={() => setState((previous) => previous && judge(previous, true))}
              >
                答对了
              </button>
              <button
                className="btn btn-soft flex-1 !text-red-600"
                onClick={() => setState((previous) => previous && judge(previous, false))}
              >
                答错了
              </button>
            </>
          )}
        </div>
      </div>

      <p className="text-center text-[11px] text-ink-400">
        翻牌自评：诚实一点，这个分数只对你自己有意义
      </p>
    </div>
  );
}

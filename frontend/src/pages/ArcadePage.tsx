import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { arcadeApi } from "../lib/api";
import { buildDeck, isMatch, shuffle, type DeckCard } from "../lib/arcade";
import type { ArcadeRound } from "../types";

type Mode = "memory" | "odd";

function MemoryGame() {
  const [deck, setDeck] = useState<DeckCard[] | null>(null);
  const [flipped, setFlipped] = useState<string[]>([]);
  const [matched, setMatched] = useState<string[]>([]);
  const [locked, setLocked] = useState(false);
  const [moves, setMoves] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    arcadeApi
      .pairs(8)
      .then((rows) => setDeck(shuffle(buildDeck(rows))))
      .catch(() => setError("题目加载失败"));
  }, []);

  function flipCard(card: DeckCard) {
    if (!deck || locked) return;
    if (flipped.includes(card.id) || matched.includes(card.id)) return;

    const next = [...flipped, card.id];
    setFlipped(next);
    if (next.length < 2) return;

    setMoves((value) => value + 1);
    const [first, second] = next.map(
      (id) => deck.find((item) => item.id === id)!,
    );

    if (isMatch(first, second)) {
      setMatched((previous) => [...previous, first.id, second.id]);
      setFlipped([]);
      return;
    }

    setLocked(true);
    window.setTimeout(() => {
      setFlipped([]);
      setLocked(false);
    }, 700);
  }

  if (error) return <p className="text-sm text-ink-500">{error}</p>;
  if (!deck) return <p className="text-sm text-ink-400">正在洗牌…</p>;
  if (deck.length === 0) {
    return (
      <div className="py-8 text-center">
        <p className="text-sm text-ink-700">还没有可以配对的错题</p>
        <p className="mt-1 text-xs text-ink-400">
          错题需要带一个知识点，才能和题干配上对
        </p>
        <Link to="/subjects" className="btn btn-soft mt-4">
          去错题本
        </Link>
      </div>
    );
  }

  const done = matched.length === deck.length;

  return (
    <div>
      <div className="mb-3 flex items-center justify-between text-xs text-ink-400">
        <span>
          已配对 {matched.length / 2} / {deck.length / 2}
        </span>
        <span>翻了 {moves} 次</span>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {deck.map((card) => {
          const revealed = flipped.includes(card.id) || matched.includes(card.id);
          return (
            <button
              key={card.id}
              onClick={() => flipCard(card)}
              className={`flex h-24 items-center justify-center rounded-xl border px-2 text-center text-xs leading-snug transition-colors ${
                matched.includes(card.id)
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : revealed
                    ? "border-brand-200 bg-white text-ink-800"
                    : "border-paper-200 bg-paper-100 text-ink-300 hover:border-brand-200"
              }`}
            >
              {revealed ? card.text : "?"}
            </button>
          );
        })}
      </div>

      {done && (
        <p className="mt-4 text-center text-sm text-emerald-600">
          全部配对完成，用了 {moves} 次翻牌
        </p>
      )}
    </div>
  );
}

function OddGame() {
  const [rounds, setRounds] = useState<ArcadeRound[] | null>(null);
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    arcadeApi
      .odd(10)
      .then(setRounds)
      .catch(() => setRounds([]));
  }, []);

  if (!rounds) return <p className="text-sm text-ink-400">正在出题…</p>;
  if (rounds.length === 0) {
    return (
      <div className="py-8 text-center">
        <p className="text-sm text-ink-700">题目还不够</p>
        <p className="mt-1 text-xs text-ink-400">
          至少要有两个学科、每个学科三道错题才能玩
        </p>
        <Link to="/subjects" className="btn btn-soft mt-4">
          去错题本
        </Link>
      </div>
    );
  }

  if (index >= rounds.length) {
    return (
      <div className="py-6 text-center">
        <div className="text-3xl font-bold text-ink-950">
          {score} / {rounds.length}
        </div>
        <p className="mt-1 text-xs text-ink-400">点中的异类数量</p>
        <button
          className="btn btn-soft mt-4"
          onClick={() => {
            setIndex(0);
            setScore(0);
            setPicked(null);
            arcadeApi.odd(10).then(setRounds).catch(() => setRounds([]));
          }}
        >
          再来一局
        </button>
      </div>
    );
  }

  const round = rounds[index];

  return (
    <div>
      <div className="mb-3 flex items-center justify-between text-xs text-ink-400">
        <span>
          {index + 1} / {rounds.length}
        </span>
        <span>点中 {score}</span>
      </div>

      <p className="mb-3 text-sm text-ink-600">
        哪一张不属于同一学科？
      </p>

      <div className="grid grid-cols-2 gap-2">
        {round.cards.map((card) => {
          const chosen = picked === card.key;
          const correct = card.key === round.answer_key;
          const tone = !picked
            ? "border-paper-200 bg-white hover:border-brand-200"
            : correct
              ? "border-emerald-300 bg-emerald-50 text-emerald-700"
              : chosen
                ? "border-red-300 bg-red-50 text-red-600"
                : "border-paper-200 bg-white text-ink-300";

          return (
            <button
              key={card.key}
              onClick={() => {
                if (picked) return;
                setPicked(card.key);
                if (correct) setScore((value) => value + 1);
                window.setTimeout(() => {
                  setPicked(null);
                  setIndex((value) => value + 1);
                }, 650);
              }}
              className={`h-20 rounded-xl border px-3 text-xs leading-snug transition-colors ${tone}`}
            >
              {card.text}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function ArcadePage() {
  const [mode, setMode] = useState<Mode>("memory");

  return (
    <div className="space-y-5">
      <header className="flex items-end justify-between gap-3">
        <div>
          <h1 className="page-title">游乐场</h1>
          <p className="mt-1.5 text-sm text-ink-400">
            用你自己的错题当牌面，不额外造题库
          </p>
        </div>
        <Link to="/" className="btn btn-soft hidden sm:inline-flex">
          回主页
        </Link>
      </header>

      <div className="flex gap-2">
        <button
          onClick={() => setMode("memory")}
          className={`rounded-full px-4 py-1.5 text-sm ${
            mode === "memory"
              ? "bg-brand-500 text-white"
              : "border border-paper-200 text-ink-600 hover:bg-paper-50"
          }`}
        >
          知识配对
        </button>
        <button
          onClick={() => setMode("odd")}
          className={`rounded-full px-4 py-1.5 text-sm ${
            mode === "odd"
              ? "bg-brand-500 text-white"
              : "border border-paper-200 text-ink-600 hover:bg-paper-50"
          }`}
        >
          找出异类
        </button>
      </div>

      <div className="card p-5">
        {mode === "memory" ? <MemoryGame /> : <OddGame />}
      </div>
    </div>
  );
}

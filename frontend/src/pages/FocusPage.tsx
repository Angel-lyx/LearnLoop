import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import { focusApi } from "../lib/api";
import {
  advance,
  formatClock,
  initialPomodoro,
  phaseLabel,
  toggleRunning,
  type Pomodoro,
} from "../lib/focus";
import type { FocusSummary } from "../types";

const NOISE = {
  rain: { label: "雨", type: "lowpass", freq: 900, gain: 0.06 },
  cafe: { label: "咖啡厅", type: "bandpass", freq: 500, gain: 0.05 },
  library: { label: "图书馆", type: "lowpass", freq: 300, gain: 0.04 },
} as const;

type NoiseKey = keyof typeof NOISE;

interface NoiseRig {
  ctx: AudioContext;
  source: AudioBufferSourceNode;
  gain: GainNode;
}

const WORK_MINUTES = 25;

export default function FocusPage() {
  const [state, setState] = useState<Pomodoro>(initialPomodoro);
  const [summary, setSummary] = useState<FocusSummary | null>(null);
  const [noise, setNoise] = useState<NoiseKey | "off">("off");
  const [toast, setToast] = useState<string | null>(null);

  const lastTick = useRef(Date.now());
  const previousPhase = useRef(state.phase);
  const noiseRig = useRef<NoiseRig | null>(null);
  const toastTimer = useRef<number | null>(null);

  useEffect(() => {
    focusApi
      .summary()
      .then(setSummary)
      .catch(() => setSummary(null));
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      const delta = now - lastTick.current;
      lastTick.current = now;
      setState((previous) => advance(previous, delta));
    }, 250);
    return () => window.clearInterval(timer);
  }, []);

  // 专注结束时落一条记录并加分
  useEffect(() => {
    if (previousPhase.current === "work" && state.phase !== "work") {
      void finishSession();
    }
    previousPhase.current = state.phase;
    // finishSession 每次渲染都会重建，这里只关心阶段变化
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase]);

  useEffect(() => {
    return () => {
      stopNoise();
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function showToast(text: string) {
    setToast(text);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }

  async function finishSession() {
    try {
      const result = await focusApi.finish(WORK_MINUTES);
      setSummary(await focusApi.summary());
      showToast(`记下 ${WORK_MINUTES} 分钟，精灵 +${result.awarded}`);
      window.dispatchEvent(new Event("learnloop:pet-refresh"));
    } catch {
      showToast("这次没记上，检查一下网络");
    }
  }

  function stopNoise() {
    const rig = noiseRig.current;
    if (!rig) return;
    try {
      rig.source.stop();
      void rig.ctx.close();
    } catch {
      // 已经关掉了，忽略
    }
    noiseRig.current = null;
  }

  function startNoise(key: NoiseKey) {
    stopNoise();
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return;

    const ctx = new Ctor();
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let index = 0; index < data.length; index += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[index] = last * 3.2;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = NOISE[key].type;
    filter.frequency.value = NOISE[key].freq;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(NOISE[key].gain, ctx.currentTime + 0.4);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();

    noiseRig.current = { ctx, source, gain };
  }

  function chooseNoise(key: NoiseKey | "off") {
    setNoise(key);
    if (key === "off") stopNoise();
    else startNoise(key);
  }

  const total = Math.max(state.completed, 1);
  const dots = Array.from({ length: 4 }, (_, index) => index < state.completed % 4);

  return (
    <div className="min-h-screen bg-[#171614] text-[#efe9dc]">
      <div className="mx-auto flex min-h-screen max-w-2xl flex-col px-5 py-6">
        <header className="flex items-center justify-between">
          <Link to="/" className="text-sm text-[#a9a297] hover:text-[#efe9dc]">
            ← 返回
          </Link>
          <span className="text-xs text-[#7d766c]">专注自习室</span>
        </header>

        <main className="flex flex-1 flex-col items-center justify-center gap-6">
          <div className="text-xs uppercase tracking-[0.4em] text-[#8b8378]">
            {phaseLabel(state.phase)} · 第 {total} 轮
          </div>

          <div className="font-mono text-[72px] font-light tabular-nums leading-none sm:text-[96px]">
            {formatClock(state.remainingMs)}
          </div>

          <div className="flex gap-1.5">
            {dots.map((filled, index) => (
              <span
                key={index}
                className={`h-1.5 w-6 rounded-full ${
                  filled ? "bg-[#e8b65b]" : "bg-[#3a352e]"
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                lastTick.current = Date.now();
                setState(toggleRunning);
              }}
              className="rounded-full bg-[#e8b65b] px-8 py-3 text-sm font-medium text-[#171614] transition-transform hover:scale-[1.03]"
            >
              {state.running ? "暂停" : "开始"}
            </button>
            <button
              onClick={() => {
                setState(initialPomodoro());
                lastTick.current = Date.now();
                previousPhase.current = "work";
              }}
              className="rounded-full border border-[#3a352e] px-5 py-3 text-sm text-[#a9a297] hover:border-[#5a5145]"
            >
              重置
            </button>
          </div>

          <div className="mt-2 flex items-center gap-2 text-xs text-[#8b8378]">
            <span>白噪音</span>
            {(Object.keys(NOISE) as NoiseKey[]).map((key) => (
              <button
                key={key}
                onClick={() => chooseNoise(noise === key ? "off" : key)}
                className={`rounded-full px-3 py-1 transition-colors ${
                  noise === key
                    ? "bg-[#e8b65b]/20 text-[#e8b65b]"
                    : "border border-[#3a352e] text-[#a9a297] hover:border-[#5a5145]"
                }`}
              >
                {NOISE[key].label}
              </button>
            ))}
            <button
              onClick={() => chooseNoise("off")}
              className={`rounded-full px-3 py-1 ${
                noise === "off"
                  ? "text-[#5a5145]"
                  : "text-[#a9a297] hover:text-[#efe9dc]"
              }`}
            >
              关
            </button>
          </div>
        </main>

        <footer className="flex items-end justify-between text-xs text-[#7d766c]">
          <div>
            {summary
              ? `今日 ${summary.today_minutes} 分钟 · ${summary.today_sessions} 个番茄 · 连续 ${summary.streak_days} 天`
              : "还没有专注记录"}
          </div>
          <div className="flex gap-0.5" aria-hidden>
            {Array.from({ length: Math.min(summary?.today_sessions ?? 0, 8) }).map(
              (_, index) => (
                <span key={index} className="text-base">
                  🌱
                </span>
              ),
            )}
          </div>
        </footer>
      </div>

      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 rounded-full bg-[#efe9dc] px-4 py-2 text-xs text-[#171614] shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

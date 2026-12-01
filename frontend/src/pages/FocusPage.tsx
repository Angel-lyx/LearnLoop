import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { focusApi } from "../lib/api";
import {
  DEFAULT_MINUTES,
  MAX_MINUTES,
  MIN_MINUTES,
  clampMinutes,
  countableMinutes,
  createCountdown,
  createStopwatch,
  formatClock,
  tickCountdown,
  tickStopwatch,
  type Countdown,
  type Stopwatch,
} from "../lib/focus";
import { usePlayerStore } from "../stores/playerStore";
import type { FocusSummary, RoomState } from "../types";

type Mode = "countdown" | "stopwatch";

const MINUTES_KEY = "learnloop.focus.minutes";
const STATUS_TEXT: Record<RoomState["members"][number]["status"], string> = {
  focus: "专注中",
  break: "休息中",
  idle: "在场",
};

function readMinutes(): number {
  try {
    const raw = window.localStorage.getItem(MINUTES_KEY);
    return raw ? clampMinutes(Number(raw)) : DEFAULT_MINUTES;
  } catch {
    return DEFAULT_MINUTES;
  }
}

export default function FocusPage() {
  const [params] = useSearchParams();
  const [mode, setMode] = useState<Mode>("countdown");
  const [minutes, setMinutes] = useState(readMinutes);
  const [countdown, setCountdown] = useState<Countdown>(() =>
    createCountdown(readMinutes()),
  );
  const [stopwatch, setStopwatch] = useState<Stopwatch>(createStopwatch);
  const [summary, setSummary] = useState<FocusSummary | null>(null);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [codeInput, setCodeInput] = useState(params.get("room") ?? "");
  const [roomError, setRoomError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const lastTick = useRef(Date.now());
  const recorded = useRef(false);
  const toastTimer = useRef<number | null>(null);
  const joinedCode = params.get("room");

  const tracks = usePlayerStore((state) => state.tracks);
  const currentId = usePlayerStore((state) => state.currentId);
  const playing = usePlayerStore((state) => state.playing);
  const volume = usePlayerStore((state) => state.volume);
  const loadMusic = usePlayerStore((state) => state.load);
  const toggleMusic = usePlayerStore((state) => state.toggle);
  const nextTrack = usePlayerStore((state) => state.next);
  const setVolume = usePlayerStore((state) => state.setVolume);

  const running =
    mode === "countdown" ? countdown.running : stopwatch.running;

  useEffect(() => {
    focusApi
      .summary()
      .then(setSummary)
      .catch(() => setSummary(null));
    void loadMusic();
  }, [loadMusic]);

  useEffect(() => {
    try {
      window.localStorage.setItem(MINUTES_KEY, String(minutes));
    } catch {
      // 存不了就只影响下次默认值
    }
  }, [minutes]);

  // 统一走表：每 250ms 用真实时间差推进，切标签页不漂移
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      const delta = now - lastTick.current;
      lastTick.current = now;
      if (mode === "countdown") {
        setCountdown((previous) => tickCountdown(previous, delta));
      } else {
        setStopwatch((previous) => tickStopwatch(previous, delta));
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [mode]);

  // 倒计时归零：记一次并提示
  useEffect(() => {
    if (countdown.running || countdown.remainingMs > 0) return;
    if (countdown.durationMs <= 0 || recorded.current) return;
    recorded.current = true;
    void recordSession(countdown.durationMs / 60_000);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countdown]);

  // 进房：URL 带 ?room= 时自动加入
  useEffect(() => {
    if (!joinedCode) return;
    focusApi
      .joinRoom(joinedCode)
      .then(setRoom)
      .catch(() =>
        setRoomError("进不去这个自习室，确认邀请码是否还有效"),
      );
  }, [joinedCode]);

  // 心跳：每 15 秒上报一次状态，顺便拿到房间里的最新情况
  useEffect(() => {
    if (!room) return;
    const send = async () => {
      try {
        const next = await focusApi.heartbeat(
          room.code,
          running ? "focus" : "idle",
        );
        setRoom(next);
      } catch {
        setRoom(null);
        setRoomError("自习室已关闭或连接断了");
      }
    };
    void send();
    const timer = window.setInterval(send, 15_000);
    return () => window.clearInterval(timer);
    // 只在房间或运行状态变化时重排
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.code, running]);

  useEffect(
    () => () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  function showToast(text: string) {
    setToast(text);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }

  async function recordSession(mins: number) {
    const safe = clampMinutes(mins);
    try {
      const result = await focusApi.finish(safe);
      setSummary(await focusApi.summary());
      showToast(`记下 ${safe} 分钟，精灵 +${result.awarded}`);
      window.dispatchEvent(new Event("learnloop:pet-refresh"));
    } catch {
      showToast("这次没记上，检查一下网络");
    }
  }

  function startOrPause() {
    lastTick.current = Date.now();
    if (mode === "countdown") {
      if (!countdown.running && countdown.remainingMs === 0) {
        recorded.current = false;
        setCountdown({ ...createCountdown(minutes), running: true });
        return;
      }
      recorded.current = false;
      setCountdown({ ...countdown, running: !countdown.running });
      return;
    }
    setStopwatch({ ...stopwatch, running: !stopwatch.running });
  }

  function resetTimer() {
    recorded.current = false;
    lastTick.current = Date.now();
    if (mode === "countdown") {
      setCountdown(createCountdown(minutes));
    } else {
      setStopwatch(createStopwatch());
    }
  }

  function finishStopwatch() {
    const mins = countableMinutes(stopwatch.elapsedMs);
    if (mins === 0) {
      showToast(`不足 ${MIN_MINUTES} 分钟，这次不计入`);
      return;
    }
    setStopwatch(createStopwatch());
    void recordSession(mins);
  }

  async function createRoom() {
    setRoomError(null);
    try {
      setRoom(await focusApi.createRoom("我的自习室"));
    } catch {
      setRoomError("创建失败，稍后再试");
    }
  }

  async function joinRoom() {
    const code = codeInput.trim().toUpperCase();
    if (!code) return;
    setRoomError(null);
    try {
      setRoom(await focusApi.joinRoom(code));
    } catch {
      setRoomError("邀请码不对，或者自习室已经关闭");
    }
  }

  async function copyInvite() {
    if (!room) return;
    const link = `${window.location.origin}/focus?room=${room.code}`;
    try {
      await navigator.clipboard.writeText(link);
      showToast("邀请链接已复制，发给同学即可");
    } catch {
      showToast(`邀请码：${room.code}`);
    }
  }

  async function leaveRoom() {
    if (!room) return;
    try {
      await focusApi.closeRoom(room.code);
    } catch {
      // 不是房主就只是退出，不影响别人
    }
    setRoom(null);
    setCodeInput("");
  }

  const clock =
    mode === "countdown"
      ? formatClock(countdown.remainingMs)
      : formatClock(stopwatch.elapsedMs);
  const current = tracks.find((track) => track.id === currentId);

  return (
    <div className="min-h-screen bg-[#171614] text-[#efe9dc]">
      <div className="mx-auto flex min-h-screen max-w-3xl flex-col px-5 py-6">
        <header className="flex items-center justify-between">
          <Link to="/" className="text-sm text-[#a9a297] hover:text-[#efe9dc]">
            ← 返回
          </Link>
          <span className="text-xs text-[#7d766c]">专注自习室</span>
        </header>

        <main className="flex flex-1 flex-col items-center justify-center gap-5 py-6">
          <div className="flex gap-2 text-xs">
            {(["countdown", "stopwatch"] as Mode[]).map((item) => (
              <button
                key={item}
                onClick={() => {
                  setMode(item);
                  lastTick.current = Date.now();
                }}
                className={`rounded-full px-4 py-1.5 ${
                  mode === item
                    ? "bg-[#e8b65b] text-[#171614]"
                    : "border border-[#3a352e] text-[#a9a297]"
                }`}
              >
                {item === "countdown" ? "倒计时" : "正计时"}
              </button>
            ))}
          </div>

          <div className="font-mono text-[68px] font-light tabular-nums leading-none sm:text-[92px]">
            {clock}
          </div>

          {mode === "countdown" && (
            <div className="flex items-center gap-2 text-xs text-[#a9a297]">
              <button
                onClick={() => setMinutes((value) => clampMinutes(value - 5))}
                className="h-7 w-7 rounded-full border border-[#3a352e]"
                aria-label="减少 5 分钟"
              >
                −
              </button>
              <span className="w-16 text-center">{minutes} 分钟</span>
              <button
                onClick={() => setMinutes((value) => clampMinutes(value + 5))}
                className="h-7 w-7 rounded-full border border-[#3a352e]"
                aria-label="增加 5 分钟"
              >
                +
              </button>
              <span className="ml-1 text-[#5f584e]">
                {MIN_MINUTES}–{MAX_MINUTES}
              </span>
            </div>
          )}

          <div className="flex items-center gap-3">
            <button
              onClick={startOrPause}
              className="rounded-full bg-[#e8b65b] px-8 py-3 text-sm font-medium text-[#171614] transition-transform hover:scale-[1.03]"
            >
              {running ? "暂停" : "开始"}
            </button>
            <button
              onClick={mode === "countdown" ? resetTimer : finishStopwatch}
              className="rounded-full border border-[#3a352e] px-5 py-3 text-sm text-[#a9a297] hover:border-[#5a5145]"
            >
              {mode === "countdown" ? "重置" : "记录"}
            </button>
          </div>

          <div className="text-xs text-[#7d766c]">
            {summary
              ? `今日 ${summary.today_minutes} 分钟 · ${summary.today_sessions} 次 · 连续 ${summary.streak_days} 天`
              : "还没有专注记录"}
          </div>
        </main>

        <section className="rounded-2xl border border-[#2e2a24] bg-[#1d1b18] p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs text-[#a9a297]">一起自习</h2>
            {room && (
              <span className="font-mono text-xs tracking-[0.2em] text-[#e8b65b]">
                {room.code}
              </span>
            )}
          </div>

          {room ? (
            <>
              <ul className="mt-2 space-y-1">
                {room.members.map((member) => (
                  <li
                    key={member.username}
                    className="flex items-center justify-between text-xs text-[#cfc7b8]"
                  >
                    <span>
                      {member.username}
                      {member.is_owner ? " · 房主" : ""}
                    </span>
                    <span className="text-[#8b8378]">
                      {STATUS_TEXT[member.status]} · {member.minutes_today} 分钟
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex gap-2">
                <button
                  onClick={() => void copyInvite()}
                  className="rounded-lg bg-[#e8b65b] px-3 py-1.5 text-xs font-medium text-[#171614]"
                >
                  复制邀请链接
                </button>
                <button
                  onClick={() => void leaveRoom()}
                  className="rounded-lg border border-[#3a352e] px-3 py-1.5 text-xs text-[#a9a297]"
                >
                  退出
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="mt-2 flex flex-wrap gap-2">
                <input
                  value={codeInput}
                  onChange={(event) => setCodeInput(event.target.value.toUpperCase())}
                  placeholder="输入 6 位邀请码"
                  maxLength={6}
                  className="min-w-0 flex-1 rounded-lg border border-[#3a352e] bg-transparent px-3 py-1.5 text-xs tracking-widest text-[#efe9dc] outline-none focus:border-[#e8b65b]"
                />
                <button
                  onClick={() => void joinRoom()}
                  className="rounded-lg border border-[#e8b65b] px-3 py-1.5 text-xs text-[#e8b65b]"
                >
                  加入
                </button>
                <button
                  onClick={() => void createRoom()}
                  className="rounded-lg bg-[#e8b65b] px-3 py-1.5 text-xs font-medium text-[#171614]"
                >
                  创建自习室
                </button>
              </div>
              <p className="mt-2 text-[11px] text-[#6c655a]">
                房间只共享「在场状态和今日时长」，不会看到对方的资料内容。
              </p>
            </>
          )}

          {roomError && (
            <p className="mt-2 text-[11px] text-red-400">{roomError}</p>
          )}
        </section>

        <section className="mt-3 flex items-center gap-3 rounded-2xl border border-[#2e2a24] bg-[#1d1b18] px-4 py-3">
          <span className="text-xs text-[#a9a297]">音乐</span>
          <span className="min-w-0 flex-1 truncate text-xs text-[#cfc7b8]">
            {current ? current.name : "还没有音乐，去主页右下角上传"}
          </span>
          <button
            onClick={toggleMusic}
            aria-label={playing ? "暂停音乐" : "播放音乐"}
            className="text-sm text-[#e8b65b]"
          >
            {playing ? "⏸" : "▶"}
          </button>
          <button
            onClick={() => void nextTrack()}
            aria-label="下一首"
            className="text-sm text-[#a9a297]"
          >
            ⏭
          </button>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={volume}
            onChange={(event) => setVolume(Number(event.target.value))}
            aria-label="音量"
            className="w-16 accent-[#e8b65b]"
          />
        </section>
      </div>

      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 rounded-full bg-[#efe9dc] px-4 py-2 text-xs text-[#171614] shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

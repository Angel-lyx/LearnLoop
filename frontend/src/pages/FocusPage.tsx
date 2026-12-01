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
import { SCENES, dailySceneIndex, sceneAt } from "../lib/focusScenes";
import { NOISE_LABELS, NoisePlayer, type NoiseKind } from "../lib/noise";
import { firstDroppedFile, pastedImageFile } from "../lib/dnd";
import {
  clearRoomCode,
  readSavedRoomCode,
  saveRoomCode,
} from "../lib/roomMemory";
import { usePlayerStore } from "../stores/playerStore";
import type { FocusSummary, RoomMessage, RoomState } from "../types";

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

function formatSize(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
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
  const [sceneIndex, setSceneIndex] = useState(() => dailySceneIndex(new Date()));
  const [room, setRoom] = useState<RoomState | null>(null);
  const [codeInput, setCodeInput] = useState(params.get("room") ?? "");
  const [roomError, setRoomError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [noise, setNoise] = useState<NoiseKind | "off">("off");
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement | null>(null);
  /** 连续心跳失败次数：偶发抖动不该把人踢出房间 */
  const hbFailed = useRef(0);
  /** 防止自动重连并发触发 */
  const restoring = useRef(false);

  const lastTick = useRef(Date.now());
  const recorded = useRef(false);
  const toastTimer = useRef<number | null>(null);
  const noiseRef = useRef<NoisePlayer | null>(null);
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
  const scene = sceneAt(sceneIndex);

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
      // 存不了只影响下次默认值
    }
  }, [minutes]);

  // 统一走表：250ms 一跳，用真实时间差校正漂移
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

  // 倒计时归零：记一次
  useEffect(() => {
    if (countdown.running || countdown.remainingMs > 0) return;
    if (countdown.durationMs <= 0 || recorded.current) return;
    recorded.current = true;
    void recordSession(countdown.durationMs / 60_000);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countdown]);

  // 带 ?room= 进入 → 用网址参数；否则用本地记住的；都没有就问后端要
  useEffect(() => {
    if (joinedCode) {
      void restoreRoom(joinedCode, true);
      return;
    }
    const saved = readSavedRoomCode();
    if (saved) {
      void restoreRoom(saved, false);
      return;
    }
    // 换设备或隧道换了域名时，本地是空的，靠账号上的记录找回来
    focusApi
      .lastRoom()
      .then((state) => {
        if (state.code) void restoreRoom(state.code, false);
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joinedCode]);

  // 被心跳踢下线、或页面从后台切回来时，用记住的房间自动重连
  useEffect(() => {
    if (room) return;
    const saved = readSavedRoomCode();
    if (!saved) return;
    let tries = 0;
    const timer = window.setInterval(() => {
      tries += 1;
      if (tries > 3) {
        window.clearInterval(timer);
        clearRoomCode();
        setRoomError("上次的自习室已经不在了，重新输一次邀请码吧");
        return;
      }
      void restoreRoom(saved, false);
    }, 1500);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room]);

  // 每 15 秒心跳一次，同时拉回房间最新状态
  useEffect(() => {
    if (!room) return;
    const send = async () => {
      try {
        setRoom(await focusApi.heartbeat(room.code, running ? "focus" : "idle"));
        hbFailed.current = 0;
      } catch {
        // 偶尔一次失败（切网络、隧道抖动）不该直接把人踢出房间
        hbFailed.current += 1;
        if (hbFailed.current >= 3) {
          hbFailed.current = 0;
          setRoom(null);
          setRoomError("自习室已关闭或连接断了");
        }
      }
    };
    void send();
    const timer = window.setInterval(send, 15_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.code, running]);

  useEffect(
    () => () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
      noiseRef.current?.stop();
    },
    [],
  );

  const NOISE_CYCLE: (NoiseKind | "off")[] = [
    "off",
    "rain",
    "cafe",
    "library",
  ];

  function cycleNoise() {
    const index = NOISE_CYCLE.indexOf(noise);
    const next = NOISE_CYCLE[(index + 1) % NOISE_CYCLE.length];
    setNoise(next);
    if (!noiseRef.current) noiseRef.current = new NoisePlayer();
    if (next === "off") noiseRef.current.stop();
    else noiseRef.current.start(next);
  }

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
      const joined = await focusApi.joinRoom(code);
      setRoom(joined);
      saveRoomCode(joined.code);
    } catch {
      setRoomError("邀请码不对，或者自习室已经关闭");
    }
  }

  /** 自动回到房间：来自网址参数时失败就提示，来自记忆时失败交给重试逻辑处理 */
  async function restoreRoom(code: string, fromUrl: boolean) {
    if (restoring.current) return;
    restoring.current = true;
    try {
      const joined = await focusApi.joinRoom(code);
      setRoom(joined);
      saveRoomCode(joined.code);
      setRoomError(null);
    } catch {
      if (fromUrl) {
        setRoomError("进不去这个自习室，确认邀请码是否还有效");
      }
    } finally {
      restoring.current = false;
    }
  }

  // 房间里每 4 秒拉一次聊天记录
  useEffect(() => {
    if (!room) {
      setMessages([]);
      return;
    }

    let alive = true;
    const load = async () => {
      try {
        const rows = await focusApi.messages(room.code);
        if (alive) setMessages(rows);
      } catch {
        // 掉线时保留上一条消息，不打断阅读
      }
    };

    void load();
    const timer = window.setInterval(load, 4000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.code]);

  async function sendChat() {
    const text = chatInput.trim();
    if (!text || !room || sending) return;

    setSending(true);
    try {
      await focusApi.sendMessage(room.code, text);
      setChatInput("");
      setMessages(await focusApi.messages(room.code));
    } catch {
      showToast("消息没发出去，稍后再试");
    } finally {
      setSending(false);
    }
  }

  async function sendFile(file: File) {
    if (!room || uploading) return;
    setUploading(true);
    try {
      await focusApi.uploadFile(room.code, file);
      setMessages(await focusApi.messages(room.code));
    } catch {
      showToast("附件没发出去：图片限 5MB、文档限 20MB，且只能是常见格式");
    } finally {
      setUploading(false);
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
    clearRoomCode();
    setRoom(null);
    setCodeInput("");
  }

  const clock =
    mode === "countdown"
      ? formatClock(countdown.remainingMs)
      : formatClock(stopwatch.elapsedMs);
  const current = tracks.find((track) => track.id === currentId);

  return (
    <div
      className="min-h-screen text-ink-900"
      style={{
        background:
          "radial-gradient(900px 420px at 78% -10%, rgba(255,240,210,.9), transparent 60%), linear-gradient(180deg, #faf7ef, #f4efe3)",
      }}
    >
      <div className="mx-auto max-w-6xl px-6 py-6">
        <header className="flex items-center justify-between text-[13px] text-ink-400">
          <Link to="/" className="hover:text-ink-700">
            ← 返回
          </Link>
          <span>专注自习室</span>
        </header>

        <main className="mt-8 grid items-center gap-10 lg:grid-cols-[320px_1fr] lg:gap-24">
          {/* 封面 */}
          <div className="mx-auto w-[280px] lg:mx-0 lg:w-[320px]">
            <div style={{ perspective: "1400px" }}>
              <div className="relative h-[426px]">
                <div className="absolute inset-0 translate-y-3.5 rounded-md bg-[#e9dfca]" />
                <div
                  className="absolute inset-0 overflow-hidden bg-white"
                  style={{
                    borderRadius: "4px 10px 10px 4px",
                    transform: "rotateY(-11deg) rotateX(2.5deg)",
                    transformOrigin: "left center",
                    boxShadow:
                      "-2px 2px 0 rgba(255,255,255,.6), 0 26px 44px -26px rgba(70,52,30,.75), 0 54px 70px -50px rgba(70,52,30,.6)",
                  }}
                >
                  {scene ? (
                    <img
                      src={scene}
                      alt="今日一图"
                      className="h-full w-full bg-[#f1e9d8] object-contain"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center bg-[#f1e8d6] text-xs text-ink-400">
                      把图片放进 assets/focus/posters
                    </div>
                  )}
                  <span className="absolute inset-y-0 left-0 w-4 bg-gradient-to-r from-[rgba(40,30,18,0.42)] to-transparent" />
                  <span className="absolute inset-y-2 right-0 w-[7px] bg-[repeating-linear-gradient(90deg,#fffdf6_0_2px,#ece2cd_2px_3px)]" />
                </div>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-between text-[12px] text-ink-400">
              <span>
                今日一图 · {SCENES.length ? sceneIndex % SCENES.length + 1 : 0} /{" "}
                {SCENES.length || 0}
              </span>
              <button
                onClick={() => setSceneIndex((value) => value + 1)}
                className="rounded-full border border-[#e5ddca] bg-white/80 px-3 py-1 text-[12px] text-ink-500 hover:border-[#d8cbb0]"
              >
                换一张
              </button>
            </div>
          </div>

          {/* 计时 */}
          <div className="lg:pl-28">
            <div className="text-[11px] uppercase tracking-[0.32em] text-ink-400">
              Focus · 专注计时
            </div>

            <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <span className="font-mono text-[64px] font-light leading-none tabular-nums text-ink-950 sm:text-[92px]">
                {clock}
              </span>
              <span className="text-sm text-ink-400">
                {mode === "countdown" ? `${minutes} 分钟` : "正计时"}
              </span>
            </div>

            <div className="mt-6 flex gap-2">
              {(["countdown", "stopwatch"] as Mode[]).map((item) => (
                <button
                  key={item}
                  onClick={() => {
                    setMode(item);
                    lastTick.current = Date.now();
                  }}
                  className={`rounded-full border px-4 py-2 text-[13px] transition-colors ${
                    mode === item
                      ? "border-[#e0ae57] bg-[#e0ae57] font-semibold text-[#3a2f1c]"
                      : "border-[#e5ddca] bg-white/80 text-ink-500 hover:border-[#d8cbb0]"
                  }`}
                >
                  {item === "countdown" ? "倒计时" : "正计时"}
                </button>
              ))}
            </div>

            {mode === "countdown" && (
              <div className="mt-4 flex items-center gap-3 text-[13px] text-ink-400">
                <button
                  onClick={() => setMinutes((value) => clampMinutes(value - 5))}
                  aria-label="减少 5 分钟"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[#e5ddca] bg-white/80 text-ink-500"
                >
                  −
                </button>
                <span className="w-16 text-center font-medium text-ink-700">
                  {minutes} 分钟
                </span>
                <button
                  onClick={() => setMinutes((value) => clampMinutes(value + 5))}
                  aria-label="增加 5 分钟"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[#e5ddca] bg-white/80 text-ink-500"
                >
                  +
                </button>
                <span className="text-[#a89c87]">
                  {MIN_MINUTES}–{MAX_MINUTES}
                </span>
              </div>
            )}

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                onClick={startOrPause}
                className="rounded-full bg-[#e0ae57] px-8 py-3.5 text-[15px] font-semibold text-[#3a2f1c] shadow-[0_12px_22px_-14px_rgba(200,150,60,.9)] transition-transform hover:scale-[1.02]"
              >
                {running ? "暂停" : mode === "countdown" ? "开始专注" : "开始计时"}
              </button>
              <button
                onClick={mode === "countdown" ? resetTimer : finishStopwatch}
                className="rounded-full border border-[#e5ddca] bg-white/85 px-6 py-3.5 text-[15px] text-ink-500 hover:border-[#d8cbb0]"
              >
                {mode === "countdown" ? "重置" : "记录"}
              </button>
            </div>

            <div className="mt-5 flex flex-wrap gap-5 text-[12px] text-ink-400">
              <span>
                今日 <b className="text-ink-700">{summary?.today_minutes ?? 0}</b> 分钟
              </span>
              <span>
                <b className="text-ink-700">{summary?.today_sessions ?? 0}</b> 次
              </span>
              <span>
                连续 <b className="text-ink-700">{summary?.streak_days ?? 0}</b> 天
              </span>
            </div>
          </div>
        </main>

        {/* 自习室 */}
        <section className="mt-10 rounded-2xl border border-[#e5ddca] bg-white/85 p-5 shadow-[0_24px_44px_-40px_rgba(90,70,45,.5)]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[14px] font-semibold text-ink-950">一起自习</h2>
              <p className="mt-1 text-[12px] text-ink-400">
                {room
                  ? `${room.members.length} 人在场 · 只共享专注状态与时长`
                  : "创建一间，或用 6 位邀请码加入；只共享在场状态和今日时长"}
              </p>
            </div>
            {room && (
              <span className="rounded-lg border border-dashed border-[#e6cf9a] bg-[#fdf6e4] px-3 py-1.5 font-mono text-[15px] tracking-[0.28em] text-[#b8862f]">
                {room.code}
              </span>
            )}
          </div>

          {room ? (
            <>
              <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                {room.members.map((member) => (
                  <div
                    key={member.username}
                    className="flex items-center justify-between rounded-xl border border-[#eee7d6] bg-[#faf6ec] px-3.5 py-2.5 text-[13px]"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="grid h-6 w-6 place-items-center rounded-full bg-[#f3e3c2] text-[11px] text-[#8a6a2c]">
                        {member.username.slice(0, 1).toUpperCase()}
                      </span>
                      <span className="truncate text-ink-800">
                        {member.username}
                        {member.is_owner ? " · 房主" : ""}
                      </span>
                    </span>
                    <span className="ml-3 shrink-0 text-[12px] text-ink-400">
                      {STATUS_TEXT[member.status]} · {member.minutes_today} 分钟
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  onClick={() => void copyInvite()}
                  className="rounded-lg bg-[#e0ae57] px-3.5 py-2 text-[12px] font-semibold text-[#3a2f1c]"
                >
                  复制邀请链接
                </button>
                <button
                  onClick={() => void leaveRoom()}
                  className="rounded-lg border border-[#e5ddca] bg-white px-3.5 py-2 text-[12px] text-ink-500"
                >
                  退出
                </button>
              </div>

              <div
                className={`mt-4 rounded-lg border-t border-dashed pt-3 transition ${
                  dragging
                    ? "border-[#e0ae57] bg-[#fdf6e8] ring-2 ring-[#e0ae57]/40"
                    : "border-[#e5ddca]"
                }`}
                onDragOver={(event) => {
                  if (!room) return;
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(event) => {
                  if (!room) return;
                  event.preventDefault();
                  setDragging(false);
                  const file = firstDroppedFile(event.dataTransfer);
                  if (file) void sendFile(file);
                }}
              >
                <div className="flex items-center justify-between text-[12px] text-ink-400">
                  <span>聊天</span>
                  <span>{dragging ? "松手就发送" : `${messages.length} 条`}</span>
                </div>

                <div className="mt-2 max-h-40 space-y-1.5 overflow-auto pr-1">
                  {messages.length === 0 ? (
                    <p className="text-[12px] text-ink-400">
                      还没有人说话，打个招呼吧
                    </p>
                  ) : (
                    messages.map((message) => (
                      <div key={message.id} className="text-[12px] leading-relaxed">
                        <span className="text-ink-400">{message.username}：</span>
                        {message.kind === "image" && room ? (
                          <a
                            href={focusApi.fileUrl(room.code, message.id)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-block align-middle"
                          >
                            <img
                              src={focusApi.fileUrl(room.code, message.id)}
                              alt={message.file_name ?? "图片"}
                              className="inline-block max-h-28 rounded-md border border-[#e5ddca]"
                            />
                          </a>
                        ) : message.kind === "file" && room ? (
                          <a
                            href={focusApi.fileUrl(room.code, message.id)}
                            className="text-[#7a5b1e] underline-offset-2 hover:underline"
                          >
                            📄 {message.file_name}
                            <span className="ml-1 text-ink-400">
                              {formatSize(message.file_size)}
                            </span>
                          </a>
                        ) : (
                          <span className="text-ink-800">{message.content}</span>
                        )}
                      </div>
                    ))
                  )}
                </div>

                <div className="mt-2 flex gap-2">
                  <input
                    ref={fileInput}
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp,.gif,.pdf,.doc,.docx,.ppt,.pptx,.txt,.md,.csv,.zip"
                    className="hidden"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (file) void sendFile(file);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileInput.current?.click()}
                    disabled={uploading || sending}
                    title="发送图片或文档"
                    className="rounded-lg border border-[#e5ddca] bg-white px-3 py-2 text-[12px] text-ink-600 disabled:opacity-50"
                  >
                    {uploading ? "上传中…" : "📎"}
                  </button>
                  <input
                    value={chatInput}
                    onChange={(event) => setChatInput(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") void sendChat();
                    }}
                    onPaste={(event) => {
                      const image = pastedImageFile(event.clipboardData?.items);
                      if (image) {
                        event.preventDefault();
                        void sendFile(image);
                      }
                    }}
                    maxLength={500}
                    placeholder="说点什么…"
                    className="min-w-0 flex-1 rounded-lg border border-[#e5ddca] bg-white px-3 py-2 text-[12px] outline-none focus:border-[#e0ae57]"
                  />
                  <button
                    onClick={() => void sendChat()}
                    disabled={sending || !chatInput.trim()}
                    className="rounded-lg bg-[#e0ae57] px-3.5 py-2 text-[12px] font-semibold text-[#3a2f1c] disabled:opacity-50"
                  >
                    发送
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                onClick={() => void createRoom()}
                className="rounded-lg bg-[#e0ae57] px-3.5 py-2 text-[12px] font-semibold text-[#3a2f1c]"
              >
                创建自习室
              </button>
              <input
                value={codeInput}
                onChange={(event) =>
                  setCodeInput(event.target.value.toUpperCase())
                }
                placeholder="输入 6 位邀请码"
                maxLength={6}
                className="w-40 rounded-lg border border-[#e5ddca] bg-white px-3 py-2 font-mono text-[12px] tracking-[0.2em] outline-none focus:border-[#e0ae57]"
              />
              <button
                onClick={() => void joinRoom()}
                className="rounded-lg border border-[#e0ae57] px-3.5 py-2 text-[12px] text-[#a87c23]"
              >
                加入
              </button>
            </div>
          )}

          {roomError && (
            <p className="mt-2 text-[11px] text-red-500">{roomError}</p>
          )}

          <div className="mt-4 flex items-center gap-3 border-t border-dashed border-[#e5ddca] pt-3 text-[12px] text-ink-400">
            <button
              onClick={cycleNoise}
              aria-label="切换白噪音"
              className={`rounded-full border px-3 py-1 transition-colors ${
                noise === "off"
                  ? "border-[#e5ddca] bg-white/80 text-ink-500"
                  : "border-[#e0ae57] bg-[#fdf3df] text-[#a87c23]"
              }`}
            >
              白噪音{noise === "off" ? "" : ` · ${NOISE_LABELS[noise]}`}
            </button>
            <span>音乐</span>
            <span className="min-w-0 flex-1 truncate text-ink-700">
              {current ? current.name : "还没有音乐，去主页右下角上传"}
            </span>
            <button
              onClick={toggleMusic}
              aria-label={playing ? "暂停音乐" : "播放音乐"}
              className="text-[#a87c23]"
            >
              {playing ? "⏸" : "▶"}
            </button>
            <button
              onClick={() => void nextTrack()}
              aria-label="下一首"
              className="text-ink-500"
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
              className="w-16 accent-[#e0ae57]"
            />
          </div>
        </section>
      </div>

      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 rounded-full bg-[#2b2823] px-4 py-2 text-xs text-[#fdf8ec] shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

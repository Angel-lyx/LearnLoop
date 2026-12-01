import { useEffect, useRef, useState } from "react";

import { buddyApi } from "../../lib/api";
import type { BuddyMessage } from "../../types";
import FriendPanel from "./FriendPanel";

const STORAGE_KEY = "learnloop.buddy.history";
const MAX_TURNS = 6;
const OPENER = "我是你的学习搭子。告诉我现在卡在哪，我给你下一步动作。";

type Tab = "bot" | "friends";

export default function BuddyBubble() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("bot");
  const [messages, setMessages] = useState<BuddyMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setMessages(parsed.slice(-MAX_TURNS));
      }
    } catch {
      // 存储不可用时就从空白开始
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(messages.slice(-MAX_TURNS)),
      );
    } catch {
      // 隐私模式下写不进去，只影响下次打开是否记得
    }
  }, [messages]);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages, open, tab]);

  async function send() {
    const text = input.trim();
    if (!text || busy) return;

    const history = [...messages, { role: "user" as const, content: text }].slice(
      -MAX_TURNS,
    );
    setMessages(history);
    setInput("");
    setBusy(true);
    setError(null);

    try {
      const reply = await buddyApi.talk(text, history);
      setMessages((previous) =>
        [...previous, { role: "assistant" as const, content: reply.reply }].slice(
          -MAX_TURNS,
        ),
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "没连上，过会儿再试");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed bottom-52 right-4 z-40 lg:bottom-24 lg:right-24">
      <div className="relative flex flex-col items-end">
        {open && (
          <div
            className="card absolute bottom-full right-0 mb-2 flex w-80 flex-col p-3"
            style={{ boxShadow: "var(--shadow-float)" }}
          >
            <div className="flex items-center justify-between">
              <div className="flex gap-1">
                <button
                  onClick={() => setTab("bot")}
                  className={`rounded-full px-2 py-0.5 text-[11px] ${
                    tab === "bot"
                      ? "bg-brand-50 text-brand-600"
                      : "text-ink-400 hover:text-ink-600"
                  }`}
                >
                  机器人
                </button>
                <button
                  onClick={() => setTab("friends")}
                  className={`rounded-full px-2 py-0.5 text-[11px] ${
                    tab === "friends"
                      ? "bg-brand-50 text-brand-600"
                      : "text-ink-400 hover:text-ink-600"
                  }`}
                >
                  好友
                </button>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="text-[11px] text-ink-400 hover:text-ink-600"
              >
                收起
              </button>
            </div>

            {tab === "friends" ? (
              <FriendPanel />
            ) : (
              <>
                <div
                  ref={listRef}
                  className="mt-2 max-h-52 space-y-1.5 overflow-auto pr-1"
                >
                  {messages.length === 0 && (
                    <p className="py-3 text-center text-[11px] leading-relaxed text-ink-400">
                      {OPENER}
                    </p>
                  )}
                  {messages.map((message, index) => (
                    <div
                      key={`${message.role}-${index}`}
                      className={`max-w-[85%] whitespace-pre-wrap rounded-xl px-2.5 py-1.5 text-[12px] leading-relaxed ${
                        message.role === "user"
                          ? "ml-auto bg-brand-500 text-white"
                          : "bg-paper-100 text-ink-800"
                      }`}
                    >
                      {message.content}
                    </div>
                  ))}
                  {busy && <div className="text-[11px] text-ink-400">正在想…</div>}
                </div>

                {error && <p className="mt-1 text-[11px] text-red-500">{error}</p>}

                <div className="mt-2 flex gap-1.5">
                  <input
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") void send();
                    }}
                    maxLength={500}
                    placeholder="问点什么…"
                    className="min-w-0 flex-1 rounded-lg border border-paper-200 px-2 py-1.5 text-xs outline-none focus:border-brand-500"
                  />
                  <button
                    onClick={() => void send()}
                    disabled={busy || !input.trim()}
                    className="rounded-lg bg-brand-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-600 disabled:opacity-50"
                  >
                    发送
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-label="打开学习搭子"
          aria-expanded={open}
          className="flex h-12 w-12 items-center justify-center rounded-full border border-paper-200 bg-white/80 text-lg backdrop-blur transition-transform hover:-translate-y-0.5 hover:border-brand-300"
          style={{ boxShadow: "var(--shadow-float)" }}
        >
          🗣
        </button>
      </div>
    </div>
  );
}

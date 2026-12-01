import { useEffect, useRef, useState } from "react";

import { friendsApi } from "../../lib/api";
import type {
  DirectMessage,
  FriendSearchHit,
  FriendsOverview,
  FriendSummary,
} from "../../types";

const EMPTY: FriendsOverview = { friends: [], requests: [] };

/** 学习搭子面板里的「好友」页：加人、同意申请、一对一聊天 */
export default function FriendPanel() {
  const [overview, setOverview] = useState<FriendsOverview>(EMPTY);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<FriendSearchHit[] | null>(null);
  const [active, setActive] = useState<FriendSummary | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    const load = () => {
      friendsApi
        .overview()
        .then((data) => {
          if (alive) setOverview(data);
        })
        .catch(() => undefined);
    };
    load();
    const timer = window.setInterval(load, 10_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!active) return;
    let alive = true;
    const load = () => {
      friendsApi
        .messages(active.user_id)
        .then((rows) => {
          if (alive) setMessages(rows);
        })
        .catch(() => undefined);
    };
    void load();
    const timer = window.setInterval(load, 4_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [active]);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages]);

  async function search() {
    const name = query.trim();
    if (!name) {
      setHits(null);
      return;
    }
    setError(null);
    try {
      setHits(await friendsApi.search(name));
    } catch {
      setError("搜索失败，稍后再试");
    }
  }

  async function addFriend(username: string) {
    setError(null);
    try {
      await friendsApi.request(username);
      setHits(await friendsApi.search(username));
      setOverview(await friendsApi.overview());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "没发出去");
    }
  }

  async function accept(requestId: number) {
    try {
      await friendsApi.accept(requestId);
      setOverview(await friendsApi.overview());
    } catch {
      setError("同意失败");
    }
  }

  async function reject(requestId: number) {
    try {
      await friendsApi.reject(requestId);
      setOverview(await friendsApi.overview());
    } catch {
      setError("操作失败");
    }
  }

  async function openChat(friend: FriendSummary) {
    setActive(friend);
    setMessages([]);
    setError(null);
    try {
      setMessages(await friendsApi.messages(friend.user_id));
      setOverview(await friendsApi.overview());
    } catch {
      setError("聊天记录没拉到");
    }
  }

  async function send() {
    const text = input.trim();
    if (!text || !active || busy) return;
    setBusy(true);
    try {
      await friendsApi.send(active.user_id, text);
      setInput("");
      setMessages(await friendsApi.messages(active.user_id));
    } catch {
      setError("消息没发出去");
    } finally {
      setBusy(false);
    }
  }

  if (active) {
    return (
      <div className="mt-2 flex min-h-0 flex-col">
        <div className="flex items-center justify-between">
          <button
            onClick={() => setActive(null)}
            className="text-[11px] text-ink-400 hover:text-ink-600"
          >
            ← 好友列表
          </button>
          <span className="text-[11px] font-medium text-ink-700">
            {active.username}
          </span>
        </div>

        <div
          ref={listRef}
          className="mt-2 max-h-52 space-y-1.5 overflow-auto pr-1"
        >
          {messages.length === 0 && (
            <p className="py-3 text-center text-[11px] text-ink-400">
              还没有聊天，打个招呼吧
            </p>
          )}
          {messages.map((message) => {
            const mine = message.from_id !== active.user_id;
            return (
              <div
                key={message.id}
                className={`max-w-[85%] whitespace-pre-wrap rounded-xl px-2.5 py-1.5 text-[12px] leading-relaxed ${
                  mine ? "ml-auto bg-brand-500 text-white" : "bg-paper-100 text-ink-800"
                }`}
              >
                {message.content}
              </div>
            );
          })}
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
            placeholder="说点什么…"
            className="min-w-0 flex-1 rounded-lg border border-paper-200 px-2 py-1.5 text-xs outline-none focus:border-brand-500"
          />
          <button
            onClick={() => void send()}
            disabled={busy || !input.trim()}
            className="rounded-lg bg-brand-500 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
          >
            发送
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-2 flex min-h-0 flex-col">
      <div className="flex gap-1.5">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") void search();
          }}
          maxLength={32}
          placeholder="输入用户名找人"
          className="min-w-0 flex-1 rounded-lg border border-paper-200 px-2 py-1.5 text-xs outline-none focus:border-brand-500"
        />
        <button
          onClick={() => void search()}
          className="rounded-lg border border-paper-200 px-2.5 py-1.5 text-xs text-ink-600"
        >
          搜索
        </button>
      </div>

      {hits !== null && (
        <div className="mt-2 space-y-1 rounded-lg bg-paper-50 p-2">
          {hits.length === 0 && (
            <p className="text-[11px] text-ink-400">没找到这个人</p>
          )}
          {hits.map((hit) => (
            <div key={hit.user_id} className="flex items-center justify-between">
              <span className="text-[12px] text-ink-800">{hit.username}</span>
              {hit.relation === "none" ? (
                <button
                  onClick={() => void addFriend(hit.username)}
                  className="rounded-full bg-brand-500 px-2 py-0.5 text-[11px] text-white"
                >
                  加好友
                </button>
              ) : (
                <span className="text-[11px] text-ink-400">
                  {hit.relation === "self" && "这是你自己"}
                  {hit.relation === "friend" && "已是好友"}
                  {hit.relation === "sent" && "等待对方同意"}
                  {hit.relation === "received" && "对方申请了你"}
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {overview.requests.length > 0 && (
        <div className="mt-2 space-y-1">
          <p className="text-[11px] text-ink-400">好友申请</p>
          {overview.requests.map((request) => (
            <div key={request.id} className="flex items-center justify-between">
              <span className="text-[12px] text-ink-800">{request.username}</span>
              <span className="flex gap-1">
                <button
                  onClick={() => void accept(request.id)}
                  className="rounded-full bg-brand-500 px-2 py-0.5 text-[11px] text-white"
                >
                  同意
                </button>
                <button
                  onClick={() => void reject(request.id)}
                  className="rounded-full border border-paper-200 px-2 py-0.5 text-[11px] text-ink-500"
                >
                  忽略
                </button>
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="mt-2 max-h-40 space-y-1 overflow-auto pr-1">
        {overview.friends.length === 0 && (
          <p className="py-2 text-center text-[11px] text-ink-400">
            还没有好友，搜个用户名加一下
          </p>
        )}
        {overview.friends.map((friend) => (
          <button
            key={friend.user_id}
            onClick={() => void openChat(friend)}
            className="flex w-full items-center justify-between rounded-lg px-1.5 py-1 text-left hover:bg-paper-50"
          >
            <span className="truncate text-[12px] text-ink-800">
              {friend.username}
            </span>
            {friend.unread > 0 ? (
              <span className="rounded-full bg-brand-500 px-1.5 text-[10px] text-white">
                {friend.unread}
              </span>
            ) : (
              <span className="max-w-[45%] truncate text-[11px] text-ink-400">
                {friend.last_message ?? ""}
              </span>
            )}
          </button>
        ))}
      </div>

      {error && <p className="mt-1 text-[11px] text-red-500">{error}</p>}
    </div>
  );
}

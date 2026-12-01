import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { petApi, tasksApi } from "../../lib/api";
import { formatPoints, tierLabel } from "../../lib/pet";
import { TIER_LINES, nextLine } from "../../lib/petLines";
import type { PetData, PetEvolutionItem, PetPointEntry, Task } from "../../types";
import PetSprite from "./PetSprite";

const RULE_LABEL: Record<string, string> = {
  task: "完成今日任务",
  mistake: "消灭错题",
  annotation: "新增批注",
  map: "新建导图",
  exam: "录入考试",
  plan: "生成复习计划",
  course: "录入必修成绩",
  bonus: "录入综测加分",
  checkin: "每日打卡",
  streak7: "连续 7 天",
  welcome: "启程礼包",
};

interface Props {
  data: PetData;
  tired: boolean;
  busy: boolean;
  error: string | null;
  onCheckin: () => void;
  onRefresh?: () => void;
  onClose: () => void;
}

export default function PetPanel({
  data,
  tired,
  busy,
  error,
  onCheckin,
  onRefresh,
  onClose,
}: Props) {
  const [ledger, setLedger] = useState<PetPointEntry[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [look, setLook] = useState({
    outfit: data.outfit,
    backdrop: data.backdrop,
  });
  const [lookBusy, setLookBusy] = useState(false);
  const [lookError, setLookError] = useState<string | null>(null);
  const [evolution, setEvolution] = useState<PetEvolutionItem[]>([]);
  const [line] = useState(() =>
    nextLine(`panel-${data.tier}`, TIER_LINES[data.tier] ?? []),
  );

  useEffect(() => {
    let alive = true;
    tasksApi
      .today()
      .then((rows) => {
        if (alive) setTasks(rows);
      })
      .catch(() => {
        if (alive) setTasks([]);
      });
    return () => {
      alive = false;
    };
  }, []);

  async function toggleTask(task: Task) {
    const next = !task.done;
    setTasks((previous) =>
      previous.map((row) => (row.id === task.id ? { ...row, done: next } : row)),
    );
    try {
      await tasksApi.update(task.id, { done: next });
      // 完成后精灵要立刻涨分
      window.dispatchEvent(new Event("learnloop:pet-refresh"));
    } catch {
      const rows = await tasksApi.today().catch(() => []);
      setTasks(rows);
    }
  }

  function wear(kind: "outfit" | "backdrop", id: string | null) {
    if (lookBusy) return;
    setLookBusy(true);
    setLookError(null);
    petApi
      .look({ [kind]: id })
      .then((next) => {
        setLook({ outfit: next.outfit, backdrop: next.backdrop });
        onRefresh?.();
      })
      .catch(() => {
        setLookError(id === null ? "脱不下来，稍后再试" : "还穿不了这件，再攒攒积分");
      })
      .finally(() => setLookBusy(false));
  }

  useEffect(() => {
    let alive = true;
    petApi
      .evolution()
      .then((rows) => {
        if (alive) setEvolution(rows);
      })
      .catch(() => {
        if (alive) setEvolution([]);
      });
    return () => {
      alive = false;
    };
  }, [data.tier, data.points]);

  useEffect(() => {
    let alive = true;
    petApi
      .ledger(6)
      .then((rows) => {
        if (alive) setLedger(rows);
      })
      .catch(() => {
        if (alive) setLedger([]);
      });
    return () => {
      alive = false;
    };
  }, []);

  const percent = Math.round(Math.min(Math.max(data.progress, 0), 1) * 100);
  const remaining = data.next_threshold
    ? Math.max(data.next_threshold - data.points, 0)
    : 0;

  const checkinLabel = busy
    ? "打卡中…"
    : data.checked_in_today
      ? "今天已打卡"
      : data.can_checkin
        ? "打卡 +10"
        : "完成一个任务后可打卡";
  const checkinDisabled = busy || !data.can_checkin || data.checked_in_today;

  return (
    <div
      className="card absolute bottom-full right-0 mb-3 w-72 p-3 backdrop-blur"
      style={{ boxShadow: "var(--shadow-float)" }}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-ink-600">
          {tierLabel(data.tier)}
          {tired ? " · 想睡了" : ""}
        </span>
        <button
          onClick={onClose}
          className="text-xs text-ink-400 hover:text-ink-600"
        >
          收起
        </button>
      </div>

      <div className="mt-1 text-[11px] leading-relaxed text-ink-400">{line}</div>

      <div className="mt-2 flex items-center gap-3">
        <PetSprite
          tier={data.tier}
          progress={data.progress}
          tired={tired}
          lights={data.wing_lights}
          size={64}
          outfit={look.outfit}
          backdrop={look.backdrop}
        />
        <div className="min-w-0">
          <div className="text-[22px] font-bold leading-tight text-ink-950">
            {formatPoints(data.points)}
          </div>
          <div className="text-[11px] text-ink-400">累计积分</div>
          {data.streak_days > 0 && (
            <div className="mt-0.5 text-[11px] text-ink-400">
              连续 {data.streak_days} 天
            </div>
          )}
        </div>
      </div>

      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-paper-200">
        <div
          className="h-full rounded-full bg-brand-500 transition-all"
          style={{ width: `${percent}%` }}
        />
      </div>
      <div className="mt-1 text-[11px] text-ink-400">
        {data.next_threshold
          ? `距${tierLabel(data.tier + 1)}还差 ${formatPoints(remaining)} 分`
          : `星尘 ${formatPoints(data.stardust)} · 光翼 ${data.wing_lights}/6`}
      </div>

      <div className="mt-2 flex items-center justify-between text-[11px] text-ink-400">
        <span>
          今日 +{formatPoints(data.today_points)} / {data.daily_cap}
        </span>
        {data.checked_in_today && <span>今日已打卡</span>}
      </div>

      <div className="mt-3 border-t border-dashed border-paper-200 pt-2">
        <div className="flex items-center justify-between text-[11px] text-ink-400">
          <span>进化史</span>
          <span>{data.tier_name}</span>
        </div>
        <div className="mt-1.5 grid grid-cols-5 gap-1">
          {evolution.map((stage) => {
            const current = stage.tier === data.tier;
            const reached = stage.tier <= data.tier;
            const gap = Math.max(stage.threshold - data.points, 0);
            return (
              <div
                key={stage.tier}
                className={`flex flex-col items-center rounded-lg py-1 ${
                  current ? "bg-brand-50 ring-1 ring-brand-300" : ""
                }`}
                title={
                  reached
                    ? stage.reached_at
                      ? `${stage.name}：${stage.reached_at.slice(0, 10)} 达成`
                      : `${stage.name}：已达成`
                    : `${stage.name}：还差 ${gap} 分`
                }
              >
                <span className={reached ? "" : "opacity-30 grayscale"}>
                  <PetSprite
                    tier={stage.tier}
                    progress={current ? data.progress : 1}
                    lights={data.wing_lights}
                    size={34}
                  />
                </span>
                <span
                  className={`mt-0.5 text-[10px] ${
                    current ? "font-medium text-brand-600" : "text-ink-500"
                  }`}
                >
                  {stage.name}
                </span>
                <span className="text-[9px] leading-tight text-ink-400">
                  {stage.reached_at
                    ? stage.reached_at.slice(5, 10).replace("-", "/")
                    : gap > 0
                      ? `${gap} 分`
                      : ""}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-3 border-t border-dashed border-paper-200 pt-2">
        <div className="flex items-center justify-between text-[11px] text-ink-400">
          <span>换装</span>
          {look.outfit || look.backdrop ? (
            <button
              onClick={() => {
                wear("outfit", null);
                wear("backdrop", null);
              }}
              disabled={lookBusy}
              className="text-[11px] text-ink-400 hover:text-ink-600 disabled:opacity-50"
            >
              全部脱下
            </button>
          ) : null}
        </div>

        {(
          [
            ["outfit", "衣服", data.outfits],
            ["backdrop", "背景", data.backdrops],
          ] as const
        ).map(([kind, label, items]) => (
          <div key={kind} className="mt-1.5">
            <div className="text-[10px] text-ink-400">{label}</div>
            <div className="mt-1 flex flex-wrap gap-1">
              {items.map((item) => {
                const worn = kind === "outfit" ? look.outfit : look.backdrop;
                const isWorn = worn === item.id;
                return (
                  <button
                    key={item.id}
                    disabled={!item.unlocked || lookBusy}
                    title={
                      item.unlocked ? item.name : `还差 ${item.unlock - data.points} 分解锁`
                    }
                    onClick={() => wear(kind, isWorn ? null : item.id)}
                    className={`rounded-full border px-2 py-0.5 text-[11px] transition ${
                      isWorn
                        ? "border-brand-500 bg-brand-50 text-brand-600"
                        : item.unlocked
                          ? "border-paper-200 text-ink-600 hover:border-brand-300"
                          : "border-dashed border-paper-200 text-ink-300"
                    }`}
                  >
                    {item.unlocked ? item.name : `🔒 ${item.name}`}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        {lookError && <p className="mt-1 text-[11px] text-red-500">{lookError}</p>}
      </div>

      <button
        onClick={onCheckin}
        disabled={checkinDisabled}
        className="mt-2 w-full rounded-lg bg-brand-500 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-600 disabled:cursor-not-allowed disabled:bg-paper-200 disabled:text-ink-400"
      >
        {checkinLabel}
      </button>

      {error && <p className="mt-1 text-[11px] text-red-500">{error}</p>}

      <div className="mt-3 border-t border-paper-200 pt-2">
        <div className="flex items-center justify-between text-[11px] text-ink-400">
          <span>
            今日任务 {tasks.filter((task) => task.done).length}/{tasks.length}
          </span>
          <Link to="/review" className="text-brand-600 hover:text-brand-700">
            全部 →
          </Link>
        </div>

        {tasks.length === 0 ? (
          <p className="mt-1.5 text-[11px] text-ink-400">
            今天还没有任务，去复习计划里生成一份
          </p>
        ) : (
          <ul className="mt-1.5 max-h-32 space-y-1 overflow-auto">
            {tasks.slice(0, 5).map((task) => (
              <li key={task.id} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={task.done}
                  onChange={() => void toggleTask(task)}
                  aria-label={task.title}
                  className="h-3.5 w-3.5 rounded border-paper-300 accent-[var(--color-brand-500)]"
                />
                <span
                  className={`min-w-0 flex-1 truncate text-[11px] ${
                    task.done ? "text-ink-400 line-through" : "text-ink-700"
                  }`}
                >
                  {task.title}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {ledger.length > 0 && (
        <ul className="mt-2 max-h-32 space-y-1 overflow-auto border-t border-paper-200 pt-2">
          {ledger.map((entry) => (
            <li
              key={`${entry.rule}-${entry.ref_id}-${entry.created_at}`}
              className="flex items-center justify-between text-[11px] text-ink-500"
            >
              <span className="truncate">
                {RULE_LABEL[entry.rule] ?? entry.rule}
              </span>
              <span className="ml-2 shrink-0 text-ink-400">
                +{entry.points} · {entry.day.slice(5)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

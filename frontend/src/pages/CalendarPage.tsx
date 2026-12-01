import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { examsApi, statsApi, tasksApi } from "../lib/api";
import {
  buildMonthGrid,
  isFuture,
  shiftMonth,
  summarize,
  todayMonth,
  type CalendarEntry,
  type CalendarPayload,
} from "../lib/calendar";

const ENTRY_LABEL: Record<CalendarEntry["type"], { icon: string; name: string }> = {
  exam: { icon: "🎯", name: "考试" },
  task: { icon: "✅", name: "任务" },
  mistake: { icon: "📕", name: "错题" },
  annotation: { icon: "✏️", name: "批注" },
  focus: { icon: "⏱", name: "专注" },
};

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];

function entryText(entry: CalendarEntry): string {
  if (entry.type === "task") return `${entry.done ? "" : "待做 · "}${entry.title}`;
  if (entry.type === "annotation") return `${entry.count} 页批注`;
  if (entry.type === "focus") return `${entry.minutes} 分钟专注`;
  return entry.title;
}

export default function CalendarPage() {
  const [month, setMonth] = useState(() => todayMonth(new Date()));
  const [data, setData] = useState<CalendarPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    statsApi
      .calendar(month)
      .then((payload) => {
        if (alive) {
          setData(payload);
          setError(null);
        }
      })
      .catch((reason: unknown) => {
        if (alive) setError(reason instanceof Error ? reason.message : "日历加载失败");
      });
    return () => {
      alive = false;
    };
  }, [month]);

  const cells = useMemo(() => buildMonthGrid(month), [month]);
  const summary = useMemo(() => summarize(data?.days ?? {}), [data]);
  const today = data?.today ?? new Date().toISOString().slice(0, 10);
  const selectedDay = selected ? data?.days[selected] : undefined;

  async function reload() {
    try {
      setData(await statsApi.calendar(month));
      setNotice(null);
    } catch {
      setNotice("刷新失败，稍后再试");
    }
  }

  async function addTask() {
    if (!selected) return;
    const title = newTitle.trim();
    if (!title) return;

    setBusy(true);
    try {
      await tasksApi.create({ title, due_date: selected });
      setNewTitle("");
      await reload();
    } catch {
      setNotice("这条任务没加上，检查一下网络");
    } finally {
      setBusy(false);
    }
  }

  async function removeTask(taskId: number) {
    setBusy(true);
    try {
      await tasksApi.remove(taskId);
      await reload();
    } catch {
      setNotice("删除失败，稍后再试");
    } finally {
      setBusy(false);
    }
  }

  async function removeExam(examId: number) {
    if (!window.confirm("删除这场考试？它关联的计划任务也会一起删掉。")) return;
    setBusy(true);
    try {
      await examsApi.remove(examId);
      await reload();
    } catch {
      setNotice("删除失败，稍后再试");
    } finally {
      setBusy(false);
    }
  }

  const [year, monthNumber] = month.split("-");

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">学习日历</h1>
          <p className="mt-1.5 text-sm text-ink-400">
            过去看做过什么，未来看排了什么；点某一天看明细
          </p>
        </div>
        <Link to="/" className="btn btn-soft hidden sm:inline-flex">
          回主页
        </Link>
      </header>

      {error && (
        <div className="card px-4 py-3 text-sm text-red-500">{error}</div>
      )}

      <section className="card p-4">
        <div className="flex items-center justify-between">
          <button
            onClick={() => setMonth((current) => shiftMonth(current, -1))}
            aria-label="上个月"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-paper-200 text-ink-500 hover:bg-paper-50"
          >
            ‹
          </button>
          <div className="text-center">
            <div className="text-[15px] font-semibold text-ink-950">
              {year} 年 {Number(monthNumber)} 月
            </div>
            <button
              onClick={() => setMonth(todayMonth(new Date()))}
              className="text-[11px] text-brand-600 hover:underline"
            >
              回到今天
            </button>
          </div>
          <button
            onClick={() => setMonth((current) => shiftMonth(current, 1))}
            aria-label="下个月"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-paper-200 text-ink-500 hover:bg-paper-50"
          >
            ›
          </button>
        </div>

        <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[11px] text-ink-400">
          {WEEKDAYS.map((label) => (
            <div key={label} className="pb-1">
              {label}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {cells.map((cell, index) => {
            if (!cell.date) {
              return <div key={`empty-${index}`} className="min-h-[74px]" />;
            }

            const day = data?.days[cell.date];
            const future = isFuture(cell.date, today);
            const isToday = cell.date === today;
            const active =
              !!day &&
              day.tasks_done + day.annotations + day.mistakes + day.focus_minutes > 0;
            const chosen = selected === cell.date;

            return (
              <button
                key={cell.date}
                onClick={() => setSelected(chosen ? null : cell.date)}
                className={[
                  "min-h-[74px] rounded-lg border p-1.5 text-left transition-colors",
                  future
                    ? "border-dashed border-paper-200 bg-paper-50/60 hover:border-brand-300"
                    : "border-paper-200 bg-white hover:border-brand-300",
                  chosen ? "ring-2 ring-brand-400" : "",
                  isToday ? "border-brand-400" : "",
                ].join(" ")}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[12px] ${
                      isToday ? "font-bold text-brand-600" : "text-ink-600"
                    }`}
                  >
                    {cell.day}
                  </span>
                  {day?.exams.length ? (
                    <span className="text-[10px] text-amber-600">考</span>
                  ) : null}
                </div>

                {future ? (
                  day && day.tasks_planned > 0 ? (
                    <div className="mt-1 text-[10px] text-ink-400">
                      计划 {day.tasks_planned}
                    </div>
                  ) : null
                ) : (
                  <div className="mt-1 space-y-0.5">
                    {day && day.tasks_done > 0 && (
                      <div className="text-[10px] text-emerald-600">
                        完成 {day.tasks_done}
                      </div>
                    )}
                    {day && day.focus_minutes > 0 && (
                      <div className="text-[10px] text-ink-400">
                        {day.focus_minutes} 分钟
                      </div>
                    )}
                    {active && (
                      <div className="flex gap-0.5 pt-0.5">
                        {day!.annotations > 0 && (
                          <span className="h-1 w-1 rounded-full bg-sky-400" />
                        )}
                        {day!.mistakes > 0 && (
                          <span className="h-1 w-1 rounded-full bg-rose-400" />
                        )}
                      </div>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-400">
          <span>
            本月完成 <b className="text-ink-700">{summary.done}</b> 个任务 · 专注{" "}
            <b className="text-ink-700">{summary.focusMinutes}</b> 分钟 ·{" "}
            <b className="text-ink-700">{summary.activeDays}</b> 天有记录
          </span>
          <span className="flex items-center gap-2">
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-3 rounded border border-paper-200 bg-white" />
              已发生
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-3 rounded border border-dashed border-paper-300 bg-paper-50" />
              计划
            </span>
          </span>
        </div>
      </section>

      {selectedDay && (
        <section className="card p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink-950">
              {selectedDay.date}
            </h2>
            <button
              onClick={() => setSelected(null)}
              className="text-[11px] text-ink-400 hover:text-ink-600"
            >
              收起
            </button>
          </div>

          {selectedDay.entries.length === 0 ? (
            <p className="mt-3 text-[12px] text-ink-400">
              这一天没有记录，也没有安排。
            </p>
          ) : (
            <ul className="mt-3 space-y-1.5">
              {selectedDay.entries.map((entry, index) => (
                <li
                  key={`${entry.type}-${index}`}
                  className="flex items-start gap-2 text-[13px] text-ink-800"
                >
                  <span aria-hidden className="text-[12px]">
                    {ENTRY_LABEL[entry.type].icon}
                  </span>
                  <span className="min-w-0 flex-1">{entryText(entry)}</span>
                  {(entry.type === "task" || entry.type === "exam") && (
                    <button
                      onClick={() =>
                        entry.type === "task"
                          ? void removeTask(entry.id)
                          : void removeExam(entry.id)
                      }
                      disabled={busy}
                      aria-label={`删除 ${entry.title}`}
                      className="shrink-0 text-[11px] text-ink-300 transition-colors hover:text-red-500 disabled:opacity-40"
                    >
                      删除
                    </button>
                  )}
                  <span className="shrink-0 text-[11px] text-ink-400">
                    {ENTRY_LABEL[entry.type].name}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4 border-t border-dashed border-paper-200 pt-3">
            <div className="flex gap-2">
              <input
                value={newTitle}
                onChange={(event) => setNewTitle(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") void addTask();
                }}
                maxLength={200}
                placeholder={`给 ${selectedDay.date} 加一条任务`}
                className="min-w-0 flex-1 rounded-lg border border-paper-200 px-3 py-2 text-[12px] outline-none focus:border-brand-500"
              />
              <button
                onClick={() => void addTask()}
                disabled={busy || !newTitle.trim()}
                className="rounded-lg bg-brand-500 px-4 py-2 text-[12px] font-medium text-white hover:bg-brand-600 disabled:opacity-50"
              >
                添加
              </button>
            </div>
            {notice && (
              <p className="mt-2 text-[11px] text-red-500">{notice}</p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

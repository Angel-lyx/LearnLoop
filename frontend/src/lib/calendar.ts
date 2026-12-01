/**
 * 学习日历的纯逻辑：把一个月摊成 6×7 的格子（周一起始），
 * 并区分「已经发生」与「还没到」的日子。
 */

export interface CalendarExam {
  title: string;
  subject_id: number;
}

export type CalendarEntry =
  | { type: "exam"; id: number; title: string }
  | { type: "task"; id: number; title: string; done: boolean }
  | { type: "mistake"; title: string }
  | { type: "annotation"; count: number }
  | { type: "focus"; minutes: number };

export interface CalendarDayData {
  date: string;
  tasks_done: number;
  tasks_planned: number;
  annotations: number;
  mistakes: number;
  focus_minutes: number;
  exams: CalendarExam[];
  entries: CalendarEntry[];
}

export interface CalendarPayload {
  month: string;
  today: string;
  start: string;
  end: string;
  days: Record<string, CalendarDayData>;
}

export interface CalendarCell {
  date: string | null;
  day: number | null;
}

export function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function monthKey(year: number, month: number): string {
  return `${year}-${pad(month)}`;
}

export function parseMonth(key: string): { year: number; month: number } {
  const [year, month] = key.split("-").map(Number);
  return { year, month };
}

export function shiftMonth(key: string, delta: number): string {
  const { year, month } = parseMonth(key);
  const base = new Date(year, month - 1 + delta, 1);
  return monthKey(base.getFullYear(), base.getMonth() + 1);
}

export function todayMonth(today: Date): string {
  return monthKey(today.getFullYear(), today.getMonth() + 1);
}

/** 周一起始：返回 42 个格子，月初前的空位是 null */
export function buildMonthGrid(key: string): CalendarCell[] {
  const { year, month } = parseMonth(key);
  const first = new Date(year, month - 1, 1);
  const leading = (first.getDay() + 6) % 7;
  const total = new Date(year, month, 0).getDate();

  const cells: CalendarCell[] = [];
  for (let index = 0; index < leading; index += 1) {
    cells.push({ date: null, day: null });
  }
  for (let day = 1; day <= total; day += 1) {
    cells.push({ date: `${key}-${pad(day)}`, day });
  }
  while (cells.length < 42) {
    cells.push({ date: null, day: null });
  }
  return cells;
}

export function isFuture(date: string, today: string): boolean {
  return date > today;
}

export function isPast(date: string, today: string): boolean {
  return date < today;
}

export interface CalendarSummary {
  done: number;
  focusMinutes: number;
  activeDays: number;
}

export function summarize(days: Record<string, CalendarDayData>): CalendarSummary {
  let done = 0;
  let focusMinutes = 0;
  let activeDays = 0;

  for (const day of Object.values(days)) {
    done += day.tasks_done;
    focusMinutes += day.focus_minutes;
    if (
      day.tasks_done > 0 ||
      day.annotations > 0 ||
      day.mistakes > 0 ||
      day.focus_minutes > 0
    ) {
      activeDays += 1;
    }
  }

  return { done, focusMinutes, activeDays };
}

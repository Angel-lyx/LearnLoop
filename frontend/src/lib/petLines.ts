/**
 * 精灵的静态台词库。
 *
 * 刻意不接大模型：没配 Key、断网、模型抽风的时候，精灵也要有话说。
 * 按池子轮换，保证连着两次不会重复；存储键里带池子名，换档位会重新从头轮。
 */

export const TIER_LINES: Record<number, string[]> = {
  1: [
    "我是你的学习精灵，做完任务我会长大。",
    "今天先从一个任务开始？",
    "慢慢来，先把这一页看完。",
    "不用一次学完，今天只学今天这份。",
  ],
  2: ["我长叶子了，你最近挺稳。", "再攒一点，我就能站起来了。", "别急，叶子是一天一天长的。"],
  3: ["看，我有脸了。", "错题本翻一翻？我陪你。", "这道题你上周还错着，要不要再看看。"],
  4: ["披风不错吧，一半是你给的。", "再坚持一阵，我想试试飞。", "你最近来得挺勤，我记着呢。"],
  5: ["我飞起来了，谢谢你没放弃。", "光翼上的纹路，是一天一天点亮的。", "期末还早，别一下子把力气用完。"],
};

export const ACTION_LINES = [
  "这一下很实在。",
  "又清掉一件。",
  "进度条动了。",
  "稳住，别停在这儿。",
  "今天又多了一点。",
];

export const CHECKIN_LINES = ["今天也算数。", "打卡记上了。", "今天没白来。"];

export const REST_LINES = [
  "歇会儿吧，我眼睛都花了。",
  "起来走两步，我等你。",
  "喝口水再回来。",
];

const counters = new Map<string, number>();

const STORAGE_PREFIX = "learnloop.pet.line.";

function resolveStorage(storage?: Storage | null): Storage | null {
  if (storage !== undefined) return storage;
  return typeof localStorage === "undefined" ? null : localStorage;
}

/** 取下一句；同一池子循环轮换，不会连着重复。 */
export function nextLine(
  key: string,
  lines: string[],
  storage?: Storage | null,
): string {
  if (lines.length === 0) return "";

  const store = resolveStorage(storage);
  let index = counters.get(key) ?? 0;

  if (store) {
    const raw = store.getItem(STORAGE_PREFIX + key);
    const parsed = raw === null ? Number.NaN : Number.parseInt(raw, 10);
    if (Number.isFinite(parsed)) index = parsed;
  }

  const line = lines[index % lines.length];
  const next = (index + 1) % lines.length;
  counters.set(key, next);
  store?.setItem(STORAGE_PREFIX + key, String(next));
  return line;
}

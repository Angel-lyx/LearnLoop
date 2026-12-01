/**
 * 侧栏「每日一句」的句库：31 句，按日期轮换。
 *
 * 用「日期序数 × 7 % 31」取下标：31 与 7 互质，所以连续 31 天不会重复，
 * 同一天打开多次也永远是同一句。不需要网络，也不消耗 token。
 */

export interface QuoteSentence {
  text: string;
  source: string;
}

const AFTERNOON: QuoteSentence[] = [
  { text: "世人皆道歧路难，我沿歧路向高山。", source: "作文摘句" },
  { text: "藏锋守拙十年剑，开刃即惊九霄天。", source: "作文摘句" },
  { text: "生命久如暗室，不妨碍我明写春诗。", source: "作文摘句" },
  { text: "苦尽甘来终有时，一路向阳待花期。", source: "作文摘句" },
  { text: "与其互为人间，不如自成宇宙。", source: "作文摘句" },
  { text: "花会沿路盛开，你以后的路也是。", source: "人民日报" },
  { text: "愿你成为自己的太阳，无需借谁的光。", source: "人民日报" },
  {
    text: "人生这条路很长，未来如星辰大海般璀璨，不必踌躇于过去的半亩方塘。",
    source: "人民日报",
  },
  {
    text: "「失之东隅，收之桑榆」，回头看轻舟过万重山，向前看路漫漫亦灿灿。",
    source: "人民日报",
  },
  {
    text: "遇见，获得，失去，成长，释怀，完结。我与旧事归于尽，来年依旧迎花开。",
    source: "人民日报",
  },
  { text: "追风赶月莫停留，平芜尽处是春山。", source: "人民日报" },
  { text: "不为盛名而来，不为低谷而去。", source: "人民日报" },
  {
    text: "身处低谷，怎么走都是向上。没有谁生来自带铠甲，但你可以让自己无坚不摧。",
    source: "人民日报",
  },
  { text: "倘若南风知我意，莫将晚霞落黄昏。", source: "人民日报" },
  {
    text: "于高山之巅，方见大河奔涌；于群峰之上，便觉长风浩荡。",
    source: "人民日报",
  },
  { text: "山再高，往上攀，总能登顶；路再长，走下去，定能到达。", source: "人民日报" },
  {
    text: "最慢的步伐不是跬步，而是徘徊；最快的脚步不是冲刺，而是坚持。",
    source: "人民日报",
  },
  { text: "哪怕雨雪霏霏，也要去追寻阳光。", source: "人民日报" },
  { text: "把每一件平凡的事做好，就是不平凡。", source: "人民日报" },
  { text: "心小了，小事就大了；心大了，大事就小了。", source: "人民日报" },
  { text: "没有一场大雪，能覆盖整个春天。", source: "人民日报" },
  { text: "你读过的书，走过的路，遇过的人，就是你的格局。", source: "人民日报" },
  { text: "不必借光而行，你我亦是星辰。", source: "人民日报" },
  {
    text: "我认为生命之所以丰富，在于它的暗哑和未言明。",
    source: "加缪《加缪手记》",
  },
  {
    text: "人总要给自己留一处不被时代丈量的内心隙地。",
    source: "钟鸣《畜界，人界》",
  },
  {
    text: "活着多好呀，我写这些文章的目的也就是使人觉得，活着多好呀。",
    source: "汪曾祺《旅行与文化》",
  },
  {
    text: "世界正在我眼前展开，我觉得我能去任何地方做任何事情，成为任何人。",
    source: "玛丽·劳森《乌鸦湖》",
  },
  {
    text: "永不安协就是拒绝命运的安排，直到它回心转意，拿出我能接受的东西来。",
    source: "王小波《红拂夜奔》",
  },
  {
    text: "我不是只鸟儿，也没有落进罗网。我是个自由自在的人，有我的独立意志。",
    source: "夏洛蒂·勃朗特《简爱》",
  },
  {
    text: "一旦想到「我不会停泊于此」，就会立刻感觉周围汹涌澎湃的潮水正托举着自己。",
    source: "卡夫卡《蓝色八开笔记本》",
  },
  {
    text: "生命是我自己的东西，所以我不妨大步走去，向着我自以为可以走去的路；即便前面是深渊、荆棘、狭石、火坑，都由我自己负责。",
    source: "鲁迅《华盖集》",
  },
];

/** 早上的句子：开局、计划、把人从床上拽起来 */
const MORNING: QuoteSentence[] = [
  { text: "一日之计在于晨，先把最难的那件事放到前面。", source: "谚语" },
  { text: "天亮之前，没有谁能替你醒来。", source: "佚名" },
  { text: "把今天切成一小块一小块，先吃掉最难的那口。", source: "番茄工作法" },
  { text: "清晨是最好的纸，愿你写下的都不是废话。", source: "佚名" },
  { text: "不必一整天都精力充沛，只要现在开始。", source: "佚名" },
  { text: "起床后的第一个小时，决定了一天的基调。", source: "《高效15法则》" },
  { text: "你若决定灿烂，山无遮，海无拦。", source: "佚名" },
  { text: "先把书翻开，剩下的交给时间。", source: "佚名" },
  { text: "今天只做一件事：把昨天的自己推远一点。", source: "佚名" },
  { text: "晨光不会等人，但它可以陪你。", source: "佚名" },
  { text: "早上欠下的清醒，下午要加倍还。", source: "佚名" },
  { text: "别急着开始一整天，先开始十分钟。", source: "佚名" },
];

/** 晚上的句子：收尾、放松、放过自己 */
const EVENING: QuoteSentence[] = [
  { text: "今天没做完的，明天还有机会，别用熬夜惩罚自己。", source: "佚名" },
  { text: "复盘十分钟，胜过再刷一小时题。", source: "佚名" },
  { text: "合上书的那一刻，你比早上多了一点。", source: "佚名" },
  { text: "夜晚不需要努力，只需要结束。", source: "佚名" },
  { text: "把明天的第一件事写下来，然后再睡。", source: "佚名" },
  { text: "月亮也在替你看守那些没想通的问题。", source: "佚名" },
  { text: "允许自己今天只完成了一半。", source: "佚名" },
  { text: "睡眠不是浪费时间，它是明天的一部分。", source: "佚名" },
  { text: "慢一点收尾，明天才不至于手忙脚乱。", source: "佚名" },
  { text: "夜里有风，也有明天。", source: "佚名" },
  { text: "别在深夜做决定，清晨的判断更值钱。", source: "佚名" },
  { text: "今天已经够好了，剩下的交给睡眠。", source: "佚名" },
];

/** 全部句子，供「整体不重复」这类逻辑使用 */
export const SENTENCES: QuoteSentence[] = [...MORNING, ...AFTERNOON, ...EVENING];

export type QuotePeriod = "morning" | "afternoon" | "evening";

/** 5:00–10:59 早上，11:00–17:59 下午，其余算晚上 */
export function periodOf(date: Date): QuotePeriod {
  const hour = date.getHours();
  if (hour >= 5 && hour < 11) return "morning";
  if (hour >= 11 && hour < 18) return "afternoon";
  return "evening";
}

/** 某个时段的句库 */
export function periodSentences(period: QuotePeriod): QuoteSentence[] {
  if (period === "morning") return MORNING;
  if (period === "evening") return EVENING;
  return AFTERNOON;
}

/** 按「日期 + 时段」选句：同一天同一时段永远相同，跨时段会换 */
export function periodSentence(date: Date): { period: QuotePeriod; sentence: QuoteSentence } {
  const period = periodOf(date);
  const pool = periodSentences(period);
  const index = dayOrdinal(date) % pool.length;
  return { period, sentence: pool[(index + pool.length) % pool.length] };
}

/** 本地日期的序数（按 UTC 零点算，避免时区把日期算错一天） */
export function dayOrdinal(date: Date): number {
  return Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000,
  );
}

export function dailySentence(date: Date): QuoteSentence {
  const index = (dayOrdinal(date) * 7) % SENTENCES.length;
  return SENTENCES[index];
}

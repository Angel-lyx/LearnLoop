import type { WrappedStats } from "../types";
import { formatPoints } from "./pet";

export interface WrappedSlide {
  key: string;
  title: string;
  value: string;
  hint: string;
}

/**
 * 把年报数据摊成一组卡片。空账号只给一张引导卡，
 * 避免满屏的 0 看起来像坏了。
 */
export function buildSlides(data: WrappedStats): WrappedSlide[] {
  if (data.empty) {
    return [
      {
        key: "empty",
        title: "这个学期还没开始",
        value: "0",
        hint: "去学科里传一份资料，或者录一道错题",
      },
    ];
  }

  const slides: WrappedSlide[] = [
    {
      key: "materials",
      title: "翻过的资料",
      value: `${data.materials} 份`,
      hint: `共 ${data.pages} 页`,
    },
    {
      key: "annotations",
      title: "亲手批注",
      value: `${data.annotated_pages} 页`,
      hint: "每一页都算数",
    },
    {
      key: "mistakes",
      title: "收进错题本",
      value: `${data.mistakes} 道`,
      hint: `消灭 ${data.mastered} 道`,
    },
    {
      key: "tasks",
      title: "完成任务",
      value: `${data.tasks_done} 条`,
      hint: "勾掉的那些",
    },
    {
      key: "streak",
      title: "最长连续",
      value: `${data.longest_streak} 天`,
      hint: `累计活跃 ${data.active_days} 天`,
    },
    {
      key: "night",
      title: "深夜学习",
      value: `${Math.round(data.night_ratio * 100)}%`,
      hint: "23:00–03:00 的占比",
    },
  ];

  if (data.top_subject) {
    slides.push({
      key: "top",
      title: "最强学科",
      value: data.top_subject.name,
      hint: `贡献 ${formatPoints(data.top_subject.score)} 点`,
    });
  }

  if (data.weak_subject) {
    slides.push({
      key: "weak",
      title: "最该补的",
      value: data.weak_subject.name,
      hint: `${data.weak_subject.unmastered} 道错题还没掌握`,
    });
  }

  return slides;
}

export function rangeLabel(data: WrappedStats): string {
  const start = data.range.start.slice(5).replace("-", "/");
  const end = data.range.end.slice(5).replace("-", "/");
  return `${start} — ${end}`;
}

import { useEffect } from "react";

import { formatPoints, tierLabel } from "../../lib/pet";
import { TIER_LINES } from "../../lib/petLines";
import { usePetStore } from "../../stores/petStore";
import PetSprite from "./PetSprite";

function openPanel() {
  window.dispatchEvent(new Event("learnloop:pet-open"));
}

/**
 * 主页的精灵主视觉：精灵本体 + 档位进度 + 一句台词，
 * 点精灵或按钮都会打开面板看今日任务。
 */
export default function PetHero() {
  const data = usePetStore((state) => state.data);
  const load = usePetStore((state) => state.load);

  useEffect(() => {
    void load();
  }, [load]);

  const tier = data?.tier ?? 1;
  const points = data?.points ?? 0;
  const percent = Math.round((data?.progress ?? 0) * 100);
  const line = TIER_LINES[tier]?.[0] ?? "";

  return (
    <section className="card relative overflow-hidden p-5 sm:p-6">
      <div className="pointer-events-none absolute -right-10 -top-12 h-44 w-44 rounded-full bg-amber-100/70 blur-2xl" />

      <div className="relative flex flex-col items-center gap-5 sm:flex-row">
        <button
          type="button"
          onClick={openPanel}
          aria-label="打开学习精灵"
          className="shrink-0 rounded-full p-1 transition-transform hover:scale-[1.03]"
        >
          <PetSprite
            tier={tier}
            progress={data?.progress ?? 0}
            lights={data?.wing_lights ?? 0}
            size={132}
          />
        </button>

        <div className="min-w-0 flex-1 text-center sm:text-left">
          <div className="text-xs text-ink-400">你的学习精灵</div>
          <div className="mt-0.5 flex items-baseline justify-center gap-2 sm:justify-start">
            <span className="text-xl font-bold text-ink-950">
              {tierLabel(tier)}
            </span>
            <span className="text-sm text-ink-500">
              {formatPoints(points)} 分
            </span>
          </div>

          <div className="mx-auto mt-2 h-1.5 w-full max-w-72 overflow-hidden rounded-full bg-paper-200 sm:mx-0">
            <div
              className="h-full rounded-full bg-brand-500 transition-all"
              style={{ width: `${percent}%` }}
            />
          </div>

          <div className="mt-1.5 text-xs text-ink-400">
            {data?.next_threshold
              ? `距${tierLabel(tier + 1)}还差 ${formatPoints(
                  Math.max(data.next_threshold - points, 0),
                )} 分`
              : "已羽化，之后攒星尘"}
            {data ? ` · 今日 +${formatPoints(data.today_points)}` : ""}
            {data && data.streak_days > 0
              ? ` · 连续 ${data.streak_days} 天`
              : ""}
          </div>

          {line && (
            <p className="mt-2 text-xs leading-relaxed text-ink-500">「{line}」</p>
          )}
        </div>

        <button type="button" onClick={openPanel} className="btn btn-soft shrink-0">
          看看今天要做什么
        </button>
      </div>
    </section>
  );
}

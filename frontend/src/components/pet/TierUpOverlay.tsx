import { useEffect, useState } from "react";

import { tierLabel } from "../../lib/pet";
import PetSprite from "./PetSprite";

interface Props {
  tier: number;
  line: string;
  lights: number;
  onDone: () => void;
}

/**
 * 晋级动画：1.4 秒，点任意位置可跳过。
 * 只做「一张卡 + 精灵放大」，不铺满整屏内容，避免打断正在做的事。
 */
export default function TierUpOverlay({ tier, line, lights, onDone }: Props) {
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    const enter = window.setTimeout(() => setEntered(true), 30);
    const done = window.setTimeout(onDone, 1400);
    return () => {
      window.clearTimeout(enter);
      window.clearTimeout(done);
    };
  }, [onDone]);

  return (
    <div
      role="dialog"
      aria-label={`晋级为${tierLabel(tier)}`}
      onClick={onDone}
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/35 backdrop-blur-sm"
    >
      <div
        className="card relative flex flex-col items-center gap-1.5 px-10 py-8 text-center"
        style={{
          backgroundColor: "#ffffff",
          boxShadow: "0 24px 60px -24px rgba(40, 34, 24, 0.45)",
          transform: entered ? "scale(1)" : "scale(0.85)",
          opacity: entered ? 1 : 0,
          transition:
            "transform .45s cubic-bezier(.2,.9,.3,1.25), opacity .35s ease-out",
        }}
      >
        <span
          aria-hidden
          className="absolute left-1/2 top-6 -z-10 h-24 w-24 -translate-x-1/2 animate-ping rounded-full bg-amber-200/40"
        />
        <PetSprite tier={tier} progress={1} lights={lights} size={132} />
        <div className="text-lg font-semibold text-ink-950">
          进化成{tierLabel(tier)}
        </div>
        <div className="max-w-56 text-xs leading-relaxed text-ink-600">{line}</div>
        <div className="mt-1 text-[11px] text-ink-400">点击任意位置继续</div>
      </div>
    </div>
  );
}

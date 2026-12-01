import { useCallback, useEffect, useRef, useState } from "react";

import {
  formatPoints,
  initialFatigue,
  isTired,
  markReminded,
  shouldRemind,
  touch,
  type FatigueState,
} from "../../lib/pet";
import {
  ACTION_LINES,
  CHECKIN_LINES,
  REST_LINES,
  TIER_LINES,
  nextLine,
} from "../../lib/petLines";
import { usePetStore } from "../../stores/petStore";
import { usePrefsStore } from "../../stores/prefsStore";
import PetPanel from "./PetPanel";
import PetSprite from "./PetSprite";
import TierUpOverlay from "./TierUpOverlay";

const ACTIVE_EVENTS = ["pointerdown", "keydown", "wheel", "scroll", "mousemove"];
const TICK_MS = 15_000;
const BUBBLE_MS = 5_000;
const DELTA_MS = 1_800;

export default function PetDock() {
  const petVisible = usePrefsStore((state) => state.petVisible);
  const restReminder = usePrefsStore((state) => state.restReminder);
  const data = usePetStore((state) => state.data);
  const error = usePetStore((state) => state.error);
  const load = usePetStore((state) => state.load);
  const checkin = usePetStore((state) => state.checkin);
  /** 换装、任务勾选后重新拉一次精灵数据 */
  const refreshPet = () => void load();

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [delta, setDelta] = useState<number | null>(null);
  const [bubble, setBubble] = useState<string | null>(null);
  const [tired, setTired] = useState(false);
  const [tierUp, setTierUp] = useState<{ tier: number; line: string; lights: number } | null>(
    null,
  );

  const fatigue = useRef<FatigueState>(initialFatigue(Date.now()));
  const lastPoints = useRef<number | null>(null);
  const lastTier = useRef<number | null>(null);
  const bubbleTimer = useRef<number | null>(null);
  const deltaTimer = useRef<number | null>(null);

  const showBubble = useCallback((text: string) => {
    if (!text) return;
    setBubble(text);
    if (bubbleTimer.current !== null) window.clearTimeout(bubbleTimer.current);
    bubbleTimer.current = window.setTimeout(() => setBubble(null), BUBBLE_MS);
  }, []);

  // 主页的精灵主视觉通过事件请求展开面板
  useEffect(() => {
    const openPanel = () => setOpen(true);
    window.addEventListener("learnloop:pet-open", openPanel);
    return () => window.removeEventListener("learnloop:pet-open", openPanel);
  }, []);

  // 拉数据：首次进入、每分钟一次、以及任务勾选后的广播
  useEffect(() => {
    if (!petVisible) return;
    void load();
    const timer = window.setInterval(() => void load(), 60_000);
    const onRefresh = () => void load();
    window.addEventListener("learnloop:pet-refresh", onRefresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("learnloop:pet-refresh", onRefresh);
    };
  }, [load, petVisible]);

  // 积分变多时冒一个 +N 和一句台词；首次加载不冒，避免一进来就弹 300
  useEffect(() => {
    if (!data) return;
    const previous = lastPoints.current;
    lastPoints.current = data.points;
    if (previous === null || data.points <= previous) return;

    setDelta(data.points - previous);
    showBubble(nextLine("action", ACTION_LINES));
    if (deltaTimer.current !== null) window.clearTimeout(deltaTimer.current);
    deltaTimer.current = window.setTimeout(() => setDelta(null), DELTA_MS);
  }, [data, showBubble]);

  // 跨档位时放一次晋级动画；首次加载不算
  useEffect(() => {
    if (!data) return;
    const previous = lastTier.current;
    lastTier.current = data.tier;
    if (previous === null || data.tier <= previous) return;

    setTierUp({
      tier: data.tier,
      line: nextLine(`tier-up-${data.tier}`, TIER_LINES[data.tier] ?? []),
      lights: data.wing_lights,
    });
  }, [data]);

  // 疲劳计时：只认真实交互，空闲超过 5 分钟自动归零
  useEffect(() => {
    if (!petVisible || !restReminder) {
      setTired(false);
      return;
    }

    const markActive = () => {
      fatigue.current = touch(fatigue.current, Date.now());
    };
    ACTIVE_EVENTS.forEach((name) =>
      window.addEventListener(name, markActive, { passive: true }),
    );

    const timer = window.setInterval(() => {
      const now = Date.now();
      const state = fatigue.current;
      setTired(isTired(state, now));
      if (shouldRemind(state, now, true)) {
        fatigue.current = markReminded(state, now);
        showBubble(nextLine("rest", REST_LINES));
      }
    }, TICK_MS);

    return () => {
      ACTIVE_EVENTS.forEach((name) =>
        window.removeEventListener(name, markActive),
      );
      window.clearInterval(timer);
    };
  }, [petVisible, restReminder, showBubble]);

  // 卸载时清掉待执行的计时器
  useEffect(
    () => () => {
      if (bubbleTimer.current !== null) window.clearTimeout(bubbleTimer.current);
      if (deltaTimer.current !== null) window.clearTimeout(deltaTimer.current);
    },
    [],
  );

  async function handleCheckin() {
    setBusy(true);
    const ok = await checkin();
    setBusy(false);
    if (ok) showBubble(nextLine("checkin", CHECKIN_LINES));
  }

  if (!petVisible) return null;

  const tier = data?.tier ?? 1;
  const progress = data?.progress ?? 0;
  const lights = data?.wing_lights ?? 0;

  return (
    <>
      {tierUp && (
        <TierUpOverlay
          tier={tierUp.tier}
          line={tierUp.line}
          lights={tierUp.lights}
          onDone={() => setTierUp(null)}
        />
      )}

      <div className="fixed bottom-36 right-4 z-40 lg:bottom-24 lg:right-5">
        <div className="relative flex flex-col items-end">
          {bubble && (
            <div className="absolute bottom-full right-0 mb-2 w-48 rounded-xl border border-paper-200 bg-white/95 px-3 py-2 text-[12px] leading-snug text-ink-700 shadow-lg">
              {bubble}
            </div>
          )}

          {delta !== null && (
            <span className="absolute right-full top-0 mr-2 rounded-full bg-brand-500 px-2 py-0.5 text-[11px] font-medium text-white shadow">
              +{delta}
            </span>
          )}

          {open && data && (
            <PetPanel
              data={data}
              tired={tired}
              busy={busy}
              error={error}
              onCheckin={() => void handleCheckin()}
              onRefresh={refreshPet}
              onClose={() => setOpen(false)}
            />
          )}

          <button
            type="button"
            onClick={() => {
              if (!data) {
                void load();
                return;
              }
              setOpen((value) => !value);
            }}
            aria-label="打开学习精灵"
            aria-expanded={open}
            className="flex h-14 w-14 items-center justify-center rounded-full border border-paper-200 bg-white/80 backdrop-blur transition-transform hover:-translate-y-0.5 hover:border-brand-300"
            style={{ boxShadow: "var(--shadow-float)" }}
          >
            <PetSprite
              tier={tier}
              progress={progress}
              tired={tired}
              lights={lights}
              size={44}
              outfit={data?.outfit ?? null}
              backdrop={data?.backdrop ?? null}
            />
          </button>

          {data && (
            <span
              aria-label={`当前积分 ${formatPoints(data.points)}`}
              className="mt-1 rounded-full bg-white/80 px-2 py-0.5 text-[10px] text-ink-500 backdrop-blur"
            >
              {formatPoints(data.points)}
            </span>
          )}
        </div>
      </div>
    </>
  );
}

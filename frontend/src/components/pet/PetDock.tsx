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
import { usePetStore } from "../../stores/petStore";
import { usePrefsStore } from "../../stores/prefsStore";
import PetPanel from "./PetPanel";
import PetSprite from "./PetSprite";

const REST_TIP = "歇会儿吧，我眼睛都花了";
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

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [delta, setDelta] = useState<number | null>(null);
  const [bubble, setBubble] = useState<string | null>(null);
  const [tired, setTired] = useState(false);

  const fatigue = useRef<FatigueState>(initialFatigue(Date.now()));
  const lastPoints = useRef<number | null>(null);
  const bubbleTimer = useRef<number | null>(null);
  const deltaTimer = useRef<number | null>(null);

  const showBubble = useCallback((text: string) => {
    setBubble(text);
    if (bubbleTimer.current !== null) window.clearTimeout(bubbleTimer.current);
    bubbleTimer.current = window.setTimeout(() => setBubble(null), BUBBLE_MS);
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

  // 积分变多时冒一个 +N，自己消失；首次加载不冒，避免一进来就弹 300
  useEffect(() => {
    if (!data) return;
    const previous = lastPoints.current;
    lastPoints.current = data.points;
    if (previous === null || data.points <= previous) return;

    setDelta(data.points - previous);
    if (deltaTimer.current !== null) window.clearTimeout(deltaTimer.current);
    deltaTimer.current = window.setTimeout(() => setDelta(null), DELTA_MS);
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
        showBubble(REST_TIP);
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
    if (ok) showBubble("今天也算数");
  }

  if (!petVisible) return null;

  const tier = data?.tier ?? 1;
  const progress = data?.progress ?? 0;

  return (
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
          <PetSprite tier={tier} progress={progress} tired={tired} size={44} />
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
  );
}

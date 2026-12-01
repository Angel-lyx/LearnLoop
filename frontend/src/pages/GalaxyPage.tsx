import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { statsApi } from "../lib/api";
import {
  GALAXY_HEIGHT,
  GALAXY_WIDTH,
  initialView,
  layout,
  panBy,
  zoomAt,
  type GalaxyLink,
  type GalaxyNode,
} from "../lib/galaxy";

interface Payload {
  nodes: GalaxyNode[];
  links: GalaxyLink[];
}

function shortLabel(text: string, limit = 10): string {
  return text.length > limit ? `${text.slice(0, limit)}…` : text;
}

export default function GalaxyPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState(initialView);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const dragged = useRef(false);

  useEffect(() => {
    statsApi
      .galaxy()
      .then(setData)
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : "星系加载失败"),
      );
  }, []);

  const points = useMemo(() => (data ? layout(data.nodes) : {}), [data]);

  // 滚轮缩放：监听要挂在原生事件上，passive:false 才能阻止页面滚动
  useEffect(() => {
    const element = svgRef.current;
    if (!element) return;

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      const px = ((event.clientX - rect.left) / rect.width) * GALAXY_WIDTH;
      const py = ((event.clientY - rect.top) / rect.height) * GALAXY_HEIGHT;
      setView((current) =>
        zoomAt(current, event.deltaY < 0 ? 1.12 : 1 / 1.12, px, py),
      );
    };

    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, []);

  function handlePointerDown(event: React.PointerEvent<SVGSVGElement>) {
    drag.current = { x: event.clientX, y: event.clientY, moved: false };
    dragged.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: React.PointerEvent<SVGSVGElement>) {
    const current = drag.current;
    if (!current) return;

    const rect = event.currentTarget.getBoundingClientRect();
    const dx = ((event.clientX - current.x) / rect.width) * GALAXY_WIDTH;
    const dy = ((event.clientY - current.y) / rect.height) * GALAXY_HEIGHT;

    if (Math.abs(event.clientX - current.x) + Math.abs(event.clientY - current.y) > 3) {
      current.moved = true;
      dragged.current = true;
    }
    current.x = event.clientX;
    current.y = event.clientY;
    setView((previous) => panBy(previous, dx, dy));
  }

  function handlePointerUp() {
    drag.current = null;
  }

  function openNode(node: GalaxyNode) {
    if (dragged.current) {
      dragged.current = false;
      return;
    }
    if (node.type === "subject") navigate(`/subjects/${node.subject_id}`);
    else if (node.type === "material") navigate(`/materials/${node.id.slice(1)}`);
    else navigate(`/subjects/${node.subject_id}`);
  }

  if (error) {
    return (
      <div className="card px-6 py-10 text-center text-sm text-ink-500">
        {error}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="card px-6 py-14 text-center text-sm text-ink-400">
        正在点亮星球…
      </div>
    );
  }

  const zoomPercent = Math.round(view.scale * 100);

  return (
    <div className="space-y-5">
      <header className="flex items-end justify-between gap-3">
        <div>
          <h1 className="page-title">学科星系</h1>
          <p className="mt-1.5 text-sm text-ink-400">
            学科是恒星，资料是行星，错题是小行星带；滚轮缩放、拖动平移
          </p>
        </div>
        <Link to="/" className="btn btn-soft hidden sm:inline-flex">
          回主页
        </Link>
      </header>

      {data.nodes.length === 0 ? (
        <div className="card px-6 py-14 text-center">
          <p className="text-sm text-ink-700">还没有星球</p>
          <p className="mt-1 text-xs text-ink-400">
            先建一个学科，再把资料传上去
          </p>
          <Link to="/subjects" className="btn btn-soft mt-4">
            去建学科
          </Link>
        </div>
      ) : (
        <div className="relative">
          <div className="card overflow-hidden p-2">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${GALAXY_WIDTH} ${GALAXY_HEIGHT}`}
              className="h-auto w-full cursor-grab touch-none active:cursor-grabbing"
              role="img"
              aria-label="学科星系图"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              onDoubleClick={() => setView(initialView())}
            >
              <rect
                width={GALAXY_WIDTH}
                height={GALAXY_HEIGHT}
                fill="url(#galaxy-bg)"
              />
              <defs>
                <radialGradient id="galaxy-bg">
                  <stop offset="0%" stopColor="#fbf9f2" />
                  <stop offset="100%" stopColor="#f3efe2" />
                </radialGradient>
              </defs>

              <g transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>
                {data.links.map((link) => {
                  const from = points[link.source];
                  const to = points[link.target];
                  if (!from || !to) return null;
                  return (
                    <line
                      key={`${link.source}-${link.target}`}
                      x1={from.x}
                      y1={from.y}
                      x2={to.x}
                      y2={to.y}
                      stroke="#ddd6c6"
                      strokeWidth="1"
                    />
                  );
                })}

                {data.nodes.map((node) => {
                  const point = points[node.id];
                  if (!point) return null;
                  const isSubject = node.type === "subject";
                  return (
                    <g
                      key={node.id}
                      onClick={() => openNode(node)}
                      className="cursor-pointer"
                      role="link"
                      aria-label={node.label}
                    >
                      <title>{node.label}</title>
                      <circle
                        cx={point.x}
                        cy={point.y}
                        r={node.size}
                        fill={node.color}
                        opacity={isSubject ? 0.92 : 0.72}
                      />
                      {isSubject && (
                        <text
                          x={point.x}
                          y={point.y + node.size + 16}
                          textAnchor="middle"
                          fontSize="13"
                          fill="#6b6459"
                        >
                          {node.label}
                        </text>
                      )}
                      {node.type === "material" && view.scale >= 1.15 && (
                        <text
                          x={point.x}
                          y={point.y + node.size + 11}
                          textAnchor="middle"
                          fontSize="9"
                          fill="#8a8172"
                        >
                          {shortLabel(node.label)}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            </svg>
          </div>

          <div className="absolute bottom-4 right-4 flex flex-col gap-1.5">
            <button
              onClick={() =>
                setView((current) =>
                  zoomAt(current, 1.25, GALAXY_WIDTH / 2, GALAXY_HEIGHT / 2),
                )
              }
              aria-label="放大"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-paper-200 bg-white/90 text-ink-600 shadow-sm"
            >
              +
            </button>
            <button
              onClick={() =>
                setView((current) =>
                  zoomAt(current, 0.8, GALAXY_WIDTH / 2, GALAXY_HEIGHT / 2),
                )
              }
              aria-label="缩小"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-paper-200 bg-white/90 text-ink-600 shadow-sm"
            >
              −
            </button>
            <button
              onClick={() => setView(initialView())}
              aria-label="重置视图"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-paper-200 bg-white/90 text-[11px] text-ink-500 shadow-sm"
            >
              {zoomPercent}%
            </button>
          </div>

          <p className="mt-2 text-center text-[11px] text-ink-400">
            放大到 115% 以上会显示资料名称；双击画布重置视图
          </p>
        </div>
      )}
    </div>
  );
}

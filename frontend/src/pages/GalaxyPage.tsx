import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { statsApi } from "../lib/api";
import {
  GALAXY_HEIGHT,
  GALAXY_WIDTH,
  layout,
  type GalaxyLink,
  type GalaxyNode,
} from "../lib/galaxy";

interface Payload {
  nodes: GalaxyNode[];
  links: GalaxyLink[];
}

export default function GalaxyPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    statsApi
      .galaxy()
      .then(setData)
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : "星系加载失败"),
      );
  }, []);

  const points = useMemo(() => (data ? layout(data.nodes) : {}), [data]);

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

  return (
    <div className="space-y-5">
      <header className="flex items-end justify-between gap-3">
        <div>
          <h1 className="page-title">学科星系</h1>
          <p className="mt-1.5 text-sm text-ink-400">
            学科是恒星，资料是行星，错题是红色的小行星带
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
        <div className="card overflow-hidden p-2">
          <svg
            viewBox={`0 0 ${GALAXY_WIDTH} ${GALAXY_HEIGHT}`}
            className="h-auto w-full"
            role="img"
            aria-label="学科星系图"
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
              const interactive = node.type === "subject";
              return (
                <g
                  key={node.id}
                  onClick={() => {
                    if (node.type === "subject") {
                      navigate(`/subjects/${node.subject_id}`);
                    } else if (node.type === "material") {
                      navigate(`/materials/${node.id.slice(1)}`);
                    } else {
                      navigate(`/subjects/${node.subject_id}`);
                    }
                  }}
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
                    opacity={interactive ? 0.92 : 0.72}
                  />
                  {interactive && (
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
                </g>
              );
            })}
          </svg>
        </div>
      )}

      <p className="text-center text-xs text-ink-400">
        点星球进入学科，点资料直接打开文件
      </p>
    </div>
  );
}

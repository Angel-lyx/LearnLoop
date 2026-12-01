import { tierLabel, visual } from "../../lib/pet";

interface Props {
  tier: number;
  progress: number;
  tired?: boolean;
  /** 羽化后点亮的纹路数，0–6 */
  lights?: number;
  size?: number;
  /** 当前穿着的衣服/背景，null 表示没穿 */
  outfit?: string | null;
  backdrop?: string | null;
}

const BODY_RADIUS = [7.5, 9, 11.5, 12.5, 13];

/** 六道纹路的位置：左翼三点、右翼三点，按点亮数依次亮起 */
const RUNES: [number, number][] = [
  [-21, -1],
  [-18, 3],
  [-15, 6],
  [15, 6],
  [18, 3],
  [21, -1],
];

function Leaves() {
  return (
    <g>
      <path
        d="M 0 6 Q 0 2 0 -2"
        stroke="#7FB069"
        strokeWidth="1.6"
        strokeLinecap="round"
        fill="none"
      />
      <ellipse
        cx="-7"
        cy="-13"
        rx="3.6"
        ry="7"
        fill="#7FB069"
        transform="rotate(-24 -7 -13)"
      />
      <ellipse
        cx="7"
        cy="-13"
        rx="3.6"
        ry="7"
        fill="#9BC48A"
        transform="rotate(24 7 -13)"
      />
    </g>
  );
}

function Cape() {
  return (
    <path
      d="M -11 0 C -14 10 -10 14 0 14 C 10 14 14 10 11 0 Z"
      fill="#C98B7A"
      opacity="0.9"
    />
  );
}

function Horns() {
  return (
    <g fill="#E3C79A" stroke="#C8A96E" strokeWidth="0.8">
      <path d="M -5 -11 L -3 -17 L -1 -11 Z" />
      <path d="M 1 -11 L 3 -17 L 5 -11 Z" />
    </g>
  );
}

function Wings({ lights }: { lights: number }) {
  return (
    <g>
      <g opacity="0.85">
        <path
          d="M -11 -2 C -23 -11 -28 2 -19 10 C -15 14 -12 9 -10 5 Z"
          fill="#CFE0FF"
          stroke="#9DB8E8"
          strokeWidth="1"
        />
        <path
          d="M 11 -2 C 23 -11 28 2 19 10 C 15 14 12 9 10 5 Z"
          fill="#CFE0FF"
          stroke="#9DB8E8"
          strokeWidth="1"
        />
      </g>
      {RUNES.map(([x, y], index) => {
        const lit = index < lights;
        return (
          <circle
            key={`${x}-${y}`}
            cx={x}
            cy={y}
            r="1.5"
            fill={lit ? "#FFD98A" : "#AFC4E8"}
            opacity={lit ? 1 : 0.5}
          />
        );
      })}
    </g>
  );
}

function Face() {
  return (
    <g>
      <circle cx="-4.2" cy="-1.5" r="1.7" fill="#4A3F33" />
      <circle cx="4.2" cy="-1.5" r="1.7" fill="#4A3F33" />
      <circle cx="-4.8" cy="-2.1" r="0.55" fill="#FFFFFF" opacity="0.9" />
      <circle cx="3.6" cy="-2.1" r="0.55" fill="#FFFFFF" opacity="0.9" />
      <ellipse cx="-7.2" cy="2.4" rx="1.5" ry="0.9" fill="#F2A5A5" opacity="0.5" />
      <ellipse cx="7.2" cy="2.4" rx="1.5" ry="0.9" fill="#F2A5A5" opacity="0.5" />
      <path
        d="M -3 4 Q 0 6.4 3 4"
        stroke="#4A3F33"
        strokeWidth="1.3"
        fill="none"
        strokeLinecap="round"
      />
    </g>
  );
}

function SleepyFace() {
  return (
    <g stroke="#4A3F33" strokeWidth="1.4" fill="none" strokeLinecap="round">
      <path d="M -6 -1.5 Q -4.2 0.6 -2.4 -1.5" />
      <path d="M 2.4 -1.5 Q 4.2 0.6 6 -1.5" />
      <circle cx="0" cy="4.6" r="1.5" fill="#4A3F33" stroke="none" />
    </g>
  );
}

/** 背景：只在选了背景时才画，和精灵共用 64×64 画布 */
function Backdrop({ id }: { id: string }) {
  if (id === "night") {
    return (
      <g>
        <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#bg-night)" />
        <circle cx="44" cy="16" r="5" fill="#FFF3C4" opacity="0.9" />
        <circle cx="42" cy="14.5" r="1" fill="#FFFDF0" opacity="0.8" />
        {[
          [16, 14],
          [24, 22],
          [50, 30],
          [18, 34],
          [38, 12],
        ].map(([x, y], index) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={index % 2 ? 0.8 : 1.1} fill="#FFF7D6" opacity="0.75" />
        ))}
      </g>
    );
  }
  if (id === "sakura") {
    return (
      <g>
        <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#bg-sakura)" />
        {[
          [14, 12, -20],
          [48, 18, 15],
          [22, 44, 40],
          [50, 46, -30],
        ].map(([x, y, rotate]) => (
          <ellipse
            key={`${x}-${y}`}
            cx={x}
            cy={y}
            rx="2.2"
            ry="3.4"
            fill="#F8C7D8"
            opacity="0.85"
            transform={`rotate(${rotate} ${x} ${y})`}
          />
        ))}
      </g>
    );
  }
  if (id === "desk") {
    return (
      <g>
        <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#bg-desk)" />
        <rect x="2" y="40" width="60" height="22" fill="#E8CFA4" opacity="0.55" />
        <rect x="10" y="12" width="18" height="14" rx="2" fill="#FFFDF6" opacity="0.75" />
      </g>
    );
  }
  return null;
}

/** 衣服：围巾 / 连帽衫 / 小斗篷，都画在身体之上 */
function Outfit({ id }: { id: string }) {
  if (id === "scarf") {
    return (
      <g>
        <path
          d="M -9 1 Q 0 7 9 1"
          stroke="#D96A5A"
          strokeWidth="3.6"
          fill="none"
          strokeLinecap="round"
        />
        <path d="M 6 3 L 8 13 L 4.5 12.5 L 4 3.5 Z" fill="#C25448" />
        <path d="M 8 13 L 8 16 M 6.5 13 L 6.3 15.6" stroke="#C25448" strokeWidth="0.8" />
      </g>
    );
  }
  if (id === "hoodie") {
    return (
      <g>
        <path
          d="M -10 -6 Q -11 -16 0 -16 Q 11 -16 10 -6 Q 6 -9 0 -9 Q -6 -9 -10 -6 Z"
          fill="#7E9B6B"
          stroke="#5F7A50"
          strokeWidth="0.8"
        />
        <path d="M -4 -9 L -4 -2 M 4 -9 L 4 -2" stroke="#5F7A50" strokeWidth="1" strokeLinecap="round" />
        <path
          d="M -8 6 Q 0 11 8 6"
          stroke="#5F7A50"
          strokeWidth="2.2"
          fill="none"
          strokeLinecap="round"
        />
      </g>
    );
  }
  if (id === "cape") {
    return (
      <g>
        <path
          d="M -10 0 C -13 9 -9 14 0 14 C 9 14 13 9 10 0 Z"
          fill="#5B6CB8"
          stroke="#43529B"
          strokeWidth="0.9"
        />
        <path
          d="M -10 0 Q 0 5 10 0 L 8 -3 Q 0 1 -8 -3 Z"
          fill="#43529B"
          opacity="0.85"
        />
      </g>
    );
  }
  return null;
}

/**
 * 几何精灵：五档共用同一副骨架，升级只叠加叶子、手臂、披风与光翼，
 * 体型在档位内随进度连续放大，避免「换了个物种」的跳变。
 *
 * 视觉上用径向渐变 + 高光 + 落地投影做出立体感，不引入 3D 依赖。
 */
export default function PetSprite({
  tier,
  progress,
  tired = false,
  lights = 0,
  size = 56,
  outfit = null,
  backdrop = null,
}: Props) {
  const level = Math.min(Math.max(Math.round(tier), 1), 5);
  const { scale, glow } = visual(progress);
  const base = BODY_RADIUS[level - 1];
  // 往下一档的半径过渡四成，档位之间的突变就被摊平了
  const next = BODY_RADIUS[Math.min(level, 4)];
  const radius = base + (next - base) * Math.min(Math.max(progress, 0), 1) * 0.4;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label={tired ? `${tierLabel(level)}，正在打哈欠` : `学习精灵：${tierLabel(level)}`}
    >
      <defs>
        <radialGradient id="pet-halo">
          <stop offset="0%" stopColor="#F7C873" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#F7C873" stopOpacity="0" />
        </radialGradient>
        {/* 身体：左上打光、右下压暗，做出球面的立体感 */}
        <radialGradient id="pet-body" cx="35%" cy="28%" r="78%">
          <stop offset="0%" stopColor="#FFF8E8" />
          <stop offset="55%" stopColor="#F6E6C8" />
          <stop offset="100%" stopColor="#E6CDA2" />
        </radialGradient>
        <linearGradient id="bg-desk" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFF6E4" />
          <stop offset="100%" stopColor="#F3DFBB" />
        </linearGradient>
        <linearGradient id="bg-night" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2B3760" />
          <stop offset="100%" stopColor="#4A5A8C" />
        </linearGradient>
        <linearGradient id="bg-sakura" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FDEBF1" />
          <stop offset="100%" stopColor="#F7CFDD" />
        </linearGradient>
        <filter id="pet-shadow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="1.6" />
        </filter>
      </defs>

      {backdrop ? <Backdrop id={backdrop} /> : null}

      <circle cx="32" cy="34" r="24" fill="url(#pet-halo)" opacity={glow} />

      <g transform={`translate(32 34) scale(${scale})`}>
        {/* 落地投影，让精灵像站在地上而不是浮着 */}
        <ellipse cx="0" cy={radius + 5.5} rx={radius * 0.85} ry="3" fill="#8B7355" opacity="0.22" filter="url(#pet-shadow)" />

        {level >= 5 && <Wings lights={lights} />}
        {level >= 4 && <Cape />}
        {level >= 4 && <Horns />}
        {level >= 2 && <Leaves />}

        <circle r={radius} fill="url(#pet-body)" stroke="#C8A96E" strokeWidth="1.4" />

        {/* 内阴影与高光：一圈压暗 + 一块弧形反光 */}
        <path
          d={`M ${-radius * 0.98} 0 A ${radius * 0.98} ${radius * 0.98} 0 0 0 ${radius * 0.98} 0`}
          fill="#B98F55"
          opacity="0.10"
        />
        <ellipse
          cx={-radius * 0.34}
          cy={-radius * 0.42}
          rx={radius * 0.36}
          ry={radius * 0.24}
          fill="#FFFFFF"
          opacity="0.55"
          transform={`rotate(-24 ${-radius * 0.34} ${-radius * 0.42})`}
        />

        {level === 1 && (
          <g>
            <circle
              r={radius + 3.5}
              fill="none"
              stroke="#E8B65B"
              strokeWidth="0.9"
              opacity="0.45"
            />
            <circle r="2.4" fill="#E8B65B" opacity="0.9" />
          </g>
        )}

        {level >= 3 && (
          <g>
            <ellipse cx="-12.5" cy="5" rx="3" ry="2.2" fill="#F6E6C8" stroke="#C8A96E" strokeWidth="1" />
            <ellipse cx="12.5" cy="5" rx="3" ry="2.2" fill="#F6E6C8" stroke="#C8A96E" strokeWidth="1" />
          </g>
        )}

        {level >= 3 && (tired ? <SleepyFace /> : <Face />)}

        {level >= 5 && (
          <circle
            r={radius + 6}
            fill="none"
            stroke="#FFD98A"
            strokeWidth="1"
            opacity="0.55"
          />
        )}

        {outfit ? <Outfit id={outfit} /> : null}
      </g>

      {tired && (
        <text x="47" y="17" fontSize="9" fill="#8B7E66" aria-hidden>
          z z
        </text>
      )}
    </svg>
  );
}

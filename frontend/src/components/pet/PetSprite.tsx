import { tierLabel, visual } from "../../lib/pet";

interface Props {
  tier: number;
  progress: number;
  tired?: boolean;
  size?: number;
}

const BODY_RADIUS = [7.5, 9, 11.5, 12.5, 13];

function Leaves() {
  return (
    <g>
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

function Wings() {
  return (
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
  );
}

function Face() {
  return (
    <g>
      <circle cx="-4.2" cy="-1.5" r="1.7" fill="#4A3F33" />
      <circle cx="4.2" cy="-1.5" r="1.7" fill="#4A3F33" />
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

/**
 * 几何精灵：五档共用同一副骨架，升级只叠加叶子、披风、光翼，
 * 体型在档位内随进度连续放大，避免「换了个物种」的跳变。
 */
export default function PetSprite({
  tier,
  progress,
  tired = false,
  size = 56,
}: Props) {
  const level = Math.min(Math.max(Math.round(tier), 1), 5);
  const { scale, glow } = visual(progress);
  const radius = BODY_RADIUS[level - 1];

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
      </defs>

      <circle cx="32" cy="34" r="24" fill="url(#pet-halo)" opacity={glow} />

      <g transform={`translate(32 34) scale(${scale})`}>
        {level >= 5 && <Wings />}
        {level >= 4 && <Cape />}
        {level >= 2 && <Leaves />}
        <circle
          r={radius}
          fill="#F6E6C8"
          stroke="#C8A96E"
          strokeWidth="1.4"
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
        {level >= 3 && (tired ? <SleepyFace /> : <Face />)}
      </g>

      {tired && (
        <text x="47" y="17" fontSize="9" fill="#8B7E66" aria-hidden>
          z z
        </text>
      )}
    </svg>
  );
}

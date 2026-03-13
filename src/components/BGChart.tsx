import type { Meal, NightscoutSgvEntry } from "../types";
import { formatTimeLabel } from "../utils/date";

interface BGChartProps {
  entries: NightscoutSgvEntry[];
  meals?: Meal[];
  targetMax?: number;
  targetMin?: number;
}

const VIEWBOX_HEIGHT = 300;
const VIEWBOX_WIDTH = 760;
const PADDING = {
  bottom: 42,
  left: 52,
  right: 18,
  top: 18
};

function uniqueNumbers(values: number[]) {
  return Array.from(new Set(values)).sort((left, right) => left - right);
}

function roundDownToTen(value: number) {
  return Math.floor(value / 10) * 10;
}

function roundUpToTen(value: number) {
  return Math.ceil(value / 10) * 10;
}

export default function BGChart({
  entries,
  meals = [],
  targetMax = 180,
  targetMin = 70
}: BGChartProps) {
  if (entries.length === 0) {
    return (
      <div className="rounded-[1.75rem] border border-dashed border-slate-300 bg-white/70 p-6 text-sm text-slate-500">
        No BG data available for this range.
      </div>
    );
  }

  const innerHeight = VIEWBOX_HEIGHT - PADDING.top - PADDING.bottom;
  const innerWidth = VIEWBOX_WIDTH - PADDING.left - PADDING.right;
  const timestamps = entries.map((entry) => entry.date.getTime());
  const values = entries.map((entry) => entry.sgv);
  const minTime = Math.min(...timestamps);
  const maxTime = Math.max(...timestamps);
  const chartMinTime = minTime;
  const chartMaxTime = maxTime === minTime ? minTime + 60_000 : maxTime;
  const yMin = Math.max(40, roundDownToTen(Math.min(...values, targetMin) - 15));
  const yMax = Math.max(220, roundUpToTen(Math.max(...values, targetMax) + 15));

  function xForTime(timestamp: number) {
    return (
      PADDING.left + ((timestamp - chartMinTime) / (chartMaxTime - chartMinTime || 1)) * innerWidth
    );
  }

  function yForValue(value: number) {
    return PADDING.top + ((yMax - value) / (yMax - yMin || 1)) * innerHeight;
  }

  const linePath = entries
    .map((entry, index) => {
      const command = index === 0 ? "M" : "L";
      return `${command} ${xForTime(entry.date.getTime()).toFixed(1)} ${yForValue(entry.sgv).toFixed(1)}`;
    })
    .join(" ");
  const firstX = xForTime(entries[0].date.getTime());
  const lastX = xForTime(entries.at(-1)?.date.getTime() ?? chartMaxTime);
  const chartBottom = PADDING.top + innerHeight;
  const areaPath = `${linePath} L ${lastX.toFixed(1)} ${chartBottom.toFixed(1)} L ${firstX.toFixed(1)} ${chartBottom.toFixed(1)} Z`;
  const yTicks = uniqueNumbers([yMin, targetMin, 120, targetMax, yMax]).filter(
    (value) => value >= yMin && value <= yMax
  );
  const timeTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
    const timestamp = chartMinTime + (chartMaxTime - chartMinTime) * ratio;
    return {
      label: formatTimeLabel(new Date(timestamp)),
      x: xForTime(timestamp)
    };
  });
  const showMealLabels = meals.length <= 6;

  return (
    <div className="overflow-hidden rounded-[1.75rem] border border-white/70 bg-white/90 p-4 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.55)]">
      <svg
        aria-label="Blood glucose chart with meal markers"
        className="h-auto w-full"
        role="img"
        viewBox={`0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}`}
      >
        <title>Blood glucose chart with target range and meal markers</title>
        <defs>
          <linearGradient id="bg-line-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#14b8a6" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#14b8a6" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        <rect
          fill="#dcfce7"
          height={Math.max(0, yForValue(targetMin) - yForValue(targetMax))}
          opacity="0.95"
          rx="18"
          width={innerWidth}
          x={PADDING.left}
          y={yForValue(targetMax)}
        />

        {yTicks.map((tick) => (
          <g key={tick}>
            <line
              stroke={tick === targetMin || tick === targetMax ? "#86efac" : "#e2e8f0"}
              strokeDasharray={tick === targetMin || tick === targetMax ? "0" : "4 6"}
              strokeWidth="1"
              x1={PADDING.left}
              x2={PADDING.left + innerWidth}
              y1={yForValue(tick)}
              y2={yForValue(tick)}
            />
            <text
              fill="#64748b"
              fontSize="12"
              textAnchor="end"
              x={PADDING.left - 10}
              y={yForValue(tick) + 4}
            >
              {tick}
            </text>
          </g>
        ))}

        {meals.map((meal) => {
          const mealTime = meal.timestamp.getTime();

          if (mealTime < chartMinTime || mealTime > chartMaxTime) {
            return null;
          }

          const x = xForTime(mealTime);

          return (
            <g key={meal.id}>
              <line
                stroke="#f59e0b"
                strokeDasharray="3 5"
                strokeWidth="1.5"
                x1={x}
                x2={x}
                y1={PADDING.top}
                y2={chartBottom}
              />
              <circle cx={x} cy={chartBottom + 8} fill="#f59e0b" r="4" />
              {showMealLabels ? (
                <text
                  fill="#92400e"
                  fontSize="11"
                  textAnchor="middle"
                  x={x}
                  y={chartBottom + 24}
                >
                  {meal.carbsFinal.toFixed(0)}g
                </text>
              ) : null}
              <title>{`${meal.description}: ${meal.carbsFinal.toFixed(1)} g carbs`}</title>
            </g>
          );
        })}

        <path d={areaPath} fill="url(#bg-line-fill)" />
        <path
          d={linePath}
          fill="none"
          stroke="#0f766e"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="3"
        />

        {entries.map((entry, index) => {
          const isLatestPoint = index === entries.length - 1;

          return (
            <circle
              key={entry.id}
              cx={xForTime(entry.date.getTime())}
              cy={yForValue(entry.sgv)}
              fill={isLatestPoint ? "#0f766e" : "#14b8a6"}
              r={isLatestPoint ? 4.5 : 3}
            />
          );
        })}

        {timeTicks.map((tick) => (
          <g key={`${tick.label}-${tick.x}`}>
            <line
              stroke="#cbd5e1"
              strokeWidth="1"
              x1={tick.x}
              x2={tick.x}
              y1={chartBottom}
              y2={chartBottom + 6}
            />
            <text
              fill="#64748b"
              fontSize="12"
              textAnchor="middle"
              x={tick.x}
              y={VIEWBOX_HEIGHT - 8}
            >
              {tick.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

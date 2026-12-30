import Svg, {
  Circle,
  Defs,
  G,
  Line,
  LinearGradient,
  Path,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { Text, View } from 'react-native';

import { formatNumber } from '@/lib/format';
import type { WeightSeriesPoint } from '@/lib/bodyMetrics';
import { colors } from '@/lib/theme';

function shortDayMonth(yyyyMmDd: string): string {
  const parts = yyyyMmDd.split('-');
  if (parts.length < 3) return yyyyMmDd;
  return `${parts[2]}.${parts[1]}`;
}

/* ---------------------------- WeightTrendChart ---------------------------- */

interface WeightTrendChartProps {
  points: WeightSeriesPoint[];
}

export function WeightTrendChart({ points }: WeightTrendChartProps) {
  if (points.length === 0) {
    return (
      <View className="h-44 items-center justify-center rounded-2xl bg-zinc-950 px-4">
        <Text className="text-center text-xs text-zinc-500">
          Dodaj pierwszy pomiar wagi powyżej, aby zobaczyć wykres i 7-dniową średnią kroczącą.
        </Text>
      </View>
    );
  }

  const width = 340;
  const height = 180;
  const padLeft = 42;
  const padRight = 14;
  const padTop = 16;
  const padBottom = 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const allValues = points.flatMap((p) => [p.weightKg, p.movingAvg7d]);
  const rawMin = Math.min(...allValues);
  const rawMax = Math.max(...allValues);
  const padding = Math.max(0.6, (rawMax - rawMin) * 0.18);
  const minY = rawMin - padding;
  const maxY = rawMax + padding;
  const spanY = Math.max(0.5, maxY - minY);

  const minTs = points[0].timestamp;
  const maxTs = points[points.length - 1].timestamp;
  const spanTs = maxTs - minTs;

  const getX = (pt: WeightSeriesPoint, idx: number) => {
    if (points.length === 1 || spanTs <= 0) return padLeft + plotW / 2;
    return padLeft + ((pt.timestamp - minTs) / spanTs) * plotW + idx * 0;
  };

  const getY = (val: number) => padTop + (1 - (val - minY) / spanY) * plotH;

  const avgCoords = points.map((pt, idx) => ({
    x: Math.round(getX(pt, idx) * 10) / 10,
    y: Math.round(getY(pt.movingAvg7d) * 10) / 10,
  }));

  const linePath = avgCoords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`)
    .join(' ');

  const bottomY = padTop + plotH;
  const areaPath =
    avgCoords.length >= 2
      ? `${linePath} L ${avgCoords[avgCoords.length - 1].x} ${bottomY} L ${avgCoords[0].x} ${bottomY} Z`
      : '';

  const gridTicks = [0, 0.5, 1].map((t) => {
    const val = maxY - t * spanY;
    return {
      y: Math.round((padTop + t * plotH) * 10) / 10,
      label: formatNumber(val, 1),
    };
  });

  const firstLabel = shortDayMonth(points[0].date);
  const midLabel =
    points.length >= 3 ? shortDayMonth(points[Math.floor(points.length / 2)].date) : null;
  const lastLabel =
    points.length >= 2 ? shortDayMonth(points[points.length - 1].date) : null;

  return (
    <View className="overflow-hidden rounded-2xl bg-zinc-950 py-2">
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        <Defs>
          <LinearGradient id="weightAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={colors.accent} stopOpacity="0.28" />
            <Stop offset="100%" stopColor={colors.accent} stopOpacity="0.0" />
          </LinearGradient>
        </Defs>

        {/* Horizontal grid lines & Y labels */}
        {gridTicks.map((tick, idx) => (
          <G key={idx}>
            <Line
              x1={padLeft}
              y1={tick.y}
              x2={width - padRight}
              y2={tick.y}
              stroke="#27272a"
              strokeWidth="1"
              strokeDasharray="3,3"
            />
            <SvgText
              x={padLeft - 6}
              y={tick.y + 3.5}
              fill="#71717a"
              fontSize="10"
              fontWeight="600"
              textAnchor="end"
            >
              {tick.label}
            </SvgText>
          </G>
        ))}

        {/* Area under 7-day moving average */}
        {areaPath ? <Path d={areaPath} fill="url(#weightAreaGrad)" /> : null}

        {/* Raw daily weight dots */}
        {points.map((pt, idx) => (
          <Circle
            key={`raw-${pt.date}-${idx}`}
            cx={getX(pt, idx)}
            cy={getY(pt.weightKg)}
            r={points.length > 45 ? 2.2 : 3.2}
            fill="#52525b"
          />
        ))}

        {/* 7-day moving average line */}
        {avgCoords.length >= 2 ? (
          <Path
            d={linePath}
            fill="none"
            stroke={colors.accent}
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : (
          <Circle
            cx={avgCoords[0].x}
            cy={avgCoords[0].y}
            r={5}
            fill={colors.accent}
          />
        )}

        {/* Latest moving average highlight dot */}
        {avgCoords.length >= 2 ? (
          <Circle
            cx={avgCoords[avgCoords.length - 1].x}
            cy={avgCoords[avgCoords.length - 1].y}
            r={4.2}
            fill={colors.accent}
            stroke="#09090b"
            strokeWidth="1.5"
          />
        ) : null}

        {/* X-axis labels */}
        <SvgText
          x={points.length === 1 ? padLeft + plotW / 2 : padLeft}
          y={height - 8}
          fill="#71717a"
          fontSize="10"
          fontWeight="600"
          textAnchor={points.length === 1 ? 'middle' : 'start'}
        >
          {firstLabel}
        </SvgText>
        {midLabel ? (
          <SvgText
            x={padLeft + plotW / 2}
            y={height - 8}
            fill="#71717a"
            fontSize="10"
            fontWeight="600"
            textAnchor="middle"
          >
            {midLabel}
          </SvgText>
        ) : null}
        {lastLabel ? (
          <SvgText
            x={width - padRight}
            y={height - 8}
            fill="#71717a"
            fontSize="10"
            fontWeight="600"
            textAnchor="end"
          >
            {lastLabel}
          </SvgText>
        ) : null}
      </Svg>
    </View>
  );
}

/* ----------------------------- BarSeriesChart ----------------------------- */

export interface BarDatum {
  label: string;
  value: number;
  highlight?: boolean;
}

interface BarSeriesChartProps {
  bars: BarDatum[];
  targetValue?: number | null;
  targetLabel?: string;
  barColor?: string;
  emptyText?: string;
  unitSuffix?: string;
}

export function BarSeriesChart({
  bars,
  targetValue,
  targetLabel,
  barColor = colors.accent,
  emptyText = 'Brak danych w wybranym okresie.',
  unitSuffix = '',
}: BarSeriesChartProps) {
  const hasAnyPositive = bars.some((b) => b.value > 0);
  if (bars.length === 0 || !hasAnyPositive) {
    return (
      <View className="h-40 items-center justify-center rounded-2xl bg-zinc-950 px-4">
        <Text className="text-center text-xs text-zinc-500">{emptyText}</Text>
      </View>
    );
  }

  const width = 340;
  const height = 165;
  const padLeft = 40;
  const padRight = 12;
  const padTop = 16;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxBar = Math.max(...bars.map((b) => b.value), targetValue ?? 0, 1);
  const maxY = maxBar * 1.14;

  const slotW = plotW / bars.length;
  const barW = Math.max(4, Math.min(22, slotW * 0.64));
  const labelStride = bars.length <= 8 ? 1 : bars.length <= 16 ? 2 : Math.ceil(bars.length / 6);

  const getY = (v: number) => padTop + (1 - Math.min(maxY, Math.max(0, v)) / maxY) * plotH;
  const bottomY = padTop + plotH;

  return (
    <View className="overflow-hidden rounded-2xl bg-zinc-950 py-2">
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {/* Grid lines */}
        {[0, 0.5, 1].map((t, idx) => {
          const val = Math.round(maxY * (1 - t));
          const y = Math.round((padTop + t * plotH) * 10) / 10;
          return (
            <G key={idx}>
              <Line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#232329"
                strokeWidth="1"
              />
              <SvgText
                x={padLeft - 6}
                y={y + 3.5}
                fill="#71717a"
                fontSize="9.5"
                fontWeight="600"
                textAnchor="end"
              >
                {val >= 10000 ? `${Math.round(val / 1000)}k` : `${val}${unitSuffix}`}
              </SvgText>
            </G>
          );
        })}

        {/* Bars */}
        {bars.map((b, idx) => {
          const cx = padLeft + idx * slotW + slotW / 2;
          const topY = getY(b.value);
          const h = Math.max(b.value > 0 ? 2.5 : 0, bottomY - topY);
          const showLabel = idx % labelStride === 0 || idx === bars.length - 1;

          return (
            <G key={`${b.label}-${idx}`}>
              {b.value > 0 ? (
                <Rect
                  x={cx - barW / 2}
                  y={bottomY - h}
                  width={barW}
                  height={h}
                  rx={Math.min(5, barW / 2)}
                  fill={b.highlight ? '#bef264' : barColor}
                  fillOpacity={b.highlight ? 1 : 0.85}
                />
              ) : null}
              {showLabel ? (
                <SvgText
                  x={cx}
                  y={height - 8}
                  fill="#71717a"
                  fontSize="9.5"
                  fontWeight="600"
                  textAnchor="middle"
                >
                  {b.label}
                </SvgText>
              ) : null}
            </G>
          );
        })}

        {/* Optional dashed target line (e.g. daily kcal target) */}
        {targetValue && targetValue > 0 ? (
          <G>
            <Line
              x1={padLeft}
              y1={getY(targetValue)}
              x2={width - padRight}
              y2={getY(targetValue)}
              stroke={colors.warmup}
              strokeWidth="1.6"
              strokeDasharray="5,4"
            />
            {targetLabel ? (
              <SvgText
                x={width - padRight - 2}
                y={Math.max(11, getY(targetValue) - 4)}
                fill={colors.warmup}
                fontSize="9.5"
                fontWeight="700"
                textAnchor="end"
              >
                {targetLabel}
              </SvgText>
            ) : null}
          </G>
        ) : null}
      </Svg>
    </View>
  );
}

/* ------------------------- ExerciseProgressChart -------------------------- */

export interface ExerciseProgressPoint {
  date: string; // YYYY-MM-DD
  value: number;
  detail: string;
}

interface ExerciseProgressChartProps {
  points: ExerciseProgressPoint[];
  unitLabel: string;
}

export function ExerciseProgressChart({ points, unitLabel }: ExerciseProgressChartProps) {
  if (points.length === 0) {
    return (
      <View className="h-40 items-center justify-center rounded-2xl bg-zinc-950 px-4">
        <Text className="text-center text-xs text-zinc-500">
          Brak zaliczonych serii roboczych dla wybranego ćwiczenia w tym okresie.
        </Text>
      </View>
    );
  }

  const width = 340;
  const height = 165;
  const padLeft = 44;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const vals = points.map((p) => p.value);
  const rawMin = Math.min(...vals);
  const rawMax = Math.max(...vals);
  const padVal = Math.max(1, (rawMax - rawMin) * 0.22);
  const minY = Math.max(0, rawMin - padVal);
  const maxY = rawMax + padVal;
  const spanY = Math.max(1, maxY - minY);

  const coords = points.map((pt, idx) => {
    const x =
      points.length === 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (points.length - 1)) * plotW;
    const y = padTop + (1 - (pt.value - minY) / spanY) * plotH;
    return {
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      value: pt.value,
      date: pt.date,
    };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`)
    .join(' ');

  const peakVal = rawMax;

  return (
    <View className="overflow-hidden rounded-2xl bg-zinc-950 py-2">
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {[0, 0.5, 1].map((t, idx) => {
          const val = maxY - t * spanY;
          const y = Math.round((padTop + t * plotH) * 10) / 10;
          return (
            <G key={idx}>
              <Line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#232329"
                strokeWidth="1"
                strokeDasharray="3,3"
              />
              <SvgText
                x={padLeft - 6}
                y={y + 3.5}
                fill="#71717a"
                fontSize="9.5"
                fontWeight="600"
                textAnchor="end"
              >
                {formatNumber(val, 1)}
              </SvgText>
            </G>
          );
        })}

        {coords.length >= 2 ? (
          <Path
            d={linePath}
            fill="none"
            stroke={colors.accent}
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}

        {coords.map((c, idx) => {
          const isPeak = c.value === peakVal;
          return (
            <Circle
              key={`${c.date}-${idx}`}
              cx={c.x}
              cy={c.y}
              r={isPeak ? 4.8 : 3.5}
              fill={isPeak ? '#bef264' : colors.accent}
              stroke="#09090b"
              strokeWidth="1.5"
            />
          );
        })}

        <SvgText
          x={points.length === 1 ? padLeft + plotW / 2 : padLeft}
          y={height - 8}
          fill="#71717a"
          fontSize="9.5"
          fontWeight="600"
          textAnchor={points.length === 1 ? 'middle' : 'start'}
        >
          {shortDayMonth(points[0].date)}
        </SvgText>

        {points.length >= 2 ? (
          <SvgText
            x={width - padRight}
            y={height - 8}
            fill="#71717a"
            fontSize="9.5"
            fontWeight="600"
            textAnchor="end"
          >
            {shortDayMonth(points[points.length - 1].date)} ({unitLabel})
          </SvgText>
        ) : null}
      </Svg>
    </View>
  );
}

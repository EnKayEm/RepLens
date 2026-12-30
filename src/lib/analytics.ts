import type { BarDatum, ExerciseProgressPoint } from '@/components/charts/SvgCharts';
import {
  calculateUsNavyBodyFat,
  calculateWhtr,
  computePeriodWeightDelta,
  computeWeightTrend,
  extractLatestBodySnapshot,
  resolveProfileHeightCm,
  resolveProfileSex,
} from '@/lib/bodyMetrics';
import { dayKey, formatLoad, formatNumber } from '@/lib/format';
import { ALL_MUSCLES, muscleLabel } from '@/lib/muscles';
import { resolveMacroTargets, roundMacro } from '@/lib/nutrition';
import type {
  BodyMetric,
  Exercise,
  LoadUnit,
  MacroTotals,
  Meal,
  UserProfile,
  Workout,
  WorkoutSet,
} from '@/lib/types';

export type StatsPeriod = '7d' | '30d' | '365d';

export const PERIOD_OPTIONS: { key: StatsPeriod; label: string; days: number }[] = [
  { key: '7d', label: 'Tydzień (7 dni)', days: 7 },
  { key: '30d', label: 'Miesiąc (30 dni)', days: 30 },
  { key: '365d', label: 'Rok (365 dni)', days: 365 },
];

export interface StatsSetRow extends WorkoutSet {
  exercise: Exercise | Exercise[] | null;
}

export interface StatsWorkoutRow extends Workout {
  workout_sets: StatsSetRow[];
}

const DAY_MS = 86_400_000;
const SHORT_MONTHS = [
  'Sty', 'Lut', 'Mar', 'Kwi', 'Maj', 'Cze',
  'Lip', 'Sie', 'Wrz', 'Paź', 'Lis', 'Gru',
];

export function getPeriodStartDate(days: number): Date {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  start.setDate(start.getDate() - (days - 1));
  return start;
}

function unwrapExercise(raw: Exercise | Exercise[] | null | undefined): Exercise | null {
  if (!raw) return null;
  return Array.isArray(raw) ? (raw[0] ?? null) : raw;
}

/* --------------------- 1. Muscle Heatmap Aggregation ---------------------- */

export interface MuscleExerciseBreakdown {
  exerciseId: string;
  name: string;
  loadUnit: LoadUnit;
  primarySets: number;
  secondarySets: number;
  effectiveSets: number;
  tonnageKg: number;
  bestSetLabel: string;
}

export interface MuscleVolumeStat {
  muscleId: string;
  label: string;
  primarySets: number;
  secondarySets: number;
  /** primary * 1.0 + secondary * 0.5 */
  effectiveSets: number;
  tonnageKg: number;
  intensityLevel: 0 | 1 | 2 | 3 | 4;
  exercises: MuscleExerciseBreakdown[];
}

export function volumeToIntensityLevel(
  effectiveSets: number,
  periodDays: number,
): 0 | 1 | 2 | 3 | 4 {
  if (effectiveSets <= 0) return 0;
  const weeks = Math.max(1, periodDays / 7);
  const weeklyEquivalent = effectiveSets / weeks;
  if (weeklyEquivalent < 3.5) return 1;
  if (weeklyEquivalent < 8) return 2;
  if (weeklyEquivalent < 14) return 3;
  return 4;
}

export function computeMuscleHeatmap(params: {
  workouts: StatsWorkoutRow[];
  sinceTs: number;
  periodDays: number;
  latestBodyWeightKg: number | null;
}): Record<string, MuscleVolumeStat> {
  const { workouts, sinceTs, periodDays, latestBodyWeightKg } = params;

  const map: Record<
    string,
    {
      primarySets: number;
      secondarySets: number;
      tonnageKg: number;
      byExercise: Map<
        string,
        {
          exercise: Exercise;
          primarySets: number;
          secondarySets: number;
          tonnageKg: number;
          bestScore: number;
          bestSetLabel: string;
        }
      >;
    }
  > = {};

  for (const m of ALL_MUSCLES) {
    map[m] = {
      primarySets: 0,
      secondarySets: 0,
      tonnageKg: 0,
      byExercise: new Map(),
    };
  }

  for (const w of workouts) {
    if (!w.finished_at) continue;
    const startedTs = new Date(w.started_at).getTime();
    if (startedTs < sinceTs) continue;

    for (const rawSet of w.workout_sets ?? []) {
      if (rawSet.is_warmup || !rawSet.is_completed) continue;
      const ex = unwrapExercise(rawSet.exercise);
      if (!ex) continue;

      const load = rawSet.load_value == null ? 0 : Number(rawSet.load_value);
      const reps = rawSet.reps == null ? 0 : Number(rawSet.reps);
      if (reps <= 0) continue;

      let setTonnageKg = 0;
      if (ex.load_unit === 'kg' && load > 0) {
        setTonnageKg = load * reps;
      } else if (ex.load_unit === 'bw_plus') {
        const effectiveBw = (latestBodyWeightKg ?? 0) + Math.max(0, load);
        if (effectiveBw > 0) setTonnageKg = effectiveBw * reps;
      }

      const setScore =
        ex.load_unit === 'plates'
          ? load * 100 + reps
          : (ex.load_unit === 'bw_plus' ? (latestBodyWeightKg ?? 0) + load : load) *
            (1 + reps / 30);
      const setLabel = `${formatLoad(ex.load_unit, load)} × ${reps}`;

      const primarySet = new Set(ex.primary_muscles ?? []);
      const secondaryList = (ex.secondary_muscles ?? []).filter((m) => !primarySet.has(m));

      const recordHit = (muscleId: string, isPrimary: boolean) => {
        if (!map[muscleId]) {
          map[muscleId] = {
            primarySets: 0,
            secondarySets: 0,
            tonnageKg: 0,
            byExercise: new Map(),
          };
        }
        const bucket = map[muscleId];
        if (isPrimary) bucket.primarySets += 1;
        else bucket.secondarySets += 1;
        bucket.tonnageKg += isPrimary ? setTonnageKg : setTonnageKg * 0.5;

        const existing = bucket.byExercise.get(ex.id);
        if (existing) {
          if (isPrimary) existing.primarySets += 1;
          else existing.secondarySets += 1;
          existing.tonnageKg += setTonnageKg;
          if (setScore > existing.bestScore) {
            existing.bestScore = setScore;
            existing.bestSetLabel = setLabel;
          }
        } else {
          bucket.byExercise.set(ex.id, {
            exercise: ex,
            primarySets: isPrimary ? 1 : 0,
            secondarySets: isPrimary ? 0 : 1,
            tonnageKg: setTonnageKg,
            bestScore: setScore,
            bestSetLabel: setLabel,
          });
        }
      };

      for (const m of primarySet) recordHit(m, true);
      for (const m of secondaryList) recordHit(m, false);
    }
  }

  const out: Record<string, MuscleVolumeStat> = {};
  for (const [muscleId, bucket] of Object.entries(map)) {
    const effectiveSets = Math.round((bucket.primarySets + bucket.secondarySets * 0.5) * 10) / 10;
    const exercises: MuscleExerciseBreakdown[] = Array.from(bucket.byExercise.values())
      .map((entry) => ({
        exerciseId: entry.exercise.id,
        name: entry.exercise.name,
        loadUnit: entry.exercise.load_unit,
        primarySets: entry.primarySets,
        secondarySets: entry.secondarySets,
        effectiveSets: Math.round((entry.primarySets + entry.secondarySets * 0.5) * 10) / 10,
        tonnageKg: Math.round(entry.tonnageKg),
        bestSetLabel: entry.bestSetLabel,
      }))
      .sort((a, b) => b.effectiveSets - a.effectiveSets || b.tonnageKg - a.tonnageKg);

    out[muscleId] = {
      muscleId,
      label: muscleLabel(muscleId),
      primarySets: bucket.primarySets,
      secondarySets: bucket.secondarySets,
      effectiveSets,
      tonnageKg: Math.round(bucket.tonnageKg),
      intensityLevel: volumeToIntensityLevel(effectiveSets, periodDays),
      exercises,
    };
  }

  return out;
}

/* ------------------ 2. Training KPIs & Volume Bar Chart ------------------- */

export interface TrainingKpis {
  workoutsCount: number;
  workingSetsCount: number;
  tonnageKg: number;
  avgDurationMin: number;
  volumeBars: BarDatum[];
}

export function computeTrainingKpis(params: {
  workouts: StatsWorkoutRow[];
  period: StatsPeriod;
  sinceDate: Date;
  latestBodyWeightKg: number | null;
}): TrainingKpis {
  const { workouts, period, sinceDate, latestBodyWeightKg } = params;
  const sinceTs = sinceDate.getTime();

  let workoutsCount = 0;
  let workingSetsCount = 0;
  let tonnageKg = 0;
  let totalDurationMs = 0;

  const setsByDay = new Map<string, number>();
  const setsByMonth = new Map<string, number>();

  for (const w of workouts) {
    if (!w.finished_at) continue;
    const startTs = new Date(w.started_at).getTime();
    if (startTs < sinceTs) continue;

    workoutsCount += 1;
    const endTs = new Date(w.finished_at).getTime();
    if (endTs > startTs) totalDurationMs += endTs - startTs;

    const dKey = dayKey(w.started_at);
    const dObj = new Date(w.started_at);
    const mKey = `${dObj.getFullYear()}-${String(dObj.getMonth() + 1).padStart(2, '0')}`;

    for (const rawSet of w.workout_sets ?? []) {
      if (rawSet.is_warmup || !rawSet.is_completed) continue;
      const ex = unwrapExercise(rawSet.exercise);
      if (!ex) continue;

      const reps = rawSet.reps == null ? 0 : Number(rawSet.reps);
      const load = rawSet.load_value == null ? 0 : Number(rawSet.load_value);
      if (reps <= 0) continue;

      workingSetsCount += 1;
      setsByDay.set(dKey, (setsByDay.get(dKey) ?? 0) + 1);
      setsByMonth.set(mKey, (setsByMonth.get(mKey) ?? 0) + 1);

      if (ex.load_unit === 'kg' && load > 0) {
        tonnageKg += load * reps;
      } else if (ex.load_unit === 'bw_plus') {
        const effectiveLoad = (latestBodyWeightKg ?? 0) + Math.max(0, load);
        if (effectiveLoad > 0) tonnageKg += effectiveLoad * reps;
      }
    }
  }

  const volumeBars: BarDatum[] = [];
  const now = new Date();

  if (period === '7d') {
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const k = dayKey(d);
      volumeBars.push({
        label: `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`,
        value: setsByDay.get(k) ?? 0,
        highlight: i === 0,
      });
    }
  } else if (period === '30d') {
    // 10 3-day buckets
    for (let b = 9; b >= 0; b--) {
      const endOffset = b * 3;
      let sum = 0;
      let labelDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - endOffset);
      for (let k = 0; k < 3; k++) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (endOffset + k));
        sum += setsByDay.get(dayKey(d)) ?? 0;
        if (k === 0) labelDate = d;
      }
      volumeBars.push({
        label: `${String(labelDate.getDate()).padStart(2, '0')}.${String(labelDate.getMonth() + 1).padStart(2, '0')}`,
        value: sum,
        highlight: b === 0,
      });
    }
  } else {
    // 12 monthly buckets
    for (let m = 11; m >= 0; m--) {
      const d = new Date(now.getFullYear(), now.getMonth() - m, 1);
      const mKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      volumeBars.push({
        label: SHORT_MONTHS[d.getMonth()],
        value: setsByMonth.get(mKey) ?? 0,
        highlight: m === 0,
      });
    }
  }

  return {
    workoutsCount,
    workingSetsCount,
    tonnageKg: Math.round(tonnageKg),
    avgDurationMin: workoutsCount > 0 ? Math.round(totalDurationMs / workoutsCount / 60_000) : 0,
    volumeBars,
  };
}

/* ---------------- 3. Exercise Strength Progression (e1RM) ----------------- */

export interface PerformedExerciseOption {
  exercise: Exercise;
  totalWorkingSets: number;
  lastPerformedAt: string;
}

export function listPerformedExercises(workouts: StatsWorkoutRow[]): PerformedExerciseOption[] {
  const map = new Map<string, PerformedExerciseOption>();

  for (const w of workouts) {
    if (!w.finished_at) continue;
    for (const rawSet of w.workout_sets ?? []) {
      if (rawSet.is_warmup || !rawSet.is_completed) continue;
      const ex = unwrapExercise(rawSet.exercise);
      if (!ex) continue;

      const existing = map.get(ex.id);
      if (existing) {
        existing.totalWorkingSets += 1;
        if (w.started_at > existing.lastPerformedAt) {
          existing.lastPerformedAt = w.started_at;
        }
      } else {
        map.set(ex.id, {
          exercise: ex,
          totalWorkingSets: 1,
          lastPerformedAt: w.started_at,
        });
      }
    }
  }

  return Array.from(map.values()).sort(
    (a, b) =>
      b.totalWorkingSets - a.totalWorkingSets ||
      b.lastPerformedAt.localeCompare(a.lastPerformedAt),
  );
}

export interface ExerciseProgressionResult {
  points: ExerciseProgressPoint[];
  unitLabel: string;
  metricTitle: string;
  allTimePrValue: number | null;
  allTimePrDetail: string | null;
}

/** Epley formula: weight * (1 + reps / 30) */
export function calculateEpley1Rm(weight: number, reps: number): number {
  if (weight <= 0 || reps <= 0) return 0;
  if (reps === 1) return Math.round(weight * 10) / 10;
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}

export function computeExerciseProgression(params: {
  workouts: StatsWorkoutRow[];
  exercise: Exercise;
  sinceTs: number;
  latestBodyWeightKg: number | null;
}): ExerciseProgressionResult {
  const { workouts, exercise, sinceTs, latestBodyWeightKg } = params;
  const isPlates = exercise.load_unit === 'plates';

  const unitLabel = isPlates ? 'szt.' : 'kg';
  const metricTitle = isPlates
    ? 'Najwyższy ciężar stosu (szt.)'
    : exercise.load_unit === 'bw_plus' && latestBodyWeightKg
      ? `Szacowane e1RM z masą ciała (${formatNumber(latestBodyWeightKg, 1)} kg)`
      : 'Szacowane e1RM (wzór Epleya)';

  let allTimeBestVal: number | null = null;
  let allTimeBestDetail: string | null = null;

  const bySessionDate = new Map<string, ExerciseProgressPoint>();

  // Traverse ascending by workout date
  const sortedAsc = [...workouts]
    .filter((w) => Boolean(w.finished_at))
    .sort((a, b) => a.started_at.localeCompare(b.started_at));

  for (const w of sortedAsc) {
    const startTs = new Date(w.started_at).getTime();
    const dKey = dayKey(w.started_at);

    let sessionBestVal: number | null = null;
    let sessionBestTieReps = 0;
    let sessionBestDetail = '';

    for (const rawSet of w.workout_sets ?? []) {
      if (rawSet.is_warmup || !rawSet.is_completed) continue;
      if (rawSet.exercise_id !== exercise.id) continue;

      const reps = rawSet.reps == null ? 0 : Number(rawSet.reps);
      const rawLoad = rawSet.load_value == null ? 0 : Number(rawSet.load_value);
      if (reps <= 0) continue;

      let metricVal = 0;
      if (isPlates) {
        if (rawLoad <= 0) continue;
        metricVal = Math.round(rawLoad * 10) / 10;
      } else if (exercise.load_unit === 'bw_plus') {
        const totalWeight = (latestBodyWeightKg ?? 0) + Math.max(0, rawLoad);
        if (totalWeight <= 0) continue;
        metricVal = calculateEpley1Rm(totalWeight, reps);
      } else {
        if (rawLoad <= 0) continue;
        metricVal = calculateEpley1Rm(rawLoad, reps);
      }

      const detail = `${formatLoad(exercise.load_unit, rawLoad)} × ${reps}`;

      const beatsSession =
        sessionBestVal == null ||
        metricVal > sessionBestVal ||
        (metricVal === sessionBestVal && reps > sessionBestTieReps);

      if (beatsSession) {
        sessionBestVal = metricVal;
        sessionBestTieReps = reps;
        sessionBestDetail = detail;
      }

      if (allTimeBestVal == null || metricVal > allTimeBestVal) {
        allTimeBestVal = metricVal;
        allTimeBestDetail = detail;
      }
    }

    if (sessionBestVal != null && startTs >= sinceTs) {
      const prev = bySessionDate.get(dKey);
      if (!prev || sessionBestVal >= prev.value) {
        bySessionDate.set(dKey, {
          date: dKey,
          value: sessionBestVal,
          detail: sessionBestDetail,
        });
      }
    }
  }

  return {
    points: Array.from(bySessionDate.values()).sort((a, b) => a.date.localeCompare(b.date)),
    unitLabel,
    metricTitle,
    allTimePrValue: allTimeBestVal,
    allTimePrDetail: allTimeBestDetail,
  };
}

/* ---------------- 4. Diet Analytics & Weight Correlation ------------------ */

export interface DietPeriodAnalytics {
  targets: MacroTotals;
  avgDailyKcal: number;
  avgDailyProtein: number;
  loggedDaysCount: number;
  loggedDaysPct: number;
  calorieBars: BarDatum[];
  weightDeltaKg: number | null;
}

export function computeDietAnalytics(params: {
  meals: Meal[];
  profile: UserProfile | null;
  bodyMetrics: BodyMetric[];
  period: StatsPeriod;
  periodDays: number;
  sinceDate: Date;
}): DietPeriodAnalytics {
  const { meals, profile, bodyMetrics, period, periodDays, sinceDate } = params;
  const targets = resolveMacroTargets(profile);
  const sinceTs = sinceDate.getTime();

  const dailyTotals = new Map<string, { kcal: number; protein: number }>();

  for (const meal of meals) {
    const ts = new Date(meal.eaten_at).getTime();
    if (ts < sinceTs) continue;
    const k = dayKey(meal.eaten_at);
    const cur = dailyTotals.get(k) ?? { kcal: 0, protein: 0 };
    cur.kcal += Number(meal.kcal) || 0;
    cur.protein += Number(meal.protein) || 0;
    dailyTotals.set(k, cur);
  }

  const loggedEntries = Array.from(dailyTotals.values()).filter((d) => d.kcal > 0 || d.protein > 0);
  const loggedDaysCount = loggedEntries.length;
  const loggedDaysPct = Math.min(100, Math.round((loggedDaysCount / Math.max(1, periodDays)) * 100));

  const avgDailyKcal =
    loggedDaysCount > 0
      ? Math.round(loggedEntries.reduce((s, d) => s + d.kcal, 0) / loggedDaysCount)
      : 0;
  const avgDailyProtein =
    loggedDaysCount > 0
      ? Math.round(loggedEntries.reduce((s, d) => s + d.protein, 0) / loggedDaysCount)
      : 0;

  const calorieBars: BarDatum[] = [];
  const now = new Date();

  if (period === '7d') {
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const k = dayKey(d);
      calorieBars.push({
        label: `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`,
        value: Math.round(dailyTotals.get(k)?.kcal ?? 0),
        highlight: i === 0,
      });
    }
  } else if (period === '30d') {
    for (let b = 9; b >= 0; b--) {
      const endOffset = b * 3;
      let sum = 0;
      let count = 0;
      let labelDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - endOffset);
      for (let k = 0; k < 3; k++) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (endOffset + k));
        const dayVal = dailyTotals.get(dayKey(d))?.kcal ?? 0;
        if (dayVal > 0) {
          sum += dayVal;
          count += 1;
        }
        if (k === 0) labelDate = d;
      }
      calorieBars.push({
        label: `${String(labelDate.getDate()).padStart(2, '0')}.${String(labelDate.getMonth() + 1).padStart(2, '0')}`,
        value: count > 0 ? Math.round(sum / count) : 0,
        highlight: b === 0,
      });
    }
  } else {
    // 12 monthly average daily kcal bars
    const byMonth = new Map<string, { sum: number; days: number }>();
    for (const [dKeyStr, val] of dailyTotals.entries()) {
      if (val.kcal <= 0) continue;
      const mKey = dKeyStr.slice(0, 7);
      const cur = byMonth.get(mKey) ?? { sum: 0, days: 0 };
      cur.sum += val.kcal;
      cur.days += 1;
      byMonth.set(mKey, cur);
    }

    for (let m = 11; m >= 0; m--) {
      const d = new Date(now.getFullYear(), now.getMonth() - m, 1);
      const mKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const bucket = byMonth.get(mKey);
      calorieBars.push({
        label: SHORT_MONTHS[d.getMonth()],
        value: bucket && bucket.days > 0 ? Math.round(bucket.sum / bucket.days) : 0,
        highlight: m === 0,
      });
    }
  }

  const weightTrend = computeWeightTrend(bodyMetrics);
  const delta = computePeriodWeightDelta(weightTrend.series, sinceTs);

  return {
    targets,
    avgDailyKcal,
    avgDailyProtein,
    loggedDaysCount,
    loggedDaysPct,
    calorieBars,
    weightDeltaKg: delta?.deltaKg ?? null,
  };
}

/* --------------- 5. Weekly AI Coach Payload Aggregation ------------------- */

export function buildWeeklyCoachSummary(params: {
  workouts: StatsWorkoutRow[];
  meals: Meal[];
  bodyMetrics: BodyMetric[];
  profile: UserProfile | null;
}): { weekStart: string; weekEnd: string; summary: Record<string, unknown> } {
  const { workouts, meals, bodyMetrics, profile } = params;
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const weekStartDate = new Date(todayStart.getTime() - 6 * DAY_MS);
  const prevWeekStartDate = new Date(todayStart.getTime() - 13 * DAY_MS);

  const weekStart = dayKey(weekStartDate);
  const weekEnd = dayKey(now);

  const snapshot = extractLatestBodySnapshot(bodyMetrics);
  const weightTrend = computeWeightTrend(bodyMetrics);
  const heightCm = resolveProfileHeightCm(profile);
  const sex = resolveProfileSex(profile);
  const whtr = calculateWhtr(snapshot.waistCm, heightCm);
  const navy = calculateUsNavyBodyFat({
    sex,
    heightCm,
    waistCm: snapshot.waistCm,
    neckCm: snapshot.neckCm,
    hipsCm: snapshot.hipsCm,
  });

  const current7dKpis = computeTrainingKpis({
    workouts,
    period: '7d',
    sinceDate: weekStartDate,
    latestBodyWeightKg: snapshot.weightKg,
  });

  // Previous 7 days training count & sets
  const prevWorkoutsOnly = workouts.filter((w) => {
    if (!w.finished_at) return false;
    const ts = new Date(w.started_at).getTime();
    return ts >= prevWeekStartDate.getTime() && ts < weekStartDate.getTime();
  });

  const prev7dKpis = computeTrainingKpis({
    workouts: prevWorkoutsOnly,
    period: '7d',
    sinceDate: prevWeekStartDate,
    latestBodyWeightKg: snapshot.weightKg,
  });

  const heatmap7d = computeMuscleHeatmap({
    workouts,
    sinceTs: weekStartDate.getTime(),
    periodDays: 7,
    latestBodyWeightKg: snapshot.weightKg,
  });

  const muscleVolumeSummary = Object.values(heatmap7d).map((m) => ({
    muscle: m.label,
    muscle_id: m.muscleId,
    effective_sets: m.effectiveSets,
    direct_sets: m.primarySets,
  }));

  // Diet in last 7 days
  const targets = resolveMacroTargets(profile);
  const dailyDiet = new Map<string, MacroTotals>();
  for (const meal of meals) {
    const ts = new Date(meal.eaten_at).getTime();
    if (ts < weekStartDate.getTime()) continue;
    const k = dayKey(meal.eaten_at);
    const cur = dailyDiet.get(k) ?? { kcal: 0, protein: 0, carbs: 0, fat: 0 };
    cur.kcal += Number(meal.kcal) || 0;
    cur.protein += Number(meal.protein) || 0;
    cur.carbs += Number(meal.carbs) || 0;
    cur.fat += Number(meal.fat) || 0;
    dailyDiet.set(k, cur);
  }

  const loggedDietDays = Array.from(dailyDiet.values()).filter((d) => d.kcal > 0);
  const avgDiet =
    loggedDietDays.length > 0
      ? {
          kcal: Math.round(
            loggedDietDays.reduce((s, d) => s + d.kcal, 0) / loggedDietDays.length,
          ),
          protein_g: roundMacro(
            loggedDietDays.reduce((s, d) => s + d.protein, 0) / loggedDietDays.length,
          ),
          carbs_g: roundMacro(
            loggedDietDays.reduce((s, d) => s + d.carbs, 0) / loggedDietDays.length,
          ),
          fat_g: roundMacro(
            loggedDietDays.reduce((s, d) => s + d.fat, 0) / loggedDietDays.length,
          ),
        }
      : null;

  // Waist change over last 30 days if at least 2 waist records exist
  const waistEntries = [...bodyMetrics]
    .filter((m) => m.waist_cm != null)
    .sort((a, b) => a.measured_date.localeCompare(b.measured_date));
  const waistDeltaCm =
    waistEntries.length >= 2
      ? Math.round(
          ((waistEntries[waistEntries.length - 1].waist_cm ?? 0) -
            (waistEntries[waistEntries.length - 2].waist_cm ?? 0)) *
            10,
        ) / 10
      : null;

  return {
    weekStart,
    weekEnd,
    summary: {
      period: { week_start: weekStart, week_end: weekEnd },
      weekly_workout_goal: profile?.weekly_workout_goal ?? 3,
      training_last_7_days: {
        workouts_completed: current7dKpis.workoutsCount,
        working_sets: current7dKpis.workingSetsCount,
        tonnage_kg: current7dKpis.tonnageKg,
        avg_duration_min: current7dKpis.avgDurationMin,
      },
      training_previous_7_days: {
        workouts_completed: prev7dKpis.workoutsCount,
        working_sets: prev7dKpis.workingSetsCount,
        tonnage_kg: prev7dKpis.tonnageKg,
      },
      muscle_volume_last_7_days: muscleVolumeSummary,
      nutrition_last_7_days: {
        logged_days_out_of_7: loggedDietDays.length,
        daily_targets: targets,
        average_eaten_on_logged_days: avgDiet,
      },
      body_metrics: {
        latest_weight_kg: weightTrend.latestWeightKg,
        moving_avg_7d_kg: weightTrend.currentAvg7d,
        weekly_weight_trend_kg: weightTrend.weeklyDeltaKg,
        latest_waist_cm: snapshot.waistCm,
        recent_waist_change_cm: waistDeltaCm,
        whtr: whtr?.value ?? null,
        us_navy_body_fat_pct: navy.ok ? navy.bodyFatPct : null,
      },
    },
  };
}

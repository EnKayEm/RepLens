import { dayKey } from '@/lib/format';
import type { BiologicalSex, BodyMetric, UserProfile } from '@/lib/types';

/* --------------------------- Row Normalization ---------------------------- */

function toFiniteOrNull(value: unknown): number | null {
  if (value == null || value === '') return null;
  const num = typeof value === 'number' ? value : Number.parseFloat(String(value));
  return Number.isFinite(num) ? num : null;
}

export function normalizeBodyMetric(raw: Record<string, unknown>): BodyMetric {
  const dateStr =
    (typeof raw.measured_date === 'string' && raw.measured_date) ||
    (typeof raw.measured_at === 'string' && raw.measured_at) ||
    dayKey(new Date());

  return {
    id: String(raw.id ?? ''),
    user_id: String(raw.user_id ?? ''),
    measured_date: dateStr.slice(0, 10),
    measured_at: typeof raw.measured_at === 'string' ? raw.measured_at.slice(0, 10) : dateStr.slice(0, 10),
    weight_kg: toFiniteOrNull(raw.weight_kg),
    neck_cm: toFiniteOrNull(raw.neck_cm),
    waist_cm: toFiniteOrNull(raw.waist_cm),
    hips_cm: toFiniteOrNull(raw.hips_cm),
    chest_cm: toFiniteOrNull(raw.chest_cm),
    bicep_cm: toFiniteOrNull(raw.bicep_cm ?? raw.biceps_cm),
    thigh_cm: toFiniteOrNull(raw.thigh_cm),
    notes: typeof raw.notes === 'string' && raw.notes.trim() ? raw.notes.trim() : null,
    created_at: typeof raw.created_at === 'string' ? raw.created_at : new Date().toISOString(),
  };
}

export function resolveProfileSex(profile: UserProfile | null): BiologicalSex {
  if (profile?.sex === 'female' || profile?.gender === 'female') return 'female';
  return 'male';
}

export function resolveProfileHeightCm(profile: UserProfile | null): number | null {
  const h = toFiniteOrNull(profile?.height_cm);
  return h && h >= 80 && h <= 260 ? h : null;
}

/* --------------------- 7-Day Moving Average & Trend ----------------------- */

export interface WeightSeriesPoint {
  date: string; // YYYY-MM-DD
  timestamp: number;
  weightKg: number;
  movingAvg7d: number;
}

export interface WeightTrendSummary {
  series: WeightSeriesPoint[];
  latestWeightKg: number | null;
  latestDate: string | null;
  currentAvg7d: number | null;
  weeklyDeltaKg: number | null;
}

const DAY_MS = 86_400_000;

function parseLocalDayTs(yyyyMmDd: string): number {
  const [y, m, d] = yyyyMmDd.split('-').map((n) => Number.parseInt(n, 10));
  if (!y || !m || !d) return Date.now();
  return new Date(y, m - 1, d, 12, 0, 0, 0).getTime();
}

export function computeWeightTrend(entries: BodyMetric[]): WeightTrendSummary {
  // Keep latest entry per calendar date for clean daily series
  const byDate = new Map<string, { weightKg: number; createdAt: string }>();
  for (const entry of entries) {
    if (entry.weight_kg == null || !Number.isFinite(entry.weight_kg) || entry.weight_kg <= 0) {
      continue;
    }
    const existing = byDate.get(entry.measured_date);
    if (!existing || entry.created_at >= existing.createdAt) {
      byDate.set(entry.measured_date, {
        weightKg: entry.weight_kg,
        createdAt: entry.created_at,
      });
    }
  }

  const sortedDates = Array.from(byDate.keys()).sort();
  if (sortedDates.length === 0) {
    return {
      series: [],
      latestWeightKg: null,
      latestDate: null,
      currentAvg7d: null,
      weeklyDeltaKg: null,
    };
  }

  const rawPoints = sortedDates.map((date) => ({
    date,
    timestamp: parseLocalDayTs(date),
    weightKg: byDate.get(date)!.weightKg,
  }));

  const series: WeightSeriesPoint[] = rawPoints.map((pt, idx) => {
    const windowStart = pt.timestamp - 6 * DAY_MS;
    let sum = 0;
    let count = 0;
    for (let j = idx; j >= 0; j--) {
      if (rawPoints[j].timestamp < windowStart) break;
      sum += rawPoints[j].weightKg;
      count += 1;
    }
    const avg = count > 0 ? Math.round((sum / count) * 100) / 100 : pt.weightKg;
    return {
      date: pt.date,
      timestamp: pt.timestamp,
      weightKg: pt.weightKg,
      movingAvg7d: avg,
    };
  });

  const last = series[series.length - 1];
  let weeklyDeltaKg: number | null = null;

  if (series.length >= 2) {
    // Prefer a point closest to 7 days prior (between 4 and 21 days back)
    const targetTs = last.timestamp - 7 * DAY_MS;
    let bestCandidate: WeightSeriesPoint | null = null;
    let bestDiff = Infinity;

    for (let i = series.length - 2; i >= 0; i--) {
      const candidate = series[i];
      const daysBack = (last.timestamp - candidate.timestamp) / DAY_MS;
      if (daysBack < 2) continue;
      const diff = Math.abs(candidate.timestamp - targetTs);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestCandidate = candidate;
      }
    }

    if (bestCandidate) {
      const daysSpan = Math.max(1, (last.timestamp - bestCandidate.timestamp) / DAY_MS);
      const normalizedWeekly = ((last.movingAvg7d - bestCandidate.movingAvg7d) / daysSpan) * 7;
      if (Number.isFinite(normalizedWeekly)) {
        weeklyDeltaKg = Math.round(normalizedWeekly * 100) / 100;
      }
    }
  }

  return {
    series,
    latestWeightKg: last.weightKg,
    latestDate: last.date,
    currentAvg7d: last.movingAvg7d,
    weeklyDeltaKg,
  };
}

/**
 * Computes the change in 7-day moving average weight over `[sinceDate, now]`.
 */
export function computePeriodWeightDelta(
  series: WeightSeriesPoint[],
  sinceTs: number,
): { startAvg: number; endAvg: number; deltaKg: number } | null {
  const inWindow = series.filter((pt) => pt.timestamp >= sinceTs);
  if (inWindow.length < 2) return null;
  const first = inWindow[0];
  const last = inWindow[inWindow.length - 1];
  return {
    startAvg: first.movingAvg7d,
    endAvg: last.movingAvg7d,
    deltaKg: Math.round((last.movingAvg7d - first.movingAvg7d) * 100) / 100,
  };
}

/* --------------------- Composite Body Calculators ------------------------- */

export interface LatestBodySnapshot {
  weightKg: number | null;
  waistCm: number | null;
  neckCm: number | null;
  hipsCm: number | null;
  chestCm: number | null;
  bicepCm: number | null;
  thighCm: number | null;
}

/** Picks the most recent non-null value for each measurement from chronological entries. */
export function extractLatestBodySnapshot(entries: BodyMetric[]): LatestBodySnapshot {
  const sortedDesc = [...entries].sort((a, b) => {
    if (a.measured_date !== b.measured_date) return b.measured_date.localeCompare(a.measured_date);
    return b.created_at.localeCompare(a.created_at);
  });

  const pick = (getter: (m: BodyMetric) => number | null): number | null => {
    for (const row of sortedDesc) {
      const val = getter(row);
      if (val != null && Number.isFinite(val) && val > 0) return val;
    }
    return null;
  };

  return {
    weightKg: pick((m) => m.weight_kg),
    waistCm: pick((m) => m.waist_cm),
    neckCm: pick((m) => m.neck_cm),
    hipsCm: pick((m) => m.hips_cm),
    chestCm: pick((m) => m.chest_cm),
    bicepCm: pick((m) => m.bicep_cm),
    thighCm: pick((m) => m.thigh_cm),
  };
}

export interface WhtrResult {
  value: number;
  zoneLabel: string;
  tone: 'neutral' | 'accent' | 'warning';
}

export function calculateWhtr(waistCm: number | null, heightCm: number | null): WhtrResult | null {
  if (!waistCm || !heightCm || waistCm <= 20 || heightCm <= 80) return null;
  const ratio = waistCm / heightCm;
  if (!Number.isFinite(ratio) || ratio <= 0) return null;
  const value = Math.round(ratio * 1000) / 1000;

  if (value < 0.43) {
    return { value, zoneLabel: 'Szczupła (<0,43)', tone: 'neutral' };
  }
  if (value <= 0.5) {
    return { value, zoneLabel: 'Optymalnie (0,43–0,50)', tone: 'accent' };
  }
  if (value <= 0.58) {
    return { value, zoneLabel: 'Podwyższone (0,50–0,58)', tone: 'warning' };
  }
  return { value, zoneLabel: 'Wysokie (>0,58)', tone: 'warning' };
}

export type NavyBfCalculation =
  | { ok: true; bodyFatPct: number }
  | { ok: false; missing: 'profile_height' | 'circumferences' | 'hips' | 'invalid_geometry'; hint: string };

/**
 * Standard US Navy Body Fat % formula (in centimeters).
 * Strictly guards domain of log10 so NaN / Infinity can never occur.
 */
export function calculateUsNavyBodyFat(params: {
  sex: BiologicalSex;
  heightCm: number | null;
  waistCm: number | null;
  neckCm: number | null;
  hipsCm: number | null;
}): NavyBfCalculation {
  const { sex, heightCm, waistCm, neckCm, hipsCm } = params;

  if (!heightCm || heightCm < 80) {
    return {
      ok: false,
      missing: 'profile_height',
      hint: 'Uzupełnij wzrost (cm) w parametrach profilu, aby wyliczyć US Navy BF% i FFMI.',
    };
  }

  if (!waistCm || !neckCm) {
    return {
      ok: false,
      missing: 'circumferences',
      hint: 'Dodaj pomiar obwodu talii oraz szyi, aby odblokować estymację BF%, LBM i FFMI.',
    };
  }

  if (sex === 'female') {
    if (!hipsCm) {
      return {
        ok: false,
        missing: 'hips',
        hint: 'Dla kobiet wzór US Navy wymaga również pomiaru obwodu bioder (cm).',
      };
    }
    const diff = waistCm + hipsCm - neckCm;
    if (diff <= 5) {
      return {
        ok: false,
        missing: 'invalid_geometry',
        hint: 'Sprawdź obwody: suma talii i bioder musi być wyraźnie większa od obwodu szyi.',
      };
    }
    const denom = 1.29579 - 0.35004 * Math.log10(diff) + 0.221 * Math.log10(heightCm);
    if (denom <= 0) {
      return { ok: false, missing: 'invalid_geometry', hint: 'Sprawdź poprawność wpisanych obwodów.' };
    }
    const bf = 495 / denom - 450;
    if (!Number.isFinite(bf) || bf < 3 || bf > 70) {
      return { ok: false, missing: 'invalid_geometry', hint: 'Wpisane obwody dają wynik poza skalą (3–70%).' };
    }
    return { ok: true, bodyFatPct: Math.round(bf * 10) / 10 };
  }

  // Male formula
  const diff = waistCm - neckCm;
  if (diff <= 2) {
    return {
      ok: false,
      missing: 'invalid_geometry',
      hint: 'Obwód talii musi być większy od obwodu szyi o co najmniej 2 cm.',
    };
  }
  const denom = 1.0324 - 0.19077 * Math.log10(diff) + 0.15456 * Math.log10(heightCm);
  if (denom <= 0) {
    return { ok: false, missing: 'invalid_geometry', hint: 'Sprawdź poprawność wpisanych obwodów.' };
  }
  const bf = 495 / denom - 450;
  if (!Number.isFinite(bf) || bf < 2 || bf > 65) {
    return { ok: false, missing: 'invalid_geometry', hint: 'Wpisane obwody dają wynik poza skalą (2–65%).' };
  }
  return { ok: true, bodyFatPct: Math.round(bf * 10) / 10 };
}

export interface FfmiResult {
  lbmKg: number;
  ffmi: number;
  normalizedFfmi: number;
  categoryLabel: string;
}

export function calculateLbmAndFfmi(params: {
  weightKg: number | null;
  heightCm: number | null;
  bodyFatPct: number | null;
  sex: BiologicalSex;
}): FfmiResult | null {
  const { weightKg, heightCm, bodyFatPct, sex } = params;
  if (!weightKg || !heightCm || bodyFatPct == null) return null;
  if (weightKg <= 20 || heightCm <= 80 || bodyFatPct <= 0 || bodyFatPct >= 75) return null;

  const heightM = heightCm / 100;
  const lbm = weightKg * (1 - bodyFatPct / 100);
  const rawFfmi = lbm / (heightM * heightM);
  const normalized = rawFfmi + 6.1 * (1.8 - heightM);

  if (!Number.isFinite(lbm) || !Number.isFinite(rawFfmi) || !Number.isFinite(normalized)) {
    return null;
  }

  let categoryLabel: string;
  if (sex === 'female') {
    if (normalized < 15) categoryLabel = 'Początkujący poziom masy mięśniowej';
    else if (normalized < 17) categoryLabel = 'Wysportowana sylwetka';
    else if (normalized < 19) categoryLabel = 'Zaawansowana sylwetka siłowa';
    else categoryLabel = 'Poziom atletyczny / wyczynowy';
  } else {
    if (normalized < 19) categoryLabel = 'Bazowy poziom masy mięśniowej';
    else if (normalized < 21) categoryLabel = 'Wysportowana sylwetka';
    else if (normalized < 23) categoryLabel = 'Zaawansowana sylwetka siłowa';
    else categoryLabel = 'Poziom bardzo wysoki / atletyczny';
  }

  return {
    lbmKg: Math.round(lbm * 10) / 10,
    ffmi: Math.round(rawFfmi * 10) / 10,
    normalizedFfmi: Math.round(normalized * 10) / 10,
    categoryLabel,
  };
}

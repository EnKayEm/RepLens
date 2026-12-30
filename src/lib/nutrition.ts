import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { dayKey } from '@/lib/format';
import { supabase, supabaseAnonKey, supabaseUrl } from '@/lib/supabase';
import type {
  AiAnalyzedMeal,
  AiConfidence,
  AiMealSuggestion,
  AiWeeklyReportData,
  DietaryPreferences,
  MacroTotals,
  MealSource,
  OpenFoodFactsProduct,
  UserProfile,
} from '@/lib/types';

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

/* -------------------------------- Defaults -------------------------------- */

export const DEFAULT_MACRO_TARGETS: MacroTotals = {
  kcal: 2400,
  protein: 170,
  carbs: 260,
  fat: 75,
};

export const KITCHEN_EQUIPMENT_OPTIONS = [
  'Air Fryer',
  'Piekarnik',
  'Blender',
  'Mikrofala',
  'Opiekacz / Toster',
  'Patelnia grillowa',
] as const;

export const COMMON_ALLERGY_PRESETS = [
  'Laktoza',
  'Gluten',
  'Orzechy',
  'Jajka',
  'Soja',
  'Ryby i owoce morza',
] as const;

export const MEAL_SOURCE_META: Record<
  MealSource,
  { label: string; tone: 'neutral' | 'accent' | 'warning' }
> = {
  ai_photo: { label: 'AI Foto', tone: 'accent' },
  ai_suggestion: { label: 'AI Sugestia', tone: 'accent' },
  barcode: { label: 'Kod', tone: 'warning' },
  favorite: { label: 'Ulubione', tone: 'neutral' },
  manual: { label: 'Ręcznie', tone: 'neutral' },
};

export const CONFIDENCE_META: Record<
  AiConfidence,
  { label: string; tone: 'neutral' | 'accent' | 'warning' }
> = {
  high: { label: 'Wysoka pewność AI', tone: 'accent' },
  medium: { label: 'Średnia pewność AI', tone: 'warning' },
  low: { label: 'Niska pewność AI — zweryfikuj', tone: 'neutral' },
};

/* -------------------------- Profile Normalization ------------------------- */

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter((item) => item.length > 0);
}

export function normalizeDietaryPreferences(raw: unknown): DietaryPreferences {
  if (!raw || typeof raw !== 'object') {
    return {
      disliked_foods: [],
      allergies: [],
      kitchen_equipment: [],
      diet_notes: '',
    };
  }
  const obj = raw as Record<string, unknown>;
  const disliked = toStringArray(obj.disliked_foods ?? obj.disliked);
  const allergies = toStringArray(obj.allergies);
  const equipment = toStringArray(obj.kitchen_equipment);
  const notes =
    typeof obj.diet_notes === 'string'
      ? obj.diet_notes
      : typeof obj.notes === 'string'
        ? obj.notes
        : '';

  return {
    disliked_foods: disliked,
    allergies,
    kitchen_equipment: equipment,
    diet_notes: notes,
  };
}

export function resolveMacroTargets(profile: UserProfile | null): MacroTotals {
  return {
    kcal: profile?.kcal_target && profile.kcal_target > 0 ? profile.kcal_target : DEFAULT_MACRO_TARGETS.kcal,
    protein:
      profile?.protein_target != null && profile.protein_target >= 0
        ? profile.protein_target
        : DEFAULT_MACRO_TARGETS.protein,
    carbs:
      profile?.carbs_target != null && profile.carbs_target >= 0
        ? profile.carbs_target
        : DEFAULT_MACRO_TARGETS.carbs,
    fat:
      profile?.fat_target != null && profile.fat_target >= 0
        ? profile.fat_target
        : DEFAULT_MACRO_TARGETS.fat,
  };
}

export function roundMacro(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value * 10) / 10;
}

/* ------------------------------- Date Helpers ----------------------------- */

export function addDays(base: Date, deltaDays: number): Date {
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  next.setDate(next.getDate() + deltaDays);
  return next;
}

export function getLocalDayBounds(date: Date): { startIso: string; endIso: string } {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
  const end = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
  return { startIso: start.toISOString(), endIso: end.toISOString() };
}

/**
 * Produces an ISO timestamp on `targetDate` keeping the current local clock time,
 * so meals logged for past/future dates still appear on that day with a realistic hour.
 */
export function buildEatenAtForDate(targetDate: Date): string {
  const now = new Date();
  if (dayKey(targetDate) === dayKey(now)) {
    return now.toISOString();
  }
  const combined = new Date(
    targetDate.getFullYear(),
    targetDate.getMonth(),
    targetDate.getDate(),
    now.getHours(),
    now.getMinutes(),
    now.getSeconds(),
  );
  return combined.toISOString();
}

/* ---------------------- Client-Side Photo Compression --------------------- */

export interface CompressedPhoto {
  uri: string;
  base64: string;
  width: number;
  height: number;
  approxKb: number;
  mimeType: 'image/jpeg';
}

/**
 * Downsamples an iPhone photo on-device to max 1024px width (JPEG quality 0.7),
 * reducing 5–10 MB camera images to ~120–180 KB for fast LTE AI inference.
 */
export async function compressMealPhoto(
  uri: string,
  originalWidth?: number,
): Promise<CompressedPhoto> {
  const context = ImageManipulator.manipulate(uri, { maxWidth: 1024 });
  if (!originalWidth || originalWidth > 1024) {
    context.resize({ width: 1024 });
  }
  const rendered = await context.renderAsync();
  try {
    const saved = await rendered.saveAsync({
      compress: 0.7,
      format: SaveFormat.JPEG,
      base64: true,
    });
    if (!saved.base64) {
      throw new Error('Nie udało się zakodować skompresowanego zdjęcia.');
    }
    const approxKb = Math.max(1, Math.round((saved.base64.length * 0.75) / 1024));
    return {
      uri: saved.uri,
      base64: saved.base64,
      width: saved.width,
      height: saved.height,
      approxKb,
      mimeType: 'image/jpeg',
    };
  } finally {
    rendered.release();
    context.release();
  }
}

/* -------------------- Supabase Edge Function: ai-nutrition ---------------- */

async function callAiNutritionEdgeWithMeta<T>(
  payload: Record<string, unknown>,
): Promise<{ data: T; model: string }> {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    throw new Error('Brak aktywnej sesji. Zaloguj się ponownie.');
  }

  let response: Response;
  try {
    response = await fetch(`${supabaseUrl}/functions/v1/ai-nutrition`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
        apikey: supabaseAnonKey,
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error('Brak połączenia z internetem lub serwerem Supabase.');
  }

  if (response.status === 404) {
    throw new Error(
      'Funkcja Edge „ai-nutrition” nie jest jeszcze wdrożona w Twoim projekcie Supabase. Wdróż ją według instrukcji na końcu README.',
    );
  }

  const json = (await response.json().catch(() => null)) as
    | { data?: T; model?: string; error?: string; message?: string }
    | null;

  if (!response.ok || !json?.data) {
    throw new Error(
      json?.error ||
        json?.message ||
        `Nie udało się wykonać analizy AI (kod HTTP ${response.status}).`,
    );
  }

  return {
    data: json.data,
    model: typeof json.model === 'string' && json.model ? json.model : DEFAULT_GEMINI_MODEL,
  };
}

async function callAiNutritionEdge<T>(payload: Record<string, unknown>): Promise<T> {
  const res = await callAiNutritionEdgeWithMeta<T>(payload);
  return res.data;
}

export async function analyzeMealWithAi(params: {
  imageBase64?: string;
  mimeType?: string;
  textContext?: string;
}): Promise<AiAnalyzedMeal> {
  return callAiNutritionEdge<AiAnalyzedMeal>({
    action: 'analyze_meal',
    imageBase64: params.imageBase64,
    mimeType: params.mimeType ?? 'image/jpeg',
    textContext: params.textContext,
  });
}

export async function suggestMealsWithAi(params: {
  remaining: MacroTotals;
  cravingText?: string;
  tags?: string[];
  maxMinutes?: number;
  dietaryPreferences?: DietaryPreferences;
}): Promise<AiMealSuggestion[]> {
  const result = await callAiNutritionEdge<{ suggestions: AiMealSuggestion[] }>({
    action: 'suggest_meals',
    remaining: params.remaining,
    cravingText: params.cravingText,
    tags: params.tags,
    maxMinutes: params.maxMinutes,
    dietaryPreferences: params.dietaryPreferences,
  });
  return result.suggestions ?? [];
}

export async function generateWeeklyReportWithAi(
  summary: Record<string, unknown>,
): Promise<{ report: AiWeeklyReportData; model: string }> {
  const res = await callAiNutritionEdgeWithMeta<AiWeeklyReportData>({
    action: 'weekly_report',
    summary,
  });
  return { report: res.data, model: res.model };
}

/* -------------------------- Open Food Facts Client ------------------------ */

function toFiniteNonNegative(val: unknown): number | null {
  const num = typeof val === 'number' ? val : typeof val === 'string' ? Number.parseFloat(val) : NaN;
  return Number.isFinite(num) && num >= 0 ? num : null;
}

function parseServingGrams(servingQuantity: unknown, servingSize: unknown): number | null {
  const qty = toFiniteNonNegative(servingQuantity);
  if (qty && qty > 0 && qty <= 2000) return Math.round(qty);
  if (typeof servingSize === 'string') {
    const match = servingSize.match(/(\d+(?:[.,]\d+)?)\s*(?:g|ml)\b/i);
    if (match) {
      const parsed = Number.parseFloat(match[1].replace(',', '.'));
      if (Number.isFinite(parsed) && parsed > 0 && parsed <= 2000) {
        return Math.round(parsed);
      }
    }
  }
  return null;
}

export async function fetchOpenFoodFactsProduct(
  rawBarcode: string,
): Promise<OpenFoodFactsProduct | null> {
  const barcode = rawBarcode.trim().replace(/[^0-9A-Za-z]/g, '');
  if (!barcode) return null;

  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(
    barcode,
  )}.json?fields=product_name,product_name_pl,brands,nutriments,serving_size,serving_quantity`;

  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        'User-Agent': 'RepLens/1.0 (iOS; personal nutrition tracker)',
        Accept: 'application/json',
      },
    });
  } catch {
    throw new Error('Brak połączenia z bazą Open Food Facts. Sprawdź dostęp do internetu.');
  }

  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`Baza Open Food Facts zwróciła błąd (${response.status}).`);
  }

  const data = (await response.json().catch(() => null)) as {
    status?: number;
    product?: Record<string, unknown>;
  } | null;

  if (!data || data.status === 0 || !data.product) {
    return null;
  }

  const p = data.product;
  const nutriments = (p.nutriments ?? {}) as Record<string, unknown>;

  const kcalDirect = toFiniteNonNegative(nutriments['energy-kcal_100g']);
  const kj =
    toFiniteNonNegative(nutriments['energy-kj_100g']) ??
    toFiniteNonNegative(nutriments.energy_100g);
  const kcal100 =
    kcalDirect != null ? roundMacro(kcalDirect) : kj != null ? roundMacro(kj / 4.184) : 0;

  const protein100 = roundMacro(toFiniteNonNegative(nutriments.proteins_100g) ?? 0);
  const carbs100 = roundMacro(toFiniteNonNegative(nutriments.carbohydrates_100g) ?? 0);
  const fat100 = roundMacro(toFiniteNonNegative(nutriments.fat_100g) ?? 0);

  const namePl = typeof p.product_name_pl === 'string' ? p.product_name_pl.trim() : '';
  const nameGeneric = typeof p.product_name === 'string' ? p.product_name.trim() : '';
  const brand =
    typeof p.brands === 'string' && p.brands.trim().length > 0
      ? p.brands.split(',')[0].trim()
      : null;

  const finalName = namePl || nameGeneric || (brand ? `Produkt ${brand}` : `Produkt (${barcode})`);
  const servingGrams = parseServingGrams(p.serving_quantity, p.serving_size);
  const servingLabel =
    typeof p.serving_size === 'string' && p.serving_size.trim()
      ? p.serving_size.trim()
      : servingGrams
        ? `${servingGrams} g`
        : null;

  return {
    barcode,
    name: finalName,
    brand,
    per100g: {
      kcal: kcal100,
      protein: protein100,
      carbs: carbs100,
      fat: fat100,
    },
    servingGrams,
    servingLabel,
  };
}

// Hand-written row types mirroring supabase/schema.sql.

export type LoadUnit = 'kg' | 'plates' | 'bw_plus';
export type MealSource = 'ai_photo' | 'ai_suggestion' | 'barcode' | 'favorite' | 'manual';
export type Gender = 'male' | 'female' | 'other';
export type BiologicalSex = 'male' | 'female';

export interface DietaryPreferences {
  disliked_foods: string[];
  allergies: string[];
  kitchen_equipment: string[];
  diet_notes: string;
}

export interface UserProfile {
  user_id: string;
  display_name: string | null;
  height_cm: number | null;
  sex?: BiologicalSex | null;
  birth_year?: number | null;
  birth_date: string | null;
  gender: Gender | null;
  kcal_target: number | null;
  protein_target: number | null;
  carbs_target: number | null;
  fat_target: number | null;
  weekly_workout_goal: number;
  dietary_preferences: Record<string, unknown> | DietaryPreferences;
}

export interface Exercise {
  id: string;
  user_id: string | null;
  name: string;
  load_unit: LoadUnit;
  primary_muscles: string[];
  secondary_muscles: string[];
  equipment_note: string | null;
  is_custom: boolean;
}

export interface WorkoutTemplate {
  id: string;
  user_id: string;
  name: string;
  notes: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface TemplateExercise {
  id: string;
  template_id: string;
  exercise_id: string;
  position: number;
  target_sets: number;
  target_reps_min: number | null;
  target_reps_max: number | null;
  rest_seconds: number | null;
  notes: string | null;
}

export interface TemplateExerciseWithExercise extends TemplateExercise {
  exercise: Exercise;
}

export interface TemplateWithExercises extends WorkoutTemplate {
  template_exercises: TemplateExerciseWithExercise[];
}

export interface Workout {
  id: string;
  user_id: string;
  template_id: string | null;
  name: string;
  started_at: string;
  finished_at: string | null;
  notes: string | null;
}

export interface WorkoutSet {
  id: string;
  workout_id: string;
  exercise_id: string;
  exercise_order: number;
  set_order: number;
  load_value: number | null;
  reps: number | null;
  rir: number | null;
  is_warmup: boolean;
  is_completed: boolean;
}

export interface WorkoutSetWithExercise extends WorkoutSet {
  exercise: Pick<Exercise, 'id' | 'name' | 'load_unit' | 'equipment_note'>;
}

/** Row returned by the `get_previous_sets` RPC (Ghost Data). */
export interface PreviousSet {
  exercise_id: string;
  workout_id: string;
  finished_at: string;
  set_order: number;
  load_value: number | null;
  reps: number | null;
  rir: number | null;
  is_warmup: boolean;
}

/* ---------------------------- Stage 2: Nutrition --------------------------- */

export type AiConfidence = 'low' | 'medium' | 'high';

export interface MacroTotals {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface MealItem {
  name: string;
  estimated_grams: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface Meal {
  id: string;
  user_id: string;
  eaten_at: string;
  name: string;
  source: MealSource;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  items: MealItem[] | null;
  raw_input: string | null;
  ai_notes: string | null;
  confidence: AiConfidence | null;
  barcode: string | null;
  created_at: string;
}

export interface FavoriteMeal {
  id: string;
  user_id: string;
  name: string;
  source: MealSource;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  items: MealItem[] | null;
  raw_input: string | null;
  ai_notes: string | null;
  use_count: number;
  last_used_at: string | null;
  created_at: string;
}

export interface AiAnalyzedMeal {
  meal_name: string;
  items: MealItem[];
  total: MacroTotals;
  confidence: AiConfidence;
  notes: string;
}

export interface AiMealSuggestion {
  name: string;
  prep_time_min: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  ingredients: string[];
  steps: string[];
  why_it_fits: string;
}

export interface OpenFoodFactsProduct {
  barcode: string;
  name: string;
  brand: string | null;
  per100g: MacroTotals;
  servingGrams: number | null;
  servingLabel: string | null;
}

/* --------------------- Stage 3: Body Metrics & Analytics ------------------- */

export interface BodyMetric {
  id: string;
  user_id: string;
  measured_date: string;
  measured_at?: string;
  weight_kg: number | null;
  neck_cm: number | null;
  waist_cm: number | null;
  hips_cm: number | null;
  chest_cm: number | null;
  bicep_cm: number | null;
  biceps_cm?: number | null;
  thigh_cm: number | null;
  notes: string | null;
  created_at: string;
}

export interface AiWeeklyReportData {
  headline: string;
  overall_score: number;
  training_review: string;
  nutrition_and_body_review: string;
  action_items: string[];
  motivation_note: string;
}

export interface AiWeeklyReportRow {
  id: string;
  user_id: string;
  week_start: string;
  week_end: string;
  model: string;
  report_json: AiWeeklyReportData;
  created_at: string;
}

// Hand-written row types mirroring supabase/schema.sql.

export type LoadUnit = 'kg' | 'plates' | 'bw_plus';
export type MealSource = 'ai_photo' | 'ai_suggestion' | 'barcode' | 'favorite' | 'manual';
export type Gender = 'male' | 'female' | 'other';

export interface UserProfile {
  user_id: string;
  display_name: string | null;
  height_cm: number | null;
  birth_date: string | null;
  gender: Gender | null;
  kcal_target: number | null;
  protein_target: number | null;
  carbs_target: number | null;
  fat_target: number | null;
  weekly_workout_goal: number;
  dietary_preferences: Record<string, unknown>;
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

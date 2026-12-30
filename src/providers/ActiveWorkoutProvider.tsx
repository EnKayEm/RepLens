import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { generateKey, parseDecimal, parseInteger } from '@/lib/format';
import { hapticRestFinished } from '@/lib/haptics';
import { describeError, supabase } from '@/lib/supabase';
import type { Exercise, PreviousSet } from '@/lib/types';
import { useAuth } from './AuthProvider';

/* ---------------------------------- Types --------------------------------- */

export interface ActiveSet {
  key: string;
  /** Raw text from the input (keeps "12," while the user is typing). */
  load: string;
  reps: string;
  rir: string;
  isWarmup: boolean;
  isCompleted: boolean;
}

export interface ActiveExercise {
  key: string;
  exercise: Exercise;
  sets: ActiveSet[];
  targetRepsMin: number | null;
  targetRepsMax: number | null;
  restSeconds: number | null;
}

export interface ActiveWorkout {
  version: 1;
  userId: string;
  name: string;
  templateId: string | null;
  startedAt: string;
  notes: string;
  exercises: ActiveExercise[];
}

export interface RestTimerState {
  endsAt: number;
  duration: number;
}

export interface StartWorkoutPayload {
  name: string;
  templateId?: string | null;
  exercises: {
    exercise: Exercise;
    sets?: number;
    targetRepsMin?: number | null;
    targetRepsMax?: number | null;
    restSeconds?: number | null;
  }[];
}

export type ToggleResult = 'completed' | 'uncompleted' | 'missing_reps' | 'missing_load';

interface ActiveWorkoutContextValue {
  hydrated: boolean;
  workout: ActiveWorkout | null;
  /** Ghost Data: completed sets of the last finished workout, per exercise id. */
  ghost: Record<string, PreviousSet[]>;
  startWorkout: (payload: StartWorkoutPayload) => void;
  discardWorkout: () => void;
  finishWorkout: () => Promise<{ workoutId?: string; error?: string }>;
  renameWorkout: (name: string) => void;
  setNotes: (notes: string) => void;
  addExercises: (exercises: Exercise[]) => void;
  removeExercise: (exerciseKey: string) => void;
  moveExercise: (exerciseKey: string, direction: -1 | 1) => void;
  addSet: (exerciseKey: string) => void;
  removeSet: (exerciseKey: string, setKey: string) => void;
  updateSet: (exerciseKey: string, setKey: string, patch: Partial<Omit<ActiveSet, 'key'>>) => void;
  toggleSetCompleted: (exerciseKey: string, setKey: string) => ToggleResult;
  restTimer: RestTimerState | null;
  restPreset: number;
  restJustFinished: boolean;
  startRest: (seconds?: number) => void;
  adjustRest: (deltaSeconds: number) => void;
  skipRest: () => void;
  setRestPreset: (seconds: number) => void;
}

/* -------------------------------- Constants ------------------------------- */

const WORKOUT_KEY = 'replens.activeWorkout.v1';
const TIMER_KEY = 'replens.restTimer.v1';
const PRESET_KEY = 'replens.restPreset.v1';

export const REST_PRESETS = [60, 90, 120, 180] as const;
export const DEFAULT_REST_SECONDS = 90;
const DEFAULT_SET_COUNT = 3;

const emptySet = (load = ''): ActiveSet => ({
  key: generateKey(),
  load,
  reps: '',
  rir: '',
  isWarmup: false,
  isCompleted: false,
});

const toInputValue = (value: number | null | undefined) => (value == null ? '' : String(value).replace('.', ','));

/* -------------------------------- Provider -------------------------------- */

const ActiveWorkoutContext = createContext<ActiveWorkoutContextValue | null>(null);

export function ActiveWorkoutProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [hydrated, setHydrated] = useState(false);
  const [storedWorkout, setStoredWorkout] = useState<ActiveWorkout | null>(null);
  const [ghost, setGhost] = useState<Record<string, PreviousSet[]>>({});
  const [restTimer, setRestTimer] = useState<RestTimerState | null>(null);
  const [restPreset, setRestPresetState] = useState<number>(DEFAULT_REST_SECONDS);
  const [restJustFinished, setRestJustFinished] = useState(false);

  const requestedGhostIds = useRef(new Set<string>());

  // Only expose the workout if it belongs to the signed-in user.
  const workout = storedWorkout && user && storedWorkout.userId === user.id ? storedWorkout : null;

  /* ------------------------------ Hydration ------------------------------ */
  useEffect(() => {
    (async () => {
      try {
        const [rawWorkout, rawTimer, rawPreset] = await Promise.all([
          AsyncStorage.getItem(WORKOUT_KEY),
          AsyncStorage.getItem(TIMER_KEY),
          AsyncStorage.getItem(PRESET_KEY),
        ]);
        if (rawWorkout) {
          const parsed = JSON.parse(rawWorkout) as ActiveWorkout;
          if (parsed?.version === 1 && Array.isArray(parsed.exercises)) setStoredWorkout(parsed);
        }
        if (rawTimer) {
          const parsed = JSON.parse(rawTimer) as RestTimerState;
          if (parsed?.endsAt > Date.now()) setRestTimer(parsed);
        }
        const preset = rawPreset ? Number.parseInt(rawPreset, 10) : NaN;
        if (Number.isFinite(preset) && preset > 0) setRestPresetState(preset);
      } catch {
        // Corrupted storage – start clean.
      } finally {
        setHydrated(true);
      }
    })();
  }, []);

  /* ----------------------------- Persistence ----------------------------- */
  useEffect(() => {
    if (!hydrated) return;
    const task = storedWorkout
      ? AsyncStorage.setItem(WORKOUT_KEY, JSON.stringify(storedWorkout))
      : AsyncStorage.removeItem(WORKOUT_KEY);
    task.catch(() => undefined);
  }, [storedWorkout, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    const task = restTimer
      ? AsyncStorage.setItem(TIMER_KEY, JSON.stringify(restTimer))
      : AsyncStorage.removeItem(TIMER_KEY);
    task.catch(() => undefined);
  }, [restTimer, hydrated]);

  /* ------------------------------ Ghost Data ----------------------------- */
  const exerciseIdsKey = workout ? Array.from(new Set(workout.exercises.map((e) => e.exercise.id))).sort().join(',') : '';

  useEffect(() => {
    if (!exerciseIdsKey || !user) return;
    const missing = exerciseIdsKey.split(',').filter((id) => !requestedGhostIds.current.has(id));
    if (missing.length === 0) return;
    missing.forEach((id) => requestedGhostIds.current.add(id));

    (async () => {
      const { data, error } = await supabase.rpc('get_previous_sets', { p_exercise_ids: missing });
      if (error) {
        // Allow a retry next time the list changes.
        missing.forEach((id) => requestedGhostIds.current.delete(id));
        return;
      }
      const grouped: Record<string, PreviousSet[]> = Object.fromEntries(missing.map((id) => [id, []]));
      for (const row of (data ?? []) as PreviousSet[]) {
        (grouped[row.exercise_id] ??= []).push({
          ...row,
          load_value: row.load_value == null ? null : Number(row.load_value),
        });
      }
      setGhost((prev) => ({ ...prev, ...grouped }));
    })();
  }, [exerciseIdsKey, user]);

  /* ------------------------------ Rest timer ----------------------------- */
  useEffect(() => {
    if (!restTimer) return;
    const finish = () => {
      setRestTimer(null);
      hapticRestFinished();
      setRestJustFinished(true);
    };
    const remaining = restTimer.endsAt - Date.now();
    if (remaining <= 0) {
      finish();
      return;
    }
    const timeout = setTimeout(finish, remaining);
    return () => clearTimeout(timeout);
  }, [restTimer]);

  useEffect(() => {
    if (!restJustFinished) return;
    const timeout = setTimeout(() => setRestJustFinished(false), 3500);
    return () => clearTimeout(timeout);
  }, [restJustFinished]);

  const startRest = useCallback(
    (seconds?: number) => {
      const duration = seconds ?? restPreset;
      setRestJustFinished(false);
      setRestTimer({ endsAt: Date.now() + duration * 1000, duration });
    },
    [restPreset],
  );

  const adjustRest = useCallback((deltaSeconds: number) => {
    setRestTimer((prev) => {
      if (!prev) return prev;
      const endsAt = prev.endsAt + deltaSeconds * 1000;
      if (endsAt <= Date.now() + 1000) return null;
      return { endsAt, duration: Math.max(1, prev.duration + deltaSeconds) };
    });
  }, []);

  const skipRest = useCallback(() => {
    setRestTimer(null);
    setRestJustFinished(false);
  }, []);

  const setRestPreset = useCallback((seconds: number) => {
    setRestPresetState(seconds);
    AsyncStorage.setItem(PRESET_KEY, String(seconds)).catch(() => undefined);
    // If a timer is running, restart it with the new preset.
    setRestTimer((prev) => (prev ? { endsAt: Date.now() + seconds * 1000, duration: seconds } : prev));
  }, []);

  /* ------------------------------- Mutators ------------------------------ */
  const mutate = useCallback((fn: (w: ActiveWorkout) => ActiveWorkout) => {
    setStoredWorkout((prev) => (prev ? fn(prev) : prev));
  }, []);

  const mutateExercise = useCallback(
    (exerciseKey: string, fn: (e: ActiveExercise) => ActiveExercise) => {
      mutate((w) => ({ ...w, exercises: w.exercises.map((e) => (e.key === exerciseKey ? fn(e) : e)) }));
    },
    [mutate],
  );

  const startWorkout = useCallback(
    (payload: StartWorkoutPayload) => {
      if (!user) return;
      setStoredWorkout({
        version: 1,
        userId: user.id,
        name: payload.name,
        templateId: payload.templateId ?? null,
        startedAt: new Date().toISOString(),
        notes: '',
        exercises: payload.exercises.map((item) => ({
          key: generateKey(),
          exercise: item.exercise,
          sets: Array.from({ length: Math.max(1, item.sets ?? DEFAULT_SET_COUNT) }, () => emptySet()),
          targetRepsMin: item.targetRepsMin ?? null,
          targetRepsMax: item.targetRepsMax ?? null,
          restSeconds: item.restSeconds ?? null,
        })),
      });
      setRestTimer(null);
      setRestJustFinished(false);
    },
    [user],
  );

  const discardWorkout = useCallback(() => {
    setStoredWorkout(null);
    setRestTimer(null);
    setRestJustFinished(false);
  }, []);

  const renameWorkout = useCallback((name: string) => mutate((w) => ({ ...w, name })), [mutate]);
  const setNotes = useCallback((notes: string) => mutate((w) => ({ ...w, notes })), [mutate]);

  const addExercises = useCallback(
    (exercises: Exercise[]) => {
      mutate((w) => ({
        ...w,
        exercises: [
          ...w.exercises,
          ...exercises.map((exercise) => {
            const previousCount = ghost[exercise.id]?.length ?? 0;
            return {
              key: generateKey(),
              exercise,
              sets: Array.from({ length: previousCount > 0 ? previousCount : DEFAULT_SET_COUNT }, () => emptySet()),
              targetRepsMin: null,
              targetRepsMax: null,
              restSeconds: null,
            };
          }),
        ],
      }));
    },
    [ghost, mutate],
  );

  const removeExercise = useCallback(
    (exerciseKey: string) => mutate((w) => ({ ...w, exercises: w.exercises.filter((e) => e.key !== exerciseKey) })),
    [mutate],
  );

  const moveExercise = useCallback(
    (exerciseKey: string, direction: -1 | 1) =>
      mutate((w) => {
        const index = w.exercises.findIndex((e) => e.key === exerciseKey);
        const target = index + direction;
        if (index < 0 || target < 0 || target >= w.exercises.length) return w;
        const next = [...w.exercises];
        [next[index], next[target]] = [next[target], next[index]];
        return { ...w, exercises: next };
      }),
    [mutate],
  );

  const addSet = useCallback(
    (exerciseKey: string) =>
      mutateExercise(exerciseKey, (e) => {
        // Carry over the load of the last set for quicker entry.
        const last = e.sets[e.sets.length - 1];
        return { ...e, sets: [...e.sets, emptySet(last && !last.isWarmup ? last.load : '')] };
      }),
    [mutateExercise],
  );

  const removeSet = useCallback(
    (exerciseKey: string, setKey: string) =>
      mutateExercise(exerciseKey, (e) => ({ ...e, sets: e.sets.filter((s) => s.key !== setKey) })),
    [mutateExercise],
  );

  const updateSet = useCallback(
    (exerciseKey: string, setKey: string, patch: Partial<Omit<ActiveSet, 'key'>>) =>
      mutateExercise(exerciseKey, (e) => ({
        ...e,
        sets: e.sets.map((s) => (s.key === setKey ? { ...s, ...patch } : s)),
      })),
    [mutateExercise],
  );

  const toggleSetCompleted = useCallback(
    (exerciseKey: string, setKey: string): ToggleResult => {
      const exercise = workout?.exercises.find((e) => e.key === exerciseKey);
      const setIndex = exercise?.sets.findIndex((s) => s.key === setKey) ?? -1;
      const set = exercise?.sets[setIndex];
      if (!exercise || !set) return 'uncompleted';

      if (set.isCompleted) {
        updateSet(exerciseKey, setKey, { isCompleted: false });
        return 'uncompleted';
      }

      // Auto-fill empty fields from Ghost Data / template target.
      const prevList = ghost[exercise.exercise.id];
      const previous = prevList?.find((p) => p.set_order === setIndex + 1) ?? prevList?.[setIndex];
      let load = set.load;
      let reps = set.reps;
      if (!load.trim() && previous?.load_value != null) load = toInputValue(previous.load_value);
      if (!reps.trim()) {
        if (previous?.reps != null) reps = String(previous.reps);
        else if (exercise.targetRepsMin) reps = String(exercise.targetRepsMin);
      }
      if (exercise.exercise.load_unit !== 'bw_plus' && parseDecimal(load) == null) return 'missing_load';
      if (parseInteger(reps) == null) return 'missing_reps';

      updateSet(exerciseKey, setKey, { load, reps, isCompleted: true });
      startRest(exercise.restSeconds ?? undefined);
      return 'completed';
    },
    [ghost, startRest, updateSet, workout],
  );

  const finishWorkout = useCallback(async (): Promise<{ workoutId?: string; error?: string }> => {
    if (!workout) return { error: 'Brak aktywnego treningu.' };
    const current = workout;

    const rows: Record<string, unknown>[] = [];
    current.exercises.forEach((exercise, exerciseIndex) => {
      let order = 0;
      for (const set of exercise.sets) {
        if (!set.isCompleted) continue;
        order += 1;
        const load = parseDecimal(set.load);
        rows.push({
          user_id: current.userId,
          exercise_id: exercise.exercise.id,
          exercise_order: exerciseIndex,
          set_order: order,
          load_value: load ?? (exercise.exercise.load_unit === 'bw_plus' ? 0 : null),
          reps: parseInteger(set.reps),
          rir: parseInteger(set.rir),
          is_warmup: set.isWarmup,
          is_completed: true,
        });
      }
    });

    if (rows.length === 0) return { error: 'Odhacz co najmniej jedną serię, aby zapisać trening.' };

    const workoutRow = {
      user_id: current.userId,
      template_id: current.templateId,
      name: current.name.trim() || 'Trening',
      started_at: current.startedAt,
      finished_at: new Date().toISOString(),
      notes: current.notes.trim() || null,
    };

    let insert = await supabase.from('workouts').insert(workoutRow).select('id').single();
    if (insert.error?.code === '23503' && workoutRow.template_id) {
      // The template was deleted in the meantime – save without the reference.
      insert = await supabase.from('workouts').insert({ ...workoutRow, template_id: null }).select('id').single();
    }
    if (insert.error || !insert.data) return { error: describeError(insert.error) };

    const workoutId = (insert.data as { id: string }).id;
    const { error: setsError } = await supabase
      .from('workout_sets')
      .insert(rows.map((row) => ({ ...row, workout_id: workoutId })));

    if (setsError) {
      await supabase.from('workouts').delete().eq('id', workoutId);
      return { error: describeError(setsError) };
    }

    setStoredWorkout(null);
    setRestTimer(null);
    setRestJustFinished(false);
    // Force Ghost Data refresh so the next session sees this workout.
    requestedGhostIds.current.clear();
    setGhost({});
    return { workoutId };
  }, [workout]);

  const value = useMemo<ActiveWorkoutContextValue>(
    () => ({
      hydrated,
      workout,
      ghost,
      startWorkout,
      discardWorkout,
      finishWorkout,
      renameWorkout,
      setNotes,
      addExercises,
      removeExercise,
      moveExercise,
      addSet,
      removeSet,
      updateSet,
      toggleSetCompleted,
      restTimer,
      restPreset,
      restJustFinished,
      startRest,
      adjustRest,
      skipRest,
      setRestPreset,
    }),
    [
      hydrated, workout, ghost, startWorkout, discardWorkout, finishWorkout, renameWorkout, setNotes,
      addExercises, removeExercise, moveExercise, addSet, removeSet, updateSet, toggleSetCompleted,
      restTimer, restPreset, restJustFinished, startRest, adjustRest, skipRest, setRestPreset,
    ],
  );

  return <ActiveWorkoutContext.Provider value={value}>{children}</ActiveWorkoutContext.Provider>;
}

export function useActiveWorkout(): ActiveWorkoutContextValue {
  const ctx = useContext(ActiveWorkoutContext);
  if (!ctx) throw new Error('useActiveWorkout must be used inside <ActiveWorkoutProvider>');
  return ctx;
}

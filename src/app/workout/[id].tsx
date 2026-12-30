import { useLocalSearchParams, useRouter } from 'expo-router';
import { Calendar, Clock, Dumbbell, Play, Trash2 } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';

import { Header } from '@/components/Header';
import { Badge, Button, Card, EmptyState, LoadingView } from '@/components/ui';
import {
  formatDateLong,
  formatDuration,
  formatLoad,
  formatNumber,
  formatTime,
  pluralizeSets,
  unitShort,
} from '@/lib/format';
import { hapticSuccess, hapticWarning } from '@/lib/haptics';
import { describeError, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { Exercise, Workout, WorkoutSet } from '@/lib/types';
import { useActiveWorkout } from '@/providers/ActiveWorkoutProvider';

interface SetRowWithExercise extends WorkoutSet {
  exercise: Exercise | Exercise[] | null;
}

interface GroupedExerciseSets {
  exercise: Exercise;
  sets: WorkoutSet[];
}

export default function WorkoutDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { workout: activeWorkout, startWorkout } = useActiveWorkout();

  const [workout, setWorkout] = useState<Workout | null>(null);
  const [sets, setSets] = useState<SetRowWithExercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!id) return;
    let active = true;
    (async () => {
      const [wRes, sRes] = await Promise.all([
        supabase.from('workouts').select('*').eq('id', id).single(),
        supabase
          .from('workout_sets')
          .select('*, exercise:exercises (*)')
          .eq('workout_id', id)
          .order('exercise_order', { ascending: true })
          .order('set_order', { ascending: true }),
      ]);

      if (!active) return;
      if (wRes.data) setWorkout(wRes.data as Workout);
      if (sRes.data) setSets(sRes.data as unknown as SetRowWithExercise[]);
      setLoading(false);
    })();

    return () => {
      active = false;
    };
  }, [id]);

  const { groups, workingSetsCount, kgTonnage } = useMemo(() => {
    const ordered: GroupedExerciseSets[] = [];
    let working = 0;
    let tonnage = 0;

    for (const row of sets) {
      const ex = Array.isArray(row.exercise) ? row.exercise[0] : row.exercise;
      if (!ex) continue;
      const numericLoad = row.load_value == null ? null : Number(row.load_value);
      const normalizedSet: WorkoutSet = { ...row, load_value: numericLoad };

      const last = ordered[ordered.length - 1];
      if (last && last.exercise.id === ex.id) {
        last.sets.push(normalizedSet);
      } else {
        ordered.push({ exercise: ex, sets: [normalizedSet] });
      }

      if (!normalizedSet.is_warmup && normalizedSet.is_completed) {
        working += 1;
        // Per analytics spec: total kg tonnage only sums `kg` and added `bw_plus` kg, never `plates`.
        if (
          (ex.load_unit === 'kg' || ex.load_unit === 'bw_plus') &&
          numericLoad != null &&
          numericLoad > 0 &&
          normalizedSet.reps
        ) {
          tonnage += numericLoad * normalizedSet.reps;
        }
      }
    }

    return { groups: ordered, workingSetsCount: working, kgTonnage: tonnage };
  }, [sets]);

  const handleRepeatWorkout = () => {
    if (!workout || groups.length === 0) return;

    const launch = () => {
      startWorkout({
        name: workout.name,
        templateId: workout.template_id,
        exercises: groups.map((g) => ({
          exercise: g.exercise,
          sets: Math.max(1, g.sets.filter((s) => !s.is_warmup).length || g.sets.length),
        })),
      });
      router.replace('/workout/active');
    };

    if (activeWorkout) {
      Alert.alert(
        'Trwa inny trening',
        `Zastąpić bieżącą sesję „${activeWorkout.name}”?`,
        [
          { text: 'Anuluj', style: 'cancel' },
          { text: 'Zastąp i rozpocznij', style: 'destructive', onPress: launch },
        ],
      );
      return;
    }
    launch();
  };

  const handleDelete = () => {
    if (!workout) return;
    Alert.alert(
      'Usunąć ten trening z historii?',
      'Operacji nie można cofnąć.',
      [
        { text: 'Anuluj', style: 'cancel' },
        {
          text: 'Usuń trening',
          style: 'destructive',
          onPress: () => {
            setDeleting(true);
            supabase
              .from('workouts')
              .delete()
              .eq('id', workout.id)
              .then(({ error }) => {
                setDeleting(false);
                if (error) {
                  hapticWarning();
                  Alert.alert('Błąd', describeError(error));
                  return;
                }
                hapticSuccess();
                if (router.canGoBack()) router.back();
                else router.replace('/');
              });
          },
        },
      ],
    );
  };

  if (loading) {
    return <LoadingView label="Wczytywanie sesji…" />;
  }

  if (!workout) {
    return (
      <View className="flex-1 bg-bg">
        <Header title="Trening" back />
        <EmptyState
          icon={Dumbbell}
          title="Nie znaleziono treningu"
          description="Sesja mogła zostać usunięta."
        />
      </View>
    );
  }

  const durationMs = workout.finished_at
    ? new Date(workout.finished_at).getTime() - new Date(workout.started_at).getTime()
    : 0;

  return (
    <View className="flex-1 bg-bg">
      <Header
        title={workout.name}
        subtitle={`${formatDateLong(workout.started_at)} · ${formatTime(workout.started_at)}`}
        back
      />

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 14 }}>
        {/* Summary metrics */}
        <View className="flex-row gap-2.5">
          <Card className="flex-1 gap-1 p-3.5">
            <View className="flex-row items-center gap-1.5">
              <Clock size={14} color={colors.accent} />
              <Text className="text-xs font-medium text-zinc-400">Czas</Text>
            </View>
            <Text className="text-lg font-extrabold text-zinc-50">
              {workout.finished_at ? formatDuration(durationMs) : 'W trakcie'}
            </Text>
          </Card>

          <Card className="flex-1 gap-1 p-3.5">
            <View className="flex-row items-center gap-1.5">
              <Dumbbell size={14} color={colors.accent} />
              <Text className="text-xs font-medium text-zinc-400">Serie rob.</Text>
            </View>
            <Text className="text-lg font-extrabold text-zinc-50">
              {pluralizeSets(workingSetsCount)}
            </Text>
          </Card>

          <Card className="flex-1 gap-1 p-3.5">
            <View className="flex-row items-center gap-1.5">
              <Calendar size={14} color={colors.accent} />
              <Text className="text-xs font-medium text-zinc-400">Tonaż (kg)</Text>
            </View>
            <Text className="text-lg font-extrabold text-zinc-50">
              {kgTonnage > 0 ? `${formatNumber(kgTonnage, 0)} kg` : '–'}
            </Text>
          </Card>
        </View>

        {workout.notes ? (
          <Card className="gap-1 border-zinc-800 bg-zinc-950">
            <Text className="text-xs font-bold uppercase tracking-wider text-zinc-500">Notatka</Text>
            <Text className="text-sm leading-5 text-zinc-200">{workout.notes}</Text>
          </Card>
        ) : null}

        {/* Exercise cards */}
        {groups.map((group) => {
          let workingIndex = 0;
          return (
            <Card key={`${group.exercise.id}-${group.sets[0]?.id}`} className="gap-3">
              <View className="gap-1">
                <View className="flex-row flex-wrap items-center justify-between gap-2">
                  <Text className="flex-1 text-base font-extrabold text-zinc-50">
                    {group.exercise.name}
                  </Text>
                  <Badge
                    label={unitShort(group.exercise.load_unit)}
                    tone={group.exercise.load_unit === 'plates' ? 'warning' : 'accent'}
                  />
                </View>
                {group.exercise.equipment_note ? (
                  <Text className="text-xs text-zinc-400">{group.exercise.equipment_note}</Text>
                ) : null}
              </View>

              <View className="gap-1.5">
                {group.sets.map((s) => {
                  if (!s.is_warmup) workingIndex += 1;
                  const est1Rm =
                    !s.is_warmup &&
                    group.exercise.load_unit === 'kg' &&
                    s.load_value &&
                    s.reps &&
                    s.reps > 1
                      ? s.load_value * (1 + s.reps / 30)
                      : null;

                  return (
                    <View
                      key={s.id}
                      className="flex-row items-center justify-between rounded-xl bg-zinc-950 px-3 py-2.5"
                    >
                      <View className="flex-row items-center gap-3">
                        <View
                          className={
                            s.is_warmup
                              ? 'h-7 w-7 items-center justify-center rounded-lg bg-amber-400/15'
                              : 'h-7 w-7 items-center justify-center rounded-lg bg-surface-2'
                          }
                        >
                          <Text
                            className={
                              s.is_warmup
                                ? 'text-xs font-extrabold text-amber-300'
                                : 'text-xs font-extrabold text-zinc-200'
                            }
                          >
                            {s.is_warmup ? 'W' : workingIndex}
                          </Text>
                        </View>
                        <Text className="text-sm font-bold text-zinc-100">
                          {formatLoad(group.exercise.load_unit, s.load_value)} × {s.reps ?? 0}
                        </Text>
                      </View>

                      <View className="flex-row items-center gap-2">
                        {s.rir != null ? (
                          <Text className="text-xs font-semibold text-zinc-400">RIR {s.rir}</Text>
                        ) : null}
                        {est1Rm ? (
                          <Text className="text-xs text-zinc-500">
                            ~1RM {formatNumber(est1Rm, 1)} kg
                          </Text>
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </View>
            </Card>
          );
        })}

        <View className="gap-2.5 pt-2">
          <Button
            title="Powtórz ten trening"
            size="lg"
            icon={Play}
            onPress={handleRepeatWorkout}
          />
          <Button
            title="Usuń trening z historii"
            variant="danger"
            icon={Trash2}
            loading={deleting}
            onPress={handleDelete}
          />
        </View>
      </ScrollView>
    </View>
  );
}

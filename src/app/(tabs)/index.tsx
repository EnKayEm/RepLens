import { useFocusEffect, useRouter } from 'expo-router';
import {
  BookOpen,
  CalendarDays,
  ChevronRight,
  Clock,
  Dumbbell,
  Flame,
  LogOut,
  Pencil,
  Play,
  Plus,
  Sparkles,
} from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';

import { Header } from '@/components/Header';
import { MonthlyCalendar } from '@/components/MonthlyCalendar';
import { Badge, Button, Card, EmptyState, IconButton, SectionTitle } from '@/components/ui';
import {
  dayKey,
  formatDayHeading,
  formatDuration,
  formatRepRange,
  formatTime,
  pluralizeExercises,
  pluralizeSets,
  pluralizeWorkouts,
  startOfWeek,
} from '@/lib/format';
import { hapticImpact, hapticSelection, hapticSuccess, hapticWarning } from '@/lib/haptics';
import { describeError, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { Exercise, Workout, WorkoutTemplate } from '@/lib/types';
import { useActiveWorkout } from '@/providers/ActiveWorkoutProvider';
import { useAuth } from '@/providers/AuthProvider';

interface TemplateItemRow {
  id: string;
  position: number;
  target_sets: number;
  target_reps_min: number | null;
  target_reps_max: number | null;
  rest_seconds: number | null;
  exercise: Exercise | Exercise[] | null;
}

interface TemplateSummary extends WorkoutTemplate {
  template_exercises: TemplateItemRow[];
}

interface RecentWorkoutRow extends Workout {
  workout_sets: { id: string; is_warmup: boolean }[];
}

const STARTER_PLANS: {
  name: string;
  notes: string;
  exercises: { name: string; sets: number; min: number; max: number; rest: number }[];
}[] = [
  {
    name: 'Upper A',
    notes: 'Góra ciała: klatka, plecy, barki, ramiona',
    exercises: [
      { name: 'Wyciskanie sztangi na ławce płaskiej', sets: 3, min: 6, max: 8, rest: 180 },
      { name: 'Ściąganie drążka wyciągu górnego', sets: 3, min: 8, max: 12, rest: 120 },
      { name: 'Wyciskanie hantli na ławce skośnej', sets: 3, min: 8, max: 10, rest: 120 },
      { name: 'Wiosłowanie na wyciągu dolnym siedząc', sets: 3, min: 10, max: 12, rest: 90 },
      { name: 'Wznosy hantli bokiem', sets: 3, min: 12, max: 15, rest: 60 },
      { name: 'Prostowanie ramion na wyciągu górnym', sets: 3, min: 10, max: 12, rest: 60 },
      { name: 'Uginanie młotkowe', sets: 3, min: 10, max: 12, rest: 60 },
    ],
  },
  {
    name: 'Lower A',
    notes: 'Dół ciała + brzuch',
    exercises: [
      { name: 'Przysiad ze sztangą', sets: 3, min: 6, max: 8, rest: 180 },
      { name: 'Rumuński martwy ciąg', sets: 3, min: 8, max: 10, rest: 180 },
      { name: 'Wypychanie na suwnicy (leg press)', sets: 3, min: 10, max: 12, rest: 120 },
      { name: 'Uginanie nóg leżąc na maszynie', sets: 3, min: 10, max: 15, rest: 90 },
      { name: 'Wspięcia na palce stojąc', sets: 4, min: 12, max: 15, rest: 60 },
      { name: 'Allahy (spięcia na wyciągu klęcząc)', sets: 3, min: 12, max: 15, rest: 60 },
    ],
  },
  {
    name: 'FBW',
    notes: 'Full Body Workout — całe ciało na jednej sesji',
    exercises: [
      { name: 'Wypychanie na suwnicy (leg press)', sets: 3, min: 8, max: 12, rest: 120 },
      { name: 'Wyciskanie hantli na ławce płaskiej', sets: 3, min: 8, max: 10, rest: 120 },
      { name: 'Podciąganie nachwytem', sets: 3, min: 6, max: 10, rest: 120 },
      { name: 'Wyciskanie żołnierskie (OHP)', sets: 3, min: 8, max: 10, rest: 120 },
      { name: 'Face pull', sets: 3, min: 12, max: 15, rest: 60 },
    ],
  },
];

export default function TrainingHubScreen() {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const { workout: activeWorkout, startWorkout } = useActiveWorkout();

  const now = new Date();
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth());
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const [templates, setTemplates] = useState<TemplateSummary[]>([]);
  const [workouts, setWorkouts] = useState<RecentWorkoutRow[]>([]);
  const [weeklyGoal, setWeeklyGoal] = useState(3);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [seedingTemplates, setSeedingTemplates] = useState(false);

  const loadHub = useCallback(async () => {
    if (!user) return;
    const [tplRes, wRes, profileRes] = await Promise.all([
      supabase
        .from('workout_templates')
        .select(
          '*, template_exercises ( id, position, target_sets, target_reps_min, target_reps_max, rest_seconds, exercise:exercises (*) )',
        )
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true }),
      supabase
        .from('workouts')
        .select('*, workout_sets ( id, is_warmup )')
        .not('finished_at', 'is', null)
        .order('started_at', { ascending: false })
        .limit(180),
      supabase
        .from('user_profile')
        .select('weekly_workout_goal')
        .eq('user_id', user.id)
        .maybeSingle(),
    ]);

    if (tplRes.data) setTemplates(tplRes.data as unknown as TemplateSummary[]);
    if (wRes.data) setWorkouts(wRes.data as unknown as RecentWorkoutRow[]);
    if (profileRes.data?.weekly_workout_goal) setWeeklyGoal(profileRes.data.weekly_workout_goal);
    setLoading(false);
    setRefreshing(false);
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      void loadHub();
    }, [loadHub]),
  );

  const { thisWeekCount, workoutCountsByDay, filteredHistory } = useMemo(() => {
    const weekStart = startOfWeek(new Date()).getTime();
    let weekCount = 0;
    const counts: Record<string, number> = {};

    for (const w of workouts) {
      const ts = new Date(w.started_at).getTime();
      if (ts >= weekStart) weekCount += 1;
      const k = dayKey(w.started_at);
      counts[k] = (counts[k] ?? 0) + 1;
    }

    const list = selectedDay
      ? workouts.filter((w) => dayKey(w.started_at) === selectedDay)
      : workouts.slice(0, 5);

    return { thisWeekCount: weekCount, workoutCountsByDay: counts, filteredHistory: list };
  }, [workouts, selectedDay]);

  const launchSession = (run: () => void) => {
    if (activeWorkout) {
      Alert.alert(
        'Trwa aktywny trening',
        `Masz już rozpoczętą sesję „${activeWorkout.name}”. Co chcesz zrobić?`,
        [
          { text: 'Anuluj', style: 'cancel' },
          {
            text: 'Wróć do trwającego',
            onPress: () => router.push('/workout/active'),
          },
          {
            text: 'Zastąp nowym',
            style: 'destructive',
            onPress: run,
          },
        ],
      );
      return;
    }
    run();
  };

  const handleStartEmpty = () => {
    hapticImpact();
    launchSession(() => {
      startWorkout({ name: 'Trening siłowy', exercises: [] });
      router.push('/workout/active');
    });
  };

  const handleStartTemplate = (tpl: TemplateSummary) => {
    hapticImpact();
    const sorted = [...(tpl.template_exercises ?? [])].sort((a, b) => a.position - b.position);
    const mapped = sorted
      .map((item) => {
        const ex = Array.isArray(item.exercise) ? item.exercise[0] : item.exercise;
        if (!ex) return null;
        return {
          exercise: ex,
          sets: item.target_sets,
          targetRepsMin: item.target_reps_min,
          targetRepsMax: item.target_reps_max,
          restSeconds: item.rest_seconds,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    launchSession(() => {
      startWorkout({
        name: tpl.name,
        templateId: tpl.id,
        exercises: mapped,
      });
      router.push('/workout/active');
    });
  };

  const handleCreateStarterPlans = async () => {
    if (!user) return;
    setSeedingTemplates(true);
    try {
      const { data: allExercises, error: exErr } = await supabase.from('exercises').select('*');
      if (exErr || !allExercises || allExercises.length === 0) {
        hapticWarning();
        Alert.alert(
          'Brak ćwiczeń w bazie',
          'Najpierw wklej i uruchom plik supabase/seed_exercises.sql w Supabase SQL Editorze.',
        );
        return;
      }

      const byName = new Map(
        (allExercises as Exercise[]).map((e) => [e.name.toLowerCase(), e]),
      );

      for (let i = 0; i < STARTER_PLANS.length; i++) {
        const plan = STARTER_PLANS[i];
        const matched = plan.exercises
          .map((item) => ({ item, ex: byName.get(item.name.toLowerCase()) }))
          .filter((entry): entry is { item: (typeof plan.exercises)[number]; ex: Exercise } =>
            Boolean(entry.ex),
          );

        if (matched.length === 0) continue;

        const { data: createdTpl, error: tplErr } = await supabase
          .from('workout_templates')
          .insert({
            user_id: user.id,
            name: plan.name,
            notes: plan.notes,
            sort_order: i,
          })
          .select('id')
          .single();

        if (tplErr || !createdTpl) {
          hapticWarning();
          Alert.alert('Błąd', describeError(tplErr));
          return;
        }

        await supabase.from('template_exercises').insert(
          matched.map((m, pos) => ({
            user_id: user.id,
            template_id: (createdTpl as { id: string }).id,
            exercise_id: m.ex.id,
            position: pos,
            target_sets: m.item.sets,
            target_reps_min: m.item.min,
            target_reps_max: m.item.max,
            rest_seconds: m.item.rest,
          })),
        );
      }

      hapticSuccess();
      await loadHub();
    } finally {
      setSeedingTemplates(false);
    }
  };

  const confirmSignOut = () => {
    Alert.alert('Wylogować się?', user?.email ?? '', [
      { text: 'Anuluj', style: 'cancel' },
      {
        text: 'Wyloguj',
        style: 'destructive',
        onPress: () => void signOut(),
      },
    ]);
  };

  return (
    <View className="flex-1 bg-bg">
      <Header
        title="Trening"
        subtitle={user?.email ?? 'RepLens iOS'}
        large
        right={
          <View className="flex-row items-center gap-2">
            <IconButton
              icon={BookOpen}
              accessibilityLabel="Słownik ćwiczeń"
              onPress={() => router.push('/exercises')}
            />
            <IconButton
              icon={CalendarDays}
              accessibilityLabel="Historia i kalendarz"
              onPress={() => router.push('/workout/history')}
            />
            <IconButton
              icon={LogOut}
              color={colors.textMuted}
              accessibilityLabel="Wyloguj się"
              onPress={confirmSignOut}
            />
          </View>
        }
      />

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={colors.accent} size="large" />
        </View>
      ) : (
        <ScrollView
          refreshControl={
            <RefreshControl
              tintColor={colors.accent}
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void loadHub();
              }}
            />
          }
          contentContainerStyle={{
            padding: 16,
            paddingBottom: activeWorkout ? 140 : 48,
            gap: 16,
          }}
        >
          {/* Weekly goal & Quick start hero */}
          <Card className="gap-4 border-zinc-800 p-5">
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-2.5">
                <View className="h-10 w-10 items-center justify-center rounded-2xl bg-accent/15">
                  <Flame size={20} color={colors.accent} />
                </View>
                <View>
                  <Text className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Ten tydzień
                  </Text>
                  <Text className="text-lg font-extrabold text-zinc-50">
                    {thisWeekCount} / {weeklyGoal} treningi
                  </Text>
                </View>
              </View>
              <Badge label={`Razem: ${pluralizeWorkouts(workouts.length)}`} tone="accent" />
            </View>

            <Button
              title="Rozpocznij pusty trening"
              size="lg"
              icon={Plus}
              onPress={handleStartEmpty}
            />

            <View className="flex-row gap-2.5">
              <Button
                title="Słownik ćwiczeń"
                variant="secondary"
                size="md"
                icon={BookOpen}
                onPress={() => router.push('/exercises')}
                className="flex-1"
              />
              <Button
                title="Pełna historia"
                variant="secondary"
                size="md"
                icon={CalendarDays}
                onPress={() => router.push('/workout/history')}
                className="flex-1"
              />
            </View>
          </Card>

          {/* Workout Templates */}
          <View>
            <SectionTitle
              title="Szablony treningowe"
              action={
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    hapticSelection();
                    router.push('/templates/edit');
                  }}
                  className="flex-row items-center gap-1 rounded-full bg-accent/15 px-3 py-1.5"
                >
                  <Plus size={14} color={colors.accent} />
                  <Text className="text-xs font-bold text-accent">Nowy plan</Text>
                </Pressable>
              }
            />

            {templates.length === 0 ? (
              <Card>
                <EmptyState
                  icon={Dumbbell}
                  title="Brak zapisanych planów"
                  description="Stwórz własny plan (np. Upper A, Lower A, FBW) albo wygeneruj gotowy zestaw startowy jednym dotknięciem."
                  action={
                    <View className="gap-2.5">
                      <Button
                        title="Utwórz własny plan"
                        icon={Plus}
                        onPress={() => router.push('/templates/edit')}
                      />
                      <Button
                        title="Wgraj gotowe: Upper A + Lower A + FBW"
                        variant="secondary"
                        icon={Sparkles}
                        loading={seedingTemplates}
                        onPress={() => void handleCreateStarterPlans()}
                      />
                    </View>
                  }
                />
              </Card>
            ) : (
              <View className="gap-3">
                {templates.map((tpl) => {
                  const sorted = [...(tpl.template_exercises ?? [])].sort(
                    (a, b) => a.position - b.position,
                  );

                  return (
                    <Card key={tpl.id} className="gap-3">
                      <View className="flex-row items-start justify-between gap-2">
                        <View className="flex-1">
                          <Text className="text-xl font-extrabold text-zinc-50">{tpl.name}</Text>
                          <Text className="mt-0.5 text-xs text-zinc-400">
                            {pluralizeExercises(sorted.length)}
                            {tpl.notes ? ` · ${tpl.notes}` : ''}
                          </Text>
                        </View>

                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Edytuj plan ${tpl.name}`}
                          hitSlop={8}
                          onPress={() => {
                            hapticSelection();
                            router.push({ pathname: '/templates/edit', params: { id: tpl.id } });
                          }}
                          className="h-10 w-10 items-center justify-center rounded-xl bg-surface-2"
                        >
                          <Pencil size={16} color={colors.textMuted} />
                        </Pressable>
                      </View>

                      {/* Preview of exercises */}
                      <View className="gap-1">
                        {sorted.slice(0, 4).map((row) => {
                          const ex = Array.isArray(row.exercise) ? row.exercise[0] : row.exercise;
                          if (!ex) return null;
                          const range = formatRepRange(row.target_reps_min, row.target_reps_max);
                          return (
                            <View key={row.id} className="flex-row items-center justify-between">
                              <Text className="flex-1 pr-2 text-xs text-zinc-300" numberOfLines={1}>
                                • {ex.name}
                              </Text>
                              <Text className="text-xs font-semibold text-zinc-500">
                                {row.target_sets} × {range || '–'}
                              </Text>
                            </View>
                          );
                        })}
                        {sorted.length > 4 ? (
                          <Text className="text-xs font-medium text-zinc-500">
                            + jeszcze {sorted.length - 4}…
                          </Text>
                        ) : null}
                      </View>

                      <Button
                        title={`Start: ${tpl.name}`}
                        icon={Play}
                        onPress={() => handleStartTemplate(tpl)}
                      />
                    </Card>
                  );
                })}
              </View>
            )}
          </View>

          {/* Monthly calendar & recent sessions */}
          <View>
            <SectionTitle
              title="Kalendarz i ostatnie sesje"
              action={
                <Pressable
                  onPress={() => {
                    hapticSelection();
                    router.push('/workout/history');
                  }}
                >
                  <Text className="text-xs font-bold text-accent">Wszystkie →</Text>
                </Pressable>
              }
            />

            <MonthlyCalendar
              year={calYear}
              month={calMonth}
              workoutCountsByDay={workoutCountsByDay}
              selectedDay={selectedDay}
              onSelectDay={setSelectedDay}
              onChangeMonth={(y, m) => {
                setCalYear(y);
                setCalMonth(m);
              }}
            />

            <View className="mt-3 gap-2.5">
              {filteredHistory.length === 0 ? (
                <Card className="py-6">
                  <Text className="text-center text-sm text-zinc-500">
                    {selectedDay
                      ? 'Brak zapisanego treningu w wybranym dniu.'
                      : 'Nie masz jeszcze zakończonych treningów. Rozpocznij pierwszą sesję powyżej!'}
                  </Text>
                </Card>
              ) : (
                filteredHistory.map((w) => {
                  const workingSets = (w.workout_sets ?? []).filter((s) => !s.is_warmup).length;
                  const durationMs = w.finished_at
                    ? new Date(w.finished_at).getTime() - new Date(w.started_at).getTime()
                    : 0;

                  return (
                    <Pressable
                      key={w.id}
                      accessibilityRole="button"
                      onPress={() => {
                        hapticSelection();
                        router.push({ pathname: '/workout/[id]', params: { id: w.id } });
                      }}
                      className="flex-row items-center justify-between rounded-2xl border border-zinc-800 bg-surface p-4 active:opacity-80"
                    >
                      <View className="flex-1 gap-1 pr-3">
                        <Text className="text-xs font-semibold capitalize text-accent">
                          {formatDayHeading(w.started_at)} · {formatTime(w.started_at)}
                        </Text>
                        <Text className="text-base font-extrabold text-zinc-50">{w.name}</Text>
                        <View className="flex-row items-center gap-3">
                          <View className="flex-row items-center gap-1">
                            <Clock size={12} color={colors.textMuted} />
                            <Text className="text-xs text-zinc-400">
                              {formatDuration(durationMs)}
                            </Text>
                          </View>
                          <View className="flex-row items-center gap-1">
                            <Dumbbell size={12} color={colors.textMuted} />
                            <Text className="text-xs text-zinc-400">
                              {pluralizeSets(workingSets)}
                            </Text>
                          </View>
                        </View>
                      </View>
                      <ChevronRight size={18} color={colors.textMuted} />
                    </Pressable>
                  );
                })
              )}
            </View>
          </View>
        </ScrollView>
      )}
    </View>
  );
}

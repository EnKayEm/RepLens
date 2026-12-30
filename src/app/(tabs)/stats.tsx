import { useFocusEffect } from 'expo-router';
import {
  Award,
  ChevronDown,
  Clock,
  Dumbbell,
  Flame,
  Scale,
  TrendingUp,
  Utensils,
  X,
} from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Header } from '@/components/Header';
import { BarSeriesChart, ExerciseProgressChart } from '@/components/charts/SvgCharts';
import { MuscleHeatmapSvg } from '@/components/stats/MuscleHeatmapSvg';
import { WeeklyCoachCard } from '@/components/stats/WeeklyCoachCard';
import { Badge, Card, EmptyState, SectionTitle } from '@/components/ui';
import {
  computeDietAnalytics,
  computeExerciseProgression,
  computeMuscleHeatmap,
  computeTrainingKpis,
  getPeriodStartDate,
  listPerformedExercises,
  PERIOD_OPTIONS,
  type StatsPeriod,
  type StatsWorkoutRow,
} from '@/lib/analytics';
import { extractLatestBodySnapshot, normalizeBodyMetric } from '@/lib/bodyMetrics';
import { formatNumber, pluralizeSets, unitShort } from '@/lib/format';
import { hapticSelection } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type {
  AiWeeklyReportRow,
  BodyMetric,
  Meal,
  UserProfile,
} from '@/lib/types';
import { useActiveWorkout } from '@/providers/ActiveWorkoutProvider';
import { useAuth } from '@/providers/AuthProvider';

export default function StatsScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { workout: activeWorkout } = useActiveWorkout();

  const [period, setPeriod] = useState<StatsPeriod>('7d');
  const [selectedMuscleId, setSelectedMuscleId] = useState<string | null>(null);
  const [selectedExerciseId, setSelectedExerciseId] = useState<string | null>(null);
  const [exercisePickerOpen, setExercisePickerOpen] = useState(false);

  const [workouts, setWorkouts] = useState<StatsWorkoutRow[]>([]);
  const [meals, setMeals] = useState<Meal[]>([]);
  const [bodyMetrics, setBodyMetrics] = useState<BodyMetric[]>([]);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [savedReports, setSavedReports] = useState<AiWeeklyReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadAnalyticsData = useCallback(async () => {
    if (!user) return;
    const yearAgoIso = getPeriodStartDate(400).toISOString();

    const [wRes, mRes, bRes, pRes, rRes] = await Promise.all([
      supabase
        .from('workouts')
        .select('*, workout_sets ( *, exercise:exercises (*) )')
        .not('finished_at', 'is', null)
        .order('started_at', { ascending: false })
        .limit(350),
      supabase
        .from('meals')
        .select('*')
        .gte('eaten_at', yearAgoIso)
        .order('eaten_at', { ascending: false })
        .limit(2500),
      supabase
        .from('body_metrics')
        .select('*')
        .order('measured_at', { ascending: false })
        .limit(400),
      supabase.from('user_profile').select('*').eq('user_id', user.id).maybeSingle(),
      supabase
        .from('ai_weekly_reports')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(30),
    ]);

    if (wRes.data) setWorkouts(wRes.data as unknown as StatsWorkoutRow[]);
    if (mRes.data) setMeals(mRes.data as Meal[]);
    if (bRes.data) {
      setBodyMetrics(
        (bRes.data as Record<string, unknown>[]).map(normalizeBodyMetric),
      );
    }
    if (pRes.data) setProfile(pRes.data as UserProfile);
    if (rRes.data) setSavedReports(rRes.data as AiWeeklyReportRow[]);

    setLoading(false);
    setRefreshing(false);
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      void loadAnalyticsData();
    }, [loadAnalyticsData]),
  );

  const periodConfig = useMemo(
    () => PERIOD_OPTIONS.find((p) => p.key === period) ?? PERIOD_OPTIONS[0],
    [period],
  );
  const sinceDate = useMemo(() => getPeriodStartDate(periodConfig.days), [periodConfig.days]);

  const latestBodyWeightKg = useMemo(
    () => extractLatestBodySnapshot(bodyMetrics).weightKg,
    [bodyMetrics],
  );

  const heatmapStats = useMemo(
    () =>
      computeMuscleHeatmap({
        workouts,
        sinceTs: sinceDate.getTime(),
        periodDays: periodConfig.days,
        latestBodyWeightKg,
      }),
    [workouts, sinceDate, periodConfig.days, latestBodyWeightKg],
  );

  const trainingKpis = useMemo(
    () =>
      computeTrainingKpis({
        workouts,
        period,
        sinceDate,
        latestBodyWeightKg,
      }),
    [workouts, period, sinceDate, latestBodyWeightKg],
  );

  const performedExercises = useMemo(() => listPerformedExercises(workouts), [workouts]);

  const activeExercise = useMemo(() => {
    if (performedExercises.length === 0) return null;
    if (selectedExerciseId) {
      const found = performedExercises.find((e) => e.exercise.id === selectedExerciseId);
      if (found) return found.exercise;
    }
    return performedExercises[0].exercise;
  }, [performedExercises, selectedExerciseId]);

  const exerciseProgression = useMemo(() => {
    if (!activeExercise) return null;
    return computeExerciseProgression({
      workouts,
      exercise: activeExercise,
      sinceTs: sinceDate.getTime(),
      latestBodyWeightKg,
    });
  }, [workouts, activeExercise, sinceDate, latestBodyWeightKg]);

  const dietAnalytics = useMemo(
    () =>
      computeDietAnalytics({
        meals,
        profile,
        bodyMetrics,
        period,
        periodDays: periodConfig.days,
        sinceDate,
      }),
    [meals, profile, bodyMetrics, period, periodConfig.days, sinceDate],
  );

  return (
    <View className="flex-1 bg-bg">
      <Header
        title="Statystyki"
        subtitle="Heatmapa mięśni, progres e1RM, dieta i Trener AI"
        large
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
                void loadAnalyticsData();
              }}
            />
          }
          contentContainerStyle={{
            padding: 16,
            paddingBottom: activeWorkout ? 140 : 48,
            gap: 16,
          }}
        >
          {/* 1. Global Period Switcher */}
          <View className="flex-row rounded-2xl border border-zinc-800 bg-surface p-1">
            {PERIOD_OPTIONS.map((opt) => {
              const active = period === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  accessibilityRole="button"
                  onPress={() => {
                    hapticSelection();
                    setPeriod(opt.key);
                  }}
                  className={
                    active
                      ? 'h-11 flex-1 items-center justify-center rounded-xl bg-accent'
                      : 'h-11 flex-1 items-center justify-center rounded-xl'
                  }
                >
                  <Text
                    className={
                      active
                        ? 'text-xs font-extrabold text-black'
                        : 'text-xs font-semibold text-zinc-400'
                    }
                    numberOfLines={1}
                  >
                    {opt.key === '7d'
                      ? 'Tydzień (7d)'
                      : opt.key === '30d'
                        ? 'Miesiąc (30d)'
                        : 'Rok (365d)'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* 2. Weekly AI Coach Card */}
          <WeeklyCoachCard
            workouts={workouts}
            meals={meals}
            bodyMetrics={bodyMetrics}
            profile={profile}
            savedReports={savedReports}
            onReportsChanged={() => void loadAnalyticsData()}
          />

          {/* 3. Interactive SVG Muscle Heatmap (Front + Back) */}
          <MuscleHeatmapSvg
            statsByMuscle={heatmapStats}
            selectedMuscleId={selectedMuscleId}
            onSelectMuscle={setSelectedMuscleId}
          />

          {/* 4. Training KPIs & Volume Chart */}
          <View className="gap-3">
            <SectionTitle title={`Trening i objętość — ${periodConfig.label}`} />

            <View className="flex-row gap-2.5">
              <Card className="flex-1 gap-1 p-3.5">
                <View className="flex-row items-center gap-1.5">
                  <Dumbbell size={14} color={colors.accent} />
                  <Text className="text-xs font-medium text-zinc-400">Treningi</Text>
                </View>
                <Text className="text-2xl font-extrabold tabular-nums text-zinc-50">
                  {trainingKpis.workoutsCount}
                </Text>
              </Card>

              <Card className="flex-1 gap-1 p-3.5">
                <View className="flex-row items-center gap-1.5">
                  <TrendingUp size={14} color={colors.accent} />
                  <Text className="text-xs font-medium text-zinc-400">Tonaż (kg)</Text>
                </View>
                <Text className="text-2xl font-extrabold tabular-nums text-zinc-50">
                  {trainingKpis.tonnageKg >= 10000
                    ? `${formatNumber(trainingKpis.tonnageKg / 1000, 1)} t`
                    : `${formatNumber(trainingKpis.tonnageKg, 0)} kg`}
                </Text>
              </Card>
            </View>

            <View className="flex-row gap-2.5">
              <Card className="flex-1 gap-1 p-3.5">
                <View className="flex-row items-center gap-1.5">
                  <Flame size={14} color={colors.accent} />
                  <Text className="text-xs font-medium text-zinc-400">Serie robocze</Text>
                </View>
                <Text className="text-2xl font-extrabold tabular-nums text-zinc-50">
                  {trainingKpis.workingSetsCount}
                </Text>
              </Card>

              <Card className="flex-1 gap-1 p-3.5">
                <View className="flex-row items-center gap-1.5">
                  <Clock size={14} color={colors.accent} />
                  <Text className="text-xs font-medium text-zinc-400">Śr. czas sesji</Text>
                </View>
                <Text className="text-2xl font-extrabold tabular-nums text-zinc-50">
                  {trainingKpis.avgDurationMin > 0 ? `${trainingKpis.avgDurationMin} min` : '–'}
                </Text>
              </Card>
            </View>

            <Card className="gap-2.5">
              <Text className="text-sm font-bold text-zinc-100">
                Rozkład serii roboczych w czasie
              </Text>
              <BarSeriesChart
                bars={trainingKpis.volumeBars}
                emptyText="Brak zakończonych serii roboczych w wybranym okresie."
              />
            </Card>
          </View>

          {/* 5. Specific Exercise Strength Progression (e1RM / Plates) */}
          <Card className="gap-3.5">
            <View className="flex-row items-center justify-between">
              <Text className="text-base font-extrabold text-zinc-50">Progresja siły</Text>
              {exerciseProgression?.allTimePrValue != null ? (
                <View className="flex-row items-center gap-1 rounded-lg bg-accent/15 px-2.5 py-1">
                  <Award size={13} color={colors.accent} />
                  <Text className="text-xs font-extrabold text-accent">
                    All-Time PR: {formatNumber(exerciseProgression.allTimePrValue, 1)}{' '}
                    {exerciseProgression.unitLabel}
                  </Text>
                </View>
              ) : null}
            </View>

            {performedExercises.length === 0 || !activeExercise || !exerciseProgression ? (
              <EmptyState
                icon={Dumbbell}
                title="Brak historii ćwiczeń"
                description="Zakończ pierwszy trening z zaliczonymi seriami, aby śledzić wykres e1RM (Epley) oraz progres sztabek."
              />
            ) : (
              <>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    hapticSelection();
                    setExercisePickerOpen(true);
                  }}
                  className="flex-row items-center justify-between rounded-2xl border border-zinc-800 bg-zinc-950 px-4 py-3"
                >
                  <View className="flex-1 pr-2">
                    <Text className="text-sm font-bold text-zinc-100" numberOfLines={1}>
                      {activeExercise.name}
                    </Text>
                    <Text className="text-xs text-zinc-500">
                      {exerciseProgression.metricTitle}
                      {exerciseProgression.allTimePrDetail
                        ? ` · Najlepsza seria: ${exerciseProgression.allTimePrDetail}`
                        : ''}
                    </Text>
                  </View>
                  <View className="flex-row items-center gap-1.5">
                    <Badge
                      label={unitShort(activeExercise.load_unit)}
                      tone={activeExercise.load_unit === 'plates' ? 'warning' : 'accent'}
                    />
                    <ChevronDown size={18} color={colors.textMuted} />
                  </View>
                </Pressable>

                <ExerciseProgressChart
                  points={exerciseProgression.points}
                  unitLabel={exerciseProgression.unitLabel}
                />
              </>
            )}
          </Card>

          {/* 6. Diet Analytics & Weight Correlation */}
          <View className="gap-3">
            <SectionTitle title={`Dieta i korelacja z wagą — ${periodConfig.label}`} />

            <Card className="gap-3.5">
              <View className="flex-row gap-2.5">
                <View className="flex-1 rounded-2xl bg-zinc-950 p-3">
                  <View className="flex-row items-center gap-1.5">
                    <Utensils size={13} color={colors.accent} />
                    <Text className="text-[11px] font-semibold text-zinc-400">Śr. kcal / dzień</Text>
                  </View>
                  <Text className="mt-1 text-xl font-extrabold tabular-nums text-zinc-50">
                    {dietAnalytics.avgDailyKcal > 0
                      ? `${dietAnalytics.avgDailyKcal}`
                      : '–'}
                  </Text>
                  <Text className="text-[11px] text-zinc-500">
                    Cel: {dietAnalytics.targets.kcal} kcal
                  </Text>
                </View>

                <View className="flex-1 rounded-2xl bg-zinc-950 p-3">
                  <Text className="text-[11px] font-semibold text-zinc-400">Śr. białko</Text>
                  <Text className="mt-1 text-xl font-extrabold tabular-nums text-accent">
                    {dietAnalytics.avgDailyProtein > 0
                      ? `${dietAnalytics.avgDailyProtein} g`
                      : '–'}
                  </Text>
                  <Text className="text-[11px] text-zinc-500">
                    Cel: {dietAnalytics.targets.protein} g
                  </Text>
                </View>

                <View className="flex-1 rounded-2xl bg-zinc-950 p-3">
                  <Text className="text-[11px] font-semibold text-zinc-400">Dni z wpisem</Text>
                  <Text className="mt-1 text-xl font-extrabold tabular-nums text-zinc-50">
                    {dietAnalytics.loggedDaysPct}%
                  </Text>
                  <Text className="text-[11px] text-zinc-500">
                    {dietAnalytics.loggedDaysCount} / {periodConfig.days} dni
                  </Text>
                </View>
              </View>

              <BarSeriesChart
                bars={dietAnalytics.calorieBars}
                targetValue={dietAnalytics.targets.kcal}
                targetLabel={`Cel ${dietAnalytics.targets.kcal} kcal`}
                emptyText="Brak zalogowanych posiłków w wybranym okresie."
              />

              {/* Weight correlation strip */}
              <View className="flex-row items-center justify-between rounded-2xl border border-zinc-800 bg-zinc-950 px-3.5 py-3">
                <View className="flex-1 flex-row items-center gap-2.5 pr-2">
                  <Scale size={17} color={colors.accent} />
                  <View className="flex-1">
                    <Text className="text-xs font-bold text-zinc-200">
                      Zmiana 7-dniowej średniej wagi w tym okresie
                    </Text>
                    <Text className="text-[11px] text-zinc-500">
                      Zestawienie spożytych kalorii z realnym trendem masy ciała
                    </Text>
                  </View>
                </View>
                <Text className="text-sm font-extrabold tabular-nums text-accent">
                  {dietAnalytics.weightDeltaKg != null
                    ? `${dietAnalytics.weightDeltaKg > 0 ? '+' : ''}${formatNumber(
                        dietAnalytics.weightDeltaKg,
                        2,
                      )} kg`
                    : 'min. 2 pomiary'}
                </Text>
              </View>
            </Card>
          </View>
        </ScrollView>
      )}

      {/* Performed Exercise Selector Modal */}
      <Modal
        visible={exercisePickerOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setExercisePickerOpen(false)}
      >
        <View
          style={{
            paddingTop: Math.max(insets.top, 16),
            paddingBottom: Math.max(insets.bottom, 16),
          }}
          className="flex-1 bg-bg"
        >
          <View className="flex-row items-center justify-between border-b border-zinc-900 px-4 pb-3">
            <View>
              <Text className="text-xl font-bold text-zinc-50">Wybierz ćwiczenie</Text>
              <Text className="text-xs text-zinc-500">
                Lista ćwiczeń z Twojej historii treningowej ({performedExercises.length})
              </Text>
            </View>
            <Pressable
              onPress={() => {
                hapticSelection();
                setExercisePickerOpen(false);
              }}
              className="h-10 w-10 items-center justify-center rounded-full bg-surface-2"
            >
              <X size={20} color={colors.text} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 10 }}>
            {performedExercises.map((opt) => {
              const isSelected = activeExercise?.id === opt.exercise.id;
              return (
                <Pressable
                  key={opt.exercise.id}
                  onPress={() => {
                    hapticSelection();
                    setSelectedExerciseId(opt.exercise.id);
                    setExercisePickerOpen(false);
                  }}
                  className={
                    isSelected
                      ? 'flex-row items-center justify-between rounded-2xl border border-accent bg-accent/10 p-4'
                      : 'flex-row items-center justify-between rounded-2xl border border-zinc-800 bg-surface p-4'
                  }
                >
                  <View className="flex-1 pr-3">
                    <Text className="text-base font-bold text-zinc-50">{opt.exercise.name}</Text>
                    <Text className="mt-0.5 text-xs text-zinc-400">
                      Łącznie: {pluralizeSets(opt.totalWorkingSets)} roboczych
                      {opt.exercise.equipment_note ? ` · ${opt.exercise.equipment_note}` : ''}
                    </Text>
                  </View>
                  <Badge
                    label={unitShort(opt.exercise.load_unit)}
                    tone={opt.exercise.load_unit === 'plates' ? 'warning' : 'accent'}
                  />
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

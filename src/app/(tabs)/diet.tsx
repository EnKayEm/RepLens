import { useFocusEffect } from 'expo-router';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Heart,
  Pencil,
  PenLine,
  ScanBarcode,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Utensils,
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
import { AiMealAdvisorModal } from '@/components/diet/AiMealAdvisorModal';
import { AiMealAnalyzerModal } from '@/components/diet/AiMealAnalyzerModal';
import { BarcodeScannerModal } from '@/components/diet/BarcodeScannerModal';
import { DietGoalsModal } from '@/components/diet/DietGoalsModal';
import { FavoritesYesterdayModal } from '@/components/diet/FavoritesYesterdayModal';
import { ManualMealModal, type ManualMealInitial } from '@/components/diet/ManualMealModal';
import { Badge, Button, Card, EmptyState, SectionTitle } from '@/components/ui';
import {
  dayKey,
  formatDayHeading,
  formatNumber,
  formatTime,
} from '@/lib/format';
import { hapticSelection, hapticSuccess, hapticWarning } from '@/lib/haptics';
import {
  addDays,
  getLocalDayBounds,
  MEAL_SOURCE_META,
  normalizeDietaryPreferences,
  resolveMacroTargets,
  roundMacro,
} from '@/lib/nutrition';
import { describeError, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { MacroTotals, Meal, UserProfile } from '@/lib/types';
import { useActiveWorkout } from '@/providers/ActiveWorkoutProvider';
import { useAuth } from '@/providers/AuthProvider';

export default function DietDashboardScreen() {
  const { user } = useAuth();
  const { workout: activeWorkout } = useActiveWorkout();

  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [meals, setMeals] = useState<Meal[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savedFavMealIds, setSavedFavMealIds] = useState<string[]>([]);

  // Modals
  const [goalsOpen, setGoalsOpen] = useState(false);
  const [aiAnalyzerOpen, setAiAnalyzerOpen] = useState(false);
  const [aiAdvisorOpen, setAiAdvisorOpen] = useState(false);
  const [barcodeOpen, setBarcodeOpen] = useState(false);
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const [manualModalState, setManualModalState] = useState<{
    open: boolean;
    initial: ManualMealInitial | null;
  }>({ open: false, initial: null });

  const isToday = dayKey(selectedDate) === dayKey(new Date());

  const loadDayData = useCallback(async () => {
    if (!user) return;
    const { startIso, endIso } = getLocalDayBounds(selectedDate);

    const [profileRes, mealsRes] = await Promise.all([
      supabase.from('user_profile').select('*').eq('user_id', user.id).maybeSingle(),
      supabase
        .from('meals')
        .select('*')
        .gte('eaten_at', startIso)
        .lte('eaten_at', endIso)
        .order('eaten_at', { ascending: true }),
    ]);

    if (profileRes.data) setProfile(profileRes.data as UserProfile);
    if (mealsRes.data) setMeals(mealsRes.data as Meal[]);
    setLoading(false);
    setRefreshing(false);
  }, [user, selectedDate]);

  useFocusEffect(
    useCallback(() => {
      void loadDayData();
    }, [loadDayData]),
  );

  const targets = useMemo(() => resolveMacroTargets(profile), [profile]);
  const dietaryPreferences = useMemo(
    () => normalizeDietaryPreferences(profile?.dietary_preferences),
    [profile],
  );

  const eaten = useMemo<MacroTotals>(() => {
    let kcal = 0;
    let protein = 0;
    let carbs = 0;
    let fat = 0;
    for (const meal of meals) {
      kcal += Number(meal.kcal) || 0;
      protein += Number(meal.protein) || 0;
      carbs += Number(meal.carbs) || 0;
      fat += Number(meal.fat) || 0;
    }
    return {
      kcal: roundMacro(kcal),
      protein: roundMacro(protein),
      carbs: roundMacro(carbs),
      fat: roundMacro(fat),
    };
  }, [meals]);

  const remaining = useMemo<MacroTotals>(
    () => ({
      kcal: Math.max(0, Math.round(targets.kcal - eaten.kcal)),
      protein: Math.max(0, Math.round(targets.protein - eaten.protein)),
      carbs: Math.max(0, Math.round(targets.carbs - eaten.carbs)),
      fat: Math.max(0, Math.round(targets.fat - eaten.fat)),
    }),
    [targets, eaten],
  );

  const kcalOver = eaten.kcal > targets.kcal ? Math.round(eaten.kcal - targets.kcal) : 0;
  const kcalRatio = targets.kcal > 0 ? Math.min(1, eaten.kcal / targets.kcal) : 0;

  const shiftDay = (delta: number) => {
    hapticSelection();
    setLoading(true);
    setSelectedDate((prev) => addDays(prev, delta));
  };

  const jumpToToday = () => {
    hapticSelection();
    setLoading(true);
    setSelectedDate(new Date());
  };

  const handleSaveMealToFavorites = async (meal: Meal) => {
    if (!user || savedFavMealIds.includes(meal.id)) return;
    const { error } = await supabase.from('favorite_meals').insert({
      user_id: user.id,
      name: meal.name,
      source: 'favorite',
      kcal: Number(meal.kcal),
      protein: Number(meal.protein),
      carbs: Number(meal.carbs),
      fat: Number(meal.fat),
      items: meal.items,
      raw_input: meal.raw_input,
      ai_notes: meal.ai_notes,
    });

    if (error) {
      hapticWarning();
      Alert.alert('Błąd', describeError(error));
      return;
    }

    hapticSuccess();
    setSavedFavMealIds((prev) => [...prev, meal.id]);
  };

  const handleDeleteMeal = (meal: Meal) => {
    Alert.alert('Usunąć posiłek?', meal.name, [
      { text: 'Anuluj', style: 'cancel' },
      {
        text: 'Usuń',
        style: 'destructive',
        onPress: () => {
          supabase
            .from('meals')
            .delete()
            .eq('id', meal.id)
            .then(({ error }) => {
              if (error) {
                hapticWarning();
                Alert.alert('Błąd', describeError(error));
                return;
              }
              hapticSuccess();
              setMeals((prev) => prev.filter((m) => m.id !== meal.id));
            });
        },
      },
    ]);
  };

  const macroBars: {
    label: string;
    eatenVal: number;
    targetVal: number;
    barClass: string;
    textClass: string;
  }[] = [
    {
      label: 'Białko',
      eatenVal: eaten.protein,
      targetVal: targets.protein,
      barClass: 'bg-accent',
      textClass: 'text-accent',
    },
    {
      label: 'Węgle',
      eatenVal: eaten.carbs,
      targetVal: targets.carbs,
      barClass: 'bg-sky-400',
      textClass: 'text-sky-300',
    },
    {
      label: 'Tłuszcze',
      eatenVal: eaten.fat,
      targetVal: targets.fat,
      barClass: 'bg-amber-400',
      textClass: 'text-amber-300',
    },
  ];

  return (
    <View className="flex-1 bg-bg">
      <Header
        title="Dieta"
        subtitle="Bilans kalorii, skaner EAN i asystent Gemini AI"
        large
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cele i preferencje żywieniowe"
            onPress={() => {
              hapticSelection();
              setGoalsOpen(true);
            }}
            className="h-10 flex-row items-center gap-1.5 rounded-full border border-zinc-800 bg-surface px-3.5 active:opacity-75"
          >
            <SlidersHorizontal size={15} color={colors.accent} />
            <Text className="text-xs font-bold text-zinc-100">Cele i AI</Text>
          </Pressable>
        }
      />

      <ScrollView
        refreshControl={
          <RefreshControl
            tintColor={colors.accent}
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadDayData();
            }}
          />
        }
        contentContainerStyle={{
          padding: 16,
          paddingBottom: activeWorkout ? 140 : 48,
          gap: 16,
        }}
      >
        {/* Date navigator */}
        <View className="flex-row items-center justify-between rounded-2xl border border-zinc-800 bg-surface p-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Poprzedni dzień"
            onPress={() => shiftDay(-1)}
            hitSlop={8}
            className="h-11 w-11 items-center justify-center rounded-xl bg-surface-2 active:opacity-70"
          >
            <ChevronLeft size={20} color={colors.text} />
          </Pressable>

          <View className="flex-1 items-center px-2">
            <View className="flex-row items-center gap-2">
              <Text className="text-sm font-extrabold capitalize text-zinc-50">
                {isToday ? 'Dzisiaj' : formatDayHeading(selectedDate)}
              </Text>
              {!isToday ? (
                <Pressable
                  onPress={jumpToToday}
                  className="rounded-full bg-accent px-2.5 py-0.5"
                >
                  <Text className="text-[11px] font-extrabold text-black">Dzisiaj</Text>
                </Pressable>
              ) : null}
            </View>
            {isToday ? (
              <Text className="text-xs capitalize text-zinc-500">
                {formatDayHeading(selectedDate)}
              </Text>
            ) : null}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Następny dzień"
            onPress={() => shiftDay(1)}
            hitSlop={8}
            className="h-11 w-11 items-center justify-center rounded-xl bg-surface-2 active:opacity-70"
          >
            <ChevronRight size={20} color={colors.text} />
          </Pressable>
        </View>

        {/* Daily Calories & Macros Summary Card */}
        <Card className="gap-4 p-5">
          <View className="flex-row items-end justify-between">
            <View>
              <Text className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                Zjedzone / Cel
              </Text>
              <View className="mt-0.5 flex-row items-baseline gap-1.5">
                <Text className="text-4xl font-extrabold tabular-nums text-zinc-50">
                  {formatNumber(Math.round(eaten.kcal), 0)}
                </Text>
                <Text className="text-base font-bold text-zinc-500">
                  / {targets.kcal} kcal
                </Text>
              </View>
            </View>

            <View className="items-end">
              <Text className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                {kcalOver > 0 ? 'Przekroczono' : 'Pozostało'}
              </Text>
              <Text
                className={
                  kcalOver > 0
                    ? 'mt-0.5 text-2xl font-extrabold tabular-nums text-amber-300'
                    : 'mt-0.5 text-2xl font-extrabold tabular-nums text-accent'
                }
              >
                {kcalOver > 0 ? `+${kcalOver}` : remaining.kcal} kcal
              </Text>
            </View>
          </View>

          {/* Main kcal progress bar */}
          <View className="h-3 w-full overflow-hidden rounded-full bg-zinc-900">
            <View
              style={{ width: `${Math.round(kcalRatio * 100)}%` }}
              className={
                kcalOver > 0 ? 'h-full rounded-full bg-amber-400' : 'h-full rounded-full bg-accent'
              }
            />
          </View>

          {/* 3 Macro progress bars */}
          <View className="flex-row gap-3 pt-1">
            {macroBars.map((m) => {
              const ratio = m.targetVal > 0 ? Math.min(1, m.eatenVal / m.targetVal) : 0;
              return (
                <View key={m.label} className="flex-1 gap-1.5">
                  <View className="flex-row items-center justify-between">
                    <Text className="text-xs font-bold text-zinc-300">{m.label}</Text>
                    <Text className={`text-xs font-extrabold ${m.textClass}`}>
                      {Math.round(m.eatenVal)}/{m.targetVal}g
                    </Text>
                  </View>
                  <View className="h-2 w-full overflow-hidden rounded-full bg-zinc-900">
                    <View
                      style={{ width: `${Math.round(ratio * 100)}%` }}
                      className={`h-full rounded-full ${m.barClass}`}
                    />
                  </View>
                </View>
              );
            })}
          </View>

          {!profile?.kcal_target ? (
            <Pressable
              onPress={() => {
                hapticSelection();
                setGoalsOpen(true);
              }}
              className="flex-row items-center justify-between rounded-xl bg-zinc-950 px-3 py-2"
            >
              <Text className="text-xs text-zinc-400">
                Używasz domyślnych celów ({targets.kcal} kcal). Dopasuj je do siebie!
              </Text>
              <Text className="text-xs font-bold text-accent">Ustaw →</Text>
            </Pressable>
          ) : null}
        </Card>

        {/* Quick Action Tiles (thumb-friendly) */}
        <View className="gap-2.5">
          {/* Primary AI actions */}
          <View className="flex-row gap-2.5">
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                hapticSelection();
                setAiAnalyzerOpen(true);
              }}
              className="min-h-[84px] flex-1 justify-between rounded-3xl border border-accent/40 bg-accent/15 p-4 active:opacity-80"
            >
              <View className="h-9 w-9 items-center justify-center rounded-xl bg-accent">
                <Camera size={19} color="#000000" strokeWidth={2.5} />
              </View>
              <View className="mt-2">
                <Text className="text-sm font-extrabold text-zinc-50">Analiza AI</Text>
                <Text className="text-[11px] font-medium text-lime-200/80">
                  Zdjęcie + opis tekstowy
                </Text>
              </View>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                hapticSelection();
                setAiAdvisorOpen(true);
              }}
              className="min-h-[84px] flex-1 justify-between rounded-3xl border border-zinc-800 bg-surface p-4 active:opacity-80"
            >
              <View className="h-9 w-9 items-center justify-center rounded-xl bg-accent/15">
                <Sparkles size={19} color={colors.accent} />
              </View>
              <View className="mt-2">
                <Text className="text-sm font-extrabold text-zinc-50">Na co masz ochotę?</Text>
                <Text className="text-[11px] font-medium text-zinc-400">
                  3 przepisy pod Twoje makro
                </Text>
              </View>
            </Pressable>
          </View>

          {/* Secondary fast actions */}
          <View className="flex-row gap-2.5">
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                hapticSelection();
                setBarcodeOpen(true);
              }}
              className="min-h-[76px] flex-1 items-center justify-center gap-1.5 rounded-2xl border border-zinc-800 bg-surface p-3 active:opacity-80"
            >
              <ScanBarcode size={20} color={colors.accent} />
              <Text className="text-xs font-extrabold text-zinc-100">Skanuj kod</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                hapticSelection();
                setFavoritesOpen(true);
              }}
              className="min-h-[76px] flex-1 items-center justify-center gap-1.5 rounded-2xl border border-zinc-800 bg-surface p-3 active:opacity-80"
            >
              <Heart size={20} color={colors.accent} />
              <Text className="text-center text-xs font-extrabold text-zinc-100">
                Ulubione / Wczoraj
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                hapticSelection();
                setManualModalState({ open: true, initial: null });
              }}
              className="min-h-[76px] flex-1 items-center justify-center gap-1.5 rounded-2xl border border-zinc-800 bg-surface p-3 active:opacity-80"
            >
              <PenLine size={20} color={colors.accent} />
              <Text className="text-xs font-extrabold text-zinc-100">Ręcznie</Text>
            </Pressable>
          </View>
        </View>

        {/* Chronological Meals Timeline */}
        <View>
          <SectionTitle
            title={`Posiłki dnia (${meals.length})`}
            action={
              meals.length > 0 ? (
                <Text className="text-xs font-bold text-zinc-500">
                  {Math.round(eaten.protein)}g B · {Math.round(eaten.carbs)}g W ·{' '}
                  {Math.round(eaten.fat)}g T
                </Text>
              ) : null
            }
          />

          {loading ? (
            <View className="items-center py-10">
              <ActivityIndicator color={colors.accent} size="large" />
            </View>
          ) : meals.length === 0 ? (
            <Card>
              <EmptyState
                icon={Utensils}
                title="Brak zapisanych posiłków"
                description="Zrób zdjęcie talerza, zeskanuj kod EAN albo zapytaj doradcę AI, co zjeść w ramach dzisiejszego budżetu."
                action={
                  <View className="flex-row gap-2.5">
                    <Button
                      title="Analiza AI"
                      icon={Camera}
                      onPress={() => setAiAnalyzerOpen(true)}
                      className="flex-1"
                    />
                    <Button
                      title="Skanuj EAN"
                      variant="secondary"
                      icon={ScanBarcode}
                      onPress={() => setBarcodeOpen(true)}
                      className="flex-1"
                    />
                  </View>
                }
              />
            </Card>
          ) : (
            <View className="gap-3">
              {meals.map((meal) => {
                const sourceMeta = MEAL_SOURCE_META[meal.source] ?? MEAL_SOURCE_META.manual;
                const isFavSaved = savedFavMealIds.includes(meal.id);

                return (
                  <Card key={meal.id} className="gap-2.5 p-4">
                    <View className="flex-row items-start justify-between gap-2">
                      <View className="flex-1 gap-1">
                        <View className="flex-row flex-wrap items-center gap-2">
                          <Text className="text-xs font-bold tabular-nums text-zinc-400">
                            {formatTime(meal.eaten_at)}
                          </Text>
                          <Badge label={sourceMeta.label} tone={sourceMeta.tone} />
                        </View>
                        <Text className="text-base font-extrabold text-zinc-50">{meal.name}</Text>
                      </View>

                      <Text className="text-lg font-extrabold tabular-nums text-accent">
                        {formatNumber(Number(meal.kcal), 0)} kcal
                      </Text>
                    </View>

                    <View className="flex-row items-center justify-between rounded-xl bg-zinc-950 px-3 py-2">
                      <View className="flex-row items-center gap-3">
                        <Text className="text-xs font-bold text-zinc-200">
                          B: {formatNumber(Number(meal.protein), 1)}g
                        </Text>
                        <Text className="text-xs font-bold text-zinc-300">
                          W: {formatNumber(Number(meal.carbs), 1)}g
                        </Text>
                        <Text className="text-xs font-bold text-zinc-400">
                          T: {formatNumber(Number(meal.fat), 1)}g
                        </Text>
                      </View>

                      <View className="flex-row items-center gap-1.5">
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Zapisz w ulubionych"
                          hitSlop={6}
                          onPress={() => void handleSaveMealToFavorites(meal)}
                          className="h-9 w-9 items-center justify-center rounded-lg bg-surface-2"
                        >
                          <Heart
                            size={15}
                            color={isFavSaved ? colors.accent : colors.textMuted}
                            fill={isFavSaved ? colors.accent : 'transparent'}
                          />
                        </Pressable>

                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Edytuj posiłek"
                          hitSlop={6}
                          onPress={() => {
                            hapticSelection();
                            setManualModalState({ open: true, initial: { meal } });
                          }}
                          className="h-9 w-9 items-center justify-center rounded-lg bg-surface-2"
                        >
                          <Pencil size={15} color={colors.textMuted} />
                        </Pressable>

                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Usuń posiłek"
                          hitSlop={6}
                          onPress={() => handleDeleteMeal(meal)}
                          className="h-9 w-9 items-center justify-center rounded-lg bg-red-500/10"
                        >
                          <Trash2 size={15} color={colors.danger} />
                        </Pressable>
                      </View>
                    </View>

                    {meal.ai_notes ? (
                      <Text className="text-xs leading-4 text-zinc-500" numberOfLines={2}>
                        {meal.ai_notes}
                      </Text>
                    ) : null}
                  </Card>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Stage 2 Modals */}
      <DietGoalsModal
        visible={goalsOpen}
        profile={profile}
        onClose={() => setGoalsOpen(false)}
        onSaved={() => void loadDayData()}
      />

      <AiMealAnalyzerModal
        visible={aiAnalyzerOpen}
        targetDate={selectedDate}
        onClose={() => setAiAnalyzerOpen(false)}
        onSaved={() => void loadDayData()}
      />

      <AiMealAdvisorModal
        visible={aiAdvisorOpen}
        targetDate={selectedDate}
        remaining={remaining}
        dietaryPreferences={dietaryPreferences}
        onClose={() => setAiAdvisorOpen(false)}
        onMealLogged={() => void loadDayData()}
      />

      <BarcodeScannerModal
        visible={barcodeOpen}
        targetDate={selectedDate}
        onClose={() => setBarcodeOpen(false)}
        onSaved={() => void loadDayData()}
        onFallbackToManual={(barcode) => {
          setManualModalState({
            open: true,
            initial: {
              prefillBarcode: barcode,
              prefillSource: 'barcode',
            },
          });
        }}
      />

      <FavoritesYesterdayModal
        visible={favoritesOpen}
        targetDate={selectedDate}
        onClose={() => setFavoritesOpen(false)}
        onChanged={() => void loadDayData()}
      />

      <ManualMealModal
        visible={manualModalState.open}
        targetDate={selectedDate}
        initial={manualModalState.initial}
        onClose={() => setManualModalState({ open: false, initial: null })}
        onSaved={() => void loadDayData()}
      />
    </View>
  );
}

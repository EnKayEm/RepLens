import { useFocusEffect } from 'expo-router';
import {
  Activity,
  Check,
  Pencil,
  Percent,
  Plus,
  Ruler,
  Scale,
  Share2,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  Text,
  View,
} from 'react-native';

import { Header } from '@/components/Header';
import { BodyMeasurementsModal } from '@/components/body/BodyMeasurementsModal';
import { BodyProfileModal } from '@/components/body/BodyProfileModal';
import { WeightTrendChart } from '@/components/charts/SvgCharts';
import {
  Badge,
  BareInput,
  Button,
  Card,
  EmptyState,
  IconButton,
  SectionTitle,
} from '@/components/ui';
import { getPeriodStartDate } from '@/lib/analytics';
import {
  calculateLbmAndFfmi,
  calculateUsNavyBodyFat,
  calculateWhtr,
  computeWeightTrend,
  extractLatestBodySnapshot,
  normalizeBodyMetric,
  resolveProfileHeightCm,
  resolveProfileSex,
} from '@/lib/bodyMetrics';
import {
  dayKey,
  formatDateLong,
  formatNumber,
  parseDecimal,
  sanitizeDecimalInput,
} from '@/lib/format';
import { hapticSelection, hapticSuccess, hapticWarning } from '@/lib/haptics';
import { describeError, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { BodyMetric, UserProfile } from '@/lib/types';
import { useActiveWorkout } from '@/providers/ActiveWorkoutProvider';
import { useAuth } from '@/providers/AuthProvider';

type RangeKey = '30d' | '90d' | 'all';

function parseDateSafe(yyyyMmDd: string): Date {
  const [y, m, d] = yyyyMmDd.split('-').map((n) => Number.parseInt(n, 10));
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d);
}

export default function BodyMetricsScreen() {
  const { user } = useAuth();
  const { workout: activeWorkout } = useActiveWorkout();

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [entries, setEntries] = useState<BodyMetric[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Quick today's weight state
  const [quickWeight, setQuickWeight] = useState('');
  const [savingQuick, setSavingQuick] = useState(false);
  const [quickSavedFlash, setQuickSavedFlash] = useState(false);

  // Chart range
  const [range, setRange] = useState<RangeKey>('30d');

  // Modals & export
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [measureModalState, setMeasureModalState] = useState<{
    open: boolean;
    editing: BodyMetric | null;
  }>({ open: false, editing: null });
  const [exporting, setExporting] = useState(false);

  const loadBodyData = useCallback(async () => {
    if (!user) return;
    const [profileRes, metricsRes] = await Promise.all([
      supabase.from('user_profile').select('*').eq('user_id', user.id).maybeSingle(),
      supabase
        .from('body_metrics')
        .select('*')
        .order('measured_at', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(400),
    ]);

    if (profileRes.data) setProfile(profileRes.data as UserProfile);
    if (metricsRes.data) {
      const normalized = (metricsRes.data as Record<string, unknown>[])
        .map(normalizeBodyMetric)
        .sort((a, b) => {
          if (a.measured_date !== b.measured_date) {
            return b.measured_date.localeCompare(a.measured_date);
          }
          return b.created_at.localeCompare(a.created_at);
        });
      setEntries(normalized);
    }
    setLoading(false);
    setRefreshing(false);
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      void loadBodyData();
    }, [loadBodyData]),
  );

  const sex = useMemo(() => resolveProfileSex(profile), [profile]);
  const heightCm = useMemo(() => resolveProfileHeightCm(profile), [profile]);
  const snapshot = useMemo(() => extractLatestBodySnapshot(entries), [entries]);
  const weightTrend = useMemo(() => computeWeightTrend(entries), [entries]);

  const filteredSeries = useMemo(() => {
    if (range === 'all') return weightTrend.series;
    const days = range === '30d' ? 30 : 90;
    const cutoff = getPeriodStartDate(days).getTime();
    return weightTrend.series.filter((pt) => pt.timestamp >= cutoff);
  }, [weightTrend.series, range]);

  const whtr = useMemo(
    () => calculateWhtr(snapshot.waistCm, heightCm),
    [snapshot.waistCm, heightCm],
  );

  const navyBf = useMemo(
    () =>
      calculateUsNavyBodyFat({
        sex,
        heightCm,
        waistCm: snapshot.waistCm,
        neckCm: snapshot.neckCm,
        hipsCm: snapshot.hipsCm,
      }),
    [sex, heightCm, snapshot.waistCm, snapshot.neckCm, snapshot.hipsCm],
  );

  const ffmi = useMemo(
    () =>
      calculateLbmAndFfmi({
        weightKg: snapshot.weightKg,
        heightCm,
        bodyFatPct: navyBf.ok ? navyBf.bodyFatPct : null,
        sex,
      }),
    [snapshot.weightKg, heightCm, navyBf, sex],
  );

  const handleQuickWeightSave = async () => {
    if (!user) return;
    const parsed = parseDecimal(quickWeight);
    if (!parsed || parsed < 20 || parsed > 400) {
      hapticWarning();
      Alert.alert('Nieprawidłowa waga', 'Podaj masę ciała w kilogramach (20–400 kg).');
      return;
    }

    const rounded = Math.round(parsed * 100) / 100;
    const today = dayKey(new Date());
    const existingToday = entries.find((e) => e.measured_date === today);

    setSavingQuick(true);
    try {
      const { error } = existingToday
        ? await supabase
            .from('body_metrics')
            .update({ weight_kg: rounded })
            .eq('id', existingToday.id)
        : await supabase.from('body_metrics').insert({
            user_id: user.id,
            measured_date: today,
            measured_at: today,
            weight_kg: rounded,
          });

      if (error) {
        hapticWarning();
        Alert.alert('Błąd zapisu', describeError(error));
        return;
      }

      hapticSuccess();
      setQuickWeight('');
      setQuickSavedFlash(true);
      setTimeout(() => setQuickSavedFlash(false), 2200);
      await loadBodyData();
    } finally {
      setSavingQuick(false);
    }
  };

  const handleDeleteEntry = (entry: BodyMetric) => {
    Alert.alert(
      'Usunąć pomiar?',
      `Wpis z dnia ${formatDateLong(parseDateSafe(entry.measured_date))} zostanie usunięty.`,
      [
        { text: 'Anuluj', style: 'cancel' },
        {
          text: 'Usuń',
          style: 'destructive',
          onPress: () => {
            supabase
              .from('body_metrics')
              .delete()
              .eq('id', entry.id)
              .then(({ error }) => {
                if (error) {
                  hapticWarning();
                  Alert.alert('Błąd', describeError(error));
                  return;
                }
                hapticSuccess();
                setEntries((prev) => prev.filter((e) => e.id !== entry.id));
              });
          },
        },
      ],
    );
  };

  const handleExportJson = async () => {
    if (!user || exporting) return;
    setExporting(true);
    hapticSelection();
    try {
      const [workoutsRes, mealsRes, reportsRes] = await Promise.all([
        supabase
          .from('workouts')
          .select('*, workout_sets (*)')
          .order('started_at', { ascending: false }),
        supabase.from('meals').select('*').order('eaten_at', { ascending: false }),
        supabase
          .from('ai_weekly_reports')
          .select('*')
          .order('created_at', { ascending: false }),
      ]);

      const exportPayload = {
        app: 'RepLens',
        exported_at: new Date().toISOString(),
        user_email: user.email,
        user_profile: profile,
        body_metrics: entries,
        workouts: workoutsRes.data ?? [],
        meals: mealsRes.data ?? [],
        ai_weekly_reports: reportsRes.data ?? [],
      };

      await Share.share({
        title: `RepLens-eksport-${dayKey(new Date())}.json`,
        message: JSON.stringify(exportPayload, null, 2),
      });
    } catch (err) {
      hapticWarning();
      Alert.alert('Nie udało się wyeksportować danych', describeError(err));
    } finally {
      setExporting(false);
    }
  };

  return (
    <View className="flex-1 bg-bg">
      <Header
        title="Ciało"
        subtitle={
          heightCm
            ? `Profil: ${formatNumber(heightCm, 0)} cm · ${sex === 'female' ? 'Kobieta' : 'Mężczyzna'}`
            : 'Waga, obwody i skład sylwetki'
        }
        large
        right={
          <View className="flex-row items-center gap-2">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Parametry profilu"
              onPress={() => {
                hapticSelection();
                setProfileModalOpen(true);
              }}
              className="h-10 flex-row items-center gap-1.5 rounded-full border border-zinc-800 bg-surface px-3.5 active:opacity-75"
            >
              <SlidersHorizontal size={14} color={colors.accent} />
              <Text className="text-xs font-bold text-zinc-100">Profil</Text>
            </Pressable>

            <IconButton
              icon={Share2}
              size={18}
              accessibilityLabel="Eksportuj dane JSON"
              onPress={() => void handleExportJson()}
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
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              tintColor={colors.accent}
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void loadBodyData();
              }}
            />
          }
          contentContainerStyle={{
            padding: 16,
            paddingBottom: activeWorkout ? 140 : 48,
            gap: 16,
          }}
        >
          {/* 1. Quick Today's Weight & Full Circumferences CTA */}
          <Card className="gap-3.5 p-4">
            <View className="flex-row items-center justify-between">
              <Text className="text-sm font-bold text-zinc-100">Szybki wpis dzisiejszej wagi</Text>
              {quickSavedFlash ? (
                <Badge label="Zapisano ✓" tone="accent" />
              ) : snapshot.weightKg ? (
                <Text className="text-xs text-zinc-500">
                  Ostatnio: {formatNumber(snapshot.weightKg, 1)} kg
                </Text>
              ) : null}
            </View>

            <View className="flex-row items-center gap-2.5">
              <View className="h-12 flex-1 flex-row items-center rounded-2xl border border-zinc-800 bg-zinc-950 px-4">
                <BareInput
                  value={quickWeight}
                  onChangeText={(t) => setQuickWeight(sanitizeDecimalInput(t))}
                  placeholder={
                    snapshot.weightKg
                      ? `${formatNumber(snapshot.weightKg, 1)} kg`
                      : 'np. 82,4'
                  }
                  keyboardType="decimal-pad"
                  returnKeyType="done"
                  onSubmitEditing={() => void handleQuickWeightSave()}
                  fontSize={18}
                  className="flex-1 font-extrabold"
                />
                <Text className="text-xs font-bold text-zinc-500">kg</Text>
              </View>

              <Button
                title="Zapisz"
                icon={quickSavedFlash ? Check : Scale}
                loading={savingQuick}
                onPress={() => void handleQuickWeightSave()}
              />
            </View>

            <Button
              title="+ Pełne pomiary obwodów"
              variant="secondary"
              icon={Ruler}
              onPress={() => setMeasureModalState({ open: true, editing: null })}
            />
          </Card>

          {/* 2. Weight + 7-Day Moving Average SVG Chart */}
          <Card className="gap-3.5">
            <View className="flex-row items-center justify-between">
              <View>
                <Text className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                  Masa ciała i 7-dniowa średnia
                </Text>
                <View className="mt-0.5 flex-row items-baseline gap-2">
                  <Text className="text-3xl font-extrabold tabular-nums text-zinc-50">
                    {weightTrend.latestWeightKg != null
                      ? `${formatNumber(weightTrend.latestWeightKg, 1)} kg`
                      : '–'}
                  </Text>
                  {weightTrend.currentAvg7d != null ? (
                    <Text className="text-xs font-bold text-accent">
                      śr. 7d: {formatNumber(weightTrend.currentAvg7d, 2)} kg
                    </Text>
                  ) : null}
                </View>
              </View>

              {weightTrend.weeklyDeltaKg != null ? (
                <View className="items-end rounded-xl bg-zinc-950 px-3 py-1.5">
                  <Text className="text-[10px] font-semibold uppercase text-zinc-500">
                    Trend / tydz.
                  </Text>
                  <Text className="text-xs font-extrabold text-zinc-100">
                    {weightTrend.weeklyDeltaKg > 0 ? '+' : ''}
                    {formatNumber(weightTrend.weeklyDeltaKg, 2)} kg
                  </Text>
                </View>
              ) : null}
            </View>

            {/* Range filter pills */}
            <View className="flex-row rounded-xl bg-zinc-950 p-1">
              {(
                [
                  { key: '30d', label: '30 dni' },
                  { key: '90d', label: '90 dni' },
                  { key: 'all', label: 'Wszystko' },
                ] as const
              ).map((item) => {
                const selected = range === item.key;
                return (
                  <Pressable
                    key={item.key}
                    onPress={() => {
                      hapticSelection();
                      setRange(item.key);
                    }}
                    className={
                      selected
                        ? 'h-9 flex-1 items-center justify-center rounded-lg bg-accent'
                        : 'h-9 flex-1 items-center justify-center rounded-lg'
                    }
                  >
                    <Text
                      className={
                        selected
                          ? 'text-xs font-extrabold text-black'
                          : 'text-xs font-semibold text-zinc-400'
                      }
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <WeightTrendChart points={filteredSeries} />

            <View className="flex-row items-center justify-between px-1">
              <View className="flex-row items-center gap-1.5">
                <View className="h-2 w-2 rounded-full bg-zinc-500" />
                <Text className="text-[11px] text-zinc-500">Pomiar dzienny</Text>
              </View>
              <View className="flex-row items-center gap-1.5">
                <View className="h-0.5 w-4 bg-accent" />
                <Text className="text-[11px] font-semibold text-accent">
                  7-dniowa średnia krocząca
                </Text>
              </View>
            </View>
          </Card>

          {/* 3. Live Body Composition Calculators (WHtR, US Navy BF%, LBM & Normalized FFMI) */}
          <View>
            <SectionTitle title="Wskaźniki składu ciała (zamiast BMI)" />

            {!heightCm ? (
              <Card className="gap-3 border-accent/30 bg-accent/10">
                <Text className="text-sm font-bold text-zinc-50">
                  Uzupełnij wzrost, aby włączyć kalkulatory WHtR, BF% i FFMI
                </Text>
                <Text className="text-xs leading-5 text-zinc-300">
                  Wzrost podajesz tylko raz — aplikacja wyliczy na żywo proporcję talii do wzrostu,
                  % tkanki tłuszczowej US Navy oraz indeks masy beztłuszczowej FFMI.
                </Text>
                <Button
                  title="Ustaw wzrost i płeć w profilu"
                  icon={SlidersHorizontal}
                  onPress={() => setProfileModalOpen(true)}
                />
              </Card>
            ) : (
              <View className="gap-3">
                {/* WHtR Card */}
                <Card className="gap-2">
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-2">
                      <Ruler size={16} color={colors.accent} />
                      <Text className="text-sm font-bold text-zinc-100">
                        WHtR (Talia ÷ Wzrost)
                      </Text>
                    </View>
                    {whtr ? <Badge label={whtr.zoneLabel} tone={whtr.tone} /> : null}
                  </View>

                  {whtr ? (
                    <View className="flex-row items-baseline justify-between pt-1">
                      <Text className="text-3xl font-extrabold tabular-nums text-zinc-50">
                        {formatNumber(whtr.value, 2)}
                      </Text>
                      <Text className="text-xs text-zinc-500">
                        Talia {formatNumber(snapshot.waistCm, 1)} cm ÷ {formatNumber(heightCm, 0)} cm
                      </Text>
                    </View>
                  ) : (
                    <View className="flex-row items-center justify-between pt-1">
                      <Text className="flex-1 pr-2 text-xs text-zinc-400">
                        Dodaj pomiar obwodu talii, aby obliczyć wskaźnik WHtR.
                      </Text>
                      <Button
                        title="Dodaj talię"
                        size="sm"
                        variant="secondary"
                        onPress={() => setMeasureModalState({ open: true, editing: null })}
                      />
                    </View>
                  )}
                </Card>

                {/* US Navy BF% + LBM + Normalized FFMI */}
                {navyBf.ok ? (
                  <View className="flex-row gap-3">
                    <Card className="flex-1 gap-1.5">
                      <View className="flex-row items-center gap-1.5">
                        <Percent size={15} color={colors.accent} />
                        <Text className="text-xs font-bold text-zinc-300">US Navy BF%</Text>
                      </View>
                      <Text className="text-3xl font-extrabold tabular-nums text-accent">
                        {formatNumber(navyBf.bodyFatPct, 1)}%
                      </Text>
                      <Text className="text-[11px] text-zinc-500">
                        Szacowany poziom tkanki tłuszczowej
                      </Text>
                    </Card>

                    <Card className="flex-1 gap-1.5">
                      <View className="flex-row items-center gap-1.5">
                        <Activity size={15} color={colors.accent} />
                        <Text className="text-xs font-bold text-zinc-300">Znorm. FFMI</Text>
                      </View>
                      {ffmi ? (
                        <>
                          <Text className="text-3xl font-extrabold tabular-nums text-zinc-50">
                            {formatNumber(ffmi.normalizedFfmi, 1)}
                          </Text>
                          <Text className="text-[11px] text-zinc-400">
                            LBM: <Text className="font-bold text-zinc-200">{formatNumber(ffmi.lbmKg, 1)} kg</Text>
                          </Text>
                        </>
                      ) : (
                        <Text className="pt-1 text-xs text-zinc-400">
                          Dodaj aktualną wagę, aby wyliczyć LBM i FFMI.
                        </Text>
                      )}
                    </Card>
                  </View>
                ) : (
                  <Card className="gap-3 border-zinc-800">
                    <View className="flex-row items-center gap-2">
                      <Percent size={16} color={colors.accent} />
                      <Text className="text-sm font-bold text-zinc-100">
                        US Navy BF%, LBM oraz FFMI
                      </Text>
                    </View>
                    <Text className="text-xs leading-5 text-zinc-400">{navyBf.hint}</Text>
                    <Button
                      title={
                        navyBf.missing === 'profile_height'
                          ? 'Uzupełnij wzrost w profilu'
                          : 'Dodaj obwody (talia / szyja)'
                      }
                      size="sm"
                      variant="secondary"
                      onPress={() => {
                        if (navyBf.missing === 'profile_height') {
                          setProfileModalOpen(true);
                        } else {
                          setMeasureModalState({ open: true, editing: null });
                        }
                      }}
                    />
                  </Card>
                )}

                {ffmi ? (
                  <View className="rounded-2xl border border-zinc-800 bg-zinc-950 px-4 py-2.5">
                    <Text className="text-xs text-zinc-400">
                      Interpretacja FFMI:{' '}
                      <Text className="font-bold text-accent">{ffmi.categoryLabel}</Text> (surowe
                      FFMI: {formatNumber(ffmi.ffmi, 1)})
                    </Text>
                  </View>
                ) : null}
              </View>
            )}
          </View>

          {/* 4. Chronological History */}
          <View>
            <SectionTitle
              title={`Historia pomiarów (${entries.length})`}
              action={
                <Pressable
                  onPress={() => {
                    hapticSelection();
                    setMeasureModalState({ open: true, editing: null });
                  }}
                  className="flex-row items-center gap-1 rounded-full bg-accent/15 px-3 py-1"
                >
                  <Plus size={13} color={colors.accent} />
                  <Text className="text-xs font-bold text-accent">Nowy wpis</Text>
                </Pressable>
              }
            />

            {entries.length === 0 ? (
              <Card>
                <EmptyState
                  icon={Scale}
                  title="Brak zapisanych pomiarów"
                  description="Wpisz dzisiejszą wagę na górze ekranu lub dodaj pełny pomiar obwodów."
                />
              </Card>
            ) : (
              <View className="gap-2.5">
                {entries.map((entry) => {
                  const circumferences = [
                    entry.waist_cm != null ? `Talia: ${formatNumber(entry.waist_cm, 1)} cm` : null,
                    entry.neck_cm != null ? `Szyja: ${formatNumber(entry.neck_cm, 1)} cm` : null,
                    entry.hips_cm != null ? `Biodra: ${formatNumber(entry.hips_cm, 1)} cm` : null,
                    entry.chest_cm != null ? `Klatka: ${formatNumber(entry.chest_cm, 1)} cm` : null,
                    entry.bicep_cm != null ? `Biceps: ${formatNumber(entry.bicep_cm, 1)} cm` : null,
                    entry.thigh_cm != null ? `Udo: ${formatNumber(entry.thigh_cm, 1)} cm` : null,
                  ].filter((x): x is string => x !== null);

                  return (
                    <Card key={entry.id} className="gap-2 p-4">
                      <View className="flex-row items-center justify-between">
                        <View>
                          <Text className="text-xs font-semibold text-zinc-400">
                            {formatDateLong(parseDateSafe(entry.measured_date))}
                          </Text>
                          <Text className="text-lg font-extrabold text-zinc-50">
                            {entry.weight_kg != null
                              ? `${formatNumber(entry.weight_kg, 2)} kg`
                              : 'Pomiar obwodów'}
                          </Text>
                        </View>

                        <View className="flex-row items-center gap-1.5">
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Edytuj pomiar"
                            onPress={() => {
                              hapticSelection();
                              setMeasureModalState({ open: true, editing: entry });
                            }}
                            className="h-9 w-9 items-center justify-center rounded-xl bg-surface-2"
                          >
                            <Pencil size={15} color={colors.textMuted} />
                          </Pressable>

                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Usuń pomiar"
                            onPress={() => handleDeleteEntry(entry)}
                            className="h-9 w-9 items-center justify-center rounded-xl bg-red-500/10"
                          >
                            <Trash2 size={15} color={colors.danger} />
                          </Pressable>
                        </View>
                      </View>

                      {circumferences.length > 0 ? (
                        <View className="flex-row flex-wrap gap-1.5">
                          {circumferences.map((chip) => (
                            <View
                              key={chip}
                              className="rounded-lg bg-zinc-950 px-2.5 py-1"
                            >
                              <Text className="text-xs font-semibold text-zinc-300">{chip}</Text>
                            </View>
                          ))}
                        </View>
                      ) : null}

                      {entry.notes ? (
                        <Text className="text-xs text-zinc-500">{entry.notes}</Text>
                      ) : null}
                    </Card>
                  );
                })}
              </View>
            )}
          </View>
        </ScrollView>
      )}

      <BodyProfileModal
        visible={profileModalOpen}
        profile={profile}
        onClose={() => setProfileModalOpen(false)}
        onSaved={() => void loadBodyData()}
      />

      <BodyMeasurementsModal
        visible={measureModalState.open}
        sex={sex}
        editingEntry={measureModalState.editing}
        onClose={() => setMeasureModalState({ open: false, editing: null })}
        onSaved={() => void loadBodyData()}
      />
    </View>
  );
}

import { Redirect, useRouter } from 'expo-router';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Dumbbell,
  History,
  Plus,
  Trash2,
  X,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ExercisePickerModal } from '@/components/ExercisePickerModal';
import { RestTimerBar } from '@/components/RestTimerBar';
import { Badge, Button, Card, EmptyState } from '@/components/ui';
import {
  formatClock,
  formatGhost,
  formatNumber,
  formatRepRange,
  sanitizeDecimalInput,
  sanitizeIntegerInput,
  unitInputLabel,
  unitShort,
} from '@/lib/format';
import {
  hapticSelection,
  hapticSetCompleted,
  hapticSuccess,
  hapticWarning,
} from '@/lib/haptics';
import { colors } from '@/lib/theme';
import type { PreviousSet } from '@/lib/types';
import { useActiveWorkout, type ActiveExercise, type ActiveSet } from '@/providers/ActiveWorkoutProvider';

export default function ActiveWorkoutScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    workout,
    ghost,
    renameWorkout,
    setNotes,
    addExercises,
    removeExercise,
    moveExercise,
    addSet,
    removeSet,
    updateSet,
    toggleSetCompleted,
    finishWorkout,
    discardWorkout,
  } = useActiveWorkout();

  const [now, setNow] = useState(() => Date.now());
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (!workout) {
    return <Redirect href="/(tabs)" />;
  }

  const elapsedMs = Math.max(0, now - new Date(workout.startedAt).getTime());
  const completedCount = workout.exercises.reduce(
    (sum, ex) => sum + ex.sets.filter((s) => s.isCompleted).length,
    0,
  );

  const handleMinimize = () => {
    hapticSelection();
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  };

  const handleFinish = () => {
    setBannerError(null);
    if (completedCount === 0) {
      hapticWarning();
      setBannerError('Odhacz (✓) co najmniej jedną wykonaną serię przed zakończeniem treningu.');
      return;
    }

    const uncompleted = workout.exercises.reduce(
      (sum, ex) => sum + ex.sets.filter((s) => !s.isCompleted).length,
      0,
    );

    const performSave = async () => {
      setSaving(true);
      const result = await finishWorkout();
      setSaving(false);
      if (result.error) {
        hapticWarning();
        setBannerError(result.error);
        return;
      }
      hapticSuccess();
      if (result.workoutId) {
        router.replace({ pathname: '/workout/[id]', params: { id: result.workoutId } });
      } else {
        router.replace('/(tabs)');
      }
    };

    Alert.alert(
      'Zakończyć trening?',
      uncompleted > 0
        ? `Zapisanych zostanie ${completedCount} zaliczonych serii (${uncompleted} nieodhaczonych zostanie pominiętych).`
        : `Zapisanych zostanie ${completedCount} zaliczonych serii.`,
      [
        { text: 'Wróć do treningu', style: 'cancel' },
        { text: 'Zakończ i zapisz', onPress: () => void performSave() },
      ],
    );
  };

  const handleDiscard = () => {
    Alert.alert(
      'Anulować trwający trening?',
      'Wszystkie wpisane w tej sesji serie zostaną bezpowrotnie usunięte.',
      [
        { text: 'Nie, trenuję dalej', style: 'cancel' },
        {
          text: 'Anuluj trening',
          style: 'destructive',
          onPress: () => {
            hapticWarning();
            discardWorkout();
            router.replace('/(tabs)');
          },
        },
      ],
    );
  };

  const handleToggleSet = (ex: ActiveExercise, set: ActiveSet) => {
    setBannerError(null);
    const outcome = toggleSetCompleted(ex.key, set.key);
    if (outcome === 'completed') {
      hapticSetCompleted();
    } else if (outcome === 'uncompleted') {
      hapticSelection();
    } else if (outcome === 'missing_load') {
      hapticWarning();
      setBannerError(
        `Wpisz obciążenie (${unitShort(ex.exercise.load_unit)}) w ćwiczeniu „${ex.exercise.name}”.`,
      );
    } else if (outcome === 'missing_reps') {
      hapticWarning();
      setBannerError(`Wpisz liczbę powtórzeń w ćwiczeniu „${ex.exercise.name}”.`);
    }
  };

  const applyGhostToSet = (ex: ActiveExercise, set: ActiveSet, prev: PreviousSet) => {
    if (set.isCompleted) return;
    hapticSelection();
    updateSet(ex.key, set.key, {
      load: prev.load_value != null ? String(prev.load_value).replace('.', ',') : set.load,
      reps: prev.reps != null ? String(prev.reps) : set.reps,
      rir: prev.rir != null ? String(prev.rir) : set.rir,
    });
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-bg"
    >
      {/* Top sticky workout bar */}
      <View
        style={{ paddingTop: insets.top + 6 }}
        className="border-b border-zinc-900 bg-bg px-4 pb-3"
      >
        <View className="flex-row items-center justify-between gap-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Minimalizuj trening"
            onPress={handleMinimize}
            hitSlop={10}
            className="h-11 w-11 items-center justify-center rounded-full bg-surface-2 active:opacity-70"
          >
            <ChevronDown size={22} color={colors.text} />
          </Pressable>

          <View className="items-center">
            <View className="flex-row items-center gap-1.5">
              <View className="h-2 w-2 rounded-full bg-accent" />
              <Text className="text-base font-extrabold tabular-nums text-zinc-50">
                {formatClock(elapsedMs)}
              </Text>
            </View>
            <Text className="text-[11px] font-medium text-zinc-500">
              Zaliczono: {completedCount} serii · zapis offline aktywny
            </Text>
          </View>

          <Button
            title="Zakończ"
            size="sm"
            loading={saving}
            onPress={handleFinish}
          />
        </View>

        <TextInput
          value={workout.name}
          onChangeText={renameWorkout}
          placeholder="Nazwa treningu"
          placeholderTextColor={colors.textDim}
          selectionColor={colors.accent}
          keyboardAppearance="dark"
          className="mt-2.5 text-2xl font-extrabold text-zinc-50"
        />
      </View>

      {bannerError ? (
        <View className="mx-4 mt-3 flex-row items-center justify-between rounded-2xl border border-amber-400/40 bg-amber-400/15 px-3.5 py-2.5">
          <Text className="flex-1 pr-2 text-xs font-semibold text-amber-200">{bannerError}</Text>
          <Pressable onPress={() => setBannerError(null)} hitSlop={8}>
            <X size={16} color={colors.warmup} />
          </Pressable>
        </View>
      ) : null}

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 14, paddingBottom: 36, gap: 14 }}
      >
        {workout.exercises.length === 0 ? (
          <Card>
            <EmptyState
              icon={Dumbbell}
              title="Dodaj pierwsze ćwiczenie"
              description="Wybierz ćwiczenie z bazy lub utwórz własne z notatką o maszynie."
              action={
                <Button
                  title="Dodaj ćwiczenie"
                  size="lg"
                  icon={Plus}
                  onPress={() => setPickerOpen(true)}
                />
              }
            />
          </Card>
        ) : (
          workout.exercises.map((ex, exIndex) => {
            const unit = ex.exercise.load_unit;
            const prevList = ghost[ex.exercise.id] ?? [];
            const repTargetLabel = formatRepRange(ex.targetRepsMin, ex.targetRepsMax);
            let workingCounter = 0;

            return (
              <Card key={ex.key} className="gap-3 p-3.5">
                {/* Exercise card header */}
                <View className="flex-row items-start justify-between gap-2">
                  <View className="flex-1 gap-1">
                    <Text className="text-lg font-extrabold leading-6 text-zinc-50">
                      {ex.exercise.name}
                    </Text>
                    {ex.exercise.equipment_note ? (
                      <Text className="text-xs font-medium text-zinc-400">
                        {ex.exercise.equipment_note}
                      </Text>
                    ) : null}
                    <View className="mt-0.5 flex-row flex-wrap items-center gap-1.5">
                      <Badge
                        label={`Jednostka: ${unitShort(unit)}`}
                        tone={unit === 'plates' ? 'warning' : 'accent'}
                      />
                      {repTargetLabel ? (
                        <Badge label={`Cel: ${repTargetLabel} powt.`} />
                      ) : null}
                      {ex.restSeconds ? (
                        <Badge label={`Przerwa: ${ex.restSeconds}s`} />
                      ) : null}
                    </View>
                  </View>

                  <View className="flex-row items-center gap-1">
                    <Pressable
                      disabled={exIndex === 0}
                      onPress={() => {
                        hapticSelection();
                        moveExercise(ex.key, -1);
                      }}
                      className="h-9 w-9 items-center justify-center rounded-xl bg-surface-2 disabled:opacity-30"
                    >
                      <ArrowUp size={16} color={colors.text} />
                    </Pressable>
                    <Pressable
                      disabled={exIndex === workout.exercises.length - 1}
                      onPress={() => {
                        hapticSelection();
                        moveExercise(ex.key, 1);
                      }}
                      className="h-9 w-9 items-center justify-center rounded-xl bg-surface-2 disabled:opacity-30"
                    >
                      <ArrowDown size={16} color={colors.text} />
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        Alert.alert(
                          'Usunąć ćwiczenie z treningu?',
                          ex.exercise.name,
                          [
                            { text: 'Anuluj', style: 'cancel' },
                            {
                              text: 'Usuń',
                              style: 'destructive',
                              onPress: () => removeExercise(ex.key),
                            },
                          ],
                        );
                      }}
                      className="h-9 w-9 items-center justify-center rounded-xl bg-red-500/15"
                    >
                      <Trash2 size={15} color={colors.danger} />
                    </Pressable>
                  </View>
                </View>

                {/* Column labels */}
                <View className="flex-row items-center gap-2 px-0.5 pt-1">
                  <Text className="w-11 text-center text-[11px] font-bold uppercase text-zinc-500">
                    Seria
                  </Text>
                  <Text className="flex-1 text-center text-[11px] font-bold uppercase text-zinc-500">
                    {unitInputLabel(unit)}
                  </Text>
                  <Text className="flex-1 text-center text-[11px] font-bold uppercase text-zinc-500">
                    Powt.
                  </Text>
                  <Text className="w-14 text-center text-[11px] font-bold uppercase text-zinc-500">
                    RIR
                  </Text>
                  <Text className="w-12 text-center text-[11px] font-bold uppercase text-zinc-500">
                    OK
                  </Text>
                </View>

                {/* Sets */}
                <View className="gap-2.5">
                  {ex.sets.map((set, setIdx) => {
                    if (!set.isWarmup) workingCounter += 1;
                    const displaySetLabel = set.isWarmup ? 'W' : String(workingCounter);
                    const prev =
                      prevList.find((p) => p.set_order === setIdx + 1) ?? prevList[setIdx];

                    const ghostText = prev
                      ? `Poprz.: ${formatGhost(unit, prev.load_value, prev.reps)}${
                          prev.rir != null ? ` · RIR ${prev.rir}` : ''
                        }${prev.is_warmup ? ' (W)' : ''}`
                      : 'Poprz.: brak zapisu';

                    const loadPlaceholder =
                      prev?.load_value != null
                        ? formatNumber(prev.load_value)
                        : unit === 'bw_plus'
                          ? '0'
                          : '0';

                    const repsPlaceholder =
                      prev?.reps != null
                        ? String(prev.reps)
                        : ex.targetRepsMin != null
                          ? String(ex.targetRepsMin)
                          : '0';

                    return (
                      <View
                        key={set.key}
                        className={
                          set.isCompleted
                            ? 'rounded-2xl border border-accent/40 bg-accent/10 p-2.5'
                            : 'rounded-2xl border border-zinc-800/90 bg-zinc-950/80 p-2.5'
                        }
                      >
                        {/* Ghost Data & remove set row */}
                        <View className="mb-1.5 flex-row items-center justify-between px-0.5">
                          <Pressable
                            disabled={!prev || set.isCompleted}
                            onPress={() => prev && applyGhostToSet(ex, set, prev)}
                            hitSlop={6}
                            className="flex-row items-center gap-1.5 active:opacity-70"
                          >
                            <History size={12} color={colors.textDim} />
                            <Text className="text-xs font-medium text-zinc-500">
                              {ghostText}
                            </Text>
                            {prev && !set.isCompleted && !set.load && !set.reps ? (
                              <Text className="text-[11px] font-semibold text-zinc-600">
                                (dotknij, by wstawić)
                              </Text>
                            ) : null}
                          </Pressable>

                          {ex.sets.length > 1 ? (
                            <Pressable
                              accessibilityLabel="Usuń serię"
                              hitSlop={10}
                              onPress={() => {
                                hapticSelection();
                                removeSet(ex.key, set.key);
                              }}
                              className="px-1"
                            >
                              <Text className="text-xs font-semibold text-zinc-600">Usuń</Text>
                            </Pressable>
                          ) : null}
                        </View>

                        {/* Thumb input row */}
                        <View className="flex-row items-center gap-2">
                          {/* Set number / Warmup toggle ("W") */}
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={
                              set.isWarmup
                                ? 'Seria rozgrzewkowa — dotknij, aby zmienić na roboczą'
                                : `Seria ${displaySetLabel} — dotknij, aby oznaczyć jako rozgrzewkową (W)`
                            }
                            onPress={() => {
                              hapticSelection();
                              updateSet(ex.key, set.key, { isWarmup: !set.isWarmup });
                            }}
                            className={
                              set.isWarmup
                                ? 'h-12 w-11 items-center justify-center rounded-xl border border-amber-400/50 bg-amber-400/15'
                                : 'h-12 w-11 items-center justify-center rounded-xl bg-surface-2'
                            }
                          >
                            <Text
                              className={
                                set.isWarmup
                                  ? 'text-base font-extrabold text-amber-300'
                                  : 'text-base font-extrabold text-zinc-200'
                              }
                            >
                              {displaySetLabel}
                            </Text>
                          </Pressable>

                          {/* Load input (decimal-pad supports 6,5 plates or 12,5 kg) */}
                          <TextInput
                            value={set.load}
                            onChangeText={(text) =>
                              updateSet(ex.key, set.key, { load: sanitizeDecimalInput(text) })
                            }
                            placeholder={loadPlaceholder}
                            placeholderTextColor={colors.textDim}
                            keyboardType="decimal-pad"
                            keyboardAppearance="dark"
                            selectionColor={colors.accent}
                            selectTextOnFocus
                            className="h-12 flex-1 rounded-xl border border-zinc-800 bg-surface text-center text-lg font-extrabold text-zinc-50"
                          />

                          {/* Reps input */}
                          <TextInput
                            value={set.reps}
                            onChangeText={(text) =>
                              updateSet(ex.key, set.key, { reps: sanitizeIntegerInput(text, 3) })
                            }
                            placeholder={repsPlaceholder}
                            placeholderTextColor={colors.textDim}
                            keyboardType="number-pad"
                            keyboardAppearance="dark"
                            selectionColor={colors.accent}
                            selectTextOnFocus
                            className="h-12 flex-1 rounded-xl border border-zinc-800 bg-surface text-center text-lg font-extrabold text-zinc-50"
                          />

                          {/* Optional RIR input */}
                          <TextInput
                            value={set.rir}
                            onChangeText={(text) =>
                              updateSet(ex.key, set.key, { rir: sanitizeIntegerInput(text, 2) })
                            }
                            placeholder="–"
                            placeholderTextColor={colors.textDim}
                            keyboardType="number-pad"
                            keyboardAppearance="dark"
                            selectionColor={colors.accent}
                            selectTextOnFocus
                            className="h-12 w-14 rounded-xl border border-zinc-800 bg-surface text-center text-base font-bold text-zinc-200"
                          />

                          {/* Complete set checkbox */}
                          <Pressable
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: set.isCompleted }}
                            accessibilityLabel="Zalicz serię"
                            onPress={() => handleToggleSet(ex, set)}
                            className={
                              set.isCompleted
                                ? 'h-12 w-12 items-center justify-center rounded-xl bg-accent active:opacity-80'
                                : 'h-12 w-12 items-center justify-center rounded-xl border border-zinc-700 bg-surface-2 active:opacity-80'
                            }
                          >
                            <Check
                              size={22}
                              color={set.isCompleted ? '#000000' : colors.textMuted}
                              strokeWidth={3}
                            />
                          </Pressable>
                        </View>
                      </View>
                    );
                  })}
                </View>

                <View className="flex-row items-center justify-between pt-1">
                  <Text className="text-[11px] text-zinc-500">
                    Dotknij numeru serii, by przełączyć rozgrzewkę (W)
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      hapticSelection();
                      addSet(ex.key);
                    }}
                    className="h-10 flex-row items-center gap-1.5 rounded-xl bg-surface-2 px-3.5 active:opacity-75"
                  >
                    <Plus size={16} color={colors.accent} />
                    <Text className="text-xs font-bold text-zinc-100">Dodaj serię</Text>
                  </Pressable>
                </View>
              </Card>
            );
          })
        )}

        {/* Add exercise & workout notes */}
        <Button
          title="Dodaj ćwiczenie"
          variant="secondary"
          size="lg"
          icon={Plus}
          onPress={() => setPickerOpen(true)}
        />

        <Card className="gap-2">
          <Text className="text-xs font-bold uppercase tracking-wider text-zinc-500">
            Notatka z treningu
          </Text>
          <TextInput
            value={workout.notes}
            onChangeText={setNotes}
            placeholder="Samopoczucie, ustawienia ławek, uwagi na kolejny raz…"
            placeholderTextColor={colors.textDim}
            selectionColor={colors.accent}
            keyboardAppearance="dark"
            multiline
            className="min-h-[68px] text-sm text-zinc-100"
          />
        </Card>

        <View className="gap-2.5 pt-2">
          <Button
            title="Zakończ i zapisz trening"
            size="lg"
            loading={saving}
            onPress={handleFinish}
          />
          <Button
            title="Anuluj trening"
            variant="danger"
            onPress={handleDiscard}
          />
        </View>
      </ScrollView>

      {/* Floating auto-rest timer bar */}
      <RestTimerBar />

      <ExercisePickerModal
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="Dodaj ćwiczenie do sesji"
        onConfirm={addExercises}
      />
    </KeyboardAvoidingView>
  );
}

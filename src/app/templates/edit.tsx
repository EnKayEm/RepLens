import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowDown, ArrowUp, Dumbbell, Play, Plus, Trash2 } from 'lucide-react-native';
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

import { ExercisePickerModal } from '@/components/ExercisePickerModal';
import { Header } from '@/components/Header';
import { Badge, Button, Card, EmptyState, Input, LoadingView, Stepper } from '@/components/ui';
import { generateKey, parseInteger, sanitizeIntegerInput, unitShort } from '@/lib/format';
import { hapticSelection, hapticSuccess, hapticWarning } from '@/lib/haptics';
import { describeError, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { Exercise } from '@/lib/types';
import { REST_PRESETS, useActiveWorkout } from '@/providers/ActiveWorkoutProvider';
import { useAuth } from '@/providers/AuthProvider';

interface DraftTemplateItem {
  key: string;
  exercise: Exercise;
  targetSets: number;
  repsMin: string;
  repsMax: string;
  restSeconds: number | null;
}

export default function EditTemplateScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { user } = useAuth();
  const { workout: activeWorkout, startWorkout } = useActiveWorkout();

  const [loading, setLoading] = useState(Boolean(id));
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<DraftTemplateItem[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let active = true;
    (async () => {
      const { data: tpl, error } = await supabase
        .from('workout_templates')
        .select('id, name, notes, template_exercises ( id, position, target_sets, target_reps_min, target_reps_max, rest_seconds, exercise:exercises (*) )')
        .eq('id', id)
        .single();

      if (!active) return;
      if (error || !tpl) {
        setErrorMessage(describeError(error));
        setLoading(false);
        return;
      }

      setName(tpl.name);
      setNotes(tpl.notes ?? '');

      const rawItems = (tpl.template_exercises ?? []) as unknown as {
        id: string;
        position: number;
        target_sets: number;
        target_reps_min: number | null;
        target_reps_max: number | null;
        rest_seconds: number | null;
        exercise: Exercise | Exercise[] | null;
      }[];

      const sorted = [...rawItems].sort((a, b) => a.position - b.position);
      const mapped: DraftTemplateItem[] = [];
      for (const row of sorted) {
        const ex = Array.isArray(row.exercise) ? row.exercise[0] : row.exercise;
        if (!ex) continue;
        mapped.push({
          key: row.id || generateKey(),
          exercise: ex,
          targetSets: row.target_sets ?? 3,
          repsMin: row.target_reps_min != null ? String(row.target_reps_min) : '8',
          repsMax: row.target_reps_max != null ? String(row.target_reps_max) : '12',
          restSeconds: row.rest_seconds ?? null,
        });
      }
      setItems(mapped);
      setLoading(false);
    })();

    return () => {
      active = false;
    };
  }, [id]);

  const moveItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    hapticSelection();
    setItems((prev) => {
      const copy = [...prev];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return copy;
    });
  };

  const updateItem = (key: string, patch: Partial<Omit<DraftTemplateItem, 'key' | 'exercise'>>) => {
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)));
  };

  const removeItem = (key: string) => {
    hapticSelection();
    setItems((prev) => prev.filter((it) => it.key !== key));
  };

  const saveTemplate = async (andStart = false) => {
    setErrorMessage(null);
    if (!user) return;
    const trimmedName = name.trim();
    if (!trimmedName) {
      hapticWarning();
      setErrorMessage('Podaj nazwę planu treningowego (np. Upper A, Lower A, FBW).');
      return;
    }
    if (items.length === 0) {
      hapticWarning();
      setErrorMessage('Dodaj co najmniej jedno ćwiczenie do planu.');
      return;
    }

    for (const item of items) {
      const min = parseInteger(item.repsMin);
      const max = parseInteger(item.repsMax);
      if (min != null && max != null && min > max) {
        hapticWarning();
        setErrorMessage(`W ćwiczeniu „${item.exercise.name}” dolny zakres powtórzeń jest większy od górnego.`);
        return;
      }
    }

    setSaving(true);
    try {
      let templateId = id;
      if (templateId) {
        const { error } = await supabase
          .from('workout_templates')
          .update({ name: trimmedName, notes: notes.trim() || null })
          .eq('id', templateId);
        if (error) {
          hapticWarning();
          setErrorMessage(describeError(error));
          return;
        }
        const { error: delError } = await supabase
          .from('template_exercises')
          .delete()
          .eq('template_id', templateId);
        if (delError) {
          hapticWarning();
          setErrorMessage(describeError(delError));
          return;
        }
      } else {
        const { data, error } = await supabase
          .from('workout_templates')
          .insert({
            user_id: user.id,
            name: trimmedName,
            notes: notes.trim() || null,
          })
          .select('id')
          .single();
        if (error || !data) {
          hapticWarning();
          setErrorMessage(describeError(error));
          return;
        }
        templateId = (data as { id: string }).id;
      }

      const exerciseRows = items.map((item, idx) => ({
        user_id: user.id,
        template_id: templateId,
        exercise_id: item.exercise.id,
        position: idx,
        target_sets: item.targetSets,
        target_reps_min: parseInteger(item.repsMin),
        target_reps_max: parseInteger(item.repsMax),
        rest_seconds: item.restSeconds,
      }));

      const { error: insertError } = await supabase.from('template_exercises').insert(exerciseRows);
      if (insertError) {
        hapticWarning();
        setErrorMessage(describeError(insertError));
        return;
      }

      hapticSuccess();

      if (andStart && templateId) {
        const launch = () => {
          startWorkout({
            name: trimmedName,
            templateId,
            exercises: items.map((it) => ({
              exercise: it.exercise,
              sets: it.targetSets,
              targetRepsMin: parseInteger(it.repsMin),
              targetRepsMax: parseInteger(it.repsMax),
              restSeconds: it.restSeconds,
            })),
          });
          router.replace('/workout/active');
        };

        if (activeWorkout) {
          Alert.alert(
            'Zastąpić aktywny trening?',
            `Trwa już trening „${activeWorkout.name}”. Rozpoczęcie nowego planu zastąpi bieżącą sesję.`,
            [
              { text: 'Nie, tylko zapisz', style: 'cancel', onPress: () => router.back() },
              { text: 'Zastąp i rozpocznij', style: 'destructive', onPress: launch },
            ],
          );
          return;
        }
        launch();
        return;
      }

      if (router.canGoBack()) router.back();
      else router.replace('/');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = () => {
    if (!id) return;
    Alert.alert(
      'Usunąć szablon?',
      'Plan zostanie usunięty, ale wykonane wcześniej treningi pozostaną w historii.',
      [
        { text: 'Anuluj', style: 'cancel' },
        {
          text: 'Usuń plan',
          style: 'destructive',
          onPress: () => {
            setDeleting(true);
            supabase
              .from('workout_templates')
              .delete()
              .eq('id', id)
              .then(({ error }) => {
                setDeleting(false);
                if (error) {
                  hapticWarning();
                  setErrorMessage(describeError(error));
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
    return <LoadingView label="Wczytywanie szablonu…" />;
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-bg"
    >
      <Header
        title={id ? 'Edytuj szablon' : 'Nowy szablon'}
        subtitle="Ustaw kolejność ćwiczeń, serie i zakres powtórzeń"
        back
      />

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 16 }}
      >
        <Input
          label="Nazwa planu"
          placeholder="np. Upper A, Lower A, Push, FBW"
          value={name}
          onChangeText={setName}
        />

        <Input
          label="Notatka do planu (opcjonalnie)"
          placeholder="np. Skupienie na klatce i najszerszych, RIR 1–2"
          value={notes}
          onChangeText={setNotes}
        />

        <View className="flex-row items-center justify-between pt-2">
          <Text className="text-xs font-bold uppercase tracking-widest text-zinc-500">
            Ćwiczenia w planie ({items.length})
          </Text>
          <Button
            title="Dodaj ćwiczenia"
            size="sm"
            icon={Plus}
            onPress={() => setPickerOpen(true)}
          />
        </View>

        {items.length === 0 ? (
          <Card>
            <EmptyState
              icon={Dumbbell}
              title="Plan jest pusty"
              description="Dodaj ćwiczenia ze słownika, ustaw docelową liczbę serii oraz przedział powtórzeń."
              action={
                <Button
                  title="Wybierz ćwiczenia"
                  icon={Plus}
                  onPress={() => setPickerOpen(true)}
                />
              }
            />
          </Card>
        ) : (
          items.map((item, index) => (
            <Card key={item.key} className="gap-3.5">
              {/* Exercise header & order buttons */}
              <View className="flex-row items-start justify-between gap-2">
                <View className="flex-1 gap-1">
                  <View className="flex-row flex-wrap items-center gap-2">
                    <Text className="text-xs font-extrabold text-accent">#{index + 1}</Text>
                    <Text className="text-base font-bold text-zinc-50">{item.exercise.name}</Text>
                    <Badge label={unitShort(item.exercise.load_unit)} />
                  </View>
                  {item.exercise.equipment_note ? (
                    <Text className="text-xs text-zinc-400">{item.exercise.equipment_note}</Text>
                  ) : null}
                </View>

                <View className="flex-row items-center gap-1">
                  <Pressable
                    disabled={index === 0}
                    onPress={() => moveItem(index, -1)}
                    className="h-9 w-9 items-center justify-center rounded-xl bg-surface-2 disabled:opacity-30"
                  >
                    <ArrowUp size={16} color={colors.text} />
                  </Pressable>
                  <Pressable
                    disabled={index === items.length - 1}
                    onPress={() => moveItem(index, 1)}
                    className="h-9 w-9 items-center justify-center rounded-xl bg-surface-2 disabled:opacity-30"
                  >
                    <ArrowDown size={16} color={colors.text} />
                  </Pressable>
                  <Pressable
                    onPress={() => removeItem(item.key)}
                    className="h-9 w-9 items-center justify-center rounded-xl bg-red-500/15"
                  >
                    <Trash2 size={16} color={colors.danger} />
                  </Pressable>
                </View>
              </View>

              {/* Target sets & rep range */}
              <View className="flex-row items-center justify-between gap-3">
                <View className="gap-1">
                  <Text className="text-xs font-medium text-zinc-400">Serie robocze</Text>
                  <Stepper
                    value={item.targetSets}
                    min={1}
                    max={15}
                    onChange={(v) => updateItem(item.key, { targetSets: v })}
                  />
                </View>

                <View className="flex-1 gap-1">
                  <Text className="text-xs font-medium text-zinc-400">Zakres powtórzeń (od – do)</Text>
                  <View className="flex-row items-center gap-2">
                    <TextInput
                      value={item.repsMin}
                      onChangeText={(t) => updateItem(item.key, { repsMin: sanitizeIntegerInput(t, 2) })}
                      placeholder="8"
                      placeholderTextColor={colors.textDim}
                      keyboardType="number-pad"
                      keyboardAppearance="dark"
                      selectionColor={colors.accent}
                      className="h-11 flex-1 rounded-xl border border-zinc-800 bg-zinc-950 text-center text-base font-bold text-zinc-50"
                    />
                    <Text className="text-base font-bold text-zinc-500">–</Text>
                    <TextInput
                      value={item.repsMax}
                      onChangeText={(t) => updateItem(item.key, { repsMax: sanitizeIntegerInput(t, 2) })}
                      placeholder="12"
                      placeholderTextColor={colors.textDim}
                      keyboardType="number-pad"
                      keyboardAppearance="dark"
                      selectionColor={colors.accent}
                      className="h-11 flex-1 rounded-xl border border-zinc-800 bg-zinc-950 text-center text-base font-bold text-zinc-50"
                    />
                  </View>
                </View>
              </View>

              {/* Per-exercise rest timer override */}
              <View className="gap-1.5">
                <Text className="text-xs font-medium text-zinc-500">Przerwa po serii</Text>
                <View className="flex-row flex-wrap gap-1.5">
                  <Pressable
                    onPress={() => {
                      hapticSelection();
                      updateItem(item.key, { restSeconds: null });
                    }}
                    className={
                      item.restSeconds == null
                        ? 'rounded-lg bg-accent px-2.5 py-1.5'
                        : 'rounded-lg bg-zinc-950 px-2.5 py-1.5'
                    }
                  >
                    <Text
                      className={
                        item.restSeconds == null
                          ? 'text-xs font-bold text-black'
                          : 'text-xs font-medium text-zinc-400'
                      }
                    >
                      Domyślna
                    </Text>
                  </Pressable>
                  {REST_PRESETS.map((sec) => {
                    const selected = item.restSeconds === sec;
                    return (
                      <Pressable
                        key={sec}
                        onPress={() => {
                          hapticSelection();
                          updateItem(item.key, { restSeconds: sec });
                        }}
                        className={
                          selected ? 'rounded-lg bg-accent px-2.5 py-1.5' : 'rounded-lg bg-zinc-950 px-2.5 py-1.5'
                        }
                      >
                        <Text className={selected ? 'text-xs font-bold text-black' : 'text-xs font-medium text-zinc-400'}>
                          {sec}s
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </Card>
          ))
        )}

        {errorMessage ? (
          <View className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3">
            <Text className="text-sm font-medium text-red-300">{errorMessage}</Text>
          </View>
        ) : null}

        <View className="gap-2.5 pt-2">
          <Button
            title="Zapisz plan"
            size="lg"
            loading={saving}
            onPress={() => void saveTemplate(false)}
          />
          <Button
            title="Zapisz i rozpocznij trening"
            variant="secondary"
            size="lg"
            icon={Play}
            disabled={saving}
            onPress={() => void saveTemplate(true)}
          />
          {id ? (
            <Button
              title="Usuń szablon"
              variant="danger"
              icon={Trash2}
              loading={deleting}
              onPress={confirmDelete}
            />
          ) : null}
        </View>
      </ScrollView>

      <ExercisePickerModal
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="Dodaj do planu"
        onConfirm={(picked) => {
          setItems((prev) => [
            ...prev,
            ...picked.map((exercise) => ({
              key: generateKey(),
              exercise,
              targetSets: 3,
              repsMin: '8',
              repsMax: '12',
              restSeconds: null,
            })),
          ]);
        }}
      />
    </KeyboardAvoidingView>
  );
}

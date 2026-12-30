import { Check, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { Button, Card, Input } from '@/components/ui';
import { UNIT_OPTIONS, unitShort } from '@/lib/format';
import { hapticSelection, hapticSuccess, hapticWarning } from '@/lib/haptics';
import { ALL_MUSCLES, MUSCLE_GROUPS, muscleLabel } from '@/lib/muscles';
import { describeError, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { Exercise, LoadUnit } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';

interface ExerciseFormProps {
  initialExercise?: Exercise | null;
  onSaved: (exercise: Exercise) => void;
  onDeleted?: (exerciseId: string) => void;
  onCancel?: () => void;
}

export function ExerciseForm({ initialExercise, onSaved, onDeleted, onCancel }: ExerciseFormProps) {
  const { user } = useAuth();
  const [name, setName] = useState(initialExercise?.name ?? '');
  const [loadUnit, setLoadUnit] = useState<LoadUnit>(initialExercise?.load_unit ?? 'kg');
  const [equipmentNote, setEquipmentNote] = useState(initialExercise?.equipment_note ?? '');
  const [primaryMuscles, setPrimaryMuscles] = useState<string[]>(initialExercise?.primary_muscles ?? ['chest']);
  const [secondaryMuscles, setSecondaryMuscles] = useState<string[]>(initialExercise?.secondary_muscles ?? []);
  const [showSecondary, setShowSecondary] = useState((initialExercise?.secondary_muscles.length ?? 0) > 0);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const togglePrimary = (muscle: string) => {
    hapticSelection();
    setPrimaryMuscles((prev) => {
      if (prev.includes(muscle)) {
        return prev.filter((m) => m !== muscle);
      }
      return [...prev, muscle];
    });
    setSecondaryMuscles((prev) => prev.filter((m) => m !== muscle));
  };

  const toggleSecondary = (muscle: string) => {
    if (primaryMuscles.includes(muscle)) return;
    hapticSelection();
    setSecondaryMuscles((prev) => (prev.includes(muscle) ? prev.filter((m) => m !== muscle) : [...prev, muscle]));
  };

  const handleSave = async () => {
    setErrorMessage(null);
    if (!user) {
      setErrorMessage('Musisz być zalogowany.');
      return;
    }
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      hapticWarning();
      setErrorMessage('Podaj nazwę ćwiczenia (minimum 2 znaki).');
      return;
    }
    if (primaryMuscles.length === 0) {
      hapticWarning();
      setErrorMessage('Wybierz co najmniej jedną główną partię mięśniową.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        user_id: user.id,
        name: trimmedName,
        load_unit: loadUnit,
        primary_muscles: primaryMuscles,
        secondary_muscles: secondaryMuscles.filter((m) => !primaryMuscles.includes(m)),
        equipment_note: equipmentNote.trim() || null,
        is_custom: true,
      };

      const query = initialExercise
        ? supabase.from('exercises').update(payload).eq('id', initialExercise.id).select('*').single()
        : supabase.from('exercises').insert(payload).select('*').single();

      const { data, error } = await query;
      if (error || !data) {
        hapticWarning();
        setErrorMessage(describeError(error));
        return;
      }

      hapticSuccess();
      onSaved(data as Exercise);
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = () => {
    if (!initialExercise || !onDeleted) return;
    Alert.alert(
      'Usunąć ćwiczenie?',
      `Czy na pewno chcesz usunąć „${initialExercise.name}”?`,
      [
        { text: 'Anuluj', style: 'cancel' },
        {
          text: 'Usuń',
          style: 'destructive',
          onPress: () => {
            setDeleting(true);
            supabase
              .from('exercises')
              .delete()
              .eq('id', initialExercise.id)
              .then(({ error }) => {
                setDeleting(false);
                if (error) {
                  hapticWarning();
                  setErrorMessage(describeError(error));
                  return;
                }
                hapticSuccess();
                onDeleted(initialExercise.id);
              });
          },
        },
      ],
    );
  };

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 18 }}
    >
      <Input
        label="Nazwa ćwiczenia"
        placeholder="np. Rozpiętki z dołu na bramie"
        value={name}
        onChangeText={setName}
        autoFocus={!initialExercise}
      />

      {/* Load unit */}
      <View className="gap-2">
        <Text className="text-sm font-medium text-zinc-400">Typ obciążenia (jednostka)</Text>
        <View className="gap-2">
          {UNIT_OPTIONS.map((option) => {
            const selected = loadUnit === option.value;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="button"
                onPress={() => {
                  hapticSelection();
                  setLoadUnit(option.value);
                }}
                className={
                  selected
                    ? 'flex-row items-center justify-between rounded-2xl border border-accent bg-accent/15 p-3.5'
                    : 'flex-row items-center justify-between rounded-2xl border border-zinc-800 bg-surface p-3.5'
                }
              >
                <View className="flex-1 pr-3">
                  <View className="flex-row items-center gap-2">
                    <Text className="text-base font-bold text-zinc-50">{option.label}</Text>
                    <View className="rounded-md bg-zinc-800 px-2 py-0.5">
                      <Text className="text-xs font-semibold text-accent">{unitShort(option.value)}</Text>
                    </View>
                  </View>
                  <Text className="mt-0.5 text-xs text-zinc-400">{option.description}</Text>
                </View>
                <View
                  className={
                    selected
                      ? 'h-6 w-6 items-center justify-center rounded-full bg-accent'
                      : 'h-6 w-6 rounded-full border border-zinc-700'
                  }
                >
                  {selected ? <Check size={14} color="#000000" strokeWidth={3} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Equipment note */}
      <Input
        label="Notatka o maszynie / ustawieniu (opcjonalnie)"
        placeholder="np. Brama prawa 2:1, uchwyt sznur, pin 4"
        hint="Wyświetlana pod nazwą ćwiczenia podczas aktywnego treningu."
        value={equipmentNote}
        onChangeText={setEquipmentNote}
      />

      {/* Primary muscles grouped */}
      <Card className="gap-3">
        <Text className="text-sm font-bold text-zinc-200">Mięśnie główne (waga 1.0)</Text>
        {MUSCLE_GROUPS.map((group) => (
          <View key={group.id} className="gap-1.5">
            <Text className="text-xs font-semibold uppercase tracking-wider text-zinc-500">{group.label}</Text>
            <View className="flex-row flex-wrap gap-2">
              {group.muscles.map((muscle) => {
                const active = primaryMuscles.includes(muscle);
                return (
                  <Pressable
                    key={muscle}
                    onPress={() => togglePrimary(muscle)}
                    className={
                      active
                        ? 'rounded-xl border border-accent bg-accent px-3 py-2'
                        : 'rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2'
                    }
                  >
                    <Text className={active ? 'text-xs font-bold text-black' : 'text-xs font-medium text-zinc-300'}>
                      {muscleLabel(muscle)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
      </Card>

      {/* Secondary muscles */}
      <Card className="gap-3">
        <Pressable
          onPress={() => {
            hapticSelection();
            setShowSecondary((prev) => !prev);
          }}
          className="flex-row items-center justify-between"
        >
          <View>
            <Text className="text-sm font-bold text-zinc-200">Mięśnie pomocnicze (opcjonalnie)</Text>
            <Text className="text-xs text-zinc-500">
              {secondaryMuscles.length > 0
                ? secondaryMuscles.map(muscleLabel).join(', ')
                : 'Dotknij, aby przypisać mięśnie asystujące (waga 0.5)'}
            </Text>
          </View>
          <Text className="text-xs font-bold text-accent">{showSecondary ? 'Ukryj' : 'Wybierz'}</Text>
        </Pressable>

        {showSecondary ? (
          <View className="flex-row flex-wrap gap-2 pt-1">
            {ALL_MUSCLES.filter((m) => !primaryMuscles.includes(m)).map((muscle) => {
              const active = secondaryMuscles.includes(muscle);
              return (
                <Pressable
                  key={muscle}
                  onPress={() => toggleSecondary(muscle)}
                  className={
                    active
                      ? 'rounded-xl border border-lime-400/50 bg-accent/20 px-3 py-2'
                      : 'rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2'
                  }
                >
                  <Text className={active ? 'text-xs font-bold text-accent' : 'text-xs font-medium text-zinc-400'}>
                    {muscleLabel(muscle)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </Card>

      {errorMessage ? (
        <View className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3">
          <Text className="text-sm font-medium text-red-300">{errorMessage}</Text>
        </View>
      ) : null}

      <View className="gap-2.5">
        <Button
          title={initialExercise ? 'Zapisz zmiany' : 'Dodaj ćwiczenie'}
          size="lg"
          loading={saving}
          onPress={() => void handleSave()}
        />
        {onCancel ? <Button title="Anuluj" variant="ghost" onPress={onCancel} /> : null}
        {initialExercise && onDeleted ? (
          <Button
            title="Usuń własne ćwiczenie"
            variant="danger"
            icon={Trash2}
            loading={deleting}
            onPress={confirmDelete}
          />
        ) : null}
      </View>
      <View style={{ height: colors.bg ? 4 : 0 }} />
    </ScrollView>
  );
}

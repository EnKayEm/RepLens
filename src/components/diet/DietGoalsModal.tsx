import { Calculator, Plus, X } from 'lucide-react-native';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BareInput, Button, Card, Input } from '@/components/ui';
import { parseInteger, sanitizeIntegerInput } from '@/lib/format';
import { hapticSelection, hapticSuccess, hapticWarning } from '@/lib/haptics';
import {
  COMMON_ALLERGY_PRESETS,
  KITCHEN_EQUIPMENT_OPTIONS,
  normalizeDietaryPreferences,
  resolveMacroTargets,
} from '@/lib/nutrition';
import { describeError, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { UserProfile } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';

interface DietGoalsModalProps {
  visible: boolean;
  profile: UserProfile | null;
  onClose: () => void;
  onSaved: () => void;
}

function DietGoalsBody({
  profile,
  onClose,
  onSaved,
}: Omit<DietGoalsModalProps, 'visible'>) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  const initialTargets = resolveMacroTargets(profile);
  const initialPrefs = normalizeDietaryPreferences(profile?.dietary_preferences);

  const [kcal, setKcal] = useState(String(initialTargets.kcal));
  const [protein, setProtein] = useState(String(initialTargets.protein));
  const [carbs, setCarbs] = useState(String(initialTargets.carbs));
  const [fat, setFat] = useState(String(initialTargets.fat));

  const [dislikedFoods, setDislikedFoods] = useState<string[]>(initialPrefs.disliked_foods);
  const [dislikedInput, setDislikedInput] = useState('');
  const [allergies, setAllergies] = useState<string[]>(initialPrefs.allergies);
  const [allergyInput, setAllergyInput] = useState('');
  const [equipment, setEquipment] = useState<string[]>(initialPrefs.kitchen_equipment);
  const [dietNotes, setDietNotes] = useState(initialPrefs.diet_notes);

  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const computedKcal =
    (parseInteger(protein) ?? 0) * 4 +
    (parseInteger(carbs) ?? 0) * 4 +
    (parseInteger(fat) ?? 0) * 9;

  const addTokens = (
    raw: string,
    current: string[],
    setter: (next: string[]) => void,
    clearInput: () => void,
  ) => {
    const parts = raw
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    if (parts.length === 0) return;
    hapticSelection();
    const lowerSet = new Set(current.map((c) => c.toLowerCase()));
    const merged = [...current];
    for (const part of parts) {
      if (!lowerSet.has(part.toLowerCase())) {
        lowerSet.add(part.toLowerCase());
        merged.push(part);
      }
    }
    setter(merged);
    clearInput();
  };

  const toggleItemCaseInsensitive = (
    item: string,
    current: string[],
    setter: (next: string[]) => void,
  ) => {
    hapticSelection();
    const exists = current.some((x) => x.toLowerCase() === item.toLowerCase());
    if (exists) {
      setter(current.filter((x) => x.toLowerCase() !== item.toLowerCase()));
    } else {
      setter([...current, item]);
    }
  };

  const handleSave = async () => {
    setErrorMessage(null);
    if (!user) return;

    const kcalVal = parseInteger(kcal);
    const proteinVal = parseInteger(protein);
    const carbsVal = parseInteger(carbs);
    const fatVal = parseInteger(fat);

    if (!kcalVal || kcalVal < 500 || kcalVal > 10000) {
      hapticWarning();
      setErrorMessage('Podaj realistyczny dzienny cel kalorii (500–10 000 kcal).');
      return;
    }

    // Flush any unsubmitted chip text before saving
    const finalDisliked = [...dislikedFoods];
    for (const token of dislikedInput.split(',').map((s) => s.trim()).filter(Boolean)) {
      if (!finalDisliked.some((x) => x.toLowerCase() === token.toLowerCase())) {
        finalDisliked.push(token);
      }
    }
    const finalAllergies = [...allergies];
    for (const token of allergyInput.split(',').map((s) => s.trim()).filter(Boolean)) {
      if (!finalAllergies.some((x) => x.toLowerCase() === token.toLowerCase())) {
        finalAllergies.push(token);
      }
    }

    setSaving(true);
    try {
      const { error } = await supabase.from('user_profile').upsert(
        {
          user_id: user.id,
          kcal_target: kcalVal,
          protein_target: proteinVal ?? 0,
          carbs_target: carbsVal ?? 0,
          fat_target: fatVal ?? 0,
          dietary_preferences: {
            disliked_foods: finalDisliked,
            allergies: finalAllergies,
            kitchen_equipment: equipment,
            diet_notes: dietNotes.trim(),
          },
        },
        { onConflict: 'user_id' },
      );

      if (error) {
        hapticWarning();
        setErrorMessage(describeError(error));
        return;
      }

      hapticSuccess();
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ paddingTop: Math.max(insets.top, 16), paddingBottom: Math.max(insets.bottom, 16) }}
      className="flex-1 bg-bg"
    >
      {/* Header */}
      <View className="flex-row items-center justify-between border-b border-zinc-900 px-4 pb-3">
        <View>
          <Text className="text-xl font-bold text-zinc-50">Cele i Preferencje AI</Text>
          <Text className="text-xs text-zinc-500">Dzienne makro oraz wytyczne dla doradcy Gemini</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Zamknij"
          onPress={() => {
            hapticSelection();
            onClose();
          }}
          className="h-10 w-10 items-center justify-center rounded-full bg-surface-2"
        >
          <X size={20} color={colors.text} />
        </Pressable>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 16 }}
      >
        {/* Daily Macro Targets */}
        <Card className="gap-3.5">
          <View className="flex-row items-center justify-between">
            <Text className="text-sm font-bold text-zinc-100">Dzienne cele makroskładników</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                hapticSelection();
                if (computedKcal > 0) setKcal(String(computedKcal));
              }}
              className="flex-row items-center gap-1.5 rounded-full bg-accent/15 px-3 py-1.5"
            >
              <Calculator size={13} color={colors.accent} />
              <Text className="text-xs font-bold text-accent">Z makro: {computedKcal} kcal</Text>
            </Pressable>
          </View>

          <Input
            label="Kalorie (kcal)"
            value={kcal}
            onChangeText={(t) => setKcal(sanitizeIntegerInput(t, 5))}
            keyboardType="number-pad"
            placeholder="2400"
            fontSize={18}
            className="font-extrabold"
          />

          <View className="flex-row gap-2.5">
            <View className="flex-1 gap-1.5">
              <Text className="text-xs font-semibold text-zinc-400">Białko (g)</Text>
              <View className="h-12 justify-center rounded-2xl border border-zinc-800 bg-zinc-950 px-3">
                <BareInput
                  value={protein}
                  onChangeText={(t) => setProtein(sanitizeIntegerInput(t, 3))}
                  keyboardType="number-pad"
                  placeholder="170"
                  fontSize={17}
                  className="w-full text-center font-extrabold"
                />
              </View>
            </View>

            <View className="flex-1 gap-1.5">
              <Text className="text-xs font-semibold text-zinc-400">Węgle (g)</Text>
              <View className="h-12 justify-center rounded-2xl border border-zinc-800 bg-zinc-950 px-3">
                <BareInput
                  value={carbs}
                  onChangeText={(t) => setCarbs(sanitizeIntegerInput(t, 4))}
                  keyboardType="number-pad"
                  placeholder="260"
                  fontSize={17}
                  className="w-full text-center font-extrabold"
                />
              </View>
            </View>

            <View className="flex-1 gap-1.5">
              <Text className="text-xs font-semibold text-zinc-400">Tłuszcze (g)</Text>
              <View className="h-12 justify-center rounded-2xl border border-zinc-800 bg-zinc-950 px-3">
                <BareInput
                  value={fat}
                  onChangeText={(t) => setFat(sanitizeIntegerInput(t, 3))}
                  keyboardType="number-pad"
                  placeholder="75"
                  fontSize={17}
                  className="w-full text-center font-extrabold"
                />
              </View>
            </View>
          </View>
        </Card>

        {/* Kitchen Equipment */}
        <Card className="gap-3">
          <View>
            <Text className="text-sm font-bold text-zinc-100">Sprzęt kuchenny</Text>
            <Text className="text-xs text-zinc-500">
              AI dopasuje przepisy do urządzeń, które masz pod ręką
            </Text>
          </View>
          <View className="flex-row flex-wrap gap-2">
            {KITCHEN_EQUIPMENT_OPTIONS.map((eq) => {
              const selected = equipment.some((x) => x.toLowerCase() === eq.toLowerCase());
              return (
                <Pressable
                  key={eq}
                  onPress={() => toggleItemCaseInsensitive(eq, equipment, setEquipment)}
                  className={
                    selected
                      ? 'rounded-xl border border-accent bg-accent px-3.5 py-2'
                      : 'rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2'
                  }
                >
                  <Text
                    className={
                      selected ? 'text-xs font-bold text-black' : 'text-xs font-semibold text-zinc-300'
                    }
                  >
                    {eq}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Card>

        {/* Allergies */}
        <Card className="gap-3">
          <View>
            <Text className="text-sm font-bold text-zinc-100">Alergie i wykluczenia</Text>
            <Text className="text-xs text-zinc-500">
              Doradca AI bezwzględnie pominie wybrane składniki
            </Text>
          </View>

          <View className="flex-row flex-wrap gap-2">
            {COMMON_ALLERGY_PRESETS.map((preset) => {
              const active = allergies.some((x) => x.toLowerCase() === preset.toLowerCase());
              return (
                <Pressable
                  key={preset}
                  onPress={() => toggleItemCaseInsensitive(preset, allergies, setAllergies)}
                  className={
                    active
                      ? 'rounded-xl border border-red-400 bg-red-500/20 px-3 py-1.5'
                      : 'rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5'
                  }
                >
                  <Text
                    className={
                      active ? 'text-xs font-bold text-red-300' : 'text-xs font-medium text-zinc-400'
                    }
                  >
                    {preset}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View className="flex-row items-center gap-2">
            <View className="h-11 flex-1 justify-center rounded-xl border border-zinc-800 bg-zinc-950 px-3.5">
              <BareInput
                value={allergyInput}
                onChangeText={setAllergyInput}
                placeholder="Inna alergia (np. seler)…"
                returnKeyType="done"
                onSubmitEditing={() =>
                  addTokens(allergyInput, allergies, setAllergies, () => setAllergyInput(''))
                }
                fontSize={15}
                className="w-full"
              />
            </View>
            <Pressable
              onPress={() =>
                addTokens(allergyInput, allergies, setAllergies, () => setAllergyInput(''))
              }
              className="h-11 w-11 items-center justify-center rounded-xl bg-surface-2"
            >
              <Plus size={18} color={colors.accent} />
            </Pressable>
          </View>

          {allergies.length > 0 ? (
            <View className="flex-row flex-wrap gap-1.5">
              {allergies.map((item) => (
                <Pressable
                  key={item}
                  onPress={() => toggleItemCaseInsensitive(item, allergies, setAllergies)}
                  className="flex-row items-center gap-1 rounded-lg bg-red-500/15 px-2.5 py-1"
                >
                  <Text className="text-xs font-semibold text-red-300">{item}</Text>
                  <X size={12} color={colors.danger} />
                </Pressable>
              ))}
            </View>
          ) : null}
        </Card>

        {/* Disliked foods */}
        <Card className="gap-3">
          <View>
            <Text className="text-sm font-bold text-zinc-100">Nielubiane produkty</Text>
            <Text className="text-xs text-zinc-500">
              Wpisz czego nie lubisz jeść (np. oliwki, wątróbka, rodzynki)
            </Text>
          </View>

          <View className="flex-row items-center gap-2">
            <View className="h-11 flex-1 justify-center rounded-xl border border-zinc-800 bg-zinc-950 px-3.5">
              <BareInput
                value={dislikedInput}
                onChangeText={setDislikedInput}
                placeholder="Dodaj produkt i kliknij +"
                returnKeyType="done"
                onSubmitEditing={() =>
                  addTokens(dislikedInput, dislikedFoods, setDislikedFoods, () =>
                    setDislikedInput(''),
                  )
                }
                fontSize={15}
                className="w-full"
              />
            </View>
            <Pressable
              onPress={() =>
                addTokens(dislikedInput, dislikedFoods, setDislikedFoods, () =>
                  setDislikedInput(''),
                )
              }
              className="h-11 w-11 items-center justify-center rounded-xl bg-surface-2"
            >
              <Plus size={18} color={colors.accent} />
            </Pressable>
          </View>

          {dislikedFoods.length > 0 ? (
            <View className="flex-row flex-wrap gap-1.5">
              {dislikedFoods.map((item) => (
                <Pressable
                  key={item}
                  onPress={() =>
                    toggleItemCaseInsensitive(item, dislikedFoods, setDislikedFoods)
                  }
                  className="flex-row items-center gap-1 rounded-lg bg-surface-2 px-2.5 py-1.5"
                >
                  <Text className="text-xs font-semibold text-zinc-200">{item}</Text>
                  <X size={12} color={colors.textMuted} />
                </Pressable>
              ))}
            </View>
          ) : null}
        </Card>

        {/* Additional diet notes */}
        <Input
          label="Notatki żywieniowe dla AI (opcjonalnie)"
          placeholder="np. Lubię kuchnię włoską, kupuję głównie w Lidlu, jem 4 posiłki dziennie"
          value={dietNotes}
          onChangeText={setDietNotes}
          multiline
          fontSize={15}
        />

        {errorMessage ? (
          <View className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3">
            <Text className="text-sm font-medium text-red-300">{errorMessage}</Text>
          </View>
        ) : null}

        <Button
          title="Zapisz cele i preferencje"
          size="lg"
          loading={saving}
          onPress={() => void handleSave()}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function DietGoalsModal({ visible, profile, onClose, onSaved }: DietGoalsModalProps) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {visible ? <DietGoalsBody profile={profile} onClose={onClose} onSaved={onSaved} /> : null}
    </Modal>
  );
}

import { Check, Heart, X } from 'lucide-react-native';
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
import { formatNumber, parseDecimal, sanitizeDecimalInput } from '@/lib/format';
import { hapticSelection, hapticSuccess, hapticWarning } from '@/lib/haptics';
import { buildEatenAtForDate, roundMacro } from '@/lib/nutrition';
import { describeError, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { Meal, MealSource } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';

export interface ManualMealInitial {
  meal?: Meal | null;
  prefillName?: string;
  prefillBarcode?: string | null;
  prefillSource?: MealSource;
}

interface ManualMealModalProps {
  visible: boolean;
  targetDate: Date;
  initial?: ManualMealInitial | null;
  onClose: () => void;
  onSaved: () => void;
}

const PORTION_MULTIPLIERS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

const toEditable = (n: number | null | undefined) =>
  n == null ? '' : String(roundMacro(Number(n))).replace('.', ',');

function ManualMealBody({
  targetDate,
  initial,
  onClose,
  onSaved,
}: Omit<ManualMealModalProps, 'visible'>) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const editingMeal = initial?.meal ?? null;

  const baseMacros = editingMeal
    ? {
        kcal: Number(editingMeal.kcal),
        protein: Number(editingMeal.protein),
        carbs: Number(editingMeal.carbs),
        fat: Number(editingMeal.fat),
      }
    : null;

  const [name, setName] = useState(editingMeal?.name ?? initial?.prefillName ?? '');
  const [kcal, setKcal] = useState(editingMeal ? toEditable(editingMeal.kcal) : '');
  const [protein, setProtein] = useState(editingMeal ? toEditable(editingMeal.protein) : '');
  const [carbs, setCarbs] = useState(editingMeal ? toEditable(editingMeal.carbs) : '');
  const [fat, setFat] = useState(editingMeal ? toEditable(editingMeal.fat) : '');
  const [multiplier, setMultiplier] = useState<number>(1);
  const [saveAsFavorite, setSaveAsFavorite] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const applyMultiplier = (factor: number) => {
    hapticSelection();
    setMultiplier(factor);
    if (!baseMacros) return;
    setKcal(toEditable(baseMacros.kcal * factor));
    setProtein(toEditable(baseMacros.protein * factor));
    setCarbs(toEditable(baseMacros.carbs * factor));
    setFat(toEditable(baseMacros.fat * factor));
  };

  const autoCalcKcal = () => {
    const p = parseDecimal(protein) ?? 0;
    const c = parseDecimal(carbs) ?? 0;
    const f = parseDecimal(fat) ?? 0;
    const sum = Math.round(p * 4 + c * 4 + f * 9);
    hapticSelection();
    setKcal(String(sum));
  };

  const handleSave = async () => {
    setErrorMessage(null);
    if (!user) return;

    const trimmedName = name.trim();
    if (!trimmedName) {
      hapticWarning();
      setErrorMessage('Podaj nazwę posiłku.');
      return;
    }

    const kcalNum = parseDecimal(kcal);
    const pNum = parseDecimal(protein) ?? 0;
    const cNum = parseDecimal(carbs) ?? 0;
    const fNum = parseDecimal(fat) ?? 0;

    const finalKcal =
      kcalNum != null ? roundMacro(kcalNum) : roundMacro(pNum * 4 + cNum * 4 + fNum * 9);

    if (finalKcal <= 0 && pNum <= 0 && cNum <= 0 && fNum <= 0) {
      hapticWarning();
      setErrorMessage('Wpisz kalorie lub makroskładniki posiłku.');
      return;
    }

    setSaving(true);
    try {
      if (editingMeal) {
        const { error } = await supabase
          .from('meals')
          .update({
            name: trimmedName,
            kcal: finalKcal,
            protein: roundMacro(pNum),
            carbs: roundMacro(cNum),
            fat: roundMacro(fNum),
          })
          .eq('id', editingMeal.id);

        if (error) {
          hapticWarning();
          setErrorMessage(describeError(error));
          return;
        }
      } else {
        const source: MealSource = initial?.prefillSource ?? 'manual';
        const { error } = await supabase.from('meals').insert({
          user_id: user.id,
          eaten_at: buildEatenAtForDate(targetDate),
          name: trimmedName,
          source,
          kcal: finalKcal,
          protein: roundMacro(pNum),
          carbs: roundMacro(cNum),
          fat: roundMacro(fNum),
          barcode: initial?.prefillBarcode ?? null,
        });

        if (error) {
          hapticWarning();
          setErrorMessage(describeError(error));
          return;
        }
      }

      if (saveAsFavorite) {
        await supabase.from('favorite_meals').insert({
          user_id: user.id,
          name: trimmedName,
          source: 'favorite',
          kcal: finalKcal,
          protein: roundMacro(pNum),
          carbs: roundMacro(cNum),
          fat: roundMacro(fNum),
        });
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
      <View className="flex-row items-center justify-between border-b border-zinc-900 px-4 pb-3">
        <View>
          <Text className="text-xl font-bold text-zinc-50">
            {editingMeal ? 'Edytuj posiłek' : 'Dodaj posiłek ręcznie'}
          </Text>
          <Text className="text-xs text-zinc-500">
            {initial?.prefillBarcode
              ? `Kod kreskowy: ${initial.prefillBarcode}`
              : 'Wpisz kalorie oraz makroskładniki'}
          </Text>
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
        <Input
          label="Nazwa posiłku"
          placeholder="np. Skyr waniliowy + banan"
          value={name}
          onChangeText={setName}
          autoFocus={!editingMeal}
        />

        {editingMeal ? (
          <View className="gap-2">
            <Text className="text-xs font-semibold text-zinc-400">Przelicz wielkość porcji</Text>
            <View className="flex-row flex-wrap gap-2">
              {PORTION_MULTIPLIERS.map((m) => {
                const selected = multiplier === m;
                return (
                  <Pressable
                    key={m}
                    onPress={() => applyMultiplier(m)}
                    className={
                      selected
                        ? 'h-10 flex-1 items-center justify-center rounded-xl bg-accent'
                        : 'h-10 flex-1 items-center justify-center rounded-xl border border-zinc-800 bg-surface'
                    }
                  >
                    <Text
                      className={
                        selected ? 'text-xs font-extrabold text-black' : 'text-xs font-bold text-zinc-300'
                      }
                    >
                      {formatNumber(m)}x
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        <Card className="gap-3.5">
          <View className="flex-row items-center justify-between">
            <Text className="text-sm font-bold text-zinc-100">Wartości odżywcze</Text>
            <Pressable
              onPress={autoCalcKcal}
              className="rounded-full bg-accent/15 px-3 py-1"
            >
              <Text className="text-xs font-bold text-accent">Przelicz kcal z B/W/T</Text>
            </Pressable>
          </View>

          <Input
            label="Kalorie (kcal)"
            value={kcal}
            onChangeText={(t) => setKcal(sanitizeDecimalInput(t))}
            keyboardType="decimal-pad"
            placeholder="0"
            fontSize={20}
            className="font-extrabold"
          />

          <View className="flex-row gap-2.5">
            <View className="flex-1 gap-1.5">
              <Text className="text-xs font-semibold text-zinc-400">Białko (g)</Text>
              <View className="h-12 justify-center rounded-2xl border border-zinc-800 bg-zinc-950 px-3">
                <BareInput
                  value={protein}
                  onChangeText={(t) => setProtein(sanitizeDecimalInput(t))}
                  keyboardType="decimal-pad"
                  placeholder="0"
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
                  onChangeText={(t) => setCarbs(sanitizeDecimalInput(t))}
                  keyboardType="decimal-pad"
                  placeholder="0"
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
                  onChangeText={(t) => setFat(sanitizeDecimalInput(t))}
                  keyboardType="decimal-pad"
                  placeholder="0"
                  fontSize={17}
                  className="w-full text-center font-extrabold"
                />
              </View>
            </View>
          </View>
        </Card>

        {/* Save to favorites toggle */}
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: saveAsFavorite }}
          onPress={() => {
            hapticSelection();
            setSaveAsFavorite((prev) => !prev);
          }}
          className="flex-row items-center justify-between rounded-2xl border border-zinc-800 bg-surface p-4"
        >
          <View className="flex-row items-center gap-3">
            <Heart
              size={20}
              color={saveAsFavorite ? colors.accent : colors.textMuted}
              fill={saveAsFavorite ? colors.accent : 'transparent'}
            />
            <View>
              <Text className="text-sm font-bold text-zinc-100">Zapisz też w Ulubionych</Text>
              <Text className="text-xs text-zinc-500">Dodasz następnym razem jednym kliknięciem</Text>
            </View>
          </View>
          <View
            className={
              saveAsFavorite
                ? 'h-7 w-7 items-center justify-center rounded-lg bg-accent'
                : 'h-7 w-7 rounded-lg border border-zinc-700 bg-zinc-950'
            }
          >
            {saveAsFavorite ? <Check size={16} color="#000000" strokeWidth={3} /> : null}
          </View>
        </Pressable>

        {errorMessage ? (
          <View className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3">
            <Text className="text-sm font-medium text-red-300">{errorMessage}</Text>
          </View>
        ) : null}

        <Button
          title={editingMeal ? 'Zapisz zmiany' : 'Dodaj posiłek'}
          size="lg"
          loading={saving}
          onPress={() => void handleSave()}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function ManualMealModal({
  visible,
  targetDate,
  initial,
  onClose,
  onSaved,
}: ManualMealModalProps) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {visible ? (
        <ManualMealBody
          targetDate={targetDate}
          initial={initial}
          onClose={onClose}
          onSaved={onSaved}
        />
      ) : null}
    </Modal>
  );
}

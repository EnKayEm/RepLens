import { ChevronLeft, ChevronRight, X } from 'lucide-react-native';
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
import { dayKey, formatDateLong, parseDecimal, sanitizeDecimalInput } from '@/lib/format';
import { hapticSelection, hapticSuccess, hapticWarning } from '@/lib/haptics';
import { addDays } from '@/lib/nutrition';
import { describeError, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { BiologicalSex, BodyMetric } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';

interface BodyMeasurementsModalProps {
  visible: boolean;
  sex: BiologicalSex;
  editingEntry?: BodyMetric | null;
  onClose: () => void;
  onSaved: () => void;
}

const fmtInit = (val: number | null | undefined) =>
  val != null && Number.isFinite(val) ? String(val).replace('.', ',') : '';

function parseDateSafe(yyyyMmDd: string): Date {
  const [y, m, d] = yyyyMmDd.split('-').map((n) => Number.parseInt(n, 10));
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d);
}

function BodyMeasurementsBody({
  sex,
  editingEntry,
  onClose,
  onSaved,
}: Omit<BodyMeasurementsModalProps, 'visible'>) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  const [measuredDate, setMeasuredDate] = useState(
    editingEntry?.measured_date ?? dayKey(new Date()),
  );
  const [weightKg, setWeightKg] = useState(fmtInit(editingEntry?.weight_kg));
  const [waistCm, setWaistCm] = useState(fmtInit(editingEntry?.waist_cm));
  const [neckCm, setNeckCm] = useState(fmtInit(editingEntry?.neck_cm));
  const [hipsCm, setHipsCm] = useState(fmtInit(editingEntry?.hips_cm));
  const [chestCm, setChestCm] = useState(fmtInit(editingEntry?.chest_cm));
  const [bicepCm, setBicepCm] = useState(fmtInit(editingEntry?.bicep_cm));
  const [thighCm, setThighCm] = useState(fmtInit(editingEntry?.thigh_cm));
  const [notes, setNotes] = useState(editingEntry?.notes ?? '');

  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const shiftDate = (delta: number) => {
    hapticSelection();
    const next = addDays(parseDateSafe(measuredDate), delta);
    setMeasuredDate(dayKey(next));
  };

  const handleSave = async () => {
    setErrorMessage(null);
    if (!user) return;

    const w = parseDecimal(weightKg);
    const waist = parseDecimal(waistCm);
    const neck = parseDecimal(neckCm);
    const hips = parseDecimal(hipsCm);
    const chest = parseDecimal(chestCm);
    const bicep = parseDecimal(bicepCm);
    const thigh = parseDecimal(thighCm);

    if (
      w == null &&
      waist == null &&
      neck == null &&
      hips == null &&
      chest == null &&
      bicep == null &&
      thigh == null
    ) {
      hapticWarning();
      setErrorMessage('Wpisz co najmniej wagę lub jeden obwód ciała.');
      return;
    }

    const checks: [number | null, number, number, string][] = [
      [w, 20, 400, 'Waga musi mieścić się w zakresie 20–400 kg.'],
      [waist, 30, 250, 'Obwód talii musi mieścić się w zakresie 30–250 cm.'],
      [neck, 15, 80, 'Obwód szyi musi mieścić się w zakresie 15–80 cm.'],
      [hips, 40, 250, 'Obwód bioder musi mieścić się w zakresie 40–250 cm.'],
      [chest, 40, 250, 'Obwód klatki musi mieścić się w zakresie 40–250 cm.'],
      [bicep, 10, 80, 'Obwód bicepsa musi mieścić się w zakresie 10–80 cm.'],
      [thigh, 20, 120, 'Obwód uda musi mieścić się w zakresie 20–120 cm.'],
    ];

    for (const [val, min, max, msg] of checks) {
      if (val != null && (val < min || val > max)) {
        hapticWarning();
        setErrorMessage(msg);
        return;
      }
    }

    const round1 = (n: number | null) => (n == null ? null : Math.round(n * 10) / 10);
    const round2 = (n: number | null) => (n == null ? null : Math.round(n * 100) / 100);

    const payload = {
      user_id: user.id,
      measured_date: measuredDate,
      measured_at: measuredDate,
      weight_kg: round2(w),
      waist_cm: round1(waist),
      neck_cm: round1(neck),
      hips_cm: round1(hips),
      chest_cm: round1(chest),
      bicep_cm: round1(bicep),
      biceps_cm: round1(bicep),
      thigh_cm: round1(thigh),
      notes: notes.trim() || null,
    };

    setSaving(true);
    try {
      const { error } = editingEntry
        ? await supabase.from('body_metrics').update(payload).eq('id', editingEntry.id)
        : await supabase.from('body_metrics').insert(payload);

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

  const isToday = measuredDate === dayKey(new Date());

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ paddingTop: Math.max(insets.top, 16), paddingBottom: Math.max(insets.bottom, 16) }}
      className="flex-1 bg-bg"
    >
      <View className="flex-row items-center justify-between border-b border-zinc-900 px-4 pb-3">
        <View>
          <Text className="text-xl font-bold text-zinc-50">
            {editingEntry ? 'Edytuj pomiar ciała' : 'Pełne pomiary ciała'}
          </Text>
          <Text className="text-xs text-zinc-500">
            Waga oraz obwody (wystarczy wypełnić wybrane pola)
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
        {/* Date picker bar */}
        <View className="flex-row items-center justify-between rounded-2xl border border-zinc-800 bg-surface p-2">
          <Pressable
            onPress={() => shiftDate(-1)}
            className="h-10 w-10 items-center justify-center rounded-xl bg-surface-2"
          >
            <ChevronLeft size={18} color={colors.text} />
          </Pressable>

          <View className="items-center">
            <View className="flex-row items-center gap-2">
              <Text className="text-sm font-extrabold text-zinc-50">
                {formatDateLong(parseDateSafe(measuredDate))}
              </Text>
              {!isToday ? (
                <Pressable
                  onPress={() => {
                    hapticSelection();
                    setMeasuredDate(dayKey(new Date()));
                  }}
                  className="rounded-full bg-accent px-2 py-0.5"
                >
                  <Text className="text-[11px] font-extrabold text-black">Dziś</Text>
                </Pressable>
              ) : null}
            </View>
            <Text className="text-[11px] text-zinc-500">{measuredDate}</Text>
          </View>

          <Pressable
            onPress={() => shiftDate(1)}
            className="h-10 w-10 items-center justify-center rounded-xl bg-surface-2"
          >
            <ChevronRight size={18} color={colors.text} />
          </Pressable>
        </View>

        {/* Weight */}
        <Input
          label="Masa ciała (kg)"
          placeholder="np. 82,4"
          value={weightKg}
          onChangeText={(t) => setWeightKg(sanitizeDecimalInput(t))}
          keyboardType="decimal-pad"
          fontSize={20}
          className="font-extrabold"
        />

        {/* Core Navy BF% circumferences */}
        <Card className="gap-3.5">
          <View>
            <Text className="text-sm font-bold text-zinc-100">
              Kluczowe obwody do WHtR i US Navy BF%
            </Text>
            <Text className="text-xs text-zinc-500">
              Mierz na czczo, luźno bez wciągania brzucha (talia na wysokości pępka)
            </Text>
          </View>

          <View className="flex-row gap-2.5">
            <View className="flex-1 gap-1.5">
              <Text className="text-xs font-semibold text-zinc-300">Talia / pas (cm)</Text>
              <View className="h-12 justify-center rounded-2xl border border-zinc-800 bg-zinc-950 px-3">
                <BareInput
                  value={waistCm}
                  onChangeText={(t) => setWaistCm(sanitizeDecimalInput(t))}
                  keyboardType="decimal-pad"
                  placeholder="83,0"
                  fontSize={17}
                  className="w-full text-center font-extrabold"
                />
              </View>
            </View>

            <View className="flex-1 gap-1.5">
              <Text className="text-xs font-semibold text-zinc-300">Szyja (cm)</Text>
              <View className="h-12 justify-center rounded-2xl border border-zinc-800 bg-zinc-950 px-3">
                <BareInput
                  value={neckCm}
                  onChangeText={(t) => setNeckCm(sanitizeDecimalInput(t))}
                  keyboardType="decimal-pad"
                  placeholder="39,5"
                  fontSize={17}
                  className="w-full text-center font-extrabold"
                />
              </View>
            </View>

            <View className="flex-1 gap-1.5">
              <Text className="text-xs font-semibold text-zinc-300">
                Biodra {sex === 'female' ? '(wym.)' : '(cm)'}
              </Text>
              <View className="h-12 justify-center rounded-2xl border border-zinc-800 bg-zinc-950 px-3">
                <BareInput
                  value={hipsCm}
                  onChangeText={(t) => setHipsCm(sanitizeDecimalInput(t))}
                  keyboardType="decimal-pad"
                  placeholder="98,0"
                  fontSize={17}
                  className="w-full text-center font-extrabold"
                />
              </View>
            </View>
          </View>
        </Card>

        {/* Muscular circumferences */}
        <Card className="gap-3.5">
          <Text className="text-sm font-bold text-zinc-100">Obwody sylwetkowe (opcjonalne)</Text>

          <View className="flex-row gap-2.5">
            <View className="flex-1 gap-1.5">
              <Text className="text-xs font-semibold text-zinc-400">Klatka (cm)</Text>
              <View className="h-12 justify-center rounded-2xl border border-zinc-800 bg-zinc-950 px-3">
                <BareInput
                  value={chestCm}
                  onChangeText={(t) => setChestCm(sanitizeDecimalInput(t))}
                  keyboardType="decimal-pad"
                  placeholder="106"
                  fontSize={16}
                  className="w-full text-center font-bold"
                />
              </View>
            </View>

            <View className="flex-1 gap-1.5">
              <Text className="text-xs font-semibold text-zinc-400">Biceps (cm)</Text>
              <View className="h-12 justify-center rounded-2xl border border-zinc-800 bg-zinc-950 px-3">
                <BareInput
                  value={bicepCm}
                  onChangeText={(t) => setBicepCm(sanitizeDecimalInput(t))}
                  keyboardType="decimal-pad"
                  placeholder="39,5"
                  fontSize={16}
                  className="w-full text-center font-bold"
                />
              </View>
            </View>

            <View className="flex-1 gap-1.5">
              <Text className="text-xs font-semibold text-zinc-400">Udo (cm)</Text>
              <View className="h-12 justify-center rounded-2xl border border-zinc-800 bg-zinc-950 px-3">
                <BareInput
                  value={thighCm}
                  onChangeText={(t) => setThighCm(sanitizeDecimalInput(t))}
                  keyboardType="decimal-pad"
                  placeholder="60,0"
                  fontSize={16}
                  className="w-full text-center font-bold"
                />
              </View>
            </View>
          </View>
        </Card>

        <Input
          label="Notatka (opcjonalnie)"
          placeholder="np. Pomiar rano na czczo po dniu odpoczynku"
          value={notes}
          onChangeText={setNotes}
          multiline
          fontSize={14}
        />

        {errorMessage ? (
          <View className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3">
            <Text className="text-sm font-medium text-red-300">{errorMessage}</Text>
          </View>
        ) : null}

        <Button
          title={editingEntry ? 'Zapisz zmiany' : 'Zapisz pomiar'}
          size="lg"
          loading={saving}
          onPress={() => void handleSave()}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function BodyMeasurementsModal({
  visible,
  sex,
  editingEntry,
  onClose,
  onSaved,
}: BodyMeasurementsModalProps) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {visible ? (
        <BodyMeasurementsBody
          sex={sex}
          editingEntry={editingEntry}
          onClose={onClose}
          onSaved={onSaved}
        />
      ) : null}
    </Modal>
  );
}

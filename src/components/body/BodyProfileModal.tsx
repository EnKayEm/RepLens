import { X } from 'lucide-react-native';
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

import { Button, Card, Input } from '@/components/ui';
import {
  parseDecimal,
  parseInteger,
  sanitizeDecimalInput,
  sanitizeIntegerInput,
} from '@/lib/format';
import { resolveProfileHeightCm, resolveProfileSex } from '@/lib/bodyMetrics';
import { hapticSelection, hapticSuccess, hapticWarning } from '@/lib/haptics';
import { describeError, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { BiologicalSex, UserProfile } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';

interface BodyProfileModalProps {
  visible: boolean;
  profile: UserProfile | null;
  onClose: () => void;
  onSaved: () => void;
}

function BodyProfileBody({
  profile,
  onClose,
  onSaved,
}: Omit<BodyProfileModalProps, 'visible'>) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  const initialHeight = resolveProfileHeightCm(profile);
  const [heightCm, setHeightCm] = useState(
    initialHeight != null ? String(initialHeight).replace('.', ',') : '',
  );
  const [sex, setSex] = useState<BiologicalSex>(resolveProfileSex(profile));
  const [birthYear, setBirthYear] = useState(
    profile?.birth_year ? String(profile.birth_year) : '',
  );
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSave = async () => {
    setErrorMessage(null);
    if (!user) return;

    const parsedHeight = parseDecimal(heightCm);
    if (!parsedHeight || parsedHeight < 80 || parsedHeight > 260) {
      hapticWarning();
      setErrorMessage('Podaj prawidłowy wzrost w centymetrach (80–260 cm).');
      return;
    }

    const parsedYear = parseInteger(birthYear);
    const currentYear = new Date().getFullYear();
    if (
      birthYear.trim() !== '' &&
      (!parsedYear || parsedYear < 1920 || parsedYear > currentYear)
    ) {
      hapticWarning();
      setErrorMessage(`Podaj prawidłowy rok urodzenia (1920–${currentYear}).`);
      return;
    }

    setSaving(true);
    try {
      const { error } = await supabase.from('user_profile').upsert(
        {
          user_id: user.id,
          height_cm: Math.round(parsedHeight * 10) / 10,
          sex,
          gender: sex,
          birth_year: parsedYear,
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
      <View className="flex-row items-center justify-between border-b border-zinc-900 px-4 pb-3">
        <View>
          <Text className="text-xl font-bold text-zinc-50">Parametry profilu</Text>
          <Text className="text-xs text-zinc-500">
            Dane używane przez kalkulatory WHtR, US Navy BF% oraz FFMI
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
          label="Wzrost (cm)"
          placeholder="np. 180 lub 178,5"
          value={heightCm}
          onChangeText={(t) => setHeightCm(sanitizeDecimalInput(t))}
          keyboardType="decimal-pad"
          fontSize={18}
          className="font-extrabold"
          autoFocus={!initialHeight}
        />

        <Card className="gap-2.5">
          <Text className="text-sm font-bold text-zinc-200">
            Płeć biologiczna (do wzoru US Navy BF%)
          </Text>
          <View className="flex-row gap-2.5">
            {(
              [
                { value: 'male', label: 'Mężczyzna' },
                { value: 'female', label: 'Kobieta' },
              ] as const
            ).map((opt) => {
              const active = sex === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => {
                    hapticSelection();
                    setSex(opt.value);
                  }}
                  className={
                    active
                      ? 'h-12 flex-1 items-center justify-center rounded-2xl bg-accent'
                      : 'h-12 flex-1 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-950'
                  }
                >
                  <Text
                    className={
                      active ? 'text-sm font-extrabold text-black' : 'text-sm font-semibold text-zinc-300'
                    }
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Card>

        <Input
          label="Rok urodzenia (opcjonalnie)"
          placeholder="np. 1998"
          value={birthYear}
          onChangeText={(t) => setBirthYear(sanitizeIntegerInput(t, 4))}
          keyboardType="number-pad"
        />

        {errorMessage ? (
          <View className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3">
            <Text className="text-sm font-medium text-red-300">{errorMessage}</Text>
          </View>
        ) : null}

        <Button
          title="Zapisz parametry profilu"
          size="lg"
          loading={saving}
          onPress={() => void handleSave()}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function BodyProfileModal({ visible, profile, onClose, onSaved }: BodyProfileModalProps) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {visible ? <BodyProfileBody profile={profile} onClose={onClose} onSaved={onSaved} /> : null}
    </Modal>
  );
}

import * as ImagePicker from 'expo-image-picker';
import {
  ArrowLeft,
  Camera,
  Check,
  Heart,
  Image as ImageIcon,
  Info,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react-native';
import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge, BareInput, Button, Card, Input } from '@/components/ui';
import { formatNumber, parseDecimal, sanitizeDecimalInput } from '@/lib/format';
import { hapticImpact, hapticSelection, hapticSuccess, hapticWarning } from '@/lib/haptics';
import {
  analyzeMealWithAi,
  buildEatenAtForDate,
  compressMealPhoto,
  CONFIDENCE_META,
  roundMacro,
  type CompressedPhoto,
} from '@/lib/nutrition';
import { describeError, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { AiAnalyzedMeal } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';

interface AiMealAnalyzerModalProps {
  visible: boolean;
  targetDate: Date;
  onClose: () => void;
  onSaved: () => void;
}

const PORTION_MULTIPLIERS = [0.5, 0.75, 1, 1.25, 1.5] as const;

const toEditable = (n: number) => String(roundMacro(n)).replace('.', ',');

function AiMealAnalyzerBody({
  targetDate,
  onClose,
  onSaved,
}: Omit<AiMealAnalyzerModalProps, 'visible'>) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  // Step 1: Capture & context
  const [photo, setPhoto] = useState<CompressedPhoto | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [textContext, setTextContext] = useState('');
  const [analyzing, setAnalyzing] = useState(false);

  // Step 2: Verification & editable overrides
  const [analysis, setAnalysis] = useState<AiAnalyzedMeal | null>(null);
  const [multiplier, setMultiplier] = useState<number>(1);
  const [mealName, setMealName] = useState('');
  const [kcal, setKcal] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [saveAsFavorite, setSaveAsFavorite] = useState(false);
  const [saving, setSaving] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handlePickImage = async (useCamera: boolean) => {
    setErrorMessage(null);
    hapticSelection();

    try {
      if (useCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          hapticWarning();
          setErrorMessage(
            'Brak dostępu do aparatu. Włącz uprawnienia aparatu dla RepLens w Ustawieniach iOS.',
          );
          return;
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          hapticWarning();
          setErrorMessage(
            'Brak dostępu do galerii zdjęć. Włącz uprawnienia w Ustawieniach iOS.',
          );
          return;
        }
      }

      const result = useCamera
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: ['images'],
            quality: 0.9,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            quality: 0.9,
          });

      if (result.canceled || !result.assets?.[0]) return;

      const asset = result.assets[0];
      setCompressing(true);
      const compressed = await compressMealPhoto(asset.uri, asset.width);
      setPhoto(compressed);
      hapticSuccess();
    } catch (err) {
      hapticWarning();
      setErrorMessage(describeError(err));
    } finally {
      setCompressing(false);
    }
  };

  const handleAnalyze = async () => {
    setErrorMessage(null);
    if (!photo && !textContext.trim()) {
      hapticWarning();
      setErrorMessage('Zrób zdjęcie posiłku, wybierz z galerii lub wpisz opis tekstowy.');
      return;
    }

    hapticImpact();
    setAnalyzing(true);
    try {
      const data = await analyzeMealWithAi({
        imageBase64: photo?.base64,
        mimeType: photo?.mimeType,
        textContext: textContext.trim() || undefined,
      });

      setAnalysis(data);
      setMultiplier(1);
      setMealName(data.meal_name);
      setKcal(toEditable(data.total.kcal));
      setProtein(toEditable(data.total.protein));
      setCarbs(toEditable(data.total.carbs));
      setFat(toEditable(data.total.fat));
      hapticSuccess();
    } catch (err) {
      hapticWarning();
      setErrorMessage(describeError(err));
    } finally {
      setAnalyzing(false);
    }
  };

  const applyMultiplier = (factor: number) => {
    if (!analysis) return;
    hapticSelection();
    setMultiplier(factor);
    setKcal(toEditable(analysis.total.kcal * factor));
    setProtein(toEditable(analysis.total.protein * factor));
    setCarbs(toEditable(analysis.total.carbs * factor));
    setFat(toEditable(analysis.total.fat * factor));
  };

  const handleSaveMeal = async () => {
    setErrorMessage(null);
    if (!user || !analysis) return;

    const trimmedName = mealName.trim();
    if (!trimmedName) {
      hapticWarning();
      setErrorMessage('Podaj nazwę posiłku.');
      return;
    }

    const finalKcal = roundMacro(parseDecimal(kcal) ?? 0);
    const finalProtein = roundMacro(parseDecimal(protein) ?? 0);
    const finalCarbs = roundMacro(parseDecimal(carbs) ?? 0);
    const finalFat = roundMacro(parseDecimal(fat) ?? 0);

    const scaledItems = (analysis.items ?? []).map((item) => ({
      name: item.name,
      estimated_grams: Math.round(item.estimated_grams * multiplier),
      kcal: roundMacro(item.kcal * multiplier),
      protein: roundMacro(item.protein * multiplier),
      carbs: roundMacro(item.carbs * multiplier),
      fat: roundMacro(item.fat * multiplier),
    }));

    setSaving(true);
    try {
      const { error } = await supabase.from('meals').insert({
        user_id: user.id,
        eaten_at: buildEatenAtForDate(targetDate),
        name: trimmedName,
        source: 'ai_photo',
        kcal: finalKcal,
        protein: finalProtein,
        carbs: finalCarbs,
        fat: finalFat,
        items: scaledItems,
        raw_input: textContext.trim() || (photo ? '[Zdjęcie posiłku]' : null),
        ai_notes: analysis.notes || null,
        confidence: analysis.confidence,
      });

      if (error) {
        hapticWarning();
        setErrorMessage(describeError(error));
        return;
      }

      if (saveAsFavorite) {
        await supabase.from('favorite_meals').insert({
          user_id: user.id,
          name: trimmedName,
          source: 'favorite',
          kcal: finalKcal,
          protein: finalProtein,
          carbs: finalCarbs,
          fat: finalFat,
          items: scaledItems,
          raw_input: textContext.trim() || null,
          ai_notes: analysis.notes || null,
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
      {/* Modal header */}
      <View className="flex-row items-center justify-between border-b border-zinc-900 px-4 pb-3">
        <View className="flex-1 flex-row items-center gap-2.5 pr-2">
          {analysis ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Wróć do zdjęcia i opisu"
              onPress={() => {
                hapticSelection();
                setAnalysis(null);
                setErrorMessage(null);
              }}
              className="h-10 w-10 items-center justify-center rounded-full bg-surface-2"
            >
              <ArrowLeft size={18} color={colors.text} />
            </Pressable>
          ) : null}
          <View className="flex-1">
            <Text className="text-xl font-bold text-zinc-50">
              {analysis ? 'Weryfikacja analizy AI' : 'Analiza posiłku AI'}
            </Text>
            <Text className="text-xs text-zinc-500">
              {analysis
                ? 'Sprawdź składniki, dopasuj porcję i zapisz'
                : 'Gemini 3.5 Flash Lite · zdjęcie, opis lub oba naraz'}
            </Text>
          </View>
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

      {!analysis ? (
        /* -------------------------- STEP 1: INPUT ------------------------- */
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 16 }}
        >
          {/* Camera / Gallery picker */}
          {photo ? (
            <Card className="gap-3 p-3">
              <View className="overflow-hidden rounded-2xl bg-zinc-950">
                <Image
                  source={{ uri: photo.uri }}
                  style={{ width: '100%', height: 220 }}
                  resizeMode="cover"
                />
              </View>
              <View className="flex-row items-center justify-between">
                <Badge
                  label={`Skompresowano: ${photo.width}×${photo.height}px (~${photo.approxKb} KB)`}
                  tone="accent"
                />
                <Pressable
                  onPress={() => {
                    hapticSelection();
                    setPhoto(null);
                  }}
                  className="flex-row items-center gap-1.5 rounded-xl bg-red-500/15 px-3 py-1.5"
                >
                  <Trash2 size={14} color={colors.danger} />
                  <Text className="text-xs font-bold text-red-400">Usuń zdjęcie</Text>
                </Pressable>
              </View>
            </Card>
          ) : (
            <Card className="gap-3">
              <Text className="text-sm font-bold text-zinc-100">
                1. Zdjęcie posiłku (opcjonalne)
              </Text>
              {compressing ? (
                <View className="items-center gap-2 py-6">
                  <ActivityIndicator color={colors.accent} />
                  <Text className="text-xs text-zinc-400">Kompresja zdjęcia do 1024px…</Text>
                </View>
              ) : (
                <View className="flex-row gap-3">
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void handlePickImage(true)}
                    className="h-24 flex-1 items-center justify-center gap-2 rounded-2xl border border-accent/40 bg-accent/10 active:opacity-75"
                  >
                    <Camera size={26} color={colors.accent} />
                    <Text className="text-sm font-bold text-accent">Zrób zdjęcie</Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void handlePickImage(false)}
                    className="h-24 flex-1 items-center justify-center gap-2 rounded-2xl border border-zinc-800 bg-zinc-950 active:opacity-75"
                  >
                    <ImageIcon size={26} color={colors.text} />
                    <Text className="text-sm font-bold text-zinc-200">Z galerii</Text>
                  </Pressable>
                </View>
              )}
            </Card>
          )}

          {/* Optional or standalone text context */}
          <Card className="gap-2.5">
            <Text className="text-sm font-bold text-zinc-100">
              {photo
                ? '2. Kontekst dla AI (opcjonalny, ma priorytet nad zdjęciem)'
                : '2. Opis posiłku (możesz analizować sam tekst bez zdjęcia)'}
            </Text>
            <Input
              multiline
              value={textContext}
              onChangeText={setTextContext}
              placeholder="np. 200g fileta z kurczaka z Air Fryera bez oleju, 80g ryżu basmati, sos zero"
              hint="Podane tutaj gramatury i informacja o tłuszczu mają pierwszeństwo przed samym zdjęciem."
            />
          </Card>

          {errorMessage ? (
            <View className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3">
              <Text className="text-sm font-medium text-red-300">{errorMessage}</Text>
            </View>
          ) : null}

          <Button
            title={analyzing ? 'Analizuję w Gemini AI…' : 'Analizuj posiłek z AI'}
            size="lg"
            icon={Sparkles}
            loading={analyzing}
            disabled={compressing}
            onPress={() => void handleAnalyze()}
          />
        </ScrollView>
      ) : (
        /* ---------------------- STEP 2: VERIFICATION ---------------------- */
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 14 }}
        >
          {/* Confidence & AI Notes */}
          <Card className="gap-2.5 border-accent/30 bg-accent/10">
            <View className="flex-row items-center justify-between">
              <Badge
                label={CONFIDENCE_META[analysis.confidence]?.label ?? 'Analiza AI'}
                tone={CONFIDENCE_META[analysis.confidence]?.tone ?? 'accent'}
              />
              {photo ? (
                <Text className="text-xs font-medium text-zinc-400">~{photo.approxKb} KB JPEG</Text>
              ) : null}
            </View>
            {analysis.notes ? (
              <View className="flex-row items-start gap-2">
                <Info size={15} color={colors.accent} />
                <Text className="flex-1 text-xs leading-5 text-zinc-200">{analysis.notes}</Text>
              </View>
            ) : null}
          </Card>

          {/* Editable meal name */}
          <Input
            label="Nazwa posiłku"
            value={mealName}
            onChangeText={setMealName}
            placeholder="Nazwa posiłku"
          />

          {/* Live portion multiplier */}
          <View className="gap-2">
            <Text className="text-xs font-bold uppercase tracking-wider text-zinc-500">
              Mnożnik zjedzonej porcji
            </Text>
            <View className="flex-row gap-2">
              {PORTION_MULTIPLIERS.map((factor) => {
                const active = multiplier === factor;
                return (
                  <Pressable
                    key={factor}
                    onPress={() => applyMultiplier(factor)}
                    className={
                      active
                        ? 'h-11 flex-1 items-center justify-center rounded-xl bg-accent'
                        : 'h-11 flex-1 items-center justify-center rounded-xl border border-zinc-800 bg-surface'
                    }
                  >
                    <Text
                      className={
                        active ? 'text-xs font-extrabold text-black' : 'text-xs font-bold text-zinc-300'
                      }
                    >
                      {formatNumber(factor)}x
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Editable macro totals */}
          <Card className="gap-3">
            <Text className="text-sm font-bold text-zinc-100">
              Podsumowanie makro (możesz ręcznie skorygować)
            </Text>

            <Input
              label="Kalorie (kcal)"
              value={kcal}
              onChangeText={(t) => setKcal(sanitizeDecimalInput(t))}
              keyboardType="decimal-pad"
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
                    fontSize={17}
                    className="w-full text-center font-extrabold"
                  />
                </View>
              </View>
            </View>
          </Card>

          {/* Detected ingredients breakdown */}
          {analysis.items && analysis.items.length > 0 ? (
            <Card className="gap-2.5">
              <Text className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                Rozpoznane składniki ({analysis.items.length})
              </Text>
              {analysis.items.map((item, idx) => (
                <View
                  key={`${item.name}-${idx}`}
                  className="flex-row items-center justify-between rounded-xl bg-zinc-950 px-3 py-2.5"
                >
                  <View className="flex-1 pr-2">
                    <Text className="text-sm font-bold text-zinc-100">{item.name}</Text>
                    <Text className="text-xs text-zinc-500">
                      ~{Math.round(item.estimated_grams * multiplier)} g · B:{' '}
                      {formatNumber(item.protein * multiplier, 1)}g · W:{' '}
                      {formatNumber(item.carbs * multiplier, 1)}g · T:{' '}
                      {formatNumber(item.fat * multiplier, 1)}g
                    </Text>
                  </View>
                  <Text className="text-sm font-extrabold text-accent">
                    {Math.round(item.kcal * multiplier)} kcal
                  </Text>
                </View>
              ))}
            </Card>
          ) : null}

          {/* Save to favorites checkbox */}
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
              <Text className="text-sm font-bold text-zinc-100">Zapisz też w Ulubionych</Text>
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
            title="Zapisz posiłek"
            size="lg"
            loading={saving}
            onPress={() => void handleSaveMeal()}
          />
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

export function AiMealAnalyzerModal({
  visible,
  targetDate,
  onClose,
  onSaved,
}: AiMealAnalyzerModalProps) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {visible ? (
        <AiMealAnalyzerBody targetDate={targetDate} onClose={onClose} onSaved={onSaved} />
      ) : null}
    </Modal>
  );
}

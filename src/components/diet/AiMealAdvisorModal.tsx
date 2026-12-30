import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Heart,
  Plus,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react-native';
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

import { Badge, BareInput, Button, Card, Input } from '@/components/ui';
import { formatNumber, parseInteger, sanitizeIntegerInput } from '@/lib/format';
import { hapticImpact, hapticSelection, hapticSuccess, hapticWarning } from '@/lib/haptics';
import {
  buildEatenAtForDate,
  roundMacro,
  suggestMealsWithAi,
} from '@/lib/nutrition';
import { describeError, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { AiMealSuggestion, DietaryPreferences, MacroTotals } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';

interface AiMealAdvisorModalProps {
  visible: boolean;
  targetDate: Date;
  remaining: MacroTotals;
  dietaryPreferences: DietaryPreferences;
  onClose: () => void;
  onMealLogged: () => void;
}

const ADVISOR_CHIPS = [
  'Na szybko (<15 min)',
  'Wysokobiałkowe',
  'Na słodko',
  'Na słono',
  'Air Fryer',
  'Bez gotowania',
  'Obiad',
  'Przekąska',
] as const;

const TIME_LIMITS: { label: string; minutes: number | null }[] = [
  { label: 'Do 10 min', minutes: 10 },
  { label: 'Do 15 min', minutes: 15 },
  { label: 'Do 30 min', minutes: 30 },
  { label: 'Dowolny czas', minutes: null },
];

function AiMealAdvisorBody({
  targetDate,
  remaining,
  dietaryPreferences,
  onClose,
  onMealLogged,
}: Omit<AiMealAdvisorModalProps, 'visible'>) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  const [overrideOpen, setOverrideOpen] = useState(false);
  const [customKcal, setCustomKcal] = useState(String(Math.max(150, Math.round(remaining.kcal))));
  const [customProtein, setCustomProtein] = useState(
    String(Math.max(0, Math.round(remaining.protein))),
  );

  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [maxMinutes, setMaxMinutes] = useState<number | null>(null);
  const [cravingText, setCravingText] = useState('');

  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<AiMealSuggestion[]>([]);
  const [expandedIndex, setExpandedIndex] = useState<number | null>(0);
  const [loggedIndices, setLoggedIndices] = useState<number[]>([]);
  const [favoritedIndices, setFavoritedIndices] = useState<number[]>([]);
  const [busyIndex, setBusyIndex] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const effectiveRemaining: MacroTotals = overrideOpen
    ? {
        kcal: parseInteger(customKcal) ?? Math.max(150, Math.round(remaining.kcal)),
        protein: parseInteger(customProtein) ?? Math.max(0, Math.round(remaining.protein)),
        carbs: Math.max(0, Math.round(remaining.carbs)),
        fat: Math.max(0, Math.round(remaining.fat)),
      }
    : {
        kcal: Math.max(0, Math.round(remaining.kcal)),
        protein: Math.max(0, Math.round(remaining.protein)),
        carbs: Math.max(0, Math.round(remaining.carbs)),
        fat: Math.max(0, Math.round(remaining.fat)),
      };

  const toggleTag = (tag: string) => {
    hapticSelection();
    setSelectedTags((prev) => {
      const has = prev.includes(tag);
      const next = has ? prev.filter((t) => t !== tag) : [...prev, tag];
      if (!has && tag === 'Na szybko (<15 min)' && maxMinutes == null) {
        setMaxMinutes(15);
      }
      return next;
    });
  };

  const handleGenerate = async () => {
    setErrorMessage(null);
    hapticImpact();
    setLoading(true);
    try {
      const effectiveMaxMinutes =
        maxMinutes ?? (selectedTags.includes('Na szybko (<15 min)') ? 15 : undefined);

      const result = await suggestMealsWithAi({
        remaining: effectiveRemaining,
        cravingText: cravingText.trim() || undefined,
        tags: selectedTags,
        maxMinutes: effectiveMaxMinutes,
        dietaryPreferences,
      });

      setSuggestions(result);
      setExpandedIndex(0);
      setLoggedIndices([]);
      setFavoritedIndices([]);
      hapticSuccess();
    } catch (err) {
      hapticWarning();
      setErrorMessage(describeError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleLogSuggestion = async (item: AiMealSuggestion, index: number) => {
    if (!user || loggedIndices.includes(index)) return;
    setBusyIndex(index);
    setErrorMessage(null);
    try {
      const { error } = await supabase.from('meals').insert({
        user_id: user.id,
        eaten_at: buildEatenAtForDate(targetDate),
        name: item.name,
        source: 'ai_suggestion',
        kcal: roundMacro(item.kcal),
        protein: roundMacro(item.protein),
        carbs: roundMacro(item.carbs),
        fat: roundMacro(item.fat),
        raw_input: cravingText.trim() || selectedTags.join(', ') || null,
        ai_notes: `${item.why_it_fits}\nSkładniki: ${item.ingredients.join(', ')}`,
      });

      if (error) {
        hapticWarning();
        setErrorMessage(describeError(error));
        return;
      }

      hapticSuccess();
      setLoggedIndices((prev) => [...prev, index]);
      onMealLogged();
    } finally {
      setBusyIndex(null);
    }
  };

  const handleFavoriteSuggestion = async (item: AiMealSuggestion, index: number) => {
    if (!user || favoritedIndices.includes(index)) return;
    hapticSelection();
    const { error } = await supabase.from('favorite_meals').insert({
      user_id: user.id,
      name: item.name,
      source: 'ai_suggestion',
      kcal: roundMacro(item.kcal),
      protein: roundMacro(item.protein),
      carbs: roundMacro(item.carbs),
      fat: roundMacro(item.fat),
      ai_notes: `Składniki: ${item.ingredients.join(', ')}\nPrzepis: ${item.steps.join(' ')}`,
    });

    if (error) {
      hapticWarning();
      setErrorMessage(describeError(error));
      return;
    }

    hapticSuccess();
    setFavoritedIndices((prev) => [...prev, index]);
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ paddingTop: Math.max(insets.top, 16), paddingBottom: Math.max(insets.bottom, 16) }}
      className="flex-1 bg-bg"
    >
      {/* Header */}
      <View className="flex-row items-center justify-between border-b border-zinc-900 px-4 pb-3">
        <View className="flex-1 pr-2">
          <Text className="text-xl font-bold text-zinc-50">Na co masz dziś ochotę?</Text>
          <Text className="text-xs text-zinc-500">
            3 propozycje Gemini AI dopasowane do Twoich pozostałych makro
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
        contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 14 }}
      >
        {/* Remaining macro budget card + override toggle */}
        <Card className="gap-3 border-accent/30 bg-accent/10">
          <View className="flex-row items-center justify-between">
            <View>
              <Text className="text-xs font-bold uppercase tracking-wider text-accent">
                {overrideOpen ? 'Ręczny budżet posiłku' : 'Pozostało na dziś'}
              </Text>
              <Text className="mt-0.5 text-lg font-extrabold text-zinc-50">
                {effectiveRemaining.kcal} kcal · B: {effectiveRemaining.protein}g · W:{' '}
                {effectiveRemaining.carbs}g · T: {effectiveRemaining.fat}g
              </Text>
            </View>

            <Pressable
              onPress={() => {
                hapticSelection();
                setOverrideOpen((prev) => !prev);
              }}
              className="flex-row items-center gap-1.5 rounded-xl bg-zinc-950/80 px-3 py-2"
            >
              <SlidersHorizontal size={14} color={colors.accent} />
              <Text className="text-xs font-bold text-accent">
                {overrideOpen ? 'Auto' : 'Nadpisz'}
              </Text>
            </Pressable>
          </View>

          {overrideOpen ? (
            <View className="flex-row gap-2.5 pt-1">
              <View className="flex-1 gap-1">
                <Text className="text-xs font-medium text-zinc-300">Limit kcal posiłku</Text>
                <View className="h-11 justify-center rounded-xl border border-zinc-700 bg-zinc-950 px-3">
                  <BareInput
                    value={customKcal}
                    onChangeText={(t) => setCustomKcal(sanitizeIntegerInput(t, 4))}
                    keyboardType="number-pad"
                    placeholder="600"
                    fontSize={16}
                    className="w-full font-extrabold"
                  />
                </View>
              </View>
              <View className="flex-1 gap-1">
                <Text className="text-xs font-medium text-zinc-300">Cel białka (g)</Text>
                <View className="h-11 justify-center rounded-xl border border-zinc-700 bg-zinc-950 px-3">
                  <BareInput
                    value={customProtein}
                    onChangeText={(t) => setCustomProtein(sanitizeIntegerInput(t, 3))}
                    keyboardType="number-pad"
                    placeholder="45"
                    fontSize={16}
                    className="w-full font-extrabold"
                  />
                </View>
              </View>
            </View>
          ) : null}

          {dietaryPreferences.allergies.length > 0 ||
          dietaryPreferences.disliked_foods.length > 0 ? (
            <Text className="text-xs text-zinc-300">
              Aktywne wykluczenia AI:{' '}
              {[...dietaryPreferences.allergies, ...dietaryPreferences.disliked_foods].join(', ')}
            </Text>
          ) : null}
        </Card>

        {/* Quick craving chips */}
        <View className="gap-2">
          <Text className="text-xs font-bold uppercase tracking-wider text-zinc-500">
            Szybkie filtry
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {ADVISOR_CHIPS.map((chip) => {
              const selected = selectedTags.includes(chip);
              return (
                <Pressable
                  key={chip}
                  onPress={() => toggleTag(chip)}
                  className={
                    selected
                      ? 'rounded-full border border-accent bg-accent px-3.5 py-2'
                      : 'rounded-full border border-zinc-800 bg-surface px-3.5 py-2'
                  }
                >
                  <Text
                    className={
                      selected ? 'text-xs font-bold text-black' : 'text-xs font-semibold text-zinc-300'
                    }
                  >
                    {chip}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Prep time filter */}
        <View className="gap-2">
          <Text className="text-xs font-bold uppercase tracking-wider text-zinc-500">
            Maksymalny czas przygotowania
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {TIME_LIMITS.map((opt) => {
              const active = maxMinutes === opt.minutes;
              return (
                <Pressable
                  key={opt.label}
                  onPress={() => {
                    hapticSelection();
                    setMaxMinutes(opt.minutes);
                  }}
                  className={
                    active
                      ? 'rounded-xl bg-zinc-200 px-3 py-2'
                      : 'rounded-xl border border-zinc-800 bg-surface px-3 py-2'
                  }
                >
                  <Text
                    className={
                      active ? 'text-xs font-bold text-black' : 'text-xs font-semibold text-zinc-400'
                    }
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Craving / fridge input */}
        <Input
          label="Twoja zachcianka lub składniki z lodówki (opcjonalnie)"
          placeholder="np. coś z tortillą i kurczakiem, albo: mam skyr, jajka i borówki"
          value={cravingText}
          onChangeText={setCravingText}
        />

        {errorMessage ? (
          <View className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3">
            <Text className="text-sm font-medium text-red-300">{errorMessage}</Text>
          </View>
        ) : null}

        <Button
          title={
            loading
              ? 'Układam 3 propozycje…'
              : suggestions.length > 0
                ? 'Wygeneruj nowe 3 propozycje'
                : 'Zaproponuj 3 posiłki'
          }
          size="lg"
          icon={Sparkles}
          loading={loading}
          onPress={() => void handleGenerate()}
        />

        {/* 3 Suggestion Cards */}
        {suggestions.map((item, idx) => {
          const expanded = expandedIndex === idx;
          const isLogged = loggedIndices.includes(idx);
          const isFavorited = favoritedIndices.includes(idx);

          return (
            <Card key={`${item.name}-${idx}`} className="gap-3">
              {/* Top row */}
              <View className="flex-row items-start justify-between gap-2">
                <View className="flex-1 gap-1">
                  <View className="flex-row flex-wrap items-center gap-2">
                    <Badge label={`Opcja ${idx + 1}`} tone="accent" />
                    <View className="flex-row items-center gap-1 rounded-md bg-zinc-800 px-2 py-0.5">
                      <Clock size={11} color={colors.textMuted} />
                      <Text className="text-xs font-semibold text-zinc-300">
                        {item.prep_time_min} min
                      </Text>
                    </View>
                  </View>
                  <Text className="mt-0.5 text-lg font-extrabold text-zinc-50">{item.name}</Text>
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Zapisz w Ulubionych"
                  onPress={() => void handleFavoriteSuggestion(item, idx)}
                  className="h-11 w-11 items-center justify-center rounded-full bg-surface-2"
                >
                  <Heart
                    size={20}
                    color={isFavorited ? colors.accent : colors.textMuted}
                    fill={isFavorited ? colors.accent : 'transparent'}
                  />
                </Pressable>
              </View>

              {/* Macro summary strip */}
              <View className="flex-row items-center justify-between rounded-2xl bg-zinc-950 px-3.5 py-2.5">
                <Text className="text-base font-extrabold text-accent">
                  {Math.round(item.kcal)} kcal
                </Text>
                <View className="flex-row items-center gap-3">
                  <Text className="text-xs font-bold text-zinc-200">
                    B: {formatNumber(item.protein, 1)}g
                  </Text>
                  <Text className="text-xs font-bold text-zinc-300">
                    W: {formatNumber(item.carbs, 1)}g
                  </Text>
                  <Text className="text-xs font-bold text-zinc-400">
                    T: {formatNumber(item.fat, 1)}g
                  </Text>
                </View>
              </View>

              <Text className="text-xs leading-5 text-zinc-300">{item.why_it_fits}</Text>

              {/* Expandable ingredients & steps */}
              <Pressable
                onPress={() => {
                  hapticSelection();
                  setExpandedIndex(expanded ? null : idx);
                }}
                className="flex-row items-center justify-between rounded-xl bg-surface-2 px-3.5 py-2.5"
              >
                <Text className="text-xs font-bold text-zinc-200">
                  Składniki ({item.ingredients.length}) i przepis ({item.steps.length} kroki)
                </Text>
                {expanded ? (
                  <ChevronUp size={16} color={colors.accent} />
                ) : (
                  <ChevronDown size={16} color={colors.textMuted} />
                )}
              </Pressable>

              {expanded ? (
                <View className="gap-3 rounded-2xl bg-zinc-950 p-3.5">
                  <View className="gap-1">
                    <Text className="text-xs font-bold uppercase tracking-wider text-accent">
                      Składniki
                    </Text>
                    {item.ingredients.map((ing, i) => (
                      <Text key={i} className="text-xs leading-5 text-zinc-200">
                        • {ing}
                      </Text>
                    ))}
                  </View>

                  <View className="gap-1.5">
                    <Text className="text-xs font-bold uppercase tracking-wider text-accent">
                      Przygotowanie
                    </Text>
                    {item.steps.map((step, i) => (
                      <Text key={i} className="text-xs leading-5 text-zinc-300">
                        {i + 1}. {step}
                      </Text>
                    ))}
                  </View>
                </View>
              ) : null}

              <Button
                title={isLogged ? 'Dodano do dziennika ✓' : 'Zjadłem to (+ Dodaj na dziś)'}
                variant={isLogged ? 'secondary' : 'primary'}
                icon={isLogged ? Check : Plus}
                disabled={isLogged}
                loading={busyIndex === idx}
                onPress={() => void handleLogSuggestion(item, idx)}
              />
            </Card>
          );
        })}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function AiMealAdvisorModal({
  visible,
  targetDate,
  remaining,
  dietaryPreferences,
  onClose,
  onMealLogged,
}: AiMealAdvisorModalProps) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {visible ? (
        <AiMealAdvisorBody
          targetDate={targetDate}
          remaining={remaining}
          dietaryPreferences={dietaryPreferences}
          onClose={onClose}
          onMealLogged={onMealLogged}
        />
      ) : null}
    </Modal>
  );
}

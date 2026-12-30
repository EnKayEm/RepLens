import {
  Check,
  Copy,
  Heart,
  History,
  Plus,
  Trash2,
  X,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BareInput, Button, Card, EmptyState, Input } from '@/components/ui';
import {
  formatDayHeading,
  formatNumber,
  formatTime,
  parseDecimal,
  sanitizeDecimalInput,
} from '@/lib/format';
import { hapticSelection, hapticSuccess, hapticWarning } from '@/lib/haptics';
import {
  addDays,
  buildEatenAtForDate,
  getLocalDayBounds,
  roundMacro,
} from '@/lib/nutrition';
import { describeError, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { FavoriteMeal, Meal } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';

interface FavoritesYesterdayModalProps {
  visible: boolean;
  targetDate: Date;
  initialTab?: 'favorites' | 'yesterday';
  onClose: () => void;
  onChanged: () => void;
}

function FavoritesYesterdayBody({
  targetDate,
  initialTab = 'favorites',
  onClose,
  onChanged,
}: Omit<FavoritesYesterdayModalProps, 'visible'>) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  const [tab, setTab] = useState<'favorites' | 'yesterday'>(initialTab);
  const [favorites, setFavorites] = useState<FavoriteMeal[]>([]);
  const [yesterdayMeals, setYesterdayMeals] = useState<Meal[]>([]);
  const [loading, setLoading] = useState(true);

  const [addedFavoriteIds, setAddedFavoriteIds] = useState<string[]>([]);
  const [copiedMealIds, setCopiedMealIds] = useState<string[]>([]);
  const [copyingAll, setCopyingAll] = useState(false);
  const [copiedAllDone, setCopiedAllDone] = useState(false);

  // Inline create favorite form
  const [creatingFav, setCreatingFav] = useState(false);
  const [newName, setNewName] = useState('');
  const [newKcal, setNewKcal] = useState('');
  const [newProtein, setNewProtein] = useState('');
  const [newCarbs, setNewCarbs] = useState('');
  const [newFat, setNewFat] = useState('');
  const [savingFav, setSavingFav] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const yesterdayDate = addDays(targetDate, -1);

  useEffect(() => {
    let active = true;
    (async () => {
      const { startIso, endIso } = getLocalDayBounds(addDays(targetDate, -1));
      const [favRes, yestRes] = await Promise.all([
        supabase
          .from('favorite_meals')
          .select('*')
          .order('use_count', { ascending: false })
          .order('created_at', { ascending: false }),
        supabase
          .from('meals')
          .select('*')
          .gte('eaten_at', startIso)
          .lte('eaten_at', endIso)
          .order('eaten_at', { ascending: true }),
      ]);

      if (!active) return;
      if (favRes.data) setFavorites(favRes.data as FavoriteMeal[]);
      if (yestRes.data) setYesterdayMeals(yestRes.data as Meal[]);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [targetDate]);

  const handleAddFavoriteToDay = async (fav: FavoriteMeal) => {
    if (!user) return;
    setErrorMessage(null);

    const { error } = await supabase.from('meals').insert({
      user_id: user.id,
      eaten_at: buildEatenAtForDate(targetDate),
      name: fav.name,
      source: 'favorite',
      kcal: Number(fav.kcal),
      protein: Number(fav.protein),
      carbs: Number(fav.carbs),
      fat: Number(fav.fat),
      items: fav.items,
      raw_input: fav.raw_input,
      ai_notes: fav.ai_notes,
    });

    if (error) {
      hapticWarning();
      setErrorMessage(describeError(error));
      return;
    }

    await supabase
      .from('favorite_meals')
      .update({
        use_count: (fav.use_count ?? 0) + 1,
        last_used_at: new Date().toISOString(),
      })
      .eq('id', fav.id);

    hapticSuccess();
    setAddedFavoriteIds((prev) => [...prev, fav.id]);
    onChanged();
  };

  const handleDeleteFavorite = (fav: FavoriteMeal) => {
    Alert.alert(
      'Usunąć z ulubionych?',
      `Posiłek „${fav.name}” zostanie usunięty z szablonów 1-Click.`,
      [
        { text: 'Anuluj', style: 'cancel' },
        {
          text: 'Usuń',
          style: 'destructive',
          onPress: () => {
            supabase
              .from('favorite_meals')
              .delete()
              .eq('id', fav.id)
              .then(({ error }) => {
                if (error) {
                  hapticWarning();
                  setErrorMessage(describeError(error));
                  return;
                }
                hapticSuccess();
                setFavorites((prev) => prev.filter((item) => item.id !== fav.id));
              });
          },
        },
      ],
    );
  };

  const handleCreateFavorite = async () => {
    if (!user) return;
    setErrorMessage(null);

    const trimmed = newName.trim();
    if (!trimmed) {
      hapticWarning();
      setErrorMessage('Podaj nazwę ulubionego posiłku.');
      return;
    }

    const p = parseDecimal(newProtein) ?? 0;
    const c = parseDecimal(newCarbs) ?? 0;
    const f = parseDecimal(newFat) ?? 0;
    const k = parseDecimal(newKcal) ?? p * 4 + c * 4 + f * 9;

    if (k <= 0 && p <= 0 && c <= 0 && f <= 0) {
      hapticWarning();
      setErrorMessage('Wpisz kalorie lub makroskładniki.');
      return;
    }

    setSavingFav(true);
    try {
      const { data, error } = await supabase
        .from('favorite_meals')
        .insert({
          user_id: user.id,
          name: trimmed,
          source: 'favorite',
          kcal: roundMacro(k),
          protein: roundMacro(p),
          carbs: roundMacro(c),
          fat: roundMacro(f),
        })
        .select('*')
        .single();

      if (error || !data) {
        hapticWarning();
        setErrorMessage(describeError(error));
        return;
      }

      hapticSuccess();
      setFavorites((prev) => [data as FavoriteMeal, ...prev]);
      setCreatingFav(false);
      setNewName('');
      setNewKcal('');
      setNewProtein('');
      setNewCarbs('');
      setNewFat('');
    } finally {
      setSavingFav(false);
    }
  };

  const copyTimestampToTargetDate = (originalIso: string): string => {
    const src = new Date(originalIso);
    const dst = new Date(
      targetDate.getFullYear(),
      targetDate.getMonth(),
      targetDate.getDate(),
      src.getHours(),
      src.getMinutes(),
      src.getSeconds(),
    );
    return dst.toISOString();
  };

  const handleCopySingleYesterdayMeal = async (meal: Meal) => {
    if (!user) return;
    setErrorMessage(null);

    const { error } = await supabase.from('meals').insert({
      user_id: user.id,
      eaten_at: copyTimestampToTargetDate(meal.eaten_at),
      name: meal.name,
      source: meal.source,
      kcal: Number(meal.kcal),
      protein: Number(meal.protein),
      carbs: Number(meal.carbs),
      fat: Number(meal.fat),
      items: meal.items,
      raw_input: meal.raw_input,
      ai_notes: meal.ai_notes,
      confidence: meal.confidence,
      barcode: meal.barcode,
    });

    if (error) {
      hapticWarning();
      setErrorMessage(describeError(error));
      return;
    }

    hapticSuccess();
    setCopiedMealIds((prev) => [...prev, meal.id]);
    onChanged();
  };

  const handleCopyWholeYesterday = async () => {
    if (!user || yesterdayMeals.length === 0) return;
    setErrorMessage(null);
    setCopyingAll(true);
    try {
      const rows = yesterdayMeals.map((meal) => ({
        user_id: user.id,
        eaten_at: copyTimestampToTargetDate(meal.eaten_at),
        name: meal.name,
        source: meal.source,
        kcal: Number(meal.kcal),
        protein: Number(meal.protein),
        carbs: Number(meal.carbs),
        fat: Number(meal.fat),
        items: meal.items,
        raw_input: meal.raw_input,
        ai_notes: meal.ai_notes,
        confidence: meal.confidence,
        barcode: meal.barcode,
      }));

      const { error } = await supabase.from('meals').insert(rows);
      if (error) {
        hapticWarning();
        setErrorMessage(describeError(error));
        return;
      }

      hapticSuccess();
      setCopiedAllDone(true);
      setCopiedMealIds(yesterdayMeals.map((m) => m.id));
      onChanged();
    } finally {
      setCopyingAll(false);
    }
  };

  const yesterdayTotalKcal = yesterdayMeals.reduce((sum, m) => sum + Number(m.kcal), 0);

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ paddingTop: Math.max(insets.top, 16), paddingBottom: Math.max(insets.bottom, 16) }}
      className="flex-1 bg-bg"
    >
      {/* Header */}
      <View className="flex-row items-center justify-between border-b border-zinc-900 px-4 pb-3">
        <View>
          <Text className="text-xl font-bold text-zinc-50">Ulubione i Wczoraj</Text>
          <Text className="text-xs text-zinc-500">Błyskawiczne logowanie powtarzalnych posiłków</Text>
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

      {/* Segmented switch */}
      <View className="px-4 pt-3">
        <View className="flex-row rounded-2xl bg-surface p-1">
          <Pressable
            onPress={() => {
              hapticSelection();
              setTab('favorites');
            }}
            className={
              tab === 'favorites'
                ? 'h-11 flex-1 flex-row items-center justify-center gap-2 rounded-xl bg-accent'
                : 'h-11 flex-1 flex-row items-center justify-center gap-2 rounded-xl'
            }
          >
            <Heart
              size={15}
              color={tab === 'favorites' ? '#000000' : colors.textMuted}
            />
            <Text
              className={
                tab === 'favorites'
                  ? 'text-sm font-bold text-black'
                  : 'text-sm font-semibold text-zinc-400'
              }
            >
              Ulubione ({favorites.length})
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              hapticSelection();
              setTab('yesterday');
            }}
            className={
              tab === 'yesterday'
                ? 'h-11 flex-1 flex-row items-center justify-center gap-2 rounded-xl bg-accent'
                : 'h-11 flex-1 flex-row items-center justify-center gap-2 rounded-xl'
            }
          >
            <History
              size={15}
              color={tab === 'yesterday' ? '#000000' : colors.textMuted}
            />
            <Text
              className={
                tab === 'yesterday'
                  ? 'text-sm font-bold text-black'
                  : 'text-sm font-semibold text-zinc-400'
              }
            >
              Wczoraj ({yesterdayMeals.length})
            </Text>
          </Pressable>
        </View>
      </View>

      {errorMessage ? (
        <View className="mx-4 mt-3 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-2.5">
          <Text className="text-xs font-medium text-red-300">{errorMessage}</Text>
        </View>
      ) : null}

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={colors.accent} size="large" />
        </View>
      ) : tab === 'favorites' ? (
        /* ------------------------- FAVORITES TAB ------------------------- */
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 12 }}
        >
          {!creatingFav ? (
            <Button
              title="Utwórz nowy ulubiony posiłek"
              variant="secondary"
              icon={Plus}
              onPress={() => setCreatingFav(true)}
            />
          ) : (
            <Card className="gap-3 border-accent/40">
              <View className="flex-row items-center justify-between">
                <Text className="text-sm font-bold text-zinc-100">Nowy szablon 1-Click</Text>
                <Pressable onPress={() => setCreatingFav(false)}>
                  <Text className="text-xs font-semibold text-zinc-400">Anuluj</Text>
                </Pressable>
              </View>

              <Input
                label="Nazwa posiłku"
                placeholder="np. Owsianka białkowa ze skyrem"
                value={newName}
                onChangeText={setNewName}
              />

              <View className="flex-row gap-2">
                <View className="flex-1 gap-1">
                  <Text className="text-xs text-zinc-400">kcal</Text>
                  <View className="h-11 justify-center rounded-xl border border-zinc-800 bg-zinc-950 px-2">
                    <BareInput
                      value={newKcal}
                      onChangeText={(t) => setNewKcal(sanitizeDecimalInput(t))}
                      keyboardType="decimal-pad"
                      placeholder="520"
                      fontSize={15}
                      className="w-full text-center font-bold"
                    />
                  </View>
                </View>
                <View className="flex-1 gap-1">
                  <Text className="text-xs text-zinc-400">B (g)</Text>
                  <View className="h-11 justify-center rounded-xl border border-zinc-800 bg-zinc-950 px-2">
                    <BareInput
                      value={newProtein}
                      onChangeText={(t) => setNewProtein(sanitizeDecimalInput(t))}
                      keyboardType="decimal-pad"
                      placeholder="40"
                      fontSize={15}
                      className="w-full text-center font-bold"
                    />
                  </View>
                </View>
                <View className="flex-1 gap-1">
                  <Text className="text-xs text-zinc-400">W (g)</Text>
                  <View className="h-11 justify-center rounded-xl border border-zinc-800 bg-zinc-950 px-2">
                    <BareInput
                      value={newCarbs}
                      onChangeText={(t) => setNewCarbs(sanitizeDecimalInput(t))}
                      keyboardType="decimal-pad"
                      placeholder="60"
                      fontSize={15}
                      className="w-full text-center font-bold"
                    />
                  </View>
                </View>
                <View className="flex-1 gap-1">
                  <Text className="text-xs text-zinc-400">T (g)</Text>
                  <View className="h-11 justify-center rounded-xl border border-zinc-800 bg-zinc-950 px-2">
                    <BareInput
                      value={newFat}
                      onChangeText={(t) => setNewFat(sanitizeDecimalInput(t))}
                      keyboardType="decimal-pad"
                      placeholder="12"
                      fontSize={15}
                      className="w-full text-center font-bold"
                    />
                  </View>
                </View>
              </View>

              <Button
                title="Zapisz w ulubionych"
                loading={savingFav}
                onPress={() => void handleCreateFavorite()}
              />
            </Card>
          )}

          {favorites.length === 0 ? (
            <Card>
              <EmptyState
                icon={Heart}
                title="Brak ulubionych posiłków"
                description="Zapisz ulubione śniadanie lub szejka — następnym razem dodasz go jednym dotknięciem."
              />
            </Card>
          ) : (
            favorites.map((fav) => {
              const justAdded = addedFavoriteIds.includes(fav.id);
              return (
                <Card key={fav.id} className="flex-row items-center justify-between gap-3">
                  <View className="flex-1 gap-1">
                    <Text className="text-base font-bold text-zinc-50">{fav.name}</Text>
                    <Text className="text-xs font-semibold text-zinc-400">
                      <Text className="font-extrabold text-accent">
                        {formatNumber(Number(fav.kcal), 0)} kcal
                      </Text>{' '}
                      · B: {formatNumber(Number(fav.protein), 1)}g · W:{' '}
                      {formatNumber(Number(fav.carbs), 1)}g · T:{' '}
                      {formatNumber(Number(fav.fat), 1)}g
                    </Text>
                  </View>

                  <View className="flex-row items-center gap-2">
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Usuń ${fav.name}`}
                      onPress={() => handleDeleteFavorite(fav)}
                      className="h-10 w-10 items-center justify-center rounded-xl bg-red-500/10"
                    >
                      <Trash2 size={16} color={colors.danger} />
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      onPress={() => void handleAddFavoriteToDay(fav)}
                      className="h-10 flex-row items-center gap-1.5 rounded-xl bg-accent px-3.5 active:opacity-80"
                    >
                      {justAdded ? (
                        <Check size={16} color="#000000" strokeWidth={3} />
                      ) : (
                        <Plus size={16} color="#000000" strokeWidth={2.8} />
                      )}
                      <Text className="text-xs font-extrabold text-black">
                        {justAdded ? 'Dodano' : 'Dodaj'}
                      </Text>
                    </Pressable>
                  </View>
                </Card>
              );
            })
          )}
        </ScrollView>
      ) : (
        /* ------------------------- YESTERDAY TAB ------------------------- */
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 12 }}>
          <Card className="gap-3 border-accent/30 bg-accent/10">
            <View className="flex-row items-center justify-between">
              <View>
                <Text className="text-xs font-bold uppercase tracking-wider text-accent">
                  Dzień poprzedni
                </Text>
                <Text className="mt-0.5 text-base font-extrabold capitalize text-zinc-50">
                  {formatDayHeading(yesterdayDate)}
                </Text>
              </View>
              <Text className="text-base font-extrabold text-accent">
                {formatNumber(yesterdayTotalKcal, 0)} kcal
              </Text>
            </View>

            {yesterdayMeals.length > 0 ? (
              <Button
                title={
                  copiedAllDone
                    ? 'Skopiowano cały dzień ✓'
                    : `Skopiuj cały wczorajszy dzień (+${yesterdayMeals.length})`
                }
                variant={copiedAllDone ? 'secondary' : 'primary'}
                icon={copiedAllDone ? Check : Copy}
                disabled={copiedAllDone}
                loading={copyingAll}
                onPress={() => void handleCopyWholeYesterday()}
              />
            ) : null}
          </Card>

          {yesterdayMeals.length === 0 ? (
            <Card>
              <EmptyState
                icon={History}
                title="Brak posiłków z dnia poprzedniego"
                description="Gdy zalogujesz posiłki dnia poprzedniego, skopiujesz je tutaj jednym kliknięciem."
              />
            </Card>
          ) : (
            yesterdayMeals.map((meal) => {
              const copied = copiedMealIds.includes(meal.id);
              return (
                <Card key={meal.id} className="flex-row items-center justify-between gap-3">
                  <View className="flex-1 gap-1">
                    <Text className="text-xs font-semibold text-zinc-500">
                      {formatTime(meal.eaten_at)}
                    </Text>
                    <Text className="text-base font-bold text-zinc-50">{meal.name}</Text>
                    <Text className="text-xs font-semibold text-zinc-400">
                      <Text className="font-extrabold text-accent">
                        {formatNumber(Number(meal.kcal), 0)} kcal
                      </Text>{' '}
                      · B: {formatNumber(Number(meal.protein), 1)}g · W:{' '}
                      {formatNumber(Number(meal.carbs), 1)}g · T:{' '}
                      {formatNumber(Number(meal.fat), 1)}g
                    </Text>
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void handleCopySingleYesterdayMeal(meal)}
                    className={
                      copied
                        ? 'h-10 flex-row items-center gap-1.5 rounded-xl bg-surface-2 px-3.5'
                        : 'h-10 flex-row items-center gap-1.5 rounded-xl bg-accent px-3.5 active:opacity-80'
                    }
                  >
                    {copied ? (
                      <Check size={15} color={colors.accent} strokeWidth={3} />
                    ) : (
                      <Copy size={14} color="#000000" strokeWidth={2.5} />
                    )}
                    <Text
                      className={
                        copied
                          ? 'text-xs font-bold text-accent'
                          : 'text-xs font-extrabold text-black'
                      }
                    >
                      {copied ? 'Dodano' : 'Kopiuj'}
                    </Text>
                  </Pressable>
                </Card>
              );
            })
          )}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

export function FavoritesYesterdayModal({
  visible,
  targetDate,
  initialTab,
  onClose,
  onChanged,
}: FavoritesYesterdayModalProps) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {visible ? (
        <FavoritesYesterdayBody
          targetDate={targetDate}
          initialTab={initialTab}
          onClose={onClose}
          onChanged={onChanged}
        />
      ) : null}
    </Modal>
  );
}

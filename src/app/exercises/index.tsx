import { useFocusEffect, useRouter } from 'expo-router';
import { ChevronRight, Dumbbell, Plus, Search, X } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Header } from '@/components/Header';
import { Badge, Button, Chip, EmptyState } from '@/components/ui';
import { pluralizeExercises, unitShort } from '@/lib/format';
import { hapticSelection } from '@/lib/haptics';
import { MUSCLE_GROUPS, muscleLabel } from '@/lib/muscles';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { Exercise, LoadUnit } from '@/lib/types';

export default function ExercisesLibraryScreen() {
  const router = useRouter();
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<string>('all');
  const [unitFilter, setUnitFilter] = useState<'all' | LoadUnit>('all');

  const fetchExercises = useCallback(async () => {
    const { data } = await supabase
      .from('exercises')
      .select('*')
      .order('is_custom', { ascending: false })
      .order('name', { ascending: true });
    if (data) setExercises(data as Exercise[]);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void fetchExercises();
    }, [fetchExercises]),
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const group = MUSCLE_GROUPS.find((g) => g.id === groupFilter);
    return exercises.filter((ex) => {
      if (groupFilter === 'custom' && !ex.is_custom) return false;
      if (group && !ex.primary_muscles.some((m) => group.muscles.includes(m))) return false;
      if (unitFilter !== 'all' && ex.load_unit !== unitFilter) return false;
      if (!q) return true;
      return (
        ex.name.toLowerCase().includes(q) ||
        (ex.equipment_note?.toLowerCase().includes(q) ?? false) ||
        ex.primary_muscles.some((m) => muscleLabel(m).toLowerCase().includes(q))
      );
    });
  }, [exercises, query, groupFilter, unitFilter]);

  return (
    <View className="flex-1 bg-bg">
      <Header
        title="Słownik ćwiczeń"
        subtitle={`${pluralizeExercises(filtered.length)} w bazie`}
        back
        right={
          <Button
            title="Dodaj"
            size="sm"
            icon={Plus}
            onPress={() => router.push('/exercises/new')}
          />
        }
      />

      {/* Search */}
      <View className="px-4 pt-3">
        <View className="h-12 flex-row items-center gap-2.5 rounded-2xl border border-zinc-800 bg-surface px-3.5">
          <Search size={18} color={colors.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Szukaj po nazwie, mięśniu lub maszynie…"
            placeholderTextColor={colors.textDim}
            selectionColor={colors.accent}
            keyboardAppearance="dark"
            className="flex-1 text-base text-zinc-50"
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={10}>
              <X size={16} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* Muscle group filter */}
      <View className="pt-3">
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
        >
          <Chip label="Wszystkie" selected={groupFilter === 'all'} onPress={() => setGroupFilter('all')} />
          <Chip label="Własne" selected={groupFilter === 'custom'} onPress={() => setGroupFilter('custom')} />
          {MUSCLE_GROUPS.map((group) => (
            <Chip
              key={group.id}
              label={group.label}
              selected={groupFilter === group.id}
              onPress={() => setGroupFilter(group.id)}
            />
          ))}
        </ScrollView>
      </View>

      {/* Unit filter */}
      <View className="py-2.5">
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
        >
          {(
            [
              { id: 'all', label: 'Każda jednostka' },
              { id: 'kg', label: 'Wolne ciężary (kg)' },
              { id: 'plates', label: 'Sztabki (szt.)' },
              { id: 'bw_plus', label: 'Masa ciała (BW + kg)' },
            ] as const
          ).map((item) => (
            <Chip
              key={item.id}
              label={item.label}
              tone="neutral"
              selected={unitFilter === item.id}
              onPress={() => setUnitFilter(item.id)}
            />
          ))}
        </ScrollView>
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={colors.accent} size="large" />
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              tintColor={colors.accent}
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void fetchExercises();
              }}
            />
          }
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, gap: 10 }}
          ListEmptyComponent={
            <EmptyState
              icon={Dumbbell}
              title="Nie znaleziono ćwiczeń"
              description={
                exercises.length === 0
                  ? 'Wygląda na to, że baza jest jeszcze pusta. Uruchom supabase/seed_exercises.sql w SQL Editorze lub dodaj własne ćwiczenie.'
                  : 'Zmień kryteria wyszukiwania albo dodaj własne ćwiczenie.'
              }
              action={
                <Button
                  title="Dodaj własne ćwiczenie"
                  icon={Plus}
                  onPress={() => router.push('/exercises/new')}
                />
              }
            />
          }
          renderItem={({ item }) => (
            <Pressable
              disabled={!item.is_custom}
              onPress={() => {
                if (!item.is_custom) return;
                hapticSelection();
                router.push({ pathname: '/exercises/new', params: { id: item.id } });
              }}
              className="flex-row items-center justify-between rounded-2xl border border-zinc-800 bg-surface p-4 active:opacity-80"
            >
              <View className="flex-1 gap-1.5 pr-3">
                <View className="flex-row flex-wrap items-center gap-2">
                  <Text className="text-base font-bold text-zinc-50">{item.name}</Text>
                  {item.is_custom ? <Badge label="Własne" tone="accent" /> : null}
                </View>

                {item.equipment_note ? (
                  <Text className="text-xs text-zinc-400">{item.equipment_note}</Text>
                ) : null}

                <View className="mt-0.5 flex-row flex-wrap items-center gap-1.5">
                  <Badge
                    label={unitShort(item.load_unit)}
                    tone={item.load_unit === 'plates' ? 'warning' : 'neutral'}
                  />
                  {item.primary_muscles.map((m) => (
                    <View key={m} className="rounded-md bg-zinc-900 px-2 py-0.5">
                      <Text className="text-xs font-medium text-zinc-300">{muscleLabel(m)}</Text>
                    </View>
                  ))}
                  {item.secondary_muscles.map((m) => (
                    <View key={m} className="rounded-md bg-zinc-950 px-2 py-0.5">
                      <Text className="text-xs text-zinc-500">{muscleLabel(m)}</Text>
                    </View>
                  ))}
                </View>
              </View>

              {item.is_custom ? <ChevronRight size={18} color={colors.textMuted} /> : null}
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

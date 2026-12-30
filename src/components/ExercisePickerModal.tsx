import { Check, Dumbbell, Plus, Search, X } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ExerciseForm } from '@/components/ExerciseForm';
import { Badge, Button, Chip, EmptyState } from '@/components/ui';
import { unitShort } from '@/lib/format';
import { hapticSelection } from '@/lib/haptics';
import { MUSCLE_GROUPS, muscleLabel } from '@/lib/muscles';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { Exercise } from '@/lib/types';

interface ExercisePickerModalProps {
  visible: boolean;
  onClose: () => void;
  onConfirm: (exercises: Exercise[]) => void;
  title?: string;
}

function ExercisePickerBody({
  onClose,
  onConfirm,
  title,
}: Omit<ExercisePickerModalProps, 'visible'> & { title: string }) {
  const insets = useSafeAreaInsets();
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [creatingCustom, setCreatingCustom] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data } = await supabase
        .from('exercises')
        .select('*')
        .order('is_custom', { ascending: false })
        .order('name', { ascending: true });
      if (active) {
        if (data) setExercises(data as Exercise[]);
        setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const group = MUSCLE_GROUPS.find((g) => g.id === groupFilter);
    return exercises.filter((ex) => {
      if (groupFilter === 'custom' && !ex.is_custom) return false;
      if (group && !ex.primary_muscles.some((m) => group.muscles.includes(m))) return false;
      if (!q) return true;
      return (
        ex.name.toLowerCase().includes(q) ||
        (ex.equipment_note?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [exercises, query, groupFilter]);

  const toggleSelect = (id: string) => {
    hapticSelection();
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleConfirm = () => {
    const map = new Map(exercises.map((e) => [e.id, e]));
    const picked = selectedIds.map((id) => map.get(id)).filter((e): e is Exercise => Boolean(e));
    onConfirm(picked);
    onClose();
  };

  return (
    <View
      style={{ paddingTop: Math.max(insets.top, 16), paddingBottom: Math.max(insets.bottom, 16) }}
      className="flex-1 bg-bg"
    >
      {/* Modal header */}
      <View className="flex-row items-center justify-between border-b border-zinc-900 px-4 pb-3">
        <View>
          <Text className="text-xl font-bold text-zinc-50">
            {creatingCustom ? 'Nowe własne ćwiczenie' : title}
          </Text>
          {!creatingCustom ? (
            <Text className="text-xs text-zinc-500">
              Dotknij ćwiczeń, aby dodać je w wybranej kolejności
            </Text>
          ) : null}
        </View>
        <View className="flex-row items-center gap-2">
          {!creatingCustom ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                hapticSelection();
                setCreatingCustom(true);
              }}
              className="h-10 flex-row items-center gap-1 rounded-full bg-accent/15 px-3.5"
            >
              <Plus size={16} color={colors.accent} />
              <Text className="text-xs font-bold text-accent">Własne</Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Zamknij"
            onPress={() => {
              hapticSelection();
              if (creatingCustom) setCreatingCustom(false);
              else onClose();
            }}
            className="h-10 w-10 items-center justify-center rounded-full bg-surface-2"
          >
            <X size={20} color={colors.text} />
          </Pressable>
        </View>
      </View>

      {creatingCustom ? (
        <ExerciseForm
          onCancel={() => setCreatingCustom(false)}
          onSaved={(created) => {
            setExercises((prev) => [created, ...prev]);
            setSelectedIds((prev) => [...prev, created.id]);
            setCreatingCustom(false);
          }}
        />
      ) : (
        <>
          {/* Search input */}
          <View className="px-4 pt-3">
            <View className="h-12 flex-row items-center gap-2.5 rounded-2xl border border-zinc-800 bg-surface px-3.5">
              <Search size={18} color={colors.textMuted} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Szukaj ćwiczenia lub maszyny…"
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

          {/* Muscle group chips */}
          <View className="py-3">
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

          {loading ? (
            <View className="flex-1 items-center justify-center">
              <ActivityIndicator color={colors.accent} size="large" />
            </View>
          ) : (
            <FlatList
              data={filtered}
              keyExtractor={(item) => item.id}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, gap: 10 }}
              ListEmptyComponent={
                <EmptyState
                  icon={Dumbbell}
                  title="Brak pasujących ćwiczeń"
                  description="Zmień filtr lub dodaj własne ćwiczenie z notatką o maszynie."
                  action={
                    <Button
                      title="Dodaj własne ćwiczenie"
                      variant="secondary"
                      icon={Plus}
                      onPress={() => setCreatingCustom(true)}
                    />
                  }
                />
              }
              renderItem={({ item }) => {
                const orderIndex = selectedIds.indexOf(item.id);
                const isSelected = orderIndex !== -1;
                return (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => toggleSelect(item.id)}
                    className={
                      isSelected
                        ? 'flex-row items-center justify-between rounded-2xl border border-accent bg-accent/10 p-3.5'
                        : 'flex-row items-center justify-between rounded-2xl border border-zinc-800 bg-surface p-3.5'
                    }
                  >
                    <View className="flex-1 gap-1 pr-3">
                      <View className="flex-row flex-wrap items-center gap-2">
                        <Text className="text-base font-bold text-zinc-50">{item.name}</Text>
                        {item.is_custom ? <Badge label="Własne" tone="accent" /> : null}
                      </View>
                      {item.equipment_note ? (
                        <Text className="text-xs text-zinc-400" numberOfLines={1}>
                          {item.equipment_note}
                        </Text>
                      ) : null}
                      <View className="mt-0.5 flex-row flex-wrap items-center gap-1.5">
                        <Badge label={unitShort(item.load_unit)} />
                        {item.primary_muscles.slice(0, 3).map((m) => (
                          <Text key={m} className="text-xs text-zinc-500">
                            • {muscleLabel(m)}
                          </Text>
                        ))}
                      </View>
                    </View>

                    <View
                      className={
                        isSelected
                          ? 'h-8 w-8 items-center justify-center rounded-full bg-accent'
                          : 'h-8 w-8 items-center justify-center rounded-full border border-zinc-700 bg-zinc-950'
                      }
                    >
                      {isSelected ? (
                        selectedIds.length > 1 ? (
                          <Text className="text-xs font-extrabold text-black">{orderIndex + 1}</Text>
                        ) : (
                          <Check size={16} color="#000000" strokeWidth={3} />
                        )
                      ) : null}
                    </View>
                  </Pressable>
                );
              }}
            />
          )}

          {/* Sticky confirm button */}
          <View className="border-t border-zinc-900 px-4 pt-3">
            <Button
              title={
                selectedIds.length > 0
                  ? `Dodaj wybrane (${selectedIds.length})`
                  : 'Wybierz ćwiczenia z listy'
              }
              size="lg"
              disabled={selectedIds.length === 0}
              onPress={handleConfirm}
            />
          </View>
        </>
      )}
    </View>
  );
}

export function ExercisePickerModal({
  visible,
  onClose,
  onConfirm,
  title = 'Wybierz ćwiczenia',
}: ExercisePickerModalProps) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {visible ? <ExercisePickerBody onClose={onClose} onConfirm={onConfirm} title={title} /> : null}
    </Modal>
  );
}

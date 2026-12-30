import { useFocusEffect, useRouter } from 'expo-router';
import { CalendarDays, ChevronRight, Clock, Dumbbell } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';

import { Header } from '@/components/Header';
import { MonthlyCalendar } from '@/components/MonthlyCalendar';
import { Card, EmptyState } from '@/components/ui';
import {
  dayKey,
  formatDayHeading,
  formatDuration,
  formatTime,
  MONTHS,
  pluralizeSets,
} from '@/lib/format';
import { hapticSelection } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { Workout } from '@/lib/types';

interface WorkoutHistoryItem extends Workout {
  workout_sets: { id: string; is_warmup: boolean }[];
}

export default function WorkoutHistoryScreen() {
  const router = useRouter();
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [workouts, setWorkouts] = useState<WorkoutHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadWorkouts = useCallback(async () => {
    const { data } = await supabase
      .from('workouts')
      .select('*, workout_sets ( id, is_warmup )')
      .not('finished_at', 'is', null)
      .order('started_at', { ascending: false })
      .limit(250);

    if (data) setWorkouts(data as unknown as WorkoutHistoryItem[]);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadWorkouts();
    }, [loadWorkouts]),
  );

  const workoutCountsByDay = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const w of workouts) {
      const k = dayKey(w.started_at);
      counts[k] = (counts[k] ?? 0) + 1;
    }
    return counts;
  }, [workouts]);

  const visibleWorkouts = useMemo(() => {
    if (selectedDay) {
      return workouts.filter((w) => dayKey(w.started_at) === selectedDay);
    }
    return workouts.filter((w) => {
      const d = new Date(w.started_at);
      return d.getFullYear() === year && d.getMonth() === month;
    });
  }, [workouts, selectedDay, year, month]);

  return (
    <View className="flex-1 bg-bg">
      <Header
        title="Historia i Kalendarz"
        subtitle="Dotknij dnia, aby filtrować wykonane treningi"
        back
      />

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={colors.accent} size="large" />
        </View>
      ) : (
        <ScrollView
          refreshControl={
            <RefreshControl
              tintColor={colors.accent}
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void loadWorkouts();
              }}
            />
          }
          contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 14 }}
        >
          <MonthlyCalendar
            year={year}
            month={month}
            workoutCountsByDay={workoutCountsByDay}
            selectedDay={selectedDay}
            onSelectDay={setSelectedDay}
            onChangeMonth={(y, m) => {
              setYear(y);
              setMonth(m);
            }}
          />

          <Text className="mt-2 text-xs font-bold uppercase tracking-widest text-zinc-500">
            {selectedDay
              ? `Sesje z wybranego dnia (${visibleWorkouts.length})`
              : `Sesje — ${MONTHS[month]} ${year} (${visibleWorkouts.length})`}
          </Text>

          {visibleWorkouts.length === 0 ? (
            <Card>
              <EmptyState
                icon={CalendarDays}
                title={selectedDay ? 'Brak treningu w tym dniu' : 'Brak treningów w tym miesiącu'}
                description="Każda zakończona sesja automatycznie zaznaczy dzień w kalendarzu."
              />
            </Card>
          ) : (
            visibleWorkouts.map((w) => {
              const workingSets = (w.workout_sets ?? []).filter((s) => !s.is_warmup).length;
              const durationMs = w.finished_at
                ? new Date(w.finished_at).getTime() - new Date(w.started_at).getTime()
                : 0;

              return (
                <Pressable
                  key={w.id}
                  accessibilityRole="button"
                  onPress={() => {
                    hapticSelection();
                    router.push({ pathname: '/workout/[id]', params: { id: w.id } });
                  }}
                  className="flex-row items-center justify-between rounded-3xl border border-zinc-800 bg-surface p-4 active:opacity-80"
                >
                  <View className="flex-1 gap-1 pr-3">
                    <Text className="text-xs font-semibold capitalize text-accent">
                      {formatDayHeading(w.started_at)} · {formatTime(w.started_at)}
                    </Text>
                    <Text className="text-lg font-extrabold text-zinc-50">{w.name}</Text>
                    <View className="mt-0.5 flex-row items-center gap-3">
                      <View className="flex-row items-center gap-1">
                        <Clock size={13} color={colors.textMuted} />
                        <Text className="text-xs text-zinc-400">{formatDuration(durationMs)}</Text>
                      </View>
                      <View className="flex-row items-center gap-1">
                        <Dumbbell size={13} color={colors.textMuted} />
                        <Text className="text-xs text-zinc-400">{pluralizeSets(workingSets)}</Text>
                      </View>
                    </View>
                  </View>
                  <ChevronRight size={20} color={colors.textMuted} />
                </Pressable>
              );
            })
          )}
        </ScrollView>
      )}
    </View>
  );
}

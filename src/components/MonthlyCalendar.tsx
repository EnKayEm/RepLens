import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Card } from '@/components/ui';
import { dayKey, MONTHS, pluralizeWorkouts, WEEKDAYS_SHORT } from '@/lib/format';
import { hapticSelection } from '@/lib/haptics';
import { colors } from '@/lib/theme';

interface MonthlyCalendarProps {
  year: number;
  month: number; // 0-indexed (0 = January)
  /** Map of YYYY-MM-DD -> number of finished workouts on that day. */
  workoutCountsByDay: Record<string, number>;
  selectedDay: string | null;
  onSelectDay: (key: string | null) => void;
  onChangeMonth: (year: number, month: number) => void;
}

export function MonthlyCalendar({
  year,
  month,
  workoutCountsByDay,
  selectedDay,
  onSelectDay,
  onChangeMonth,
}: MonthlyCalendarProps) {
  const todayKey = dayKey(new Date());

  const { cells, monthWorkoutsTotal, activeDaysCount } = useMemo(() => {
    const firstDay = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6
    const leadingBlanks = (firstDay.getDay() + 6) % 7;

    const grid: ({ day: number; key: string; count: number } | null)[] = [];
    for (let i = 0; i < leadingBlanks; i++) grid.push(null);

    let total = 0;
    let activeDays = 0;
    for (let d = 1; d <= daysInMonth; d++) {
      const k = dayKey(new Date(year, month, d));
      const count = workoutCountsByDay[k] ?? 0;
      total += count;
      if (count > 0) activeDays += 1;
      grid.push({ day: d, key: k, count });
    }
    while (grid.length % 7 !== 0) grid.push(null);

    return { cells: grid, monthWorkoutsTotal: total, activeDaysCount: activeDays };
  }, [year, month, workoutCountsByDay]);

  const stepMonth = (delta: -1 | 1) => {
    hapticSelection();
    const target = new Date(year, month + delta, 1);
    onSelectDay(null);
    onChangeMonth(target.getFullYear(), target.getMonth());
  };

  return (
    <Card className="gap-3">
      {/* Month header */}
      <View className="flex-row items-center justify-between">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Poprzedni miesiąc"
          onPress={() => stepMonth(-1)}
          hitSlop={8}
          className="h-10 w-10 items-center justify-center rounded-xl bg-surface-2 active:opacity-70"
        >
          <ChevronLeft size={20} color={colors.text} />
        </Pressable>

        <View className="items-center">
          <Text className="text-base font-extrabold text-zinc-50">
            {MONTHS[month]} {year}
          </Text>
          <Text className="text-xs text-zinc-500">
            {pluralizeWorkouts(monthWorkoutsTotal)} · {activeDaysCount} dni aktywnych
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Następny miesiąc"
          onPress={() => stepMonth(1)}
          hitSlop={8}
          className="h-10 w-10 items-center justify-center rounded-xl bg-surface-2 active:opacity-70"
        >
          <ChevronRight size={20} color={colors.text} />
        </Pressable>
      </View>

      {/* Weekday headers */}
      <View className="flex-row pt-1">
        {WEEKDAYS_SHORT.map((wd) => (
          <View key={wd} className="flex-1 items-center">
            <Text className="text-xs font-bold text-zinc-500">{wd}</Text>
          </View>
        ))}
      </View>

      {/* Calendar weeks */}
      <View className="gap-1.5">
        {Array.from({ length: cells.length / 7 }, (_, weekIndex) => {
          const slice = cells.slice(weekIndex * 7, weekIndex * 7 + 7);
          return (
            <View key={weekIndex} className="flex-row gap-1.5">
              {slice.map((cell, idx) => {
                if (!cell) {
                  return <View key={`empty-${idx}`} className="h-11 flex-1" />;
                }
                const isSelected = selectedDay === cell.key;
                const hasWorkout = cell.count > 0;
                const isToday = cell.key === todayKey;

                let boxClass = 'h-11 flex-1 items-center justify-center rounded-xl ';
                let textClass = 'text-sm font-semibold ';

                if (isSelected) {
                  boxClass += 'bg-accent';
                  textClass += 'font-extrabold text-black';
                } else if (hasWorkout) {
                  boxClass += 'border border-accent/50 bg-accent/20';
                  textClass += 'font-extrabold text-accent';
                } else if (isToday) {
                  boxClass += 'border border-zinc-600 bg-surface-2';
                  textClass += 'text-zinc-100';
                } else {
                  boxClass += 'bg-zinc-950/60';
                  textClass += 'text-zinc-400';
                }

                return (
                  <Pressable
                    key={cell.key}
                    accessibilityRole="button"
                    onPress={() => {
                      hapticSelection();
                      onSelectDay(isSelected ? null : cell.key);
                    }}
                    className={boxClass}
                  >
                    <Text className={textClass}>{cell.day}</Text>
                    {hasWorkout ? (
                      <View
                        className={
                          isSelected
                            ? 'mt-0.5 h-1.5 w-1.5 rounded-full bg-black'
                            : 'mt-0.5 h-1.5 w-1.5 rounded-full bg-accent'
                        }
                      />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          );
        })}
      </View>

      {selectedDay ? (
        <Pressable
          onPress={() => {
            hapticSelection();
            onSelectDay(null);
          }}
          className="self-center pt-1"
        >
          <Text className="text-xs font-semibold text-accent">Pokaż wszystkie dni miesiąca</Text>
        </Pressable>
      ) : null}
    </Card>
  );
}

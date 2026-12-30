import { useRouter } from 'expo-router';
import { ChevronRight, Dumbbell, Timer } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { formatClock, formatCountdown } from '@/lib/format';
import { hapticSelection } from '@/lib/haptics';
import { colors } from '@/lib/theme';
import { useActiveWorkout } from '@/providers/ActiveWorkoutProvider';

/**
 * Floating pill displayed right above the iOS Bottom Tab Bar while a workout
 * session is in progress, allowing instant 1-tap return to `/workout/active`.
 */
export function ActiveBanner() {
  const router = useRouter();
  const { workout, restTimer } = useActiveWorkout();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!workout) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [workout]);

  if (!workout) return null;

  const elapsedMs = Math.max(0, now - new Date(workout.startedAt).getTime());
  const restRemainingMs = restTimer ? Math.max(0, restTimer.endsAt - now) : 0;
  const completedSets = workout.exercises.reduce(
    (acc, ex) => acc + ex.sets.filter((s) => s.isCompleted).length,
    0,
  );
  const totalSets = workout.exercises.reduce((acc, ex) => acc + ex.sets.length, 0);

  return (
    <View className="px-3 pb-2">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Wróć do aktywnego treningu"
        onPress={() => {
          hapticSelection();
          router.push('/workout/active');
        }}
        className="flex-row items-center justify-between rounded-2xl border border-accent/40 bg-zinc-900 px-4 py-3 active:opacity-85"
      >
        <View className="flex-1 flex-row items-center gap-3 pr-2">
          <View className="h-10 w-10 items-center justify-center rounded-xl bg-accent">
            <Dumbbell size={20} color="#000000" strokeWidth={2.5} />
          </View>
          <View className="flex-1">
            <View className="flex-row items-center gap-2">
              <View className="h-2 w-2 rounded-full bg-accent" />
              <Text className="flex-1 text-sm font-bold text-zinc-50" numberOfLines={1}>
                {workout.name}
              </Text>
            </View>
            <Text className="mt-0.5 text-xs text-zinc-400" numberOfLines={1}>
              {formatClock(elapsedMs)} · {completedSets}/{totalSets} serii
            </Text>
          </View>
        </View>

        <View className="flex-row items-center gap-2">
          {restRemainingMs > 0 ? (
            <View className="flex-row items-center gap-1 rounded-xl bg-accent/15 px-2.5 py-1.5">
              <Timer size={14} color={colors.accent} />
              <Text className="text-xs font-bold text-accent">{formatCountdown(restRemainingMs)}</Text>
            </View>
          ) : (
            <Text className="text-xs font-semibold text-accent">Kontynuuj</Text>
          )}
          <ChevronRight size={18} color={colors.accent} />
        </View>
      </Pressable>
    </View>
  );
}

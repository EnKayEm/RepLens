import { BellRing, SlidersHorizontal, Timer, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatCountdown } from '@/lib/format';
import { hapticImpact, hapticSelection } from '@/lib/haptics';
import { colors } from '@/lib/theme';
import { REST_PRESETS, useActiveWorkout } from '@/providers/ActiveWorkoutProvider';

/**
 * Floating gym-friendly rest stopwatch / countdown bar for the Active Workout screen.
 * Automatically activates when a set is checked off, with -15s / +15s / Pomiń
 * and 60 / 90 / 120 / 180s presets.
 */
export function RestTimerBar() {
  const insets = useSafeAreaInsets();
  const {
    restTimer,
    restPreset,
    restJustFinished,
    startRest,
    adjustRest,
    skipRest,
    setRestPreset,
  } = useActiveWorkout();

  const [now, setNow] = useState(() => Date.now());
  const [showPresets, setShowPresets] = useState(false);

  useEffect(() => {
    if (!restTimer) return;
    const id = setInterval(() => setNow(Date.now()), 150);
    return () => clearInterval(id);
  }, [restTimer]);

  const bottomPadding = Math.max(insets.bottom, 12);

  if (!restTimer && restJustFinished) {
    return (
      <View style={{ paddingBottom: bottomPadding }} className="px-4 pt-2">
        <View className="flex-row items-center justify-between rounded-2xl border border-accent bg-accent/15 px-4 py-3.5">
          <View className="flex-row items-center gap-3">
            <BellRing size={20} color={colors.accent} />
            <Text className="text-sm font-bold text-accent">Przerwa zakończona — kolejna seria!</Text>
          </View>
          <Pressable
            onPress={() => {
              hapticSelection();
              startRest(restPreset);
            }}
            className="rounded-xl bg-accent px-3 py-1.5 active:opacity-80"
          >
            <Text className="text-xs font-bold text-black">+ {restPreset}s</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (!restTimer) {
    return (
      <View style={{ paddingBottom: bottomPadding }} className="border-t border-zinc-900 bg-bg/95 px-4 pt-2.5">
        <View className="flex-row items-center justify-between gap-2">
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              hapticImpact();
              startRest(restPreset);
            }}
            className="h-11 flex-row items-center gap-2 rounded-xl border border-zinc-800 bg-surface px-3.5 active:opacity-75"
          >
            <Timer size={16} color={colors.accent} />
            <Text className="text-xs font-semibold text-zinc-200">Stoper przerwy ({restPreset}s)</Text>
          </Pressable>

          <View className="flex-row items-center gap-1.5">
            {REST_PRESETS.map((preset) => {
              const active = restPreset === preset;
              return (
                <Pressable
                  key={preset}
                  accessibilityRole="button"
                  onPress={() => {
                    hapticSelection();
                    setRestPreset(preset);
                  }}
                  className={
                    active
                      ? 'h-9 items-center justify-center rounded-lg bg-accent px-2.5'
                      : 'h-9 items-center justify-center rounded-lg border border-zinc-800 bg-surface px-2.5'
                  }
                >
                  <Text className={active ? 'text-xs font-bold text-black' : 'text-xs font-semibold text-zinc-400'}>
                    {preset}s
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    );
  }

  const totalMs = Math.max(1000, restTimer.duration * 1000);
  const remainingMs = Math.min(totalMs, Math.max(0, restTimer.endsAt - now));
  const progress = Math.min(1, Math.max(0, remainingMs / totalMs));

  return (
    <View style={{ paddingBottom: bottomPadding }} className="border-t border-zinc-800 bg-zinc-950 px-4 pt-3">
      {/* Progress bar */}
      <View className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
        <View style={{ width: `${Math.round(progress * 100)}%` }} className="h-full rounded-full bg-accent" />
      </View>

      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-row items-center gap-2.5">
          <View className="h-10 w-10 items-center justify-center rounded-xl bg-accent/15">
            <Timer size={20} color={colors.accent} />
          </View>
          <View>
            <Text className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Przerwa</Text>
            <Text className="text-2xl font-extrabold tabular-nums text-zinc-50">
              {formatCountdown(remainingMs)}
            </Text>
          </View>
        </View>

        <View className="flex-row items-center gap-1.5">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Odejmij 15 sekund"
            onPress={() => {
              hapticSelection();
              adjustRest(-15);
            }}
            className="h-11 items-center justify-center rounded-xl bg-surface-2 px-3 active:opacity-70"
          >
            <Text className="text-sm font-bold text-zinc-100">−15s</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dodaj 15 sekund"
            onPress={() => {
              hapticSelection();
              adjustRest(15);
            }}
            className="h-11 items-center justify-center rounded-xl bg-surface-2 px-3 active:opacity-70"
          >
            <Text className="text-sm font-bold text-zinc-100">+15s</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Wybierz domyślny czas przerwy"
            onPress={() => {
              hapticSelection();
              setShowPresets((prev) => !prev);
            }}
            className={
              showPresets
                ? 'h-11 w-11 items-center justify-center rounded-xl bg-accent/20'
                : 'h-11 w-11 items-center justify-center rounded-xl bg-surface-2'
            }
          >
            <SlidersHorizontal size={16} color={showPresets ? colors.accent : colors.textMuted} />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Pomiń przerwę"
            onPress={() => {
              hapticImpact();
              skipRest();
            }}
            className="h-11 flex-row items-center gap-1 rounded-xl bg-accent px-3.5 active:opacity-80"
          >
            <X size={16} color="#000000" strokeWidth={2.6} />
            <Text className="text-sm font-bold text-black">Pomiń</Text>
          </Pressable>
        </View>
      </View>

      {showPresets ? (
        <View className="mt-3 flex-row items-center justify-between rounded-xl bg-surface p-2">
          <Text className="px-2 text-xs font-medium text-zinc-400">Preset przerwy:</Text>
          <View className="flex-row items-center gap-1.5">
            {REST_PRESETS.map((preset) => {
              const active = restPreset === preset;
              return (
                <Pressable
                  key={preset}
                  onPress={() => {
                    hapticSelection();
                    setRestPreset(preset);
                  }}
                  className={
                    active
                      ? 'h-9 items-center justify-center rounded-lg bg-accent px-3'
                      : 'h-9 items-center justify-center rounded-lg bg-surface-2 px-3'
                  }
                >
                  <Text className={active ? 'text-xs font-bold text-black' : 'text-xs font-semibold text-zinc-200'}>
                    {preset}s
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
    </View>
  );
}

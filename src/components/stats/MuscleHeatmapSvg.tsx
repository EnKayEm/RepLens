import Svg, { Circle, G, Line, Path } from 'react-native-svg';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Badge, Card } from '@/components/ui';
import type { MuscleVolumeStat } from '@/lib/analytics';
import { formatNumber, pluralizeSets, unitShort } from '@/lib/format';
import { hapticSelection } from '@/lib/haptics';
import { ALL_MUSCLES, muscleLabel } from '@/lib/muscles';

const LEVEL_COLORS: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: '#1c1c22',
  1: '#2d4416',
  2: '#4d7c0f',
  3: '#84cc16',
  4: '#bef264',
};

const LEVEL_LABELS: { level: 0 | 1 | 2 | 3 | 4; label: string }[] = [
  { level: 0, label: '0' },
  { level: 1, label: 'Niska' },
  { level: 2, label: 'Średnia' },
  { level: 3, label: 'Optymalna' },
  { level: 4, label: 'Wysoka' },
];

interface RegionShape {
  muscleId: string;
  paths: string[];
}

/**
 * Anatomical Front Silhouette (`viewBox="0 0 160 340"`, symmetry axis `x = 80`)
 * Covers: traps, front_delts, side_delts, chest, biceps, forearms, abs, obliques, adductors, quads, calves
 */
const FRONT_REGIONS: RegionShape[] = [
  {
    muscleId: 'traps',
    paths: [
      'M 68 48 L 51 57 L 64 62 L 73 53 Z',
      'M 92 48 L 109 57 L 96 62 L 87 53 Z',
    ],
  },
  {
    muscleId: 'side_delts',
    paths: [
      'M 41 60 C 32 65 30 77 33 88 L 39 84 L 39 70 Z',
      'M 119 60 C 128 65 130 77 127 88 L 121 84 L 121 70 Z',
    ],
  },
  {
    muscleId: 'front_delts',
    paths: [
      'M 50 58 C 42 60 39 69 40 79 L 50 78 L 54 64 Z',
      'M 110 58 C 118 60 121 69 120 79 L 110 78 L 106 64 Z',
    ],
  },
  {
    muscleId: 'chest',
    paths: [
      'M 55 62 L 78.5 62 L 78.5 93 C 68 96 55 92 51 81 Z',
      'M 105 62 L 81.5 62 L 81.5 93 C 92 96 105 92 109 81 Z',
    ],
  },
  {
    muscleId: 'biceps',
    paths: [
      'M 35 89 L 48 82 L 45 117 L 32 115 Z',
      'M 125 89 L 112 82 L 115 117 L 128 115 Z',
    ],
  },
  {
    muscleId: 'forearms',
    paths: [
      'M 31 120 L 44 121 L 38 158 L 26 155 Z',
      'M 129 120 L 116 121 L 122 158 L 134 155 Z',
    ],
  },
  {
    muscleId: 'abs',
    paths: ['M 66 96 L 94 96 L 91 154 L 80 161 L 69 154 Z'],
  },
  {
    muscleId: 'obliques',
    paths: [
      'M 53 88 L 64 96 L 67 152 L 56 144 C 52 126 51 106 53 88 Z',
      'M 107 88 L 96 96 L 93 152 L 104 144 C 108 126 109 106 107 88 Z',
    ],
  },
  {
    muscleId: 'adductors',
    paths: [
      'M 69 163 L 78.5 166 L 74 222 L 67 212 Z',
      'M 91 163 L 81.5 166 L 86 222 L 93 212 Z',
    ],
  },
  {
    muscleId: 'quads',
    paths: [
      'M 55 149 L 67 161 L 66 232 L 50 232 C 46 204 48 173 55 149 Z',
      'M 105 149 L 93 161 L 94 232 L 110 232 C 114 204 112 173 105 149 Z',
    ],
  },
  {
    muscleId: 'calves',
    paths: [
      'M 50 248 L 66 248 L 63 312 L 53 312 C 48 290 47 266 50 248 Z',
      'M 110 248 L 94 248 L 97 312 L 107 312 C 112 290 113 266 110 248 Z',
    ],
  },
];

/**
 * Anatomical Back Silhouette (`viewBox="0 0 160 340"`, symmetry axis `x = 80`)
 * Covers: traps, rear_delts, side_delts, upper_back, lats, lower_back, triceps, forearms, glutes, hamstrings, calves
 */
const BACK_REGIONS: RegionShape[] = [
  {
    muscleId: 'traps',
    paths: ['M 73 46 L 87 46 L 106 58 L 88 93 L 80 101 L 72 93 L 54 58 Z'],
  },
  {
    muscleId: 'side_delts',
    paths: [
      'M 40 61 C 32 66 30 78 33 88 L 38 83 L 38 70 Z',
      'M 120 61 C 128 66 130 78 127 88 L 122 83 L 122 70 Z',
    ],
  },
  {
    muscleId: 'rear_delts',
    paths: [
      'M 52 59 C 42 61 39 70 40 80 L 51 79 L 55 66 Z',
      'M 108 59 C 118 61 121 70 120 80 L 109 79 L 105 66 Z',
    ],
  },
  {
    muscleId: 'upper_back',
    paths: [
      'M 56 67 L 70 89 L 54 96 L 51 80 Z',
      'M 104 67 L 90 89 L 106 96 L 109 80 Z',
    ],
  },
  {
    muscleId: 'lats',
    paths: [
      'M 52 98 L 70 96 L 69 139 L 56 131 C 51 119 50 108 52 98 Z',
      'M 108 98 L 90 96 L 91 139 L 104 131 C 109 119 110 108 108 98 Z',
    ],
  },
  {
    muscleId: 'lower_back',
    paths: ['M 71 103 L 89 103 L 88 144 L 72 144 Z'],
  },
  {
    muscleId: 'triceps',
    paths: [
      'M 35 89 L 48 82 L 45 118 L 32 116 Z',
      'M 125 89 L 112 82 L 115 118 L 128 116 Z',
    ],
  },
  {
    muscleId: 'forearms',
    paths: [
      'M 31 121 L 44 122 L 38 158 L 26 155 Z',
      'M 129 121 L 116 122 L 122 158 L 134 155 Z',
    ],
  },
  {
    muscleId: 'glutes',
    paths: [
      'M 55 146 L 79 147 L 79 182 C 65 185 53 177 52 163 Z',
      'M 105 146 L 81 147 L 81 182 C 95 185 107 177 108 163 Z',
    ],
  },
  {
    muscleId: 'hamstrings',
    paths: [
      'M 52 185 L 76 185 L 71 235 L 51 235 C 48 216 49 199 52 185 Z',
      'M 108 185 L 84 185 L 89 235 L 109 235 C 112 216 111 199 108 185 Z',
    ],
  },
  {
    muscleId: 'calves',
    paths: [
      'M 50 247 L 69 247 L 64 312 L 53 312 C 47 290 46 267 50 247 Z',
      'M 110 247 L 91 247 L 96 312 L 107 312 C 113 290 114 267 110 247 Z',
    ],
  },
];

interface MuscleHeatmapSvgProps {
  statsByMuscle: Record<string, MuscleVolumeStat>;
  selectedMuscleId: string | null;
  onSelectMuscle: (muscleId: string | null) => void;
}

export function MuscleHeatmapSvg({
  statsByMuscle,
  selectedMuscleId,
  onSelectMuscle,
}: MuscleHeatmapSvgProps) {
  const handlePress = (muscleId: string) => {
    hapticSelection();
    onSelectMuscle(selectedMuscleId === muscleId ? null : muscleId);
  };

  const renderSilhouette = (title: string, regions: RegionShape[], isFront: boolean) => (
    <View className="flex-1 items-center rounded-2xl bg-zinc-950 py-3">
      <Text className="mb-1 text-xs font-bold uppercase tracking-widest text-zinc-400">
        {title}
      </Text>
      <Svg width="100%" height={275} viewBox="0 0 160 336">
        {/* Non-interactive head, neck, hands, knees, and feet */}
        <Circle cx="80" cy="25" r="14" fill="#18181d" stroke="#2c2c34" strokeWidth="1.2" />
        <Path d="M 74 39 L 86 39 L 87 48 L 73 48 Z" fill="#18181d" />
        <Circle cx="30" cy="165" r="6" fill="#18181d" stroke="#2c2c34" strokeWidth="1" />
        <Circle cx="130" cy="165" r="6" fill="#18181d" stroke="#2c2c34" strokeWidth="1" />
        <Path d="M 51 234 L 66 234 L 66 245 L 51 245 Z" fill="#16161b" />
        <Path d="M 94 234 L 109 234 L 109 245 L 94 245 Z" fill="#16161b" />
        <Path d="M 51 315 L 64 315 L 66 327 L 48 327 Z" fill="#18181d" />
        <Path d="M 96 315 L 109 315 L 112 327 L 94 327 Z" fill="#18181d" />

        {/* Interactive anatomical muscle zones */}
        {regions.map((region) => {
          const stat = statsByMuscle[region.muscleId];
          const level = stat?.intensityLevel ?? 0;
          const fill = LEVEL_COLORS[level];
          const isSelected = selectedMuscleId === region.muscleId;

          return (
            <G key={region.muscleId} onPress={() => handlePress(region.muscleId)}>
              {region.paths.map((d, idx) => (
                <Path
                  key={`${region.muscleId}-${idx}`}
                  d={d}
                  fill={fill}
                  stroke={isSelected ? '#fafafa' : '#09090b'}
                  strokeWidth={isSelected ? 2 : 1.1}
                />
              ))}
            </G>
          );
        })}

        {/* Subtle abdominal grid lines on Front view */}
        {isFront ? (
          <G pointerEvents="none">
            <Line x1="80" y1="98" x2="80" y2="155" stroke="#09090b" strokeWidth="1" />
            <Line x1="68" y1="114" x2="92" y2="114" stroke="#09090b" strokeWidth="1" />
            <Line x1="68" y1="131" x2="92" y2="131" stroke="#09090b" strokeWidth="1" />
          </G>
        ) : null}
      </Svg>
    </View>
  );

  const sortedMuscles = ALL_MUSCLES.map(
    (id) =>
      statsByMuscle[id] ?? {
        muscleId: id,
        label: muscleLabel(id),
        primarySets: 0,
        secondarySets: 0,
        effectiveSets: 0,
        tonnageKg: 0,
        intensityLevel: 0 as const,
        exercises: [],
      },
  ).sort((a, b) => b.effectiveSets - a.effectiveSets || a.label.localeCompare(b.label));

  const selectedStat = selectedMuscleId ? statsByMuscle[selectedMuscleId] ?? null : null;

  return (
    <Card className="gap-3.5">
      <View className="flex-row items-center justify-between">
        <View>
          <Text className="text-base font-extrabold text-zinc-50">
            Heatmapa Mięśni (Przód + Tył)
          </Text>
          <Text className="text-xs text-zinc-500">
            Dotknij sylwetki lub partii poniżej (główny ×1.0, pomocniczy ×0.5)
          </Text>
        </View>
      </View>

      {/* Side-by-side Front & Back SVG Silhouettes */}
      <View className="flex-row gap-2.5">
        {renderSilhouette('Przód', FRONT_REGIONS, true)}
        {renderSilhouette('Tył', BACK_REGIONS, false)}
      </View>

      {/* 5-level Color Scale Legend */}
      <View className="flex-row items-center justify-between rounded-xl bg-zinc-950 px-3 py-2">
        <Text className="text-[11px] font-semibold text-zinc-500">Objętość:</Text>
        <View className="flex-row items-center gap-2.5">
          {LEVEL_LABELS.map((item) => (
            <View key={item.level} className="flex-row items-center gap-1">
              <View
                style={{ backgroundColor: LEVEL_COLORS[item.level] }}
                className="h-3 w-3 rounded-sm border border-zinc-800"
              />
              <Text className="text-[10px] font-semibold text-zinc-400">{item.label}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* Interactive Muscle Chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
      >
        {sortedMuscles.map((m) => {
          const isSelected = selectedMuscleId === m.muscleId;
          return (
            <Pressable
              key={m.muscleId}
              onPress={() => handlePress(m.muscleId)}
              className={
                isSelected
                  ? 'flex-row items-center gap-1.5 rounded-full border border-accent bg-accent px-3 py-1.5'
                  : 'flex-row items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-950 px-3 py-1.5'
              }
            >
              <View
                style={{ backgroundColor: LEVEL_COLORS[m.intensityLevel] }}
                className="h-2.5 w-2.5 rounded-full"
              />
              <Text
                className={
                  isSelected ? 'text-xs font-extrabold text-black' : 'text-xs font-semibold text-zinc-300'
                }
              >
                {m.label} ({formatNumber(m.effectiveSets, 1)})
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Selected Muscle Breakdown Panel */}
      {selectedStat ? (
        <View className="gap-2.5 rounded-2xl border border-accent/35 bg-accent/10 p-3.5">
          <View className="flex-row items-center justify-between">
            <Text className="text-base font-extrabold text-zinc-50">{selectedStat.label}</Text>
            <Badge
              label={`${formatNumber(selectedStat.effectiveSets, 1)} serii efekt.`}
              tone="accent"
            />
          </View>

          <Text className="text-xs text-zinc-300">
            Bezpośrednie: <Text className="font-bold text-zinc-100">{pluralizeSets(selectedStat.primarySets)}</Text>
            {' · '}Pomocnicze:{' '}
            <Text className="font-bold text-zinc-100">{pluralizeSets(selectedStat.secondarySets)}</Text>
            {selectedStat.tonnageKg > 0
              ? ` · Tonaż: ${formatNumber(selectedStat.tonnageKg, 0)} kg`
              : ''}
          </Text>

          {selectedStat.exercises.length === 0 ? (
            <Text className="text-xs text-zinc-400">
              Brak zaliczonych serii roboczych na tę partię w wybranym okresie.
            </Text>
          ) : (
            <View className="gap-1.5 pt-1">
              {selectedStat.exercises.map((ex) => (
                <View
                  key={ex.exerciseId}
                  className="flex-row items-center justify-between rounded-xl bg-zinc-950/90 px-3 py-2"
                >
                  <View className="flex-1 pr-2">
                    <Text className="text-xs font-bold text-zinc-100" numberOfLines={1}>
                      {ex.name}
                    </Text>
                    <Text className="text-[11px] text-zinc-500">
                      Najlepsza seria: {ex.bestSetLabel} ({unitShort(ex.loadUnit)})
                    </Text>
                  </View>
                  <Text className="text-xs font-extrabold text-accent">
                    {formatNumber(ex.effectiveSets, 1)} ser.
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>
      ) : null}
    </Card>
  );
}

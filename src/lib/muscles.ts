export interface MuscleGroup {
  id: string;
  label: string;
  muscles: string[];
}

/** Muscle ids are shared with the database seed and the future SVG heatmap. */
export const MUSCLE_LABELS: Record<string, string> = {
  chest: 'Klatka',
  front_delts: 'Przedni akton barków',
  side_delts: 'Boczny akton barków',
  rear_delts: 'Tylny akton barków',
  lats: 'Najszersze grzbietu',
  upper_back: 'Górne plecy',
  traps: 'Czworoboczne (kaptury)',
  lower_back: 'Prostowniki grzbietu',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Przedramiona',
  quads: 'Czworogłowe ud',
  hamstrings: 'Dwugłowe ud',
  glutes: 'Pośladki',
  calves: 'Łydki',
  adductors: 'Przywodziciele',
  abs: 'Brzuch',
  obliques: 'Skośne brzucha',
};

export const ALL_MUSCLES = Object.keys(MUSCLE_LABELS);

export const MUSCLE_GROUPS: MuscleGroup[] = [
  { id: 'chest', label: 'Klatka', muscles: ['chest'] },
  { id: 'back', label: 'Plecy', muscles: ['lats', 'upper_back', 'traps', 'lower_back'] },
  { id: 'shoulders', label: 'Barki', muscles: ['front_delts', 'side_delts', 'rear_delts'] },
  { id: 'biceps', label: 'Biceps', muscles: ['biceps', 'forearms'] },
  { id: 'triceps', label: 'Triceps', muscles: ['triceps'] },
  { id: 'legs', label: 'Nogi', muscles: ['quads', 'hamstrings', 'glutes', 'calves', 'adductors'] },
  { id: 'core', label: 'Brzuch', muscles: ['abs', 'obliques'] },
];

export function muscleLabel(id: string): string {
  return MUSCLE_LABELS[id] ?? id;
}

/** Short label of the main group an exercise belongs to (based on its first primary muscle). */
export function primaryGroupLabel(primary: string[]): string {
  const first = primary[0];
  if (!first) return 'Inne';
  return MUSCLE_GROUPS.find((g) => g.muscles.includes(first))?.label ?? 'Inne';
}

import type { LoadUnit } from './types';

export const UNIT_OPTIONS: { value: LoadUnit; label: string; description: string }[] = [
  { value: 'kg', label: 'Kilogramy', description: 'Wolne ciężary: sztanga, hantle, suwnica' },
  { value: 'plates', label: 'Sztabki', description: 'Brama i maszyny bez podziałki — np. 6,5 szt.' },
  { value: 'bw_plus', label: 'Ciężar ciała', description: 'Podciąganie, dipy — wpisujesz dociążenie w kg' },
];

/** Unit label used in column headers and badges. */
export function unitShort(unit: LoadUnit): string {
  switch (unit) {
    case 'kg':
      return 'kg';
    case 'plates':
      return 'szt.';
    case 'bw_plus':
      return 'BW + kg';
  }
}

/** Column header for the load input. */
export function unitInputLabel(unit: LoadUnit): string {
  switch (unit) {
    case 'kg':
      return 'kg';
    case 'plates':
      return 'szt.';
    case 'bw_plus':
      return '+kg';
  }
}

/** 12.5 → "12,5", 6 → "6" */
export function formatNumber(value: number | null | undefined, maxFractionDigits = 2): string {
  if (value == null || Number.isNaN(value)) return '–';
  const factor = 10 ** maxFractionDigits;
  const rounded = Math.round(value * factor) / factor;
  return String(rounded).replace('.', ',');
}

/** Formats a load with its unit, e.g. "25 kg", "6,5 szt.", "BW + 10 kg", "BW". */
export function formatLoad(unit: LoadUnit, value: number | null | undefined): string {
  if (unit === 'bw_plus') {
    return value && value > 0 ? `BW + ${formatNumber(value)} kg` : 'BW';
  }
  if (value == null) return '–';
  return unit === 'kg' ? `${formatNumber(value)} kg` : `${formatNumber(value)} szt.`;
}

/** Compact Ghost Data label, e.g. "25kg × 10", "6 szt. × 12", "BW+10kg × 8". */
export function formatGhost(unit: LoadUnit, load: number | null, reps: number | null): string {
  let loadPart: string;
  if (unit === 'kg') loadPart = load == null ? '–' : `${formatNumber(load)}kg`;
  else if (unit === 'plates') loadPart = load == null ? '–' : `${formatNumber(load)} szt.`;
  else loadPart = load && load > 0 ? `BW+${formatNumber(load)}kg` : 'BW';
  return `${loadPart} × ${reps ?? '–'}`;
}

/** Accepts both "12,5" (Polish keypad) and "12.5". Returns null for empty / invalid input. */
export function parseDecimal(text: string): number | null {
  const normalized = text.trim().replace(/,/g, '.');
  if (normalized === '' || normalized === '.') return null;
  const value = Number.parseFloat(normalized);
  return Number.isFinite(value) ? value : null;
}

export function parseInteger(text: string): number | null {
  const normalized = text.trim();
  if (normalized === '') return null;
  const value = Number.parseInt(normalized, 10);
  return Number.isFinite(value) ? value : null;
}

/** Keeps only digits and a single decimal separator (comma or dot). */
export function sanitizeDecimalInput(text: string): string {
  let cleaned = text.replace(/[^0-9.,]/g, '');
  const firstSep = cleaned.search(/[.,]/);
  if (firstSep !== -1) {
    cleaned = cleaned.slice(0, firstSep + 1) + cleaned.slice(firstSep + 1).replace(/[.,]/g, '');
  }
  return cleaned.slice(0, 7);
}

export function sanitizeIntegerInput(text: string, maxLength = 3): string {
  return text.replace(/[^0-9]/g, '').slice(0, maxLength);
}

/** Target rep range label: "8–12", "10", "" */
export function formatRepRange(min: number | null, max: number | null): string {
  if (min && max) return min === max ? String(min) : `${min}–${max}`;
  if (min) return `${min}+`;
  if (max) return `≤${max}`;
  return '';
}

/* ---------------------------------- Time ---------------------------------- */

export const MONTHS = [
  'Styczeń', 'Luty', 'Marzec', 'Kwiecień', 'Maj', 'Czerwiec',
  'Lipiec', 'Sierpień', 'Wrzesień', 'Październik', 'Listopad', 'Grudzień',
];
const MONTHS_GENITIVE = [
  'stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca',
  'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia',
];
export const WEEKDAYS_SHORT = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'];
const WEEKDAYS_LONG = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];

const pad = (n: number) => String(n).padStart(2, '0');

/** "30 grudnia 2026" */
export function formatDateLong(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return `${d.getDate()} ${MONTHS_GENITIVE[d.getMonth()]} ${d.getFullYear()}`;
}

/** "wtorek, 30 grudnia" */
export function formatDayHeading(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return `${WEEKDAYS_LONG[d.getDay()]}, ${d.getDate()} ${MONTHS_GENITIVE[d.getMonth()]}`;
}

/** "18:05" */
export function formatTime(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 4500000 → "1 h 15 min", 900000 → "15 min" */
export function formatDuration(ms: number): string {
  const totalMinutes = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return h > 0 ? `${h} h ${pad(m)} min` : `${m} min`;
}

/** Stopwatch format: "1:05:09" or "05:09" */
export function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** Countdown format: "1:30" */
export function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(totalSeconds / 60)}:${pad(totalSeconds % 60)}`;
}

/** Local YYYY-MM-DD key used by the calendar. */
export function dayKey(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Monday 00:00 of the week containing `date` (local time). */
export function startOfWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const offset = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - offset);
  return d;
}

export function pluralizeSets(n: number): string {
  if (n === 1) return '1 seria';
  const lastDigit = n % 10;
  const lastTwo = n % 100;
  if (lastDigit >= 2 && lastDigit <= 4 && !(lastTwo >= 12 && lastTwo <= 14)) return `${n} serie`;
  return `${n} serii`;
}

export function pluralizeExercises(n: number): string {
  if (n === 1) return '1 ćwiczenie';
  const lastDigit = n % 10;
  const lastTwo = n % 100;
  if (lastDigit >= 2 && lastDigit <= 4 && !(lastTwo >= 12 && lastTwo <= 14)) return `${n} ćwiczenia`;
  return `${n} ćwiczeń`;
}

export function pluralizeWorkouts(n: number): string {
  if (n === 1) return '1 trening';
  const lastDigit = n % 10;
  const lastTwo = n % 100;
  if (lastDigit >= 2 && lastDigit <= 4 && !(lastTwo >= 12 && lastTwo <= 14)) return `${n} treningi`;
  return `${n} treningów`;
}

export function generateKey(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

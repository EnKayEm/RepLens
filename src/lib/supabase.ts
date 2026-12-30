import 'react-native-url-polyfill/auto';

import { createClient, type SupportedStorage } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';

const rawSupabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
export const supabaseUrl = rawSupabaseUrl
  .trim()
  .replace(/^['"]+|['"]+$/g, '')
  .trim()
  .replace(/\/+$/, '');

const rawSupabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
export const supabaseAnonKey = rawSupabaseAnonKey
  .trim()
  .replace(/^['"]+|['"]+$/g, '')
  .trim();

export const isSupabaseConfigured = supabaseUrl.startsWith('http') && supabaseAnonKey.length > 20;

/**
 * iOS Keychain (expo-secure-store) warns for values larger than ~2 KB, while a
 * Supabase session (JWT + refresh token + user) is usually bigger. This adapter
 * transparently splits the value into chunks stored under `<key>.<index>`.
 */
const CHUNK_SIZE = 1800;
const countKey = (key: string) => `${key}.n`;
const chunkKey = (key: string, index: number) => `${key}.${index}`;

const secureStoreAdapter: SupportedStorage = {
  async getItem(key) {
    const rawCount = await SecureStore.getItemAsync(countKey(key));
    if (rawCount == null) return null;
    const count = Number.parseInt(rawCount, 10);
    if (!Number.isFinite(count) || count <= 0) return null;
    const parts = await Promise.all(
      Array.from({ length: count }, (_, i) => SecureStore.getItemAsync(chunkKey(key, i))),
    );
    if (parts.some((part) => part == null)) return null;
    return parts.join('');
  },
  async setItem(key, value) {
    const previousCount = Number.parseInt((await SecureStore.getItemAsync(countKey(key))) ?? '0', 10) || 0;
    const chunks: string[] = [];
    for (let i = 0; i < value.length; i += CHUNK_SIZE) chunks.push(value.slice(i, i + CHUNK_SIZE));
    await Promise.all(chunks.map((chunk, i) => SecureStore.setItemAsync(chunkKey(key, i), chunk)));
    await SecureStore.setItemAsync(countKey(key), String(chunks.length));
    for (let i = chunks.length; i < previousCount; i++) {
      await SecureStore.deleteItemAsync(chunkKey(key, i));
    }
  },
  async removeItem(key) {
    const count = Number.parseInt((await SecureStore.getItemAsync(countKey(key))) ?? '0', 10) || 0;
    await Promise.all(Array.from({ length: count }, (_, i) => SecureStore.deleteItemAsync(chunkKey(key, i))));
    await SecureStore.deleteItemAsync(countKey(key));
  },
};

export const supabase = createClient(
  isSupabaseConfigured ? supabaseUrl : 'https://placeholder.supabase.co',
  isSupabaseConfigured ? supabaseAnonKey : 'placeholder-anon-key-placeholder-anon-key',
  {
    auth: {
      storage: Platform.OS === 'web' ? undefined : secureStoreAdapter,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  },
);

// Refresh the session only while the app is in the foreground.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      void supabase.auth.startAutoRefresh();
    } else {
      void supabase.auth.stopAutoRefresh();
    }
  });
}

/** Translates the most common Supabase errors into Polish. */
export function describeError(error: unknown): string {
  const message =
    typeof error === 'object' && error && 'message' in error ? String((error as { message: unknown }).message) : String(error);
  const map: [RegExp, string][] = [
    [/invalid login credentials/i, 'Nieprawidłowy e-mail lub hasło.'],
    [/email not confirmed/i, 'Potwierdź adres e-mail (sprawdź skrzynkę) i zaloguj się ponownie.'],
    [/user already registered/i, 'Konto z tym adresem już istnieje — zaloguj się.'],
    [/password should be at least/i, 'Hasło musi mieć co najmniej 6 znaków.'],
    [/unable to validate email|invalid email/i, 'Podaj poprawny adres e-mail.'],
    [/network request failed|fetch failed/i, 'Brak połączenia z internetem.'],
    [/rate limit/i, 'Zbyt wiele prób. Spróbuj ponownie za chwilę.'],
    [/duplicate key value/i, 'Taki wpis już istnieje.'],
    [/violates foreign key constraint/i, 'Ten element jest używany w historii treningów i nie może zostać usunięty.'],
  ];
  for (const [pattern, translated] of map) if (pattern.test(message)) return translated;
  return message || 'Wystąpił nieznany błąd.';
}

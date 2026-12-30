import { AlertTriangle, CheckCircle2, Dumbbell, Eye, EyeOff, Lock, Mail } from 'lucide-react-native';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Card } from '@/components/ui';
import { hapticSelection, hapticSuccess, hapticWarning } from '@/lib/haptics';
import { isSupabaseConfigured } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import { useAuth } from '@/providers/AuthProvider';

export default function AuthScreen() {
  const insets = useSafeAreaInsets();
  const { signIn, signUp } = useAuth();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const handleSubmit = async () => {
    setErrorMessage(null);
    setInfoMessage(null);

    if (!isSupabaseConfigured) {
      hapticWarning();
      setErrorMessage(
        'Brak konfiguracji Supabase. Uzupełnij EXPO_PUBLIC_SUPABASE_URL oraz EXPO_PUBLIC_SUPABASE_ANON_KEY w pliku .env.',
      );
      return;
    }

    if (!email.trim() || !password) {
      hapticWarning();
      setErrorMessage('Wpisz adres e-mail oraz hasło.');
      return;
    }

    if (password.length < 6) {
      hapticWarning();
      setErrorMessage('Hasło musi mieć co najmniej 6 znaków.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        const { error } = await signIn(email, password);
        if (error) {
          hapticWarning();
          setErrorMessage(error);
        } else {
          hapticSuccess();
        }
      } else {
        const { error, needsConfirmation } = await signUp(email, password);
        if (error) {
          hapticWarning();
          setErrorMessage(error);
        } else if (needsConfirmation) {
          hapticSuccess();
          setInfoMessage(
            'Konto utworzone! Sprawdź skrzynkę e-mail i kliknij link aktywacyjny (lub wyłącz „Confirm email” w Supabase Auth).',
          );
          setMode('login');
        } else {
          hapticSuccess();
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-bg"
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: insets.top + 28,
          paddingBottom: Math.max(insets.bottom, 24),
          paddingHorizontal: 20,
          justifyContent: 'center',
        }}
      >
        {/* Brand header */}
        <View className="mb-8 items-center">
          <View className="mb-4 h-20 w-20 items-center justify-center rounded-3xl border border-accent/40 bg-accent/15">
            <Dumbbell size={40} color={colors.accent} strokeWidth={2.4} />
          </View>
          <Text className="text-4xl font-extrabold tracking-tight text-zinc-50">RepLens</Text>
          <Text className="mt-1.5 text-center text-sm text-zinc-400">
            Twój natywny dziennik siłowy i dietetyczny na iOS
          </Text>
        </View>

        {!isSupabaseConfigured ? (
          <Card className="mb-5 border-amber-400/40 bg-amber-400/10">
            <View className="flex-row items-start gap-3">
              <AlertTriangle size={20} color={colors.warmup} />
              <View className="flex-1 gap-1">
                <Text className="text-sm font-bold text-amber-300">Wymagana konfiguracja .env</Text>
                <Text className="text-xs leading-5 text-amber-200/80">
                  Skopiuj plik .env.example do .env i wklej EXPO_PUBLIC_SUPABASE_URL oraz
                  EXPO_PUBLIC_SUPABASE_ANON_KEY z panelu Supabase, a następnie zrestartuj Expo.
                </Text>
              </View>
            </View>
          </Card>
        ) : null}

        <Card className="gap-4 p-5">
          {/* Segmented mode switch */}
          <View className="flex-row rounded-2xl bg-zinc-950 p-1">
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                hapticSelection();
                setMode('login');
                setErrorMessage(null);
              }}
              className={
                mode === 'login'
                  ? 'h-11 flex-1 items-center justify-center rounded-xl bg-accent'
                  : 'h-11 flex-1 items-center justify-center rounded-xl'
              }
            >
              <Text className={mode === 'login' ? 'text-sm font-bold text-black' : 'text-sm font-semibold text-zinc-400'}>
                Logowanie
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                hapticSelection();
                setMode('register');
                setErrorMessage(null);
              }}
              className={
                mode === 'register'
                  ? 'h-11 flex-1 items-center justify-center rounded-xl bg-accent'
                  : 'h-11 flex-1 items-center justify-center rounded-xl'
              }
            >
              <Text
                className={mode === 'register' ? 'text-sm font-bold text-black' : 'text-sm font-semibold text-zinc-400'}
              >
                Rejestracja
              </Text>
            </Pressable>
          </View>

          {/* Email */}
          <View className="gap-1.5">
            <Text className="text-sm font-medium text-zinc-400">Adres e-mail</Text>
            <View className="min-h-[54px] flex-row items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-950 px-4">
              <Mail size={18} color={colors.textMuted} />
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="twoj@email.pl"
                placeholderTextColor={colors.textDim}
                selectionColor={colors.accent}
                keyboardAppearance="dark"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="emailAddress"
                returnKeyType="next"
                className="flex-1 text-base text-zinc-50"
              />
            </View>
          </View>

          {/* Password */}
          <View className="gap-1.5">
            <Text className="text-sm font-medium text-zinc-400">Hasło</Text>
            <View className="min-h-[54px] flex-row items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-950 px-4">
              <Lock size={18} color={colors.textMuted} />
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="Minimum 6 znaków"
                placeholderTextColor={colors.textDim}
                selectionColor={colors.accent}
                keyboardAppearance="dark"
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                textContentType={mode === 'login' ? 'password' : 'newPassword'}
                returnKeyType="go"
                onSubmitEditing={() => void handleSubmit()}
                className="flex-1 text-base text-zinc-50"
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Ukryj hasło' : 'Pokaż hasło'}
                hitSlop={10}
                onPress={() => {
                  hapticSelection();
                  setShowPassword((prev) => !prev);
                }}
              >
                {showPassword ? (
                  <EyeOff size={20} color={colors.textMuted} />
                ) : (
                  <Eye size={20} color={colors.textMuted} />
                )}
              </Pressable>
            </View>
          </View>

          {errorMessage ? (
            <View className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3">
              <Text className="text-sm font-medium text-red-300">{errorMessage}</Text>
            </View>
          ) : null}

          {infoMessage ? (
            <View className="flex-row items-start gap-2.5 rounded-2xl border border-accent/30 bg-accent/10 px-4 py-3">
              <CheckCircle2 size={18} color={colors.accent} />
              <Text className="flex-1 text-sm font-medium text-lime-200">{infoMessage}</Text>
            </View>
          ) : null}

          <Button
            title={mode === 'login' ? 'Zaloguj się' : 'Utwórz konto'}
            size="lg"
            loading={submitting}
            onPress={() => void handleSubmit()}
            className="mt-1"
          />
        </Card>

        <Text className="mt-6 text-center text-xs leading-5 text-zinc-500">
          Sesja przechowywana szyfrowanie w iOS Keychain (SecureStore).{'\n'}
          Dane chronione przez Row Level Security w Supabase.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

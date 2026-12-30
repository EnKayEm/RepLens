import '../../global.css';

import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { LoadingView } from '@/components/ui';
import { colors } from '@/lib/theme';
import { ActiveWorkoutProvider, useActiveWorkout } from '@/providers/ActiveWorkoutProvider';
import { AuthProvider, useAuth } from '@/providers/AuthProvider';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);
void SystemUI.setBackgroundColorAsync(colors.bg).catch(() => undefined);

function RootNavigator() {
  const { session, loading } = useAuth();
  const { hydrated } = useActiveWorkout();
  const ready = !loading && hydrated;

  useEffect(() => {
    if (ready) {
      SplashScreen.hide();
    }
  }, [ready]);

  if (!ready) {
    return <LoadingView label="Ładowanie RepLens…" />;
  }

  const isSignedIn = Boolean(session);

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
        animation: 'slide_from_right',
      }}
    >
      <Stack.Protected guard={isSignedIn} redirectTo="/auth">
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="workout/active"
          options={{
            animation: 'slide_from_bottom',
            gestureEnabled: true,
          }}
        />
        <Stack.Screen name="workout/history" />
        <Stack.Screen name="workout/[id]" />
        <Stack.Screen name="exercises/index" />
        <Stack.Screen
          name="exercises/new"
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
          }}
        />
        <Stack.Screen name="templates/edit" />
      </Stack.Protected>

      <Stack.Protected guard={!isSignedIn} redirectTo="/(tabs)">
        <Stack.Screen name="auth" options={{ animation: 'fade' }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <AuthProvider>
        <ActiveWorkoutProvider>
          <RootNavigator />
        </ActiveWorkoutProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

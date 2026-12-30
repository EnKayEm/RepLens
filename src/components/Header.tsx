import { useRouter } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { hapticSelection } from '@/lib/haptics';
import { colors } from '@/lib/theme';

interface HeaderProps {
  title: string;
  subtitle?: string;
  /** Show a back chevron (uses router.back() unless onBack is provided). */
  back?: boolean;
  backLabel?: string;
  onBack?: () => void;
  right?: ReactNode;
  /** Large iOS-style title (used on tab roots). */
  large?: boolean;
}

export function Header({ title, subtitle, back = false, backLabel = 'Wróć', onBack, right, large = false }: HeaderProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const handleBack = () => {
    hapticSelection();
    if (onBack) onBack();
    else if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  return (
    <View style={{ paddingTop: insets.top + 6 }} className="border-b border-zinc-900 bg-bg px-4 pb-3">
      <View className="min-h-[44px] flex-row items-center justify-between gap-2">
        {back ? (
          <Pressable
            onPress={handleBack}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={backLabel}
            className="-ml-2 flex-row items-center active:opacity-60"
          >
            <ChevronLeft size={28} color={colors.accent} />
            <Text className="text-base font-medium text-accent">{backLabel}</Text>
          </Pressable>
        ) : (
          <View />
        )}
        <View className="flex-row items-center gap-2">{right}</View>
      </View>
      <Text className={large ? 'mt-1 text-4xl font-extrabold tracking-tight text-zinc-50' : 'mt-1 text-2xl font-bold text-zinc-50'} numberOfLines={2}>
        {title}
      </Text>
      {subtitle ? <Text className="mt-0.5 text-sm text-zinc-500">{subtitle}</Text> : null}
    </View>
  );
}

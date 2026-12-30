import { Tabs } from 'expo-router';
import { BarChart3, Dumbbell, Scale, Utensils } from 'lucide-react-native';
import { Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActiveBanner } from '@/components/ActiveBanner';
import { hapticSelection } from '@/lib/haptics';
import { colors } from '@/lib/theme';

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'ios' ? 20 : 10);
  const tabBarHeight = 56 + bottomInset;

  return (
    <View className="flex-1 bg-bg">
      <Tabs
        screenListeners={{
          tabPress: () => hapticSelection(),
        }}
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.accent,
          tabBarInactiveTintColor: colors.textDim,
          tabBarLabelStyle: {
            fontSize: 11,
            fontWeight: '700',
            marginTop: 2,
          },
          tabBarStyle: {
            backgroundColor: '#0d0d10',
            borderTopColor: '#222227',
            borderTopWidth: 1,
            height: tabBarHeight,
            paddingTop: 8,
            paddingBottom: bottomInset,
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: 'Trening',
            tabBarIcon: ({ color, size }) => <Dumbbell size={size} color={color} strokeWidth={2.3} />,
          }}
        />
        <Tabs.Screen
          name="diet"
          options={{
            title: 'Dieta',
            tabBarIcon: ({ color, size }) => <Utensils size={size} color={color} strokeWidth={2.3} />,
          }}
        />
        <Tabs.Screen
          name="body"
          options={{
            title: 'Ciało',
            tabBarIcon: ({ color, size }) => <Scale size={size} color={color} strokeWidth={2.3} />,
          }}
        />
        <Tabs.Screen
          name="stats"
          options={{
            title: 'Statystyki',
            tabBarIcon: ({ color, size }) => <BarChart3 size={size} color={color} strokeWidth={2.3} />,
          }}
        />
      </Tabs>

      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: tabBarHeight + 4,
        }}
      >
        <ActiveBanner />
      </View>
    </View>
  );
}

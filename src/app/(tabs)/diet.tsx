import { Camera, Database, ScanBarcode, Sparkles, Utensils, Zap } from 'lucide-react-native';
import { ScrollView, Text, View } from 'react-native';

import { Header } from '@/components/Header';
import { Badge, Card } from '@/components/ui';
import { colors } from '@/lib/theme';

const PLANNED_FEATURES = [
  {
    icon: Camera,
    title: 'Analiza posiłków ze zdjęć (Gemini 2.5 Flash)',
    description:
      'Kompresja zdjęcia na iPhonie do 1024px (~150 KB), opcjonalny kontekst tekstowy („200g kurczaka, sos zero”) oraz Structured Outputs zwracające edytowalną kartę makro.',
  },
  {
    icon: Sparkles,
    title: 'Doradca posiłków „Na co masz dziś ochotę?”',
    description:
      'AI generuje 3 szybkie propozycje wpasowane w pozostały dzienny budżet kcal i B/W/T — tryb zachcianki, przegląd lodówki oraz przełącznik Przed / Po treningu.',
  },
  {
    icon: ScanBarcode,
    title: 'Natywny skaner kodów kreskowych',
    description:
      'Integracja kamery iOS z darmową bazą Open Food Facts API — błyskawiczne skanowanie produktów sklepowych bez używania limitu AI.',
  },
  {
    icon: Zap,
    title: 'Ulubione posiłki 1-Click',
    description:
      'Zapisywanie powtarzalnych śniadań i szejków białkowych w tabeli favorite_meals oraz dodawanie ich do dziennika jednym dotknięciem.',
  },
];

export default function DietPlaceholderScreen() {
  return (
    <View className="flex-1 bg-bg">
      <Header title="Dieta i AI" subtitle="Moduł żywieniowy z integracją Gemini" large />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120, gap: 14 }}>
        <Card className="border-accent/30 bg-accent/10">
          <View className="flex-row items-center justify-between">
            <Badge label="W budowie — Etap 2" tone="accent" />
            <Utensils size={20} color={colors.accent} />
          </View>
          <Text className="mt-3 text-lg font-bold text-zinc-50">
            Inteligentny dziennik kalorii bez ważenia każdego liścia
          </Text>
          <Text className="mt-1.5 text-sm leading-5 text-zinc-300">
            Tabele <Text className="font-semibold text-accent">meals</Text>,{' '}
            <Text className="font-semibold text-accent">favorite_meals</Text> oraz{' '}
            <Text className="font-semibold text-accent">user_profile.dietary_preferences</Text> są już gotowe w
            bazie Supabase z politykami RLS.
          </Text>
        </Card>

        <Text className="mt-2 text-xs font-bold uppercase tracking-widest text-zinc-500">
          Planowane funkcje Etapu 2
        </Text>

        {PLANNED_FEATURES.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.title} className="flex-row items-start gap-3.5">
              <View className="h-11 w-11 items-center justify-center rounded-2xl bg-surface-2">
                <Icon size={20} color={colors.accent} />
              </View>
              <View className="flex-1 gap-1">
                <Text className="text-base font-bold text-zinc-100">{item.title}</Text>
                <Text className="text-sm leading-5 text-zinc-400">{item.description}</Text>
              </View>
            </Card>
          );
        })}

        <Card className="flex-row items-center gap-3 border-zinc-800 bg-zinc-950">
          <Database size={18} color={colors.textMuted} />
          <Text className="flex-1 text-xs leading-5 text-zinc-400">
            Bezpieczeństwo klucza: GEMINI_API_KEY będzie wywoływany wyłącznie przez Supabase Edge Function — nigdy nie
            trafi do pliku .ipa.
          </Text>
        </Card>
      </ScrollView>
    </View>
  );
}

import { Award, BarChart3, Flame, Grid, Layers, Sparkles } from 'lucide-react-native';
import { ScrollView, Text, View } from 'react-native';

import { Header } from '@/components/Header';
import { Badge, Card } from '@/components/ui';
import { colors } from '@/lib/theme';

const ANALYTICS_ROADMAP = [
  {
    icon: Layers,
    title: 'Interaktywna Heatmapa Mięśni SVG (Przód + Tył)',
    description:
      'Lekka wektorowa sylwetka pokazująca tygodniową liczbę serii roboczych na każdą partię (mięśnie główne × 1.0, pomocnicze × 0.5).',
  },
  {
    icon: Award,
    title: 'Szacowane 1RM (wzór Epleya) i Rekordy (PR)',
    description:
      'Porównywanie siły przy różnych zakresach powtórzeń (1RM = ciężar × (1 + powt. ÷ 30)) oraz osobne wykresy progresu dla maszyn ze sztabkami.',
  },
  {
    icon: Grid,
    title: 'Roczny wykres aktywności (GitHub Contribution Graph)',
    description:
      'Siatka 52 tygodni konsekwencji treningowej oraz podsumowania Tydzień / Miesiąc / Rok.',
  },
  {
    icon: Flame,
    title: 'Adaptive TDEE & Tygodniowy Raport AI Coach',
    description:
      'Wyliczanie realnego zapotrzebowania kalorycznego ze średnich kcal i 7-dniowego trendu wagi + 3 konkretne wskazówki Gemini na kolejny tydzień.',
  },
];

export default function StatsPlaceholderScreen() {
  return (
    <View className="flex-1 bg-bg">
      <Header title="Statystyki" subtitle="Analityka objętości, siły i sylwetki" large />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120, gap: 14 }}>
        <Card className="border-accent/30 bg-accent/10">
          <View className="flex-row items-center justify-between">
            <Badge label="W budowie — Etap 3" tone="accent" />
            <BarChart3 size={20} color={colors.accent} />
          </View>
          <Text className="mt-3 text-lg font-bold text-zinc-50">
            Zbierasz dane już od pierwszego treningu
          </Text>
          <Text className="mt-1.5 text-sm leading-5 text-zinc-300">
            Każda seria zalogowana w Etapie 1 zapisuje mięśnie główne, pomocnicze, jednostkę obciążenia (kg / sztabki /
            BW) oraz RIR, dzięki czemu dashboardy Etapu 3 od razu pokażą pełną historię.
          </Text>
        </Card>

        <Text className="mt-2 text-xs font-bold uppercase tracking-widest text-zinc-500">
          Dashboardy planowane w Etapie 3
        </Text>

        {ANALYTICS_ROADMAP.map((item) => {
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
          <Sparkles size={18} color={colors.accent} />
          <Text className="flex-1 text-xs leading-5 text-zinc-400">
            Wskazówka: Historię wykonanych sesji oraz miesięczny kalendarz treningowy znajdziesz już teraz w zakładce{' '}
            <Text className="font-semibold text-zinc-200">Trening → Kalendarz i historia</Text>.
          </Text>
        </Card>
      </ScrollView>
    </View>
  );
}

import { Activity, Percent, Ruler, Scale, TrendingDown } from 'lucide-react-native';
import { ScrollView, Text, View } from 'react-native';

import { Header } from '@/components/Header';
import { Badge, Card } from '@/components/ui';
import { colors } from '@/lib/theme';

const BODY_METRICS_ROADMAP = [
  {
    icon: Ruler,
    title: 'WHtR (Waist-to-Height Ratio)',
    formula: 'obwód pasa [cm] ÷ wzrost [cm]',
    description:
      'Rzetelna ocena otłuszczenia trzewnego niezależna od masy mięśniowej (zdrowy zakres: 0,43–0,50) — zamiast mylącego BMI.',
  },
  {
    icon: Percent,
    title: 'US Navy Body Fat %',
    formula: 'Estymacja BF% z obwodu pasa, szyi i wzrostu',
    description:
      'Powtarzalny pomiar procentu tkanki tłuszczowej wykonywany miarką krawiecką raz na 2 tygodnie.',
  },
  {
    icon: Activity,
    title: 'FFMI (Fat-Free Mass Index)',
    formula: 'beztłuszczowa masa ciała ÷ wzrost²',
    description: 'Wskaźnik realnego przyrostu masy mięśniowej podczas rekompozycji, masy i redukcji.',
  },
  {
    icon: TrendingDown,
    title: '7-dniowa średnia krocząca wagi',
    formula: 'Wygładzona linia trendu + integracja z bw_plus',
    description:
      'Eliminuje dobowe wahania wody i glikogenu oraz automatycznie zasila aktualną masą ciała ćwiczenia podciągania i dipów.',
  },
];

export default function BodyPlaceholderScreen() {
  return (
    <View className="flex-1 bg-bg">
      <Header title="Ciało i Pomiary" subtitle="Metryki sylwetki dla trenujących siłowo" large />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120, gap: 14 }}>
        <Card className="border-accent/30 bg-accent/10">
          <View className="flex-row items-center justify-between">
            <Badge label="W budowie — Etap 3" tone="accent" />
            <Scale size={20} color={colors.accent} />
          </View>
          <Text className="mt-3 text-lg font-bold text-zinc-50">Co mierzyć zamiast klasycznego BMI?</Text>
          <Text className="mt-1.5 text-sm leading-5 text-zinc-300">
            Tabela <Text className="font-semibold text-accent">body_metrics</Text> oraz widok{' '}
            <Text className="font-semibold text-accent">latest_body_weight</Text> są już utworzone w bazie danych pod
            Etap 3.
          </Text>
        </Card>

        <Text className="mt-2 text-xs font-bold uppercase tracking-widest text-zinc-500">
          Planowane wskaźniki Etapu 3
        </Text>

        {BODY_METRICS_ROADMAP.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.title} className="gap-2">
              <View className="flex-row items-center gap-3">
                <View className="h-10 w-10 items-center justify-center rounded-2xl bg-surface-2">
                  <Icon size={20} color={colors.accent} />
                </View>
                <View className="flex-1">
                  <Text className="text-base font-bold text-zinc-100">{item.title}</Text>
                  <Text className="text-xs font-medium text-accent">{item.formula}</Text>
                </View>
              </View>
              <Text className="text-sm leading-5 text-zinc-400">{item.description}</Text>
            </Card>
          );
        })}
      </ScrollView>
    </View>
  );
}

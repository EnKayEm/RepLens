import {
  CheckCircle2,
  Dumbbell,
  History,
  Sparkles,
  Trash2,
  Utensils,
  X,
} from 'lucide-react-native';
import { useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge, Button, Card } from '@/components/ui';
import { buildWeeklyCoachSummary, type StatsWorkoutRow } from '@/lib/analytics';
import { formatDateLong } from '@/lib/format';
import { hapticImpact, hapticSelection, hapticSuccess, hapticWarning } from '@/lib/haptics';
import { generateWeeklyReportWithAi } from '@/lib/nutrition';
import { describeError, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type {
  AiWeeklyReportRow,
  BodyMetric,
  Meal,
  UserProfile,
} from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';

interface WeeklyCoachCardProps {
  workouts: StatsWorkoutRow[];
  meals: Meal[];
  bodyMetrics: BodyMetric[];
  profile: UserProfile | null;
  savedReports: AiWeeklyReportRow[];
  onReportsChanged: () => void;
}

function parseDateSafe(yyyyMmDd: string): Date {
  const [y, m, d] = yyyyMmDd.split('-').map((n) => Number.parseInt(n, 10));
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d);
}

export function WeeklyCoachCard({
  workouts,
  meals,
  bodyMetrics,
  profile,
  savedReports,
  onReportsChanged,
}: WeeklyCoachCardProps) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const activeReport: AiWeeklyReportRow | null =
    (selectedReportId
      ? savedReports.find((r) => r.id === selectedReportId)
      : savedReports[0]) ??
    savedReports[0] ??
    null;

  const handleGenerate = async () => {
    if (!user) return;
    setErrorMessage(null);
    hapticImpact();
    setGenerating(true);

    try {
      const { weekStart, weekEnd, summary } = buildWeeklyCoachSummary({
        workouts,
        meals,
        bodyMetrics,
        profile,
      });

      const { report, model } = await generateWeeklyReportWithAi(summary);

      const { data: inserted, error: insertError } = await supabase
        .from('ai_weekly_reports')
        .insert({
          user_id: user.id,
          week_start: weekStart,
          week_end: weekEnd,
          model,
          report_json: report,
        })
        .select('*')
        .single();

      if (insertError) {
        // Still surface a clear message if migration_stage3.sql wasn't run yet
        hapticWarning();
        setErrorMessage(describeError(insertError));
        return;
      }

      if (inserted) {
        setSelectedReportId((inserted as AiWeeklyReportRow).id);
      }
      hapticSuccess();
      onReportsChanged();
    } catch (err) {
      hapticWarning();
      setErrorMessage(describeError(err));
    } finally {
      setGenerating(false);
    }
  };

  const handleDeleteReport = (row: AiWeeklyReportRow) => {
    Alert.alert(
      'Usunąć zapisany raport AI?',
      `${row.week_start} – ${row.week_end}`,
      [
        { text: 'Anuluj', style: 'cancel' },
        {
          text: 'Usuń',
          style: 'destructive',
          onPress: () => {
            supabase
              .from('ai_weekly_reports')
              .delete()
              .eq('id', row.id)
              .then(({ error }) => {
                if (error) {
                  hapticWarning();
                  setErrorMessage(describeError(error));
                  return;
                }
                hapticSuccess();
                if (selectedReportId === row.id) setSelectedReportId(null);
                onReportsChanged();
              });
          },
        },
      ],
    );
  };

  const reportData = activeReport?.report_json ?? null;

  return (
    <>
      <Card className="gap-3.5 border-accent/35 bg-surface p-4">
        <View className="flex-row items-start justify-between gap-2">
          <View className="flex-1 gap-0.5">
            <View className="flex-row items-center gap-2">
              <Sparkles size={17} color={colors.accent} />
              <Text className="text-base font-extrabold text-zinc-50">
                Tygodniowy Raport Trenera AI
              </Text>
            </View>
            <Text className="text-xs text-zinc-400">
              Analiza objętości mięśni, bilansu makro i trendu wagi z ostatnich 7 dni
            </Text>
          </View>

          {savedReports.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                hapticSelection();
                setHistoryOpen(true);
              }}
              className="flex-row items-center gap-1 rounded-full bg-surface-2 px-3 py-1.5"
            >
              <History size={13} color={colors.accent} />
              <Text className="text-xs font-bold text-zinc-200">
                Historia ({savedReports.length})
              </Text>
            </Pressable>
          ) : null}
        </View>

        {reportData && activeReport ? (
          <View className="gap-3 rounded-2xl border border-zinc-800 bg-zinc-950 p-3.5">
            {/* Score & date range */}
            <View className="flex-row items-center justify-between gap-2">
              <Badge
                label={`${activeReport.week_start} → ${activeReport.week_end}`}
                tone="neutral"
              />
              <View className="rounded-xl bg-accent px-3 py-1">
                <Text className="text-xs font-extrabold text-black">
                  Ocena: {reportData.overall_score}/10
                </Text>
              </View>
            </View>

            <Text className="text-base font-extrabold leading-6 text-zinc-50">
              {reportData.headline}
            </Text>

            {/* Training review */}
            <View className="gap-1 rounded-xl bg-surface p-3">
              <View className="flex-row items-center gap-1.5">
                <Dumbbell size={13} color={colors.accent} />
                <Text className="text-xs font-bold uppercase tracking-wider text-accent">
                  Trening i partie mięśniowe
                </Text>
              </View>
              <Text className="text-xs leading-5 text-zinc-200">
                {reportData.training_review}
              </Text>
            </View>

            {/* Nutrition & body review */}
            <View className="gap-1 rounded-xl bg-surface p-3">
              <View className="flex-row items-center gap-1.5">
                <Utensils size={13} color={colors.accent} />
                <Text className="text-xs font-bold uppercase tracking-wider text-accent">
                  Dieta i masa ciała
                </Text>
              </View>
              <Text className="text-xs leading-5 text-zinc-200">
                {reportData.nutrition_and_body_review}
              </Text>
            </View>

            {/* 3 Action items */}
            <View className="gap-2">
              <Text className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                3 priorytety na kolejny tydzień
              </Text>
              {(reportData.action_items ?? []).map((item, idx) => (
                <View
                  key={idx}
                  className="flex-row items-start gap-2.5 rounded-xl border border-accent/25 bg-accent/10 px-3 py-2.5"
                >
                  <CheckCircle2 size={15} color={colors.accent} />
                  <Text className="flex-1 text-xs font-semibold leading-5 text-zinc-100">
                    {item}
                  </Text>
                </View>
              ))}
            </View>

            {reportData.motivation_note ? (
              <Text className="text-xs italic text-zinc-400">
                „{reportData.motivation_note}”
              </Text>
            ) : null}
          </View>
        ) : null}

        {errorMessage ? (
          <View className="rounded-2xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5">
            <Text className="text-xs font-medium text-red-300">{errorMessage}</Text>
          </View>
        ) : null}

        <Button
          title={
            generating
              ? 'Analizuję ostatnie 7 dni…'
              : savedReports.length > 0
                ? 'Wygeneruj nowy raport (ostatnie 7 dni)'
                : 'Wygeneruj raport (ostatnie 7 dni)'
          }
          icon={Sparkles}
          loading={generating}
          onPress={() => void handleGenerate()}
        />
      </Card>

      {/* Saved Reports History Modal */}
      <Modal
        visible={historyOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setHistoryOpen(false)}
      >
        <View
          style={{
            paddingTop: Math.max(insets.top, 16),
            paddingBottom: Math.max(insets.bottom, 16),
          }}
          className="flex-1 bg-bg"
        >
          <View className="flex-row items-center justify-between border-b border-zinc-900 px-4 pb-3">
            <View>
              <Text className="text-xl font-bold text-zinc-50">Historia raportów AI</Text>
              <Text className="text-xs text-zinc-500">
                Zapisane analizy tygodniowe w bazie (bez ponownego użycia API)
              </Text>
            </View>
            <Pressable
              onPress={() => {
                hapticSelection();
                setHistoryOpen(false);
              }}
              className="h-10 w-10 items-center justify-center rounded-full bg-surface-2"
            >
              <X size={20} color={colors.text} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 12 }}>
            {savedReports.map((row) => {
              const isCurrent = activeReport?.id === row.id;
              return (
                <Pressable
                  key={row.id}
                  onPress={() => {
                    hapticSelection();
                    setSelectedReportId(row.id);
                    setHistoryOpen(false);
                  }}
                  className={
                    isCurrent
                      ? 'gap-2 rounded-2xl border border-accent bg-accent/10 p-4'
                      : 'gap-2 rounded-2xl border border-zinc-800 bg-surface p-4'
                  }
                >
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-2">
                      <Badge
                        label={`Ocena ${row.report_json?.overall_score ?? '–'}/10`}
                        tone="accent"
                      />
                      <Text className="text-xs text-zinc-400">
                        {formatDateLong(parseDateSafe(row.week_end))}
                      </Text>
                    </View>

                    <Pressable
                      hitSlop={8}
                      onPress={() => handleDeleteReport(row)}
                      className="h-8 w-8 items-center justify-center rounded-lg bg-red-500/10"
                    >
                      <Trash2 size={14} color={colors.danger} />
                    </Pressable>
                  </View>

                  <Text className="text-sm font-bold text-zinc-100">
                    {row.report_json?.headline}
                  </Text>
                  <Text className="text-[11px] text-zinc-500">
                    Zakres: {row.week_start} → {row.week_end} · Model: {row.model}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

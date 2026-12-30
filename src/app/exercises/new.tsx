import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { ExerciseForm } from '@/components/ExerciseForm';
import { Header } from '@/components/Header';
import { LoadingView } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import type { Exercise } from '@/lib/types';

export default function NewOrEditExerciseScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [initialExercise, setInitialExercise] = useState<Exercise | null>(null);
  const [loading, setLoading] = useState(Boolean(id));

  useEffect(() => {
    if (!id) return;
    let active = true;
    (async () => {
      const { data } = await supabase.from('exercises').select('*').eq('id', id).single();
      if (active) {
        if (data) setInitialExercise(data as Exercise);
        setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return <LoadingView label="Wczytywanie ćwiczenia…" />;
  }

  return (
    <View className="flex-1 bg-bg">
      <Header
        title={initialExercise ? 'Edytuj ćwiczenie' : 'Nowe ćwiczenie'}
        subtitle="Wybierz jednostkę (kg / sztabki / BW) i mięśnie"
        back
      />
      <ExerciseForm
        initialExercise={initialExercise}
        onSaved={() => {
          if (router.canGoBack()) router.back();
          else router.replace('/exercises');
        }}
        onDeleted={() => {
          if (router.canGoBack()) router.back();
          else router.replace('/exercises');
        }}
      />
    </View>
  );
}

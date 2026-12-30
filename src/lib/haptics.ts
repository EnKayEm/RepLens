import * as Haptics from 'expo-haptics';

// Thin wrappers so that haptics never throw (e.g. on simulators / web).

export function hapticSelection(): void {
  Haptics.selectionAsync().catch(() => undefined);
}

export function hapticImpact(style: Haptics.ImpactFeedbackStyle = Haptics.ImpactFeedbackStyle.Light): void {
  Haptics.impactAsync(style).catch(() => undefined);
}

export function hapticSetCompleted(): void {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
}

export function hapticSuccess(): void {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
}

export function hapticWarning(): void {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
}

/** Strong double buzz used when the rest timer ends. */
export function hapticRestFinished(): void {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  setTimeout(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => undefined);
  }, 350);
}

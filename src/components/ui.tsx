import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  Text,
  TextInput,
  View,
  type PressableProps,
  type TextInputProps,
} from 'react-native';

import { hapticSelection } from '@/lib/haptics';
import { colors } from '@/lib/theme';

const cx = (...classes: (string | false | null | undefined)[]) => classes.filter(Boolean).join(' ');

/* --------------------------------- Button --------------------------------- */

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  title: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  loading?: boolean;
  className?: string;
  haptic?: boolean;
}

const variantClasses: Record<ButtonVariant, { box: string; text: string; icon: string }> = {
  primary: { box: 'bg-accent', text: 'text-black', icon: '#000000' },
  secondary: { box: 'bg-surface-2', text: 'text-zinc-50', icon: colors.text },
  outline: { box: 'border border-zinc-700 bg-transparent', text: 'text-zinc-50', icon: colors.text },
  ghost: { box: 'bg-transparent', text: 'text-zinc-300', icon: colors.textMuted },
  danger: { box: 'bg-red-500/15 border border-red-500/30', text: 'text-red-400', icon: colors.danger },
};

const sizeClasses: Record<ButtonSize, { box: string; text: string; icon: number }> = {
  sm: { box: 'h-10 px-3 rounded-xl', text: 'text-sm', icon: 16 },
  md: { box: 'h-12 px-4 rounded-2xl', text: 'text-base', icon: 18 },
  lg: { box: 'h-14 px-5 rounded-2xl', text: 'text-lg', icon: 22 },
};

export function Button({
  title,
  variant = 'primary',
  size = 'md',
  icon: Icon,
  loading = false,
  disabled,
  className,
  haptic = true,
  onPress,
  ...rest
}: ButtonProps) {
  const v = variantClasses[variant];
  const s = sizeClasses[size];
  const isDisabled = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={isDisabled}
      onPress={(event) => {
        if (haptic) hapticSelection();
        onPress?.(event);
      }}
      className={cx(
        'flex-row items-center justify-center gap-2 active:opacity-70',
        v.box,
        s.box,
        isDisabled && 'opacity-50',
        className,
      )}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator color={v.icon} />
      ) : (
        <>
          {Icon ? <Icon size={s.icon} color={v.icon} strokeWidth={2.4} /> : null}
          <Text className={cx('font-semibold', v.text, s.text)} numberOfLines={1}>
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

/* ------------------------------- IconButton ------------------------------- */

interface IconButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  icon: LucideIcon;
  color?: string;
  size?: number;
  className?: string;
  accessibilityLabel: string;
  variant?: 'filled' | 'plain';
}

export function IconButton({
  icon: Icon,
  color = colors.text,
  size = 22,
  className,
  variant = 'filled',
  onPress,
  ...rest
}: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={8}
      onPress={(event) => {
        hapticSelection();
        onPress?.(event);
      }}
      className={cx(
        'h-11 w-11 items-center justify-center rounded-full active:opacity-60',
        variant === 'filled' && 'bg-surface-2',
        className,
      )}
      {...rest}
    >
      <Icon size={size} color={color} strokeWidth={2.2} />
    </Pressable>
  );
}

/* ---------------------------------- Card ---------------------------------- */

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <View className={cx('rounded-3xl border border-line bg-surface p-4', className)}>{children}</View>;
}

/* -------------------------------- BareInput ------------------------------- */

export interface BareInputProps extends TextInputProps {
  fontSize?: number;
  className?: string;
}

/**
 * iOS-safe TextInput wrapper for NativeWind v4.
 * Single-line UITextField clips descenders ("g", "y") and shifts text below the caret
 * whenever Tailwind's `text-*` / `leading-*` / `py-*` classes inject `lineHeight` or vertical padding.
 * Never pass Tailwind `text-sm|base|lg|xl|2xl`, `leading-*`, or `py-*` to single-line inputs;
 * pass `fontSize` instead and place inside a fixed-height `justify-center` View.
 */
export function BareInput({ fontSize = 16, multiline, style, className, ...rest }: BareInputProps) {
  return (
    <TextInput
      placeholderTextColor={colors.textDim}
      selectionColor={colors.accent}
      keyboardAppearance="dark"
      multiline={multiline}
      textAlignVertical={multiline ? 'top' : 'center'}
      style={[
        multiline
          ? { fontSize }
          : {
              fontSize,
              paddingTop: 0,
              paddingBottom: 0,
              lineHeight: undefined,
            },
        style,
      ]}
      className={cx('text-zinc-50', className)}
      {...rest}
    />
  );
}

/* ---------------------------------- Input --------------------------------- */

interface InputProps extends BareInputProps {
  label?: string;
  hint?: string;
  containerClassName?: string;
}

export function Input({
  label,
  hint,
  className,
  containerClassName,
  multiline,
  fontSize = 16,
  ...rest
}: InputProps) {
  return (
    <View className="gap-1.5">
      {label ? <Text className="text-sm font-medium text-zinc-400">{label}</Text> : null}
      <View
        className={cx(
          'rounded-2xl border border-zinc-800 bg-surface px-4',
          multiline ? 'min-h-[88px] py-3' : 'h-[52px] justify-center',
          containerClassName,
        )}
      >
        <BareInput
          multiline={multiline}
          fontSize={fontSize}
          className={cx(multiline ? 'min-h-[60px]' : 'w-full', className)}
          {...rest}
        />
      </View>
      {hint ? <Text className="text-xs text-zinc-500">{hint}</Text> : null}
    </View>
  );
}

/* ---------------------------------- Chip ---------------------------------- */

interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  tone?: 'accent' | 'neutral';
}

export function Chip({ label, selected = false, onPress, tone = 'accent' }: ChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={() => {
        hapticSelection();
        onPress?.();
      }}
      className={cx(
        'h-10 flex-row items-center justify-center rounded-full border px-4 active:opacity-70',
        selected
          ? tone === 'accent'
            ? 'border-accent bg-accent'
            : 'border-zinc-300 bg-zinc-200'
          : 'border-zinc-800 bg-surface',
      )}
    >
      <Text className={cx('text-sm font-semibold', selected ? 'text-black' : 'text-zinc-300')}>{label}</Text>
    </Pressable>
  );
}

/* ---------------------------------- Badge --------------------------------- */

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'accent' | 'warning' }) {
  const toneClass =
    tone === 'accent'
      ? 'bg-accent/15 text-accent'
      : tone === 'warning'
        ? 'bg-amber-400/15 text-amber-300'
        : 'bg-zinc-800 text-zinc-300';
  return (
    <View className={cx('self-start rounded-md px-2 py-0.5', toneClass.split(' ')[0])}>
      <Text className={cx('text-xs font-semibold', toneClass.split(' ')[1])}>{label}</Text>
    </View>
  );
}

/* ------------------------------ SectionTitle ------------------------------ */

export function SectionTitle({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <View className="mb-3 mt-2 flex-row items-center justify-between">
      <Text className="text-xs font-bold uppercase tracking-widest text-zinc-500">{title}</Text>
      {action}
    </View>
  );
}

/* ------------------------------- EmptyState ------------------------------- */

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <View className="items-center gap-3 px-6 py-12">
      <View className="h-16 w-16 items-center justify-center rounded-full bg-surface-2">
        <Icon size={28} color={colors.textMuted} />
      </View>
      <Text className="text-center text-lg font-semibold text-zinc-100">{title}</Text>
      {description ? <Text className="text-center text-sm leading-5 text-zinc-500">{description}</Text> : null}
      {action ? <View className="mt-2 w-full">{action}</View> : null}
    </View>
  );
}

/* ------------------------------- LoadingView ------------------------------ */

export function LoadingView({ label }: { label?: string }) {
  return (
    <View className="flex-1 items-center justify-center gap-3 bg-bg">
      <ActivityIndicator color={colors.accent} size="large" />
      {label ? <Text className="text-sm text-zinc-500">{label}</Text> : null}
    </View>
  );
}

/* -------------------------------- Stepper --------------------------------- */

interface StepperProps {
  value: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
  suffix?: string;
}

export function Stepper({ value, min = 0, max = 99, onChange, suffix }: StepperProps) {
  const change = (delta: number) => {
    const next = Math.min(max, Math.max(min, value + delta));
    if (next !== value) {
      hapticSelection();
      onChange(next);
    }
  };
  return (
    <View className="h-11 flex-row items-center rounded-xl bg-surface-2">
      <Pressable onPress={() => change(-1)} hitSlop={6} className="h-11 w-11 items-center justify-center active:opacity-50">
        <Text className="text-xl font-bold text-zinc-200">−</Text>
      </Pressable>
      <Text className="min-w-[36px] text-center text-base font-bold text-zinc-50">
        {value}
        {suffix ? <Text className="text-xs font-medium text-zinc-400"> {suffix}</Text> : null}
      </Text>
      <Pressable onPress={() => change(1)} hitSlop={6} className="h-11 w-11 items-center justify-center active:opacity-50">
        <Text className="text-xl font-bold text-zinc-200">+</Text>
      </Pressable>
    </View>
  );
}

export { cx };

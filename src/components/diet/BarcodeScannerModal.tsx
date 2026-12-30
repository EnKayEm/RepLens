import { CameraView, useCameraPermissions } from 'expo-camera';
import {
  Check,
  Flashlight,
  FlashlightOff,
  Heart,
  Keyboard,
  PenLine,
  RotateCcw,
  ScanBarcode,
  X,
} from 'lucide-react-native';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge, BareInput, Button, Card, EmptyState, Input } from '@/components/ui';
import { formatNumber, parseDecimal, sanitizeDecimalInput } from '@/lib/format';
import { hapticSelection, hapticSuccess, hapticWarning } from '@/lib/haptics';
import {
  buildEatenAtForDate,
  fetchOpenFoodFactsProduct,
  roundMacro,
} from '@/lib/nutrition';
import { describeError, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { OpenFoodFactsProduct } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';

interface BarcodeScannerModalProps {
  visible: boolean;
  targetDate: Date;
  onClose: () => void;
  onSaved: () => void;
  onFallbackToManual: (barcode: string) => void;
}

const GRAM_PRESETS = [50, 100, 150, 200, 250] as const;

function BarcodeScannerBody({
  targetDate,
  onClose,
  onSaved,
  onFallbackToManual,
}: Omit<BarcodeScannerModalProps, 'visible'>) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [permission, requestPermission] = useCameraPermissions();

  const scanLockRef = useRef(false);
  const [torchOn, setTorchOn] = useState(false);
  const [manualCodeOpen, setManualCodeOpen] = useState(false);
  const [manualCode, setManualCode] = useState('');

  const [fetching, setFetching] = useState(false);
  const [scannedBarcode, setScannedBarcode] = useState<string | null>(null);
  const [product, setProduct] = useState<OpenFoodFactsProduct | null>(null);
  const [notFound, setNotFound] = useState(false);

  const [customName, setCustomName] = useState('');
  const [grams, setGrams] = useState('100');
  const [saveAsFavorite, setSaveAsFavorite] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const lookupBarcode = async (code: string) => {
    const clean = code.trim();
    if (!clean) return;

    scanLockRef.current = true;
    setTorchOn(false);
    setScannedBarcode(clean);
    setFetching(true);
    setNotFound(false);
    setProduct(null);
    setErrorMessage(null);

    try {
      const found = await fetchOpenFoodFactsProduct(clean);
      if (!found) {
        hapticWarning();
        setNotFound(true);
        return;
      }
      setProduct(found);
      setCustomName(found.brand ? `${found.name} (${found.brand})` : found.name);
      setGrams(String(found.servingGrams ?? 100));
    } catch (err) {
      hapticWarning();
      setErrorMessage(describeError(err));
    } finally {
      setFetching(false);
    }
  };

  const resetScanner = () => {
    hapticSelection();
    scanLockRef.current = false;
    setScannedBarcode(null);
    setProduct(null);
    setNotFound(false);
    setErrorMessage(null);
    setSaveAsFavorite(false);
  };

  const gramValue = Math.max(0, parseDecimal(grams) ?? 0);
  const factor = gramValue / 100;
  const computed = product
    ? {
        kcal: roundMacro(product.per100g.kcal * factor),
        protein: roundMacro(product.per100g.protein * factor),
        carbs: roundMacro(product.per100g.carbs * factor),
        fat: roundMacro(product.per100g.fat * factor),
      }
    : { kcal: 0, protein: 0, carbs: 0, fat: 0 };

  const handleSaveProduct = async () => {
    if (!user || !product) return;
    setErrorMessage(null);

    if (gramValue <= 0) {
      hapticWarning();
      setErrorMessage('Podaj gramaturę większą od 0 g.');
      return;
    }

    const baseTitle = customName.trim() || product.name;
    const displayTitle = `${baseTitle} (${formatNumber(gramValue, 0)}g)`;

    setSaving(true);
    try {
      const { error } = await supabase.from('meals').insert({
        user_id: user.id,
        eaten_at: buildEatenAtForDate(targetDate),
        name: displayTitle,
        source: 'barcode',
        kcal: computed.kcal,
        protein: computed.protein,
        carbs: computed.carbs,
        fat: computed.fat,
        barcode: product.barcode,
        raw_input: `${product.barcode} · ${formatNumber(gramValue, 0)}g`,
      });

      if (error) {
        hapticWarning();
        setErrorMessage(describeError(error));
        return;
      }

      if (saveAsFavorite) {
        await supabase.from('favorite_meals').insert({
          user_id: user.id,
          name: displayTitle,
          source: 'barcode',
          kcal: computed.kcal,
          protein: computed.protein,
          carbs: computed.carbs,
          fat: computed.fat,
          raw_input: product.barcode,
        });
      }

      hapticSuccess();
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ paddingTop: Math.max(insets.top, 16), paddingBottom: Math.max(insets.bottom, 16) }}
      className="flex-1 bg-bg"
    >
      {/* Header */}
      <View className="flex-row items-center justify-between border-b border-zinc-900 px-4 pb-3">
        <View>
          <Text className="text-xl font-bold text-zinc-50">Skaner kodów kreskowych</Text>
          <Text className="text-xs text-zinc-500">Baza produktów Open Food Facts (EAN / UPC)</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Zamknij"
          onPress={() => {
            hapticSelection();
            onClose();
          }}
          className="h-10 w-10 items-center justify-center rounded-full bg-surface-2"
        >
          <X size={20} color={colors.text} />
        </Pressable>
      </View>

      {/* Camera View vs Result View */}
      {!scannedBarcode ? (
        <View className="flex-1">
          {!permission ? (
            <View className="flex-1 items-center justify-center">
              <ActivityIndicator color={colors.accent} size="large" />
            </View>
          ) : !permission.granted ? (
            <View className="flex-1 justify-center px-4">
              <Card>
                <EmptyState
                  icon={ScanBarcode}
                  title="Wymagany dostęp do aparatu"
                  description="Zezwól aplikacji RepLens na użycie aparatu, aby błyskawicznie skanować kody EAN z opakowań produktów."
                  action={
                    <View className="gap-2.5">
                      <Button
                        title="Włącz aparat"
                        size="lg"
                        onPress={() => void requestPermission()}
                      />
                      <Button
                        title="Wpisz kod EAN ręcznie"
                        variant="secondary"
                        icon={Keyboard}
                        onPress={() => setManualCodeOpen(true)}
                      />
                    </View>
                  }
                />
              </Card>
            </View>
          ) : (
            <View className="flex-1">
              <View className="mx-4 mt-4 flex-1 overflow-hidden rounded-3xl border border-zinc-800 bg-black">
                <CameraView
                  style={{ flex: 1 }}
                  facing="back"
                  enableTorch={torchOn}
                  barcodeScannerSettings={{
                    barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'],
                  }}
                  onBarcodeScanned={(event) => {
                    if (scanLockRef.current || !event.data) return;
                    hapticSuccess();
                    void lookupBarcode(event.data);
                  }}
                />

                {/* Aiming Reticle Overlay */}
                <View
                  pointerEvents="none"
                  style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
                  className="items-center justify-center"
                >
                  <View className="h-44 w-72 justify-between rounded-3xl border-2 border-accent/80 bg-black/15 p-3">
                    <View className="flex-row justify-between">
                      <View className="h-4 w-4 border-l-4 border-t-4 border-accent" />
                      <View className="h-4 w-4 border-r-4 border-t-4 border-accent" />
                    </View>
                    <View className="h-0.5 w-full bg-accent/60" />
                    <View className="flex-row justify-between">
                      <View className="h-4 w-4 border-b-4 border-l-4 border-accent" />
                      <View className="h-4 w-4 border-b-4 border-r-4 border-accent" />
                    </View>
                  </View>
                  <View className="mt-4 rounded-full bg-black/70 px-4 py-1.5">
                    <Text className="text-xs font-semibold text-zinc-200">
                      Nakieruj ramkę na kod kreskowy produktu
                    </Text>
                  </View>
                </View>
              </View>

              {/* Bottom camera controls */}
              <View className="gap-3 px-4 pt-3">
                <View className="flex-row gap-2.5">
                  <Button
                    title={torchOn ? 'Wyłącz latarkę' : 'Latarka'}
                    variant={torchOn ? 'primary' : 'secondary'}
                    icon={torchOn ? FlashlightOff : Flashlight}
                    onPress={() => setTorchOn((prev) => !prev)}
                    className="flex-1"
                  />
                  <Button
                    title="Wpisz kod"
                    variant="secondary"
                    icon={Keyboard}
                    onPress={() => setManualCodeOpen((prev) => !prev)}
                    className="flex-1"
                  />
                </View>
              </View>
            </View>
          )}

          {manualCodeOpen ? (
            <View className="mx-4 mt-3 flex-row items-center gap-2 rounded-2xl border border-zinc-800 bg-surface p-3">
              <View className="h-11 flex-1 justify-center rounded-xl border border-zinc-800 bg-zinc-950 px-3">
                <BareInput
                  value={manualCode}
                  onChangeText={setManualCode}
                  placeholder="Wpisz kod EAN (np. 5900512300108)"
                  keyboardType="number-pad"
                  returnKeyType="search"
                  onSubmitEditing={() => void lookupBarcode(manualCode)}
                  fontSize={15}
                  className="w-full"
                />
              </View>
              <Button
                title="Szukaj"
                size="sm"
                onPress={() => void lookupBarcode(manualCode)}
              />
            </View>
          ) : null}
        </View>
      ) : (
        /* ------------------- SCANNED PRODUCT / FALLBACK ------------------- */
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 16 }}
        >
          {fetching ? (
            <Card className="items-center gap-3 py-12">
              <ActivityIndicator color={colors.accent} size="large" />
              <Text className="text-sm font-semibold text-zinc-200">
                Szukam kodu {scannedBarcode} w Open Food Facts…
              </Text>
            </Card>
          ) : notFound ? (
            <Card className="gap-4">
              <EmptyState
                icon={ScanBarcode}
                title="Nie znaleziono produktu w bazie"
                description={`Kod ${scannedBarcode} nie figuruje jeszcze w bazie Open Food Facts. Możesz jednym dotknięciem wpisać wartości z etykiety ręcznie.`}
              />
              <Button
                title="Wpisz wartości z opakowania ręcznie"
                size="lg"
                icon={PenLine}
                onPress={() => {
                  const code = scannedBarcode;
                  onClose();
                  onFallbackToManual(code);
                }}
              />
              <Button
                title="Skanuj inny kod"
                variant="secondary"
                icon={RotateCcw}
                onPress={resetScanner}
              />
            </Card>
          ) : product ? (
            <>
              <Card className="gap-2 border-accent/30 bg-accent/10">
                <View className="flex-row items-center justify-between">
                  <Badge label={`EAN: ${product.barcode}`} tone="accent" />
                  <Pressable
                    onPress={resetScanner}
                    className="flex-row items-center gap-1 rounded-lg bg-zinc-950/70 px-2.5 py-1"
                  >
                    <RotateCcw size={13} color={colors.accent} />
                    <Text className="text-xs font-bold text-accent">Skanuj inny</Text>
                  </Pressable>
                </View>

                <Text className="mt-1 text-lg font-extrabold text-zinc-50">{product.name}</Text>
                {product.brand ? (
                  <Text className="text-xs font-medium text-zinc-300">Marka: {product.brand}</Text>
                ) : null}

                <View className="mt-1 flex-row items-center justify-between rounded-xl bg-zinc-950/80 px-3 py-2">
                  <Text className="text-xs font-semibold text-zinc-400">Wartości w 100 g:</Text>
                  <Text className="text-xs font-bold text-zinc-200">
                    {formatNumber(product.per100g.kcal, 0)} kcal · B:{' '}
                    {formatNumber(product.per100g.protein, 1)}g · W:{' '}
                    {formatNumber(product.per100g.carbs, 1)}g · T:{' '}
                    {formatNumber(product.per100g.fat, 1)}g
                  </Text>
                </View>
              </Card>

              <Input
                label="Nazwa w dzienniku"
                value={customName}
                onChangeText={setCustomName}
                placeholder={product.name}
              />

              {/* Portion grams + presets */}
              <Card className="gap-3">
                <Input
                  label="Zjedzona gramatura (g / ml)"
                  value={grams}
                  onChangeText={(t) => setGrams(sanitizeDecimalInput(t))}
                  keyboardType="decimal-pad"
                  fontSize={22}
                  className="font-extrabold"
                />

                <View className="flex-row flex-wrap gap-2">
                  {product.servingGrams ? (
                    <Pressable
                      onPress={() => {
                        hapticSelection();
                        setGrams(String(product.servingGrams));
                      }}
                      className={
                        gramValue === product.servingGrams
                          ? 'rounded-xl bg-accent px-3 py-2'
                          : 'rounded-xl border border-accent/40 bg-accent/10 px-3 py-2'
                      }
                    >
                      <Text
                        className={
                          gramValue === product.servingGrams
                            ? 'text-xs font-extrabold text-black'
                            : 'text-xs font-bold text-accent'
                        }
                      >
                        1 porcja ({product.servingGrams}g)
                      </Text>
                    </Pressable>
                  ) : null}

                  {GRAM_PRESETS.map((preset) => {
                    const active = gramValue === preset;
                    return (
                      <Pressable
                        key={preset}
                        onPress={() => {
                          hapticSelection();
                          setGrams(String(preset));
                        }}
                        className={
                          active
                            ? 'rounded-xl bg-accent px-3 py-2'
                            : 'rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2'
                        }
                      >
                        <Text
                          className={
                            active ? 'text-xs font-extrabold text-black' : 'text-xs font-bold text-zinc-300'
                          }
                        >
                          {preset}g
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </Card>

              {/* Live recalculated macros */}
              <Card className="gap-2">
                <Text className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                  Wyliczone dla {formatNumber(gramValue, 0)} g
                </Text>
                <View className="flex-row items-center justify-between pt-1">
                  <View>
                    <Text className="text-3xl font-extrabold text-accent">
                      {formatNumber(computed.kcal, 0)} kcal
                    </Text>
                  </View>
                  <View className="flex-row gap-3">
                    <View className="items-center rounded-xl bg-zinc-950 px-3 py-2">
                      <Text className="text-[11px] text-zinc-500">Białko</Text>
                      <Text className="text-sm font-extrabold text-zinc-100">
                        {formatNumber(computed.protein, 1)}g
                      </Text>
                    </View>
                    <View className="items-center rounded-xl bg-zinc-950 px-3 py-2">
                      <Text className="text-[11px] text-zinc-500">Węgle</Text>
                      <Text className="text-sm font-extrabold text-zinc-100">
                        {formatNumber(computed.carbs, 1)}g
                      </Text>
                    </View>
                    <View className="items-center rounded-xl bg-zinc-950 px-3 py-2">
                      <Text className="text-[11px] text-zinc-500">Tłuszcz</Text>
                      <Text className="text-sm font-extrabold text-zinc-100">
                        {formatNumber(computed.fat, 1)}g
                      </Text>
                    </View>
                  </View>
                </View>
              </Card>

              {/* Save to favorites toggle */}
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: saveAsFavorite }}
                onPress={() => {
                  hapticSelection();
                  setSaveAsFavorite((prev) => !prev);
                }}
                className="flex-row items-center justify-between rounded-2xl border border-zinc-800 bg-surface p-4"
              >
                <View className="flex-row items-center gap-3">
                  <Heart
                    size={20}
                    color={saveAsFavorite ? colors.accent : colors.textMuted}
                    fill={saveAsFavorite ? colors.accent : 'transparent'}
                  />
                  <Text className="text-sm font-bold text-zinc-100">Zapisz też w Ulubionych</Text>
                </View>
                <View
                  className={
                    saveAsFavorite
                      ? 'h-7 w-7 items-center justify-center rounded-lg bg-accent'
                      : 'h-7 w-7 rounded-lg border border-zinc-700 bg-zinc-950'
                  }
                >
                  {saveAsFavorite ? <Check size={16} color="#000000" strokeWidth={3} /> : null}
                </View>
              </Pressable>

              {errorMessage ? (
                <View className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3">
                  <Text className="text-sm font-medium text-red-300">{errorMessage}</Text>
                </View>
              ) : null}

              <Button
                title="Dodaj posiłek do dziennika"
                size="lg"
                loading={saving}
                onPress={() => void handleSaveProduct()}
              />
            </>
          ) : errorMessage ? (
            <Card className="gap-3">
              <Text className="text-sm font-medium text-red-300">{errorMessage}</Text>
              <Button
                title="Wpisz wartości ręcznie"
                icon={PenLine}
                onPress={() => {
                  const code = scannedBarcode;
                  onClose();
                  onFallbackToManual(code);
                }}
              />
              <Button title="Spróbuj ponownie" variant="secondary" onPress={resetScanner} />
            </Card>
          ) : null}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

export function BarcodeScannerModal({
  visible,
  targetDate,
  onClose,
  onSaved,
  onFallbackToManual,
}: BarcodeScannerModalProps) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      {visible ? (
        <BarcodeScannerBody
          targetDate={targetDate}
          onClose={onClose}
          onSaved={onSaved}
          onFallbackToManual={onFallbackToManual}
        />
      ) : null}
    </Modal>
  );
}

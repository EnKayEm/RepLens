# RepLens — Native iOS Strength, Body & AI Nutrition Tracker

![Expo](https://img.shields.io/badge/Expo_SDK_58-000020?style=for-the-badge&logo=expo&logoColor=white)
![React Native](https://img.shields.io/badge/React_Native-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript_Strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![NativeWind](https://img.shields.io/badge/NativeWind_v4-38BDF8?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase_Postgres_%2B_Edge-3ECF8E?style=for-the-badge&logo=supabase&logoColor=black)
![Gemini](https://img.shields.io/badge/Gemini_3.5_Flash_Lite-8E75B2?style=for-the-badge&logo=googlegemini&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/GitHub_Actions_.ipa-2088FF?style=for-the-badge&logo=githubactions&logoColor=white)

**RepLens** to kompletna, prywatna, natywna aplikacja treningowo-dietetyczno-analityczna na **iOS (iPhone)** zaprojektowana w architekturze **Zero-Cost Production (0 zł / mies.)**. Łączy ergonomiczny dziennik siłowy (`kg` / `sztabki` / `BW + kg`, **Ghost Data**, haptyczny auto-stoper przerw), inteligentny moduł żywieniowy napędzany **Google Gemini (`gemini-3.5-flash-lite`)** (analiza posiłków ze zdjęć, doradca *„Na co masz dziś ochotę?”*, skaner kodów kreskowych **Open Food Facts**), kalkulatory składu ciała (**WHtR, US Navy BF%, FFMI**, 7-dniowa średnia krocząca wagi), **interaktywną Heatmapę Mięśni SVG (Przód + Tył)**, **Tygodniowy Raport Trenera AI** oraz chmurowy pipeline GitHub Actions budujący plik **`RepLens.ipa`** pod **SideStore / AltStore** — bez komputera Mac i bez płatnego konta Apple Developer.

---

## Stack technologiczny

| Warstwa | Technologia |
| :--- | :--- |
| **Mobile Framework** | React Native `0.88` + Expo SDK `58` + Expo Router (file-based navigation) |
| **Język** | TypeScript (`strict: true`) |
| **UI, Wykresy & Moduły iOS** | NativeWind v4 (Tailwind CSS), `react-native-svg` (heatmapa anatomiczna i wykresy), `lucide-react-native`, `expo-haptics`, `expo-camera`, `expo-image-picker`, `expo-image-manipulator` |
| **Backend, DB & Auth** | Supabase (PostgreSQL, Row Level Security, RPC `get_previous_sets`, `expo-secure-store`) |
| **AI & Żywienie** | Supabase Edge Function (`ai-nutrition` w Deno) + **`gemini-3.5-flash-lite`** (Structured Outputs JSON) + **Open Food Facts API** |
| **Offline Persistence** | `@react-native-async-storage/async-storage` (automatyczny zapis trwającego treningu i stopera) |
| **iOS Build CI/CD** | GitHub Actions (`macos-latest` → `expo prebuild` → `xcodebuild` → niepodpisany `RepLens.ipa`) |

---

## Struktura projektu

```text
RepLens/
├── .github/workflows/
│   └── build-ios-ipa.yml               # Workflow budujący niepodpisany plik RepLens.ipa na macOS
├── assets/
│   ├── icon.png                        # Ikona aplikacji iOS 1024×1024 (RGB, dark + neon lime)
│   └── splash-icon.png                 # Ekran startowy (Splash Screen)
├── src/
│   ├── app/                            # Nawigacja plikowa Expo Router
│   │   ├── _layout.tsx                 # Root Stack + Stack.Protected + providery
│   │   ├── auth.tsx                    # Logowanie i rejestracja Supabase Auth (iOS Keychain)
│   │   ├── (tabs)/                     # Dolny pasek nawigacji iOS (Trening, Dieta, Ciało, Statystyki)
│   │   │   ├── _layout.tsx
│   │   │   ├── index.tsx               # Centrum treningowe: szybki start, szablony, kalendarz
│   │   │   ├── diet.tsx                # Dashboard Diety: bilans kcal/B/W/T, AI Foto, Doradca AI, EAN
│   │   │   ├── body.tsx                # Pomiary Ciała: wykres 7d średniej, WHtR, US Navy BF%, FFMI, eksport JSON
│   │   │   └── stats.tsx               # Statystyki: SVG Heatmapa mięśni, e1RM Epleya, korelacja diety i Trener AI
│   │   ├── exercises/
│   │   │   ├── index.tsx               # Słownik ćwiczeń z wyszukiwarką i filtrami
│   │   │   └── new.tsx                 # Tworzenie i edycja własnych ćwiczeń / maszyn
│   │   ├── templates/
│   │   │   └── edit.tsx                # Edytor szablonów treningowych (Upper A, Lower A, FBW)
│   │   └── workout/
│   │       ├── active.tsx              # Aktywny trening: Ghost Data, serie W, RIR, auto-stoper
│   │       ├── history.tsx             # Miesięczny kalendarz treningowy i historia sesji
│   │       └── [id].tsx                # Szczegóły wykonanej sesji, tonaż kg, ~1RM i powtarzanie
│   ├── components/
│   │   ├── body/                       # Modale profilu (wzrost/płeć) i pełnych pomiarów obwodów
│   │   ├── charts/                     # Natywne wykresy SVG (waga + 7d średnia, słupki, progresja e1RM)
│   │   ├── diet/                       # Moduły Diety: Analiza AI, Doradca AI, Skaner EAN, Ulubione, Cele
│   │   ├── stats/                      # Interaktywna Heatmapa SVG (Przód + Tył) oraz Tygodniowy Raport AI
│   │   └── ...                         # Komponenty UI (iOS-safe BareInput), Header, RestTimerBar, Calendar
│   ├── lib/                            # Supabase, nutrition/AI, bodyMetrics, analytics, format, haptyka
│   └── providers/                      # AuthProvider oraz ActiveWorkoutProvider (AsyncStorage)
├── supabase/
│   ├── functions/ai-nutrition/index.ts # Edge Function Deno (analyze_meal, suggest_meals, weekly_report)
│   ├── config.toml                     # Konfiguracja funkcji Edge dla Supabase CLI
│   ├── schema.sql                      # Pełny schemat bazy pod Etapy 1–3 + RLS + RPC
│   ├── migration_stage2.sql            # Idempotentna migracja Etapu 2 (ai_usage_logs, dietary_preferences)
│   ├── migration_stage3.sql            # Idempotentna migracja Etapu 3 (obwody ciała, ai_weekly_reports)
│   └── seed_exercises.sql              # Polska baza 43 ćwiczeń siłowych (kg / plates / bw_plus)
├── .env.example                        # Szablon zmiennych środowiskowych
├── app.json                            # Konfiguracja iOS (buildNumber: "3", uprawnienia kamery/zdjęć)
└── package.json
```

---

## Uruchomienie lokalne i konfiguracja Supabase

### 1. Baza danych PostgreSQL (SQL Editor)
- **Nowa instalacja (od zera):** W **Supabase Dashboard → SQL Editor** uruchom kolejno [`supabase/schema.sql`](./supabase/schema.sql) oraz [`supabase/seed_exercises.sql`](./supabase/seed_exercises.sql).
- **Aktualizacja istniejącej bazy (bez utraty treningów i posiłków):**
  - Jeśli masz bazę z Etapu 1: uruchom [`supabase/migration_stage2.sql`](./supabase/migration_stage2.sql), a następnie [`supabase/migration_stage3.sql`](./supabase/migration_stage3.sql).
  - Jeśli masz bazę z Etapu 2: uruchom wyłącznie [`supabase/migration_stage3.sql`](./supabase/migration_stage3.sql) (dodaje brakujące kolumny obwodów/płci oraz tabelę `ai_weekly_reports` z politykami RLS).

### 2. Klucz Gemini API i wdrożenie funkcji `ai-nutrition`
1. Wejdź na [Google AI Studio (aistudio.google.com/apikey)](https://aistudio.google.com/apikey) i wygeneruj darmowy klucz **Gemini API Key** (funkcja domyślnie korzysta ze stabilnego i szybkiego modelu **`gemini-3.5-flash-lite`**, z opcją nadpisania przez opcjonalny sekret `GEMINI_MODEL`).
2. Wdróż zaktualizowaną funkcję [`supabase/functions/ai-nutrition/index.ts`](./supabase/functions/ai-nutrition/index.ts) obsługującą wszystkie 3 akcje (`analyze_meal`, `suggest_meals`, `weekly_report`):
   ```bash
   npx supabase login
   npx supabase link --project-ref TWOJ_PROJECT_REF
   npx supabase secrets set GEMINI_API_KEY=AIzaSy...TwojKlucz
   npx supabase functions deploy ai-nutrition --no-verify-jwt
   ```
   *(Lub w przeglądarce: **Supabase Dashboard → Edge Functions → `ai-nutrition` → Edit / Via Editor**, wklej aktualny kod z `supabase/functions/ai-nutrition/index.ts`, zapisz z wyłączonym „Enforce JWT verification” — autoryzację JWT weryfikuje bezpośrednio `supabase.auth.getUser()` wewnątrz funkcji).*

### 3. Podgląd na żywo w Expo Go
```bash
npm install
cp .env.example .env
# Wpisz EXPO_PUBLIC_SUPABASE_URL oraz EXPO_PUBLIC_SUPABASE_ANON_KEY do .env
npx expo start
```

---

## Budowanie pliku `.ipa` (GitHub Actions) i instalacja przez SideStore

1. Wypchnij kod na prywatne repozytorium **GitHub**.
2. Upewnij się, że w **Settings → Secrets and variables → Actions** ustawione są:
   - `EXPO_PUBLIC_SUPABASE_URL`
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY`
3. Otwórz **Actions → Build Unsigned iOS IPA (RepLens) → Run workflow**.
4. Pobierz artefakt **`RepLens-ipa`**, rozpakuj **`RepLens.ipa`** na iPhonie i zainstaluj w **SideStore / AltStore** (**My Apps → `+`**).

---

## Roadmapa projektu

- [x] **Etap 1 — Fundament, Trening i Build `.ipa` (Gotowe ✅)**
  - [x] Autoryzacja Supabase Auth z szyfrowanym zapisem sesji w iOS Keychain (`expo-secure-store`)
  - [x] Polska baza ćwiczeń (`kg`, `plates` z połówkami sztabek, `bw_plus`) + własne ćwiczenia i notatki sprzętowe
  - [x] Szablony treningowe, aktywny trening z **Ghost Data**, serie rozgrzewkowe (`W`), RIR, haptyka i auto-stoper przerw
  - [x] Zapis offline `AsyncStorage`, miesięczny kalendarz treningowy oraz workflow GitHub Actions → `RepLens.ipa`
- [x] **Etap 2 — Dieta, Gemini AI (`gemini-3.5-flash-lite`) i Skaner Kodów (Gotowe ✅)**
  - [x] Bezpieczna funkcja `supabase/functions/ai-nutrition` w Deno (JWT Auth, limit payloadu, Structured Outputs JSON, logi `ai_usage_logs`)
  - [x] Analiza posiłków ze zdjęć i opisu (kompresja po stronie iPhone'a do `1024px` JPEG `0.7`, ekran weryfikacji z mnożnikiem porcji `0.5x–1.5x` i edycją makro)
  - [x] Doradca **„Na co masz dziś ochotę?”** uwzględniający pozostały budżet kcal/B/W/T, alergie, nielubiane produkty i sprzęt kuchenny
  - [x] Natywny skaner kodów kreskowych `expo-camera` (`ean13`, `ean8`, `upc_a`, `upc_e`) z bazą **Open Food Facts**, latarką i przelicznikiem gramatury
  - [x] Ulubione posiłki **1-Click** oraz kopiowanie posiłków / całego dnia **„Z wczoraj”**
- [x] **Etap 3 — Metryki Ciała, Interaktywna Heatmapa SVG, Analityka i Trener AI (Gotowe ✅)**
  - [x] Szybkie logowanie wagi + pełne pomiary obwodów (talia, szyja, biodra, klatka, biceps, udo) + natywny eksport kopii zapasowej JSON (`Share.share`)
  - [x] Wykres SVG masy ciała z **7-dniową średnią kroczącą** i trendem tygodniowym oraz automatyczne wskaźniki **WHtR**, **US Navy BF%**, **LBM** i znormalizowane **FFMI**
  - [x] Interaktywna anatomiczna **SVG Heatmapa Mięśni (Przód + Tył)** z wagami `1.0` / `0.5`, 5-stopniową skalą objętości i panelem szczegółów każdej partii
  - [x] Dashboardy `Tydzień (7d)` / `Miesiąc (30d)` / `Rok (365d)`, progresja siły **e1RM (wzór Epleya)** / sztabek (`szt.`) z All-Time PR oraz korelacja kalorii ze zmianą 7-dniowej średniej wagi
  - [x] **Tygodniowy Raport Trenera AI** (`weekly_report` w `ai-nutrition`) z oceną `X/10`, 3 priorytetami na kolejny tydzień i historią raportów w `ai_weekly_reports`

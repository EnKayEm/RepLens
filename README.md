# RepLens — Native iOS Strength & AI Nutrition Tracker

![Expo](https://img.shields.io/badge/Expo_SDK_58-000020?style=for-the-badge&logo=expo&logoColor=white)
![React Native](https://img.shields.io/badge/React_Native-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript_Strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![NativeWind](https://img.shields.io/badge/NativeWind_v4-38BDF8?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase_Postgres_%2B_Edge-3ECF8E?style=for-the-badge&logo=supabase&logoColor=black)
![Gemini](https://img.shields.io/badge/Gemini_2.5_Flash-8E75B2?style=for-the-badge&logo=googlegemini&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/GitHub_Actions_.ipa-2088FF?style=for-the-badge&logo=githubactions&logoColor=white)

**RepLens** to prywatna, natywna aplikacja treningowo-dietetyczna na **iOS (iPhone)** zaprojektowana w architekturze **Zero-Cost Production (0 zł / mies.)**. Łączy ergonomiczny dziennik siłowy (`kg` / `sztabki` / `BW + kg`, **Ghost Data**, haptyczny auto-stoper przerw), inteligentny moduł żywieniowy napędzany **Google Gemini 2.5 Flash** (analiza posiłków ze zdjęć, doradca *„Na co masz dziś ochotę?”*, skaner kodów kreskowych **Open Food Facts** oraz szablony **1-Click / Kopiuj z wczoraj**) i chmurowy pipeline GitHub Actions budujący plik **`RepLens.ipa`** pod **SideStore / AltStore** — bez komputera Mac i bez płatnego konta Apple Developer.

---

## Stack technologiczny

| Warstwa | Technologia |
| :--- | :--- |
| **Mobile Framework** | React Native `0.88` + Expo SDK `58` + Expo Router (file-based navigation) |
| **Język** | TypeScript (`strict: true`) |
| **UI & Natywne moduły iOS** | NativeWind v4 (Tailwind CSS), `lucide-react-native`, `expo-haptics`, `expo-camera`, `expo-image-picker`, `expo-image-manipulator` |
| **Backend, DB & Auth** | Supabase (PostgreSQL, Row Level Security, RPC `get_previous_sets`, `expo-secure-store`) |
| **AI & Żywienie** | Supabase Edge Function (`ai-nutrition` w Deno) + **Gemini 2.5 Flash** (Structured Outputs JSON) + **Open Food Facts API** |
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
│   │   │   ├── body.tsx                # Zapowiedź Etapu 3 (WHtR, US Navy BF%, FFMI)
│   │   │   └── stats.tsx               # Zapowiedź Etapu 3 (SVG Heatmapa mięśni, 1RM, Adaptive TDEE)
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
│   │   ├── diet/                       # Moduły Etapu 2: Analiza AI, Doradca AI, Skaner EAN, Ulubione, Cele
│   │   └── ...                         # Komponenty UI (iOS-safe BareInput), Header, RestTimerBar, Calendar
│   ├── lib/                            # Supabase + SecureStore, nutrition/AI/OFF client, format, haptyka
│   └── providers/                      # AuthProvider oraz ActiveWorkoutProvider (AsyncStorage)
├── supabase/
│   ├── functions/ai-nutrition/index.ts # Edge Function Deno pośrednicząca do Gemini 2.5 Flash
│   ├── config.toml                     # Konfiguracja funkcji Edge dla Supabase CLI
│   ├── schema.sql                      # Pełny schemat bazy pod Etapy 1–3 + RLS + RPC
│   ├── migration_stage2.sql            # Idempotentna migracja Etapu 2 dla istniejącej bazy z Etapu 1
│   └── seed_exercises.sql              # Polska baza 43 ćwiczeń siłowych (kg / plates / bw_plus)
├── .env.example                        # Szablon zmiennych środowiskowych
├── app.json                            # Konfiguracja iOS (bundleIdentifier, uprawnienia kamery/zdjęć)
└── package.json
```

---

## Uruchomienie lokalne i konfiguracja Supabase (Etap 1 + Etap 2)

### 1. Baza danych PostgreSQL (SQL Editor)
- **Nowa instalacja:** W **Supabase Dashboard → SQL Editor** uruchom kolejno [`supabase/schema.sql`](./supabase/schema.sql) oraz [`supabase/seed_exercises.sql`](./supabase/seed_exercises.sql).
- **Aktualizacja istniejącej bazy z Etapu 1 (bez utraty treningów):** W **SQL Editor** wklej i uruchom [`supabase/migration_stage2.sql`](./supabase/migration_stage2.sql) (dodaje tabelę `ai_usage_logs` z RLS oraz rozszerza `user_profile.dietary_preferences`).

### 2. Darmowy klucz Gemini API i wdrożenie funkcji `ai-nutrition`
1. Wejdź na [Google AI Studio (aistudio.google.com/apikey)](https://aistudio.google.com/apikey) i wygeneruj darmowy klucz **Gemini API Key** (Free Tier obejmuje `gemini-2.5-flash`).
2. Wdróż funkcję `supabase/functions/ai-nutrition/index.ts` (klucz `GEMINI_API_KEY` żyje wyłącznie na serwerze Supabase — nigdy w `.env` ani w pliku `.ipa`):
   ```bash
   npx supabase login
   npx supabase link --project-ref TWOJ_PROJECT_REF
   npx supabase secrets set GEMINI_API_KEY=AIzaSy...TwojKlucz
   npx supabase functions deploy ai-nutrition --no-verify-jwt
   ```
   *(Alternatywnie możesz wkleić kod funkcji bezpośrednio w przeglądarce w **Supabase Dashboard → Edge Functions → Deploy a new function → Via Editor** o nazwie `ai-nutrition`, wyłączyć „Enforce JWT verification” w ustawieniach funkcji — autoryzację JWT weryfikuje sam kod funkcji przez `supabase.auth.getUser()` — oraz dodać sekret `GEMINI_API_KEY` w **Edge Functions → Secrets**).*

### 3. Podgląd na żywo w Expo Go
```bash
npm install
cp .env.example .env
# Wpisz EXPO_PUBLIC_SUPABASE_URL oraz EXPO_PUBLIC_SUPABASE_ANON_KEY do .env
npx expo start
```

---

## Budowanie pliku `.ipa` (GitHub Actions) i instalacja przez SideStore

> **Ważne po Etapie 2:** Ponieważ Etap 2 dodał natywne moduły i uprawnienia iOS (`NSCameraUsageDescription`, `NSPhotoLibraryUsageDescription`, `expo-camera`, `expo-image-picker`, `expo-image-manipulator`), po wypchnięciu zmian zbuduj nowy plik `RepLens.ipa` w GitHub Actions i zaktualizuj go w SideStore.

1. Wypchnij kod na prywatne repozytorium **GitHub**.
2. Upewnij się, że w **Settings → Secrets and variables → Actions** dodane są sekrety:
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
- [x] **Etap 2 — Dieta, Gemini 2.5 Flash AI i Skaner Kodów (Gotowe ✅)**
  - [x] Bezpieczna funkcja `supabase/functions/ai-nutrition` w Deno (JWT Auth, limit payloadu, Structured Outputs JSON, logi `ai_usage_logs`)
  - [x] Analiza posiłków ze zdjęć i opisu (kompresja po stronie iPhone'a do `1024px` JPEG `0.7`, ekran weryfikacji z mnożnikiem porcji `0.5x–1.5x` i edycją makro)
  - [x] Doradca **„Na co masz dziś ochotę?”** uwzględniający pozostały budżet kcal/B/W/T, alergie, nielubiane produkty i sprzęt kuchenny (np. Air Fryer)
  - [x] Natywny skaner kodów kreskowych `expo-camera` (`ean13`, `ean8`, `upc_a`, `upc_e`) z bazą **Open Food Facts**, latarką i przelicznikiem gramatury
  - [x] Ulubione posiłki **1-Click** oraz kopiowanie pojedynczych posiłków lub całego dnia **„Z wczoraj”**
- [ ] **Etap 3 — Metryki Ciała, Heatmapa SVG i Analityka 🚧**
  - [ ] Pomiary sylwetki zamiast BMI: **WHtR**, **US Navy Body Fat %**, **FFMI** oraz 7-dniowa średnia krocząca wagi
  - [ ] Interaktywna wektorowa **SVG Heatmapa mięśni** (sylwetka przód + tył, wagi `1.0` / `0.5`)
  - [ ] Dashboardy Tydzień / Miesiąc / Rok, wykresy 1RM (wzór Epleya), siatka roczna w stylu GitHub Contribution Graph, Adaptive TDEE oraz raport AI Coach

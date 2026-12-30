# RepLens — Native iOS Strength & Nutrition Tracker

![Expo](https://img.shields.io/badge/Expo_SDK_58-000020?style=for-the-badge&logo=expo&logoColor=white)
![React Native](https://img.shields.io/badge/React_Native-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript_Strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![NativeWind](https://img.shields.io/badge/NativeWind_v4-38BDF8?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase_Postgres_%2B_RLS-3ECF8E?style=for-the-badge&logo=supabase&logoColor=black)
![GitHub Actions](https://img.shields.io/badge/GitHub_Actions_.ipa-2088FF?style=for-the-badge&logo=githubactions&logoColor=white)

**RepLens** to prywatna, natywna aplikacja treningowo-dietetyczna na **iOS (iPhone)** zaprojektowana w architekturze **Zero-Cost Production (0 zł / mies.)**. Łączy ergonomiczny dziennik siłowy pod obsługę jedną ręką na siłowni (z obsługą wolnych ciężarów `kg`, wyciągów/bram na sztabki `plates` oraz masy ciała `bw_plus`), podpowiedzi **Ghost Data**, haptyczny auto-stoper przerw oraz chmurowy pipeline GitHub Actions kompilujący gotowy plik **`RepLens.ipa`** do instalacji przez **SideStore / AltStore** — bez komputera Mac i bez płatnego konta Apple Developer.

---

## Stack technologiczny

| Warstwa | Technologia |
| :--- | :--- |
| **Mobile Framework** | React Native `0.88` + Expo SDK `58` + Expo Router (file-based navigation) |
| **Język** | TypeScript (`strict: true`) |
| **UI & Ergonomia** | NativeWind v4 (Tailwind CSS), `lucide-react-native`, `expo-haptics`, Dark-Mode First |
| **Backend & Auth** | Supabase (PostgreSQL, Row Level Security, RPC `get_previous_sets`, `expo-secure-store`) |
| **Offline Persistence** | `@react-native-async-storage/async-storage` (automatyczny zapis aktywnej sesji i stopera) |
| **iOS Build CI/CD** | GitHub Actions (`macos-latest` → `expo prebuild` → `xcodebuild` → niepodpisany `RepLens.ipa`) |

---

## Struktura projektu

```text
RepLens/
├── .github/workflows/
│   └── build-ios-ipa.yml          # Ręczny workflow budujący niepodpisany plik RepLens.ipa na macOS
├── assets/
│   ├── icon.png                   # Ikona aplikacji iOS 1024×1024 (RGB, dark + neon lime)
│   └── splash-icon.png            # Ekran startowy (Splash Screen)
├── src/
│   ├── app/                       # Nawigacja plikowa Expo Router
│   │   ├── _layout.tsx            # Root Stack + ochrona tras (Stack.Protected) + providery
│   │   ├── auth.tsx               # Logowanie i rejestracja Supabase Auth (Keychain / SecureStore)
│   │   ├── (tabs)/                # Dolny pasek nawigacji iOS (Trening, Dieta, Ciało, Statystyki)
│   │   │   ├── _layout.tsx
│   │   │   ├── index.tsx          # Centrum treningowe: szybki start, szablony, kalendarz
│   │   │   ├── diet.tsx           # Widok zapowiedzi Etapu 2 (Dieta + Gemini AI)
│   │   │   ├── body.tsx           # Widok zapowiedzi Etapu 3 (WHtR, Navy BF%, FFMI)
│   │   │   └── stats.tsx          # Widok zapowiedzi Etapu 3 (SVG Heatmapa mięśni, 1RM, TDEE)
│   │   ├── exercises/
│   │   │   ├── index.tsx          # Słownik ćwiczeń z wyszukiwarką i filtrami partii/jednostek
│   │   │   └── new.tsx            # Dodawanie i edycja własnych ćwiczeń + notatka o maszynie
│   │   ├── templates/
│   │   │   └── edit.tsx           # Tworzenie i edycja planów treningowych (np. Upper A, Lower A, FBW)
│   │   └── workout/
│   │       ├── active.tsx         # Aktywny trening: Ghost Data, serie W, RIR, auto-stoper przerw
│   │       ├── history.tsx        # Miesięczny kalendarz treningowy i pełna historia sesji
│   │       └── [id].tsx           # Szczegóły wykonanego treningu, tonaż kg, ~1RM i powtarzanie sesji
│   ├── components/                # Komponenty wielokrotnego użytku (UI, Header, RestTimerBar, Calendar)
│   ├── lib/                       # Klient Supabase + SecureStore chunking, typy, formatowanie, haptyka
│   └── providers/                 # AuthProvider oraz ActiveWorkoutProvider (AsyncStorage + Ghost Data)
├── supabase/
│   ├── schema.sql                 # Kompletny schemat bazy pod Etapy 1–3 + RLS + RPC get_previous_sets
│   └── seed_exercises.sql         # Polska baza 43 ćwiczeń siłowych (kg / plates / bw_plus)
├── .env.example                   # Szablon zmiennych środowiskowych
├── app.json                       # Konfiguracja iOS (bundleIdentifier: com.local.replens, dark UI)
└── package.json
```

---

## Szybki start lokalny (Expo Go + Supabase)

### 1. Konfiguracja bazy Supabase
1. Utwórz darmowy projekt na [supabase.com](https://supabase.com).
2. Przejdź do **SQL Editor → New query**:
   - Wklej całą zawartość pliku [`supabase/schema.sql`](./supabase/schema.sql) i kliknij **Run**.
   - W nowym zapytaniu wklej [`supabase/seed_exercises.sql`](./supabase/seed_exercises.sql) i kliknij **Run**.
3. *(Opcjonalnie dla prywatnej aplikacji)* W **Authentication → Providers → Email** wyłącz **Confirm email**, aby logować się natychmiast po rejestracji bez klikania linku aktywacyjnego.
4. W **Project Settings → API** skopiuj **Project URL** oraz klucz **`anon` `public`**.

### 2. Instalacja i uruchomienie podglądu w Expo Go
```bash
# 1. Zainstaluj zależności
npm install

# 2. Utwórz lokalny plik .env (jest ignorowany przez Git)
cp .env.example .env
# Uzupełnij EXPO_PUBLIC_SUPABASE_URL oraz EXPO_PUBLIC_SUPABASE_ANON_KEY w pliku .env

# 3. Uruchom serwer deweloperski i zeskanuj kod QR aparatem iPhone'a (aplikacja Expo Go)
npx expo start
```

---

## Kompilacja natywnego pliku `.ipa` (GitHub Actions) i instalacja przez SideStore

Nie potrzebujesz komputera Mac ani płatnego konta Apple Developer:

1. Wypchnij repozytorium na swoje konto **GitHub** (najlepiej jako repozytorium prywatne).
2. Na GitHubie wejdź w **Settings → Secrets and variables → Actions → New repository secret** i dodaj dwa sekrety:
   - `EXPO_PUBLIC_SUPABASE_URL` — Twój URL projektu Supabase
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY` — Twój klucz `anon public` z Supabase
3. Przejdź do zakładki **Actions → Build Unsigned iOS IPA (RepLens)** i kliknij **Run workflow**.
4. Po ok. 6–10 minutach pobierz wygenerowany artefakt **`RepLens-ipa`** i rozpakuj z niego plik **`RepLens.ipa`** na iPhonie (w aplikacji *Pliki*).
5. Otwórz na iPhonie **SideStore** (lub **AltStore**), przejdź do **My Apps → `+`**, wskaż pobrany `RepLens.ipa` i zainstaluj — aplikacja pojawi się na ekranie głównym z własną ikoną **RepLens**.

---

## Roadmapa projektu

- [x] **Etap 1 — Fundament, Trening i Build `.ipa` (Gotowe ✅)**
  - [x] Autoryzacja Supabase Auth z szyfrowanym zapisem sesji w iOS Keychain (`expo-secure-store`)
  - [x] Kompletny schemat PostgreSQL + Row Level Security (`auth.uid() = user_id`) pod wszystkie 3 etapy
  - [x] Polska baza ćwiczeń z podziałem na `kg`, `plates` (sztabki + ułamki typu `6,5`) oraz `bw_plus` + własne ćwiczenia i `equipment_note`
  - [x] Szablony treningowe (tworzenie, edycja, szybki generator Upper A / Lower A / FBW)
  - [x] Aktywny trening z **Ghost Data** (`Poprz.: 25kg × 10`), przełącznikiem rozgrzewki (`W`), RIR, haptyką i pływającym auto-stoperem przerw (`-15s`, `+15s`, `Pomiń`, presety `60/90/120/180s`)
  - [x] Odporność na zamknięcie aplikacji (`AsyncStorage`) + miesięczny kalendarz i szczegóły sesji
  - [x] Automatyczny workflow GitHub Actions budujący `RepLens.ipa` pod SideStore / AltStore
- [ ] **Etap 2 — Dieta i Gemini 2.5 Flash AI 🚧**
  - [ ] Supabase Edge Function chroniąca `GEMINI_API_KEY` po stronie serwera
  - [ ] Analiza posiłków ze zdjęć (kompresja po stronie telefonu do `1024px`, Structured Outputs JSON, ekran weryfikacji)
  - [ ] Doradca posiłków **„Na co masz dziś ochotę?”** z automatycznym kontekstem pozostałych kcal i B/W/T (zachcianka, przegląd lodówki, tryb Przed/Po treningu)
  - [ ] Natywny skaner kodów kreskowych (Open Food Facts API) oraz ulubione posiłki **1-Click**
- [ ] **Etap 3 — Metryki Ciała, Heatmapa SVG i Analityka 🚧**
  - [ ] Pomiary sylwetki zamiast BMI: **WHtR**, **US Navy Body Fat %**, **FFMI** oraz 7-dniowa średnia krocząca wagi
  - [ ] Interaktywna wektorowa **SVG Heatmapa mięśni** (sylwetka przód + tył, wagi `1.0` / `0.5`)
  - [ ] Dashboardy Tydzień / Miesiąc / Rok, wykresy 1RM (wzór Epleya), siatka roczna w stylu GitHub Contribution Graph, Adaptive TDEE oraz cotygodniowy raport AI Coach

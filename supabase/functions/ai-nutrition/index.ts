// =============================================================================
// RepLens — Supabase Edge Function: ai-nutrition (Deno)
// Proxies requests to Google Gemini 2.5 Flash using Structured Outputs so that
// GEMINI_API_KEY remains strictly server-side and never enters the iOS .ipa.
// =============================================================================

import { createClient } from 'npm:@supabase/supabase-js@2';

const GEMINI_MODEL = 'gemini-2.5-flash';
const MAX_IMAGE_BYTES = Math.round(1.5 * 1024 * 1024); // ~1.5 MB binary image cap
const MAX_REQUEST_CHARS = 2_600_000; // guards raw JSON body size

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

/* ------------------------ Gemini Structured Schemas ----------------------- */

const ANALYZE_MEAL_SCHEMA = {
  type: 'OBJECT',
  properties: {
    meal_name: {
      type: 'STRING',
      description: 'Krótka, naturalna nazwa posiłku po polsku.',
    },
    items: {
      type: 'ARRAY',
      description: 'Lista rozpoznanych składników z szacowaną gramaturą i makroskładnikami.',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          estimated_grams: { type: 'NUMBER' },
          kcal: { type: 'NUMBER' },
          protein: { type: 'NUMBER' },
          carbs: { type: 'NUMBER' },
          fat: { type: 'NUMBER' },
        },
        required: ['name', 'estimated_grams', 'kcal', 'protein', 'carbs', 'fat'],
      },
    },
    total: {
      type: 'OBJECT',
      description: 'Łączna suma kalorii i makroskładników całego posiłku.',
      properties: {
        kcal: { type: 'NUMBER' },
        protein: { type: 'NUMBER' },
        carbs: { type: 'NUMBER' },
        fat: { type: 'NUMBER' },
      },
      required: ['kcal', 'protein', 'carbs', 'fat'],
    },
    confidence: {
      type: 'STRING',
      enum: ['low', 'medium', 'high'],
    },
    notes: {
      type: 'STRING',
      description: 'Krótkie wyjaśnienie przyjętych założeń po polsku (np. gramatura, tłuszcz do smażenia).',
    },
  },
  required: ['meal_name', 'items', 'total', 'confidence', 'notes'],
};

const SUGGEST_MEALS_SCHEMA = {
  type: 'OBJECT',
  properties: {
    suggestions: {
      type: 'ARRAY',
      description: 'Dokładnie 3 konkretne propozycje posiłków dopasowane do budżetu makro.',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          prep_time_min: { type: 'INTEGER' },
          kcal: { type: 'NUMBER' },
          protein: { type: 'NUMBER' },
          carbs: { type: 'NUMBER' },
          fat: { type: 'NUMBER' },
          ingredients: {
            type: 'ARRAY',
            items: { type: 'STRING' },
          },
          steps: {
            type: 'ARRAY',
            items: { type: 'STRING' },
          },
          why_it_fits: { type: 'STRING' },
        },
        required: [
          'name',
          'prep_time_min',
          'kcal',
          'protein',
          'carbs',
          'fat',
          'ingredients',
          'steps',
          'why_it_fits',
        ],
      },
    },
  },
  required: ['suggestions'],
};

/* ----------------------------- Request Types ------------------------------ */

interface AnalyzeMealPayload {
  action: 'analyze_meal';
  imageBase64?: string;
  mimeType?: string;
  textContext?: string;
}

interface DietaryPreferencesInput {
  disliked_foods?: string[];
  allergies?: string[];
  kitchen_equipment?: string[];
  diet_notes?: string;
}

interface SuggestMealsPayload {
  action: 'suggest_meals';
  remaining?: {
    kcal?: number;
    protein?: number;
    carbs?: number;
    fat?: number;
  };
  cravingText?: string;
  tags?: string[];
  maxMinutes?: number;
  dietaryPreferences?: DietaryPreferencesInput;
}

type RequestPayload = AnalyzeMealPayload | SuggestMealsPayload;

/* ------------------------------ Gemini Caller ----------------------------- */

async function callGemini(params: {
  apiKey: string;
  systemInstruction: string;
  parts: Record<string, unknown>[];
  responseSchema: Record<string, unknown>;
  temperature?: number;
}): Promise<{ ok: true; data: unknown } | { ok: false; status: number; message: string }> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': params.apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: params.systemInstruction }],
        },
        contents: [
          {
            role: 'user',
            parts: params.parts,
          },
        ],
        generationConfig: {
          temperature: params.temperature ?? 0.35,
          responseMimeType: 'application/json',
          responseSchema: params.responseSchema,
        },
      }),
    });
  } catch {
    return {
      ok: false,
      status: 502,
      message: 'Nie udało się połączyć z usługą Google Gemini. Sprawdź połączenie i spróbuj ponownie.',
    };
  }

  if (!response.ok) {
    if (response.status === 429) {
      return {
        ok: false,
        status: 429,
        message:
          'Przekroczono darmowy limit zapytań Gemini API (Free Tier). Odczekaj około 60 sekund i spróbuj ponownie.',
      };
    }
    if (response.status === 400 || response.status === 403) {
      const errBody = await response.text().catch(() => '');
      const keyProblem = /api[_ -]?key/i.test(errBody);
      return {
        ok: false,
        status: response.status,
        message: keyProblem
          ? 'Nieprawidłowy klucz GEMINI_API_KEY w sekretach Supabase Edge Function.'
          : 'Żądanie zostało odrzucone przez Gemini API. Spróbuj użyć mniejszego zdjęcia lub doprecyzować opis.',
      };
    }
    return {
      ok: false,
      status: 502,
      message: `Usługa Gemini AI jest chwilowo niedostępna (kod ${response.status}). Spróbuj ponownie za chwilę.`,
    };
  }

  const payload = await response.json().catch(() => null);
  const rawText: string | undefined = payload?.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!rawText) {
    return {
      ok: false,
      status: 422,
      message: 'Model AI nie zwrócił wyniku dla tego zapytania. Doprecyzuj opis lub zrób wyraźniejsze zdjęcie.',
    };
  }

  try {
    return { ok: true, data: JSON.parse(rawText) };
  } catch {
    return {
      ok: false,
      status: 502,
      message: 'Otrzymano niepoprawny format odpowiedzi z modelu AI. Spróbuj ponownie.',
    };
  }
}

/* ------------------------------- Entrypoint ------------------------------- */

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Dozwolona jest wyłącznie metoda POST.' }, 405);
  }

  // 1. Verify authenticated user JWT
  const authHeader = req.headers.get('Authorization') ?? '';
  const jwt = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!jwt) {
    return jsonResponse({ error: 'Brak tokenu autoryzacji. Zaloguj się ponownie w aplikacji.' }, 401);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const geminiApiKey = Deno.env.get('GEMINI_API_KEY')?.trim() ?? '';

  if (!supabaseUrl || !supabaseAnonKey) {
    return jsonResponse({ error: 'Błąd konfiguracji środowiska Supabase Edge Function.' }, 500);
  }
  if (!geminiApiKey) {
    return jsonResponse(
      {
        error:
          'Brak klucza GEMINI_API_KEY w sekretach Supabase. Ustaw sekret GEMINI_API_KEY w panelu Supabase (Edge Functions -> Secrets).',
      },
      500,
    );
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: {
      headers: { Authorization: `Bearer ${jwt}` },
    },
  });

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser(jwt);

  if (authError || !user) {
    return jsonResponse({ error: 'Sesja wygasła lub jest nieprawidłowa. Zaloguj się ponownie.' }, 401);
  }

  // 2. Read & size-check payload
  const rawBody = await req.text().catch(() => '');
  if (!rawBody) {
    return jsonResponse({ error: 'Puste ciało żądania.' }, 400);
  }
  if (rawBody.length > MAX_REQUEST_CHARS) {
    return jsonResponse(
      { error: 'Przesłany obraz przekracza limit 1,5 MB. Wybierz mniejsze zdjęcie.' },
      413,
    );
  }

  let body: RequestPayload;
  try {
    body = JSON.parse(rawBody) as RequestPayload;
  } catch {
    return jsonResponse({ error: 'Nieprawidłowy format JSON żądania.' }, 400);
  }

  // 3. Dispatch action
  if (body.action === 'analyze_meal') {
    const cleanText = body.textContext?.trim() ?? '';
    const rawBase64 = body.imageBase64?.trim() ?? '';
    const strippedBase64 = rawBase64.replace(/^data:[^;]+;base64,/i, '');

    if (!strippedBase64 && !cleanText) {
      return jsonResponse(
        { error: 'Dodaj zdjęcie posiłku lub wpisz jego opis tekstowy.' },
        400,
      );
    }

    if (strippedBase64) {
      const approxBytes = Math.floor((strippedBase64.length * 3) / 4);
      if (approxBytes > MAX_IMAGE_BYTES) {
        return jsonResponse(
          { error: 'Zdjęcie przekracza dopuszczalny rozmiar 1,5 MB.' },
          413,
        );
      }
    }

    const mimeType =
      body.mimeType && /^image\/(jpeg|jpg|png|webp|heic|heif)$/i.test(body.mimeType)
        ? body.mimeType
        : 'image/jpeg';

    const systemInstruction = [
      'Jesteś doświadczonym polskim dietetykiem sportowym szacującym kaloryczność oraz makroskładniki posiłków.',
      'ZASADA NADRZĘDNOŚCI OPISU: Jeśli użytkownik podał opis tekstowy (np. dokładną gramaturę "200g kurczaka", "smażone bez oleju", "sos zero", "skyr zamiast śmietany"), traktuj informacje tekstowe użytkownika jako BEZWARUNKOWO NADRZĘDNE wobec samego zdjęcia.',
      'Jeśli użytkownik nie wspomniał o tłuszczu do smażenia, a potrawa na zdjęciu jest wyraźnie smażona lub polana sosem, dolicz realistyczną ilość tłuszczu i jasno opisz to założenie w polu "notes".',
      'Rozbij posiłek na czytelne składniki w tablicy "items", podaj ich gramaturę ("estimated_grams") oraz wartości odżywcze, a w polu "total" podaj sumę całego posiłku.',
      'Wszystkie nazwy oraz notatki zwracaj wyłącznie w języku polskim.',
    ].join('\n');

    const parts: Record<string, unknown>[] = [];
    if (strippedBase64) {
      parts.push({
        inlineData: {
          mimeType,
          data: strippedBase64,
        },
      });
    }
    parts.push({
      text: cleanText
        ? `Przeanalizuj ten posiłek. Dodatkowy opis / kontekst od użytkownika (NADRZĘDNY): "${cleanText}"`
        : 'Przeanalizuj widoczny na zdjęciu posiłek, oszacuj gramatury składników oraz łączne makroskładniki.',
    });

    const result = await callGemini({
      apiKey: geminiApiKey,
      systemInstruction,
      parts,
      responseSchema: ANALYZE_MEAL_SCHEMA,
      temperature: 0.2,
    });

    if (!result.ok) {
      return jsonResponse({ error: result.message }, result.status);
    }

    // Best-effort AI usage log (RLS authenticated as caller)
    await supabase
      .from('ai_usage_logs')
      .insert({ user_id: user.id, action: 'analyze_meal', model: GEMINI_MODEL })
      .then(() => undefined, () => undefined);

    return jsonResponse({ data: result.data });
  }

  if (body.action === 'suggest_meals') {
    const remaining = {
      kcal: Math.max(0, Math.round(Number(body.remaining?.kcal ?? 600))),
      protein: Math.max(0, Math.round(Number(body.remaining?.protein ?? 40))),
      carbs: Math.max(0, Math.round(Number(body.remaining?.carbs ?? 60))),
      fat: Math.max(0, Math.round(Number(body.remaining?.fat ?? 20))),
    };

    const prefs = body.dietaryPreferences ?? {};
    const disliked = (prefs.disliked_foods ?? []).filter(Boolean);
    const allergies = (prefs.allergies ?? []).filter(Boolean);
    const equipment = (prefs.kitchen_equipment ?? []).filter(Boolean);
    const dietNotes = prefs.diet_notes?.trim() ?? '';
    const tags = (body.tags ?? []).filter(Boolean);
    const craving = body.cravingText?.trim() ?? '';
    const maxMinutes = body.maxMinutes && body.maxMinutes > 0 ? Math.round(body.maxMinutes) : null;

    const systemInstruction = [
      'Jesteś praktycznym polskim dietetykiem sportowym i kucharzem układającym szybkie, smaczne posiłki dla osoby trenującej siłowo.',
      'Zaproponuj DOKŁADNIE 3 konkretne, różnorodne posiłki z produktów łatwo dostępnych w popularnych polskich sklepach (np. Lidl, Biedronka).',
      'BEZWZGLĘDNIE przestrzegaj alergii oraz listy nielubianych produktów użytkownika — żaden z nich nie może pojawić się nawet jako dodatek.',
      'Dopasuj kaloryczność i białko do pozostałego budżetu na dziś:',
      '- jeśli pozostało mało kalorii (np. <= 400 kcal), zaproponuj lekkie przekąski mieszczące się w tym limicie;',
      '- jeśli pozostało średnio kalorii (400–850 kcal), zaproponuj posiłek trafiający blisko pozostałego budżetu;',
      '- jeśli pozostało bardzo dużo kalorii (> 850 kcal), zaproponuj 1 pełnowartościowy, sycący posiłek (ok. 550–850 kcal) bogaty w białko, który dobrze domyka część dziennego bilansu.',
      'W "ingredients" podawaj dokładne gramatury i praktyczne miary (np. "150 g skyru naturalnego", "80 g ryżu basmati").',
      'W "steps" podaj od 3 do 5 krótkich, konkretnych kroków przygotowania.',
      'W "why_it_fits" napisz jedno zwięzłe zdanie po polsku wyjaśniające, dlaczego posiłek pasuje do pozostałych makro.',
    ].join('\n');

    const userPromptLines = [
      `Pozostały budżet makro na dziś: ${remaining.kcal} kcal | Białko: ${remaining.protein} g | Węglowodany: ${remaining.carbs} g | Tłuszcze: ${remaining.fat} g.`,
      craving ? `Zachcianka / opis od użytkownika: "${craving}".` : 'Zachcianka: zaproponuj ciekawe, sprawdzone opcje.',
      tags.length > 0 ? `Wybrane filtry / tagi: ${tags.join(', ')}.` : '',
      maxMinutes ? `Maksymalny czas przygotowania: do ${maxMinutes} minut.` : '',
      allergies.length > 0 ? `ALERGIE / WYKLUCZENIA (zakaz użycia!): ${allergies.join(', ')}.` : '',
      disliked.length > 0 ? `NIELUBIANE PRODUKTY (nie używaj!): ${disliked.join(', ')}.` : '',
      equipment.length > 0 ? `Dostępny sprzęt kuchenny: ${equipment.join(', ')}.` : '',
      dietNotes ? `Dodatkowe preferencje żywieniowe: ${dietNotes}.` : '',
    ].filter(Boolean);

    const result = await callGemini({
      apiKey: geminiApiKey,
      systemInstruction,
      parts: [{ text: userPromptLines.join('\n') }],
      responseSchema: SUGGEST_MEALS_SCHEMA,
      temperature: 0.65,
    });

    if (!result.ok) {
      return jsonResponse({ error: result.message }, result.status);
    }

    await supabase
      .from('ai_usage_logs')
      .insert({ user_id: user.id, action: 'suggest_meals', model: GEMINI_MODEL })
      .then(() => undefined, () => undefined);

    return jsonResponse({ data: result.data });
  }

  return jsonResponse({ error: 'Nieznana akcja (dozwolone: analyze_meal, suggest_meals).' }, 400);
});

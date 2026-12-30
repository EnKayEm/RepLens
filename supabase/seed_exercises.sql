-- =============================================================================
-- RepLens — global exercise library (Polish names)
-- Run AFTER schema.sql. Idempotent thanks to the unique index on lower(name).
--
-- Muscle ids (used by the app filters and the future SVG heatmap):
--   chest, front_delts, side_delts, rear_delts, lats, upper_back, traps,
--   lower_back, biceps, triceps, forearms, quads, hamstrings, glutes,
--   calves, adductors, abs, obliques
--
-- load_unit: kg = free weights, plates = cable / stack machines,
--            bw_plus = bodyweight + optional added load
-- =============================================================================

insert into public.exercises (name, load_unit, primary_muscles, secondary_muscles, equipment_note, is_custom)
values
  -- ── Klatka ──────────────────────────────────────────────────────────────────
  ('Wyciskanie sztangi na ławce płaskiej',      'kg',      '{chest}',                       '{front_delts,triceps}',                  'Sztanga olimpijska', false),
  ('Wyciskanie sztangi na ławce skośnej',       'kg',      '{chest,front_delts}',           '{triceps}',                              'Ławka 30–45°', false),
  ('Wyciskanie hantli na ławce płaskiej',       'kg',      '{chest}',                       '{front_delts,triceps}',                  'Ciężar jednej hantli', false),
  ('Wyciskanie hantli na ławce skośnej',        'kg',      '{chest,front_delts}',           '{triceps}',                              'Ciężar jednej hantli, ławka 30°', false),
  ('Rozpiętki na bramie',                       'plates',  '{chest}',                       '{front_delts}',                          'Brama, uchwyty pojedyncze', false),
  ('Butterfly (maszyna)',                       'plates',  '{chest}',                       '{front_delts}',                          'Maszyna Pec Deck', false),
  ('Pompki na poręczach (dipy)',                'bw_plus', '{chest,triceps}',               '{front_delts}',                          'Poręcze, pas z obciążeniem', false),

  -- ── Plecy ───────────────────────────────────────────────────────────────────
  ('Podciąganie nachwytem',                     'bw_plus', '{lats}',                        '{biceps,upper_back,forearms}',           'Drążek, pas z obciążeniem', false),
  ('Podciąganie podchwytem',                    'bw_plus', '{lats,biceps}',                 '{upper_back,forearms}',                  'Drążek, pas z obciążeniem', false),
  ('Ściąganie drążka wyciągu górnego',          'plates',  '{lats}',                        '{biceps,upper_back}',                    'Wyciąg górny, drążek szeroki', false),
  ('Wiosłowanie sztangą w opadzie',             'kg',      '{upper_back,lats}',             '{biceps,rear_delts,lower_back}',         'Sztanga olimpijska', false),
  ('Wiosłowanie hantlem jednorącz',             'kg',      '{lats,upper_back}',             '{biceps,rear_delts}',                    'Ławka płaska', false),
  ('Wiosłowanie na wyciągu dolnym siedząc',     'plates',  '{upper_back,lats}',             '{biceps,rear_delts}',                    'Wyciąg dolny, uchwyt V', false),
  ('Martwy ciąg klasyczny',                     'kg',      '{lower_back,glutes,hamstrings}', '{quads,traps,forearms}',                'Sztanga olimpijska', false),
  ('Pullover na wyciągu górnym',                'plates',  '{lats}',                        '{triceps,chest}',                        'Brama, drążek prosty lub sznur', false),
  ('Szrugsy z hantlami',                        'kg',      '{traps}',                       '{forearms}',                             'Ciężar jednej hantli', false),

  -- ── Barki ───────────────────────────────────────────────────────────────────
  ('Wyciskanie żołnierskie (OHP)',              'kg',      '{front_delts}',                 '{side_delts,triceps,upper_back}',        'Sztanga, stojąc', false),
  ('Wyciskanie hantli nad głowę siedząc',       'kg',      '{front_delts}',                 '{side_delts,triceps}',                   'Ławka z oparciem 90°', false),
  ('Wznosy hantli bokiem',                      'kg',      '{side_delts}',                  '{traps}',                                'Ciężar jednej hantli', false),
  ('Wznosy bokiem na wyciągu',                  'plates',  '{side_delts}',                  '{traps}',                                'Wyciąg dolny, uchwyt pojedynczy', false),
  ('Face pull',                                 'plates',  '{rear_delts}',                  '{upper_back,traps}',                     'Brama, sznur', false),
  ('Odwrotne rozpiętki na maszynie',            'plates',  '{rear_delts}',                  '{upper_back}',                           'Maszyna Pec Deck (odwrotnie)', false),

  -- ── Biceps ──────────────────────────────────────────────────────────────────
  ('Uginanie ramion ze sztangą',                'kg',      '{biceps}',                      '{forearms}',                             'Sztanga prosta lub łamana', false),
  ('Uginanie ramion z hantlami z supinacją',    'kg',      '{biceps}',                      '{forearms}',                             'Ciężar jednej hantli', false),
  ('Uginanie młotkowe',                         'kg',      '{biceps,forearms}',             '{}',                                     'Ciężar jednej hantli', false),
  ('Uginanie ramion na wyciągu dolnym',         'plates',  '{biceps}',                      '{forearms}',                             'Wyciąg dolny, drążek prosty', false),

  -- ── Triceps ─────────────────────────────────────────────────────────────────
  ('Prostowanie ramion na wyciągu górnym',      'plates',  '{triceps}',                     '{}',                                     'Brama, sznur', false),
  ('Prostowanie ramion nad głową na wyciągu',   'plates',  '{triceps}',                     '{}',                                     'Brama, sznur, tyłem do wyciągu', false),
  ('Wyciskanie francuskie sztangą łamaną',      'kg',      '{triceps}',                     '{}',                                     'Sztanga łamana, ławka płaska', false),
  ('Wyciskanie sztangi wąskim chwytem',         'kg',      '{triceps}',                     '{chest,front_delts}',                    'Sztanga olimpijska', false),

  -- ── Nogi ────────────────────────────────────────────────────────────────────
  ('Przysiad ze sztangą',                       'kg',      '{quads,glutes}',                '{hamstrings,adductors,lower_back}',      'Sztanga na plecach, klatka', false),
  ('Rumuński martwy ciąg',                      'kg',      '{hamstrings,glutes}',           '{lower_back,forearms}',                  'Sztanga lub hantle', false),
  ('Wypychanie na suwnicy (leg press)',         'kg',      '{quads,glutes}',                '{hamstrings,adductors}',                 'Suwnica 45°, obciążenie bez sanek', false),
  ('Wyprosty nóg na maszynie',                  'plates',  '{quads}',                       '{}',                                     'Maszyna do wyprostów', false),
  ('Uginanie nóg leżąc na maszynie',            'plates',  '{hamstrings}',                  '{calves}',                               'Maszyna do uginania leżąc', false),
  ('Wykroki z hantlami',                        'kg',      '{quads,glutes}',                '{hamstrings,adductors}',                 'Ciężar jednej hantli', false),
  ('Przysiad bułgarski',                        'kg',      '{quads,glutes}',                '{hamstrings,adductors}',                 'Ciężar jednej hantli, ławka', false),
  ('Hip thrust ze sztangą',                     'kg',      '{glutes}',                      '{hamstrings}',                           'Sztanga, ławka, podkładka', false),
  ('Wspięcia na palce stojąc',                  'kg',      '{calves}',                      '{}',                                     'Maszyna lub suwnica Smitha', false),

  -- ── Brzuch ──────────────────────────────────────────────────────────────────
  ('Allahy (spięcia na wyciągu klęcząc)',       'plates',  '{abs}',                         '{obliques}',                             'Wyciąg górny, sznur', false),
  ('Unoszenie nóg w zwisie',                    'bw_plus', '{abs}',                         '{obliques,forearms}',                    'Drążek', false),
  ('Kółko do brzucha (ab wheel)',               'bw_plus', '{abs}',                         '{obliques,lats}',                        'Kółko, z kolan lub stojąc', false),
  ('Pallof press',                              'plates',  '{obliques}',                    '{abs}',                                  'Brama, uchwyt pojedynczy, bokiem', false)
on conflict do nothing;

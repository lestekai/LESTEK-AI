import { GoogleGenAI } from '@google/genai';
import { EXERCISE_LIBRARY, type ExerciseDefinition as LibraryExercise } from './exerciseLibrary';
import { db } from './firebase';
import { doc, setDoc } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const CANONICAL_WEEKDAYS = [
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
  'Domingo',
] as const;

const WEEKDAY_TOKENS: { idx: number; tokens: string[] }[] = [
  { idx: 0, tokens: ['segunda', 'seg'] },
  { idx: 1, tokens: ['terca', 'ter'] },
  { idx: 2, tokens: ['quarta', 'qua'] },
  { idx: 3, tokens: ['quinta', 'qui'] },
  { idx: 4, tokens: ['sexta', 'sex'] },
  { idx: 5, tokens: ['sabado', 'sab'] },
  { idx: 6, tokens: ['domingo', 'dom'] },
];

const DEFAULT_SPLITS_BY_DAYS: Record<number, number[]> = {
  1: [0],
  2: [0, 3],
  3: [0, 2, 4],
  4: [0, 1, 3, 4],
  5: [0, 1, 2, 3, 4],
  6: [0, 1, 2, 3, 4, 5],
  7: [0, 1, 2, 3, 4, 5, 6],
};

function normalizeText(value: unknown): string {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getWeekdayIndex(dayName: unknown): number | null {
  const norm = normalizeText(dayName);
  if (!norm) return null;
  for (const entry of WEEKDAY_TOKENS) {
    if (entry.tokens.some((tok) => norm === tok || norm.startsWith(`${tok} `) || norm.includes(tok))) {
      return entry.idx;
    }
  }
  return null;
}

function hasAnyKeyword(haystack: string, keywords: string[]): boolean {
  return keywords.some((kw) => haystack.includes(kw));
}

function filterExerciseLibraryForContext(
  location?: string,
  equipment?: string[]
): LibraryExercise[] {
  const normLocation = normalizeText(location);
  const selectedEq = (Array.isArray(equipment) ? equipment : []).map((e) => normalizeText(e));

  // Full gym or unspecified location gets the full curated library
  if (!normLocation || normLocation.includes('academia completa')) {
    return EXERCISE_LIBRARY;
  }

  const isNoEquipment = normLocation.includes('sem equipamento');
  const isCondoGym = normLocation.includes('predio');
  const effectiveEq =
    isCondoGym && selectedEq.length === 0
      ? ['halteres', 'banco reto', 'esteira']
      : selectedEq;

  const hasDumbbells = effectiveEq.some((e) => e.includes('halter'));
  const hasBarbellOrPlates = effectiveEq.some((e) => e.includes('barra') && !e.includes('fixa')) || effectiveEq.some((e) => e.includes('anilha'));
  const hasPullupBar = effectiveEq.some((e) => e.includes('barra fixa') || e.includes('porta'));
  const hasBench = effectiveEq.some((e) => e.includes('banco'));
  const hasMultiMachine = effectiveEq.some((e) => e.includes('maquina') || e.includes('multifuncional'));
  const hasBands = effectiveEq.some((e) => e.includes('elastico'));
  const hasKettlebell = effectiveEq.some((e) => e.includes('kettlebell'));
  const hasTreadmill = effectiveEq.some((e) => e.includes('esteira'));

  const machineKeywords = [
    'maquina',
    'cabo',
    'polia',
    'crossover',
    'smith',
    'leg press',
    'hack',
    'extensora',
    'flexora',
    'pec deck',
    'peck deck',
    'voador',
    'pulley',
    'puxada',
    'puxador',
    'ergometrica',
    'remada baixa',
    'remada sentada',
    'scott',
    'graviton',
    'adutora',
    'abdutora',
    'eliptico',
    'escada',
    'alavanca',
    'svend',
    'poliquin',
  ];
  const barbellKeywords = [
    'barra',
    'anilha',
    'supino',
    'levantamento terra',
    'stiff',
    'rosca w',
    'barra w',
  ];
  const dumbbellKeywords = ['halter'];
  const bandKeywords = ['elastico', 'elastica', 'faixa', 'resistencia'];
  const kettlebellKeywords = ['kettlebell'];
  const treadmillKeywords = ['esteira'];
  const pullupBarKeywords = ['barra fixa', 'chin up', 'pull up'];
  const benchKeywords = ['banco'];
  const miscUnavailableHomeKeywords = [
    'suspensao',
    'trx',
    'aneis',
    'medicine',
    'suica',
    'fitball',
    'saco de pancadas',
  ];
  const ambiguousGymTerms = [
    'elevacao lateral',
    'triceps testa',
    'desenvolvimento militar',
    'crucifixo',
    'rosca ',
    'encolhimento',
    'remada ',
  ];

  const filtered = EXERCISE_LIBRARY.filter((ex) => {
    const nameNorm = normalizeText(ex.name);
    const eqNorm = normalizeText(ex.equipment);
    const combined = `${nameNorm} ${eqNorm}`.trim();

    const usesMachine =
      hasAnyKeyword(combined, machineKeywords) ||
      eqNorm === 'maquina' ||
      eqNorm === 'cabo' ||
      eqNorm === 'maquina multifuncional';
    const usesPullupBar = hasAnyKeyword(nameNorm, pullupBarKeywords);
    const usesBarbell =
      !usesPullupBar &&
      (hasAnyKeyword(combined, barbellKeywords) || eqNorm === 'barra');
    const usesDumbbell =
      hasAnyKeyword(combined, dumbbellKeywords) || eqNorm === 'halteres';
    const usesBand = hasAnyKeyword(combined, bandKeywords);
    const usesKettlebell = hasAnyKeyword(combined, kettlebellKeywords);
    const usesTreadmill = hasAnyKeyword(combined, treadmillKeywords);
    const usesBench = hasAnyKeyword(nameNorm, benchKeywords);
    const usesMisc = hasAnyKeyword(nameNorm, miscUnavailableHomeKeywords);
    const isAmbiguousBare =
      hasAnyKeyword(nameNorm, ambiguousGymTerms) &&
      !nameNorm.includes('peso corporal') &&
      !nameNorm.includes('chao') &&
      !nameNorm.includes('solo') &&
      !nameNorm.includes('flexao');

    if (isNoEquipment) {
      return (
        !usesMachine &&
        !usesPullupBar &&
        !usesBarbell &&
        !usesDumbbell &&
        !usesBand &&
        !usesKettlebell &&
        !usesTreadmill &&
        !usesBench &&
        !usesMisc &&
        !isAmbiguousBare
      );
    }

    // Home with equipment / Condo gym
    if (usesMisc) return false;
    if (usesMachine && !hasMultiMachine) return false;
    if (usesPullupBar && !hasPullupBar && !hasMultiMachine) return false;
    if (usesBarbell && !hasBarbellOrPlates) return false;
    if (usesDumbbell && !hasDumbbells) return false;
    if (usesBand && !hasBands) return false;
    if (usesKettlebell && !hasKettlebell) return false;
    if (usesTreadmill && !hasTreadmill) return false;
    if (usesBench && !hasBench && !hasDumbbells && !hasBarbellOrPlates) return false;
    if (isAmbiguousBare && !hasDumbbells && !hasBarbellOrPlates && !hasBands && !hasMultiMachine) {
      return false;
    }

    return true;
  });

  // Safety fallback if filter somehow returns too few items
  return filtered.length >= 40 ? filtered : EXERCISE_LIBRARY;
}

function findBestLibraryMatch(
  rawName: unknown,
  preferredPool: LibraryExercise[],
  fallbackPool: LibraryExercise[],
  allowFallbackPool: boolean
): LibraryExercise | undefined {
  const target = normalizeText(rawName);
  if (!target) return undefined;

  const searchPool = (pool: LibraryExercise[], minScore: number): LibraryExercise | undefined => {
    const exact = pool.find((ex) => normalizeText(ex.name) === target || normalizeText(ex.id) === target);
    if (exact) return exact;

    const targetTokens = target.split(' ').filter((t) => t.length > 1);
    let best: LibraryExercise | undefined;
    let bestScore = 0;

    for (const ex of pool) {
      const exNorm = normalizeText(ex.name);
      if (exNorm.includes(target) || target.includes(exNorm)) {
        const lenRatio = Math.min(exNorm.length, target.length) / Math.max(exNorm.length, target.length);
        const score = 0.65 + 0.35 * lenRatio;
        if (score > bestScore) {
          bestScore = score;
          best = ex;
        }
        continue;
      }

      if (targetTokens.length > 0) {
        const exTokens = new Set(exNorm.split(' ').filter((t) => t.length > 1));
        let overlap = 0;
        for (const tok of targetTokens) {
          if (exTokens.has(tok)) overlap += 1;
        }
        if (overlap > 0) {
          const unionSize = new Set([...targetTokens, ...exTokens]).size;
          const jaccard = overlap / Math.max(1, unionSize);
          if (jaccard > bestScore) {
            bestScore = jaccard;
            best = ex;
          }
        }
      }
    }

    return bestScore >= minScore ? best : undefined;
  };

  const inPreferred = searchPool(preferredPool, 0.35);
  if (inPreferred) return inPreferred;
  if (allowFallbackPool) {
    return searchPool(fallbackPool, 0.45);
  }
  return undefined;
}

function resolveActiveWeekdayIndices(daysPerWeek: number, preferredDays?: string[]): number[] {
  const clampedDays = Math.max(1, Math.min(7, Math.round(daysPerWeek || 3)));
  const selected = new Set<number>();

  if (Array.isArray(preferredDays)) {
    for (const d of preferredDays) {
      const idx = getWeekdayIndex(d);
      if (idx !== null) selected.add(idx);
    }
  }

  if (selected.size === clampedDays) {
    return Array.from(selected).sort((a, b) => a - b);
  }

  if (selected.size > clampedDays) {
    return Array.from(selected).sort((a, b) => a - b).slice(0, clampedDays);
  }

  const defaults = DEFAULT_SPLITS_BY_DAYS[clampedDays] || DEFAULT_SPLITS_BY_DAYS[3];
  for (const idx of defaults) {
    if (selected.size >= clampedDays) break;
    selected.add(idx);
  }

  for (let idx = 0; idx < 7 && selected.size < clampedDays; idx++) {
    selected.add(idx);
  }

  return Array.from(selected).sort((a, b) => a - b);
}

function getDurationGuidelines(minutesPerSession?: number): {
  exerciseRange: string;
  restRange: string;
  maxExercises: number;
} {
  const mins = Number(minutesPerSession) || 60;
  if (mins <= 35) {
    return { exerciseRange: '3 a 4', restRange: '45 a 60', maxExercises: 4 };
  }
  if (mins <= 50) {
    return { exerciseRange: '4 a 5', restRange: '60 a 75', maxExercises: 5 };
  }
  if (mins <= 65) {
    return { exerciseRange: '5 a 6', restRange: '60 a 90', maxExercises: 6 };
  }
  return { exerciseRange: '6 a 8', restRange: '60 a 120', maxExercises: 8 };
}

function buildFallbackExercises(
  allowedPool: LibraryExercise[],
  maxExercises: number,
  isBeginner: boolean
): any[] {
  const preferredPool = allowedPool.length > 0 ? allowedPool : EXERCISE_LIBRARY;
  const count = Math.min(Math.max(3, maxExercises), preferredPool.length, 5);
  return preferredPool.slice(0, count).map((ex, idx) => ({
    id: `ex_fallback_${idx + 1}`,
    libraryId: ex.id,
    name: ex.name,
    sets: isBeginner ? 3 : 4,
    reps: isBeginner ? '10-12' : '8-12',
    restSeconds: isBeginner ? 60 : 75,
    targetMuscles: ex.targetMuscles?.length ? ex.targetMuscles : ['Corpo Inteiro'],
    instructions: ex.instructions || 'Execute o movimento com controle e amplitude completa.',
    substitutions: ex.substitutions || [],
    difficulty: ex.difficulty || 'Iniciante',
    equipment: ex.equipment || 'Peso Corporal',
    gifPlaceholder: ex.gifPlaceholder || ex.name,
    tempo: '2010',
    rir: isBeginner ? '2-3' : '1-2',
    target: 'Execução controlada',
  }));
}

function normalizeExercisesList(
  rawExercises: any[],
  allowedPool: LibraryExercise[],
  allowFallbackPool: boolean,
  isBeginner: boolean,
  maxExercises: number
): any[] {
  const list = Array.isArray(rawExercises) ? rawExercises : [];
  const hydrated = list
    .filter((ex) => ex && typeof ex === 'object' && (ex.name || ex.id))
    .slice(0, Math.max(maxExercises + 2, 8))
    .map((ex, idx) => {
      const match = findBestLibraryMatch(ex.name, allowedPool, EXERCISE_LIBRARY, allowFallbackPool);
      const rawSets = Number(ex.sets);
      const sets = Number.isFinite(rawSets)
        ? Math.max(1, Math.min(isBeginner ? 4 : 6, Math.round(rawSets)))
        : isBeginner
          ? 3
          : 4;
      const rawRest = Number(ex.restSeconds);
      const restSeconds = Number.isFinite(rawRest)
        ? Math.max(30, Math.min(240, Math.round(rawRest)))
        : 60;

      const resolvedName = match?.name || String(ex.name || `Exercício ${idx + 1}`).trim();
      const targetMuscles =
        Array.isArray(ex.targetMuscles) && ex.targetMuscles.length > 0
          ? ex.targetMuscles.map(String)
          : match?.targetMuscles?.length
            ? match.targetMuscles
            : ['Geral'];

      const normalized: Record<string, any> = {
        id: String(ex.id || `ex_${idx + 1}`),
        libraryId: match?.id || (ex.libraryId ? String(ex.libraryId) : undefined),
        name: resolvedName,
        sets,
        reps: String(ex.reps || (isBeginner ? '10-12' : '8-12')),
        restSeconds,
        targetMuscles,
        instructions: String(
          ex.instructions ||
            match?.instructions ||
            'Execute o movimento com postura estável e controle na fase excêntrica.'
        ),
        substitutions:
          Array.isArray(ex.substitutions) && ex.substitutions.length > 0
            ? ex.substitutions.map(String)
            : match?.substitutions || [],
        difficulty: String(ex.difficulty || match?.difficulty || (isBeginner ? 'Iniciante' : 'Intermediário')),
        equipment: String(ex.equipment || match?.equipment || 'Variado'),
        gifPlaceholder: match?.gifPlaceholder || resolvedName,
        tempo: String(ex.tempo || '2010'),
        rir: String(ex.rir || (isBeginner ? '2-3' : '1-2')),
        target: String(ex.target || 'Hipertrofia e controle'),
      };

      if (!isBeginner && ex.advancedTechnique) {
        normalized.advancedTechnique = String(ex.advancedTechnique);
      }
      if (ex.supersetGroup) {
        normalized.supersetGroup = String(ex.supersetGroup);
      }

      return normalized;
    });

  return hydrated;
}

function normalizePhaseSchedule(
  rawSchedule: any[],
  finalData: any,
  isManualText: boolean,
  allowedPool: LibraryExercise[],
  isBeginner: boolean,
  maxExercises: number
): any[] {
  const inputDays = Array.isArray(rawSchedule) ? rawSchedule : [];
  const indexedInput = new Map<number, any>();
  const unassignedActiveDays: any[] = [];

  for (const day of inputDays) {
    if (!day || typeof day !== 'object') continue;
    const mappedIdx = getWeekdayIndex(day.dayName);
    if (mappedIdx !== null && !indexedInput.has(mappedIdx)) {
      indexedInput.set(mappedIdx, day);
    } else if (!day.isRest && Array.isArray(day.exercises) && day.exercises.length > 0) {
      unassignedActiveDays.push(day);
    }
  }

  // Collect all active AI days in order so we can assign them to preferredDays cleanly
  const aiActiveDays: any[] = [];
  for (let i = 0; i < 7; i++) {
    const candidate = indexedInput.get(i);
    if (candidate && !candidate.isRest && Array.isArray(candidate.exercises) && candidate.exercises.length > 0) {
      aiActiveDays.push(candidate);
    }
  }
  for (const extra of unassignedActiveDays) {
    aiActiveDays.push(extra);
  }

  let activeIndices: number[];
  if (isManualText) {
    const manualIndices = new Set<number>();
    for (const [idx, day] of indexedInput.entries()) {
      if (!day.isRest && Array.isArray(day.exercises) && day.exercises.length > 0) {
        manualIndices.add(idx);
      }
    }
    if (manualIndices.size === 0 && aiActiveDays.length > 0) {
      activeIndices = DEFAULT_SPLITS_BY_DAYS[Math.min(7, aiActiveDays.length)] || [0, 2, 4];
    } else {
      activeIndices = Array.from(manualIndices).sort((a, b) => a - b);
    }
  } else {
    activeIndices = resolveActiveWeekdayIndices(
      Number(finalData?.daysPerWeek) || 3,
      finalData?.preferredDays
    );
  }

  const activeSet = new Set(activeIndices);
  let aiCursor = 0;
  let lastValidActiveTemplate: any = null;

  const normalizedDays = CANONICAL_WEEKDAYS.map((dayName, idx) => {
    if (!activeSet.has(idx)) {
      return {
        dayName,
        focus: 'Descanso',
        isRest: true,
        intensity: 'Baixa',
        warmup: [],
        cooldown: [],
        exercises: [],
      };
    }

    const directDay = indexedInput.get(idx);
    let sourceDay: any = null;

    if (
      directDay &&
      !directDay.isRest &&
      Array.isArray(directDay.exercises) &&
      directDay.exercises.length > 0
    ) {
      sourceDay = directDay;
    } else if (aiCursor < aiActiveDays.length) {
      sourceDay = aiActiveDays[aiCursor++];
    } else if (aiActiveDays.length > 0) {
      sourceDay = aiActiveDays[idx % aiActiveDays.length];
    } else {
      sourceDay = lastValidActiveTemplate;
    }

    const normalizedExercises = normalizeExercisesList(
      sourceDay?.exercises,
      allowedPool,
      isManualText,
      isBeginner,
      maxExercises
    );

    const finalExercises =
      normalizedExercises.length > 0
        ? normalizedExercises
        : buildFallbackExercises(allowedPool, maxExercises, isBeginner);

    const warmup =
      Array.isArray(sourceDay?.warmup) && sourceDay.warmup.length > 0
        ? sourceDay.warmup.map(String)
        : ['5 min de mobilidade articular e ativação leve dos músculos do dia'];
    const cooldown =
      Array.isArray(sourceDay?.cooldown) && sourceDay.cooldown.length > 0
        ? sourceDay.cooldown.map(String)
        : ['5 min de alongamento estático e respiração para desaceleração'];

    const normalizedDay = {
      dayName,
      focus: String(sourceDay?.focus || 'Treino Geral').trim() === 'Descanso'
        ? 'Treino Geral'
        : String(sourceDay?.focus || 'Treino Geral').trim(),
      isRest: false,
      intensity: String(sourceDay?.intensity || (isBeginner ? 'Moderada' : 'Alta')),
      warmup,
      cooldown,
      exercises: finalExercises,
    };

    lastValidActiveTemplate = normalizedDay;
    return normalizedDay;
  });

  return normalizedDays;
}

function normalizeGeneratedPlan(
  rawPlan: any,
  finalData: any,
  isManualText: boolean,
  allowedPool: LibraryExercise[]
) {
  const planItem = rawPlan && typeof rawPlan === 'object' ? { ...rawPlan } : {};
  const expNorm = normalizeText(finalData?.experienceLevel);
  const isBeginner =
    !isManualText &&
    (expNorm.includes('iniciante') || expNorm.includes('retornando'));
  const { maxExercises } = getDurationGuidelines(finalData?.minutesPerSession);

  let rawPhases = Array.isArray(planItem.phases) ? planItem.phases : [];
  if (rawPhases.length === 0) {
    rawPhases = [
      {
        id: 'fase_1',
        name: planItem.phaseName || 'Fase 1: Base e Consistência',
        description:
          planItem.planPromptDescription ||
          'Protocolo estruturado para evolução progressiva com segurança.',
        durationWeeks: 4,
        schedule: Array.isArray(planItem.schedule) ? planItem.schedule : [],
      },
    ];
  }

  const normalizedPhases = rawPhases.slice(0, 4).map((phase: any, idx: number) => {
    const rawDuration = Number(phase?.durationWeeks);
    const durationWeeks = Number.isFinite(rawDuration)
      ? Math.max(2, Math.min(8, Math.round(rawDuration)))
      : 4;
    return {
      id: String(phase?.id || `fase_${idx + 1}`),
      name: String(phase?.name || `Fase ${idx + 1}`),
      description: String(
        phase?.description || 'Progressão gradual de volume, técnica e intensidade.'
      ),
      durationWeeks,
      progressionType: phase?.progressionType ? String(phase.progressionType) : undefined,
      schedule: normalizePhaseSchedule(
        phase?.schedule,
        finalData,
        isManualText,
        allowedPool,
        isBeginner,
        maxExercises
      ),
    };
  });

  const firstPhase = normalizedPhases[0];
  planItem.programName = String(
    planItem.programName ||
      (isManualText ? 'Ficha Importada Evolux' : `Protocolo ${finalData?.mainGoal || 'Personalizado'}`)
  );
  planItem.planPromptDescription = String(
    planItem.planPromptDescription ||
      'Programa periodizado adaptado ao seu perfil, equipamentos disponíveis e capacidade de recuperação.'
  );
  planItem.phases = normalizedPhases;
  planItem.phaseName = firstPhase.name;
  planItem.schedule = firstPhase.schedule;
  planItem.currentPhaseIndex = 0;
  planItem.currentWeekIndex = 0;

  return planItem;
}

function extractJsonObject(rawText: string): string {
  let cleanText = String(rawText || '').trim();
  cleanText = cleanText.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/g, '').trim();
  const firstBrace = cleanText.indexOf('{');
  const lastBrace = cleanText.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    cleanText = cleanText.slice(firstBrace, lastBrace + 1);
  }
  return cleanText;
}

function toFirestoreValue(val: any): any {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(toFirestoreValue) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, any> = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) {
        fields[k] = toFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

async function writeFirestoreDoc(
  collectionName: string,
  docId: string,
  data: Record<string, any>,
  idToken: string,
  merge: boolean
) {
  if (!idToken) {
    await setDoc(doc(db, collectionName, docId), data, merge ? { merge: true } : {});
    return;
  }

  const projectId = firebaseConfig.projectId;
  const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${databaseId}/documents/${collectionName}/${encodeURIComponent(docId)}`;

  const cleanData: Record<string, any> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) cleanData[k] = v;
  }

  const params = new URLSearchParams();
  if (merge) {
    for (const key of Object.keys(cleanData)) {
      params.append('updateMask.fieldPaths', key);
    }
  }
  const url = params.toString() ? `${baseUrl}?${params.toString()}` : baseUrl;

  const fields: Record<string, any> = {};
  for (const [k, v] of Object.entries(cleanData)) {
    fields[k] = toFirestoreValue(v);
  }

  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ fields }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Firestore REST error (${res.status}): ${errText}`);
  }
}

export async function processWorkoutGeneration(
  requestId: string,
  userId: string,
  idToken: string,
  questionnaireData: any,
  apiKey: string
) {
  console.log(`[Workout Generator] Starting generation for request ${requestId}`);

  try {
    // 1. Mark request as processing
    await writeFirestoreDoc(
      'workout_generation_requests',
      requestId,
      {
        status: 'processing',
        updatedAt: new Date().toISOString(),
      },
      idToken,
      true
    );

    const ai = new GoogleGenAI({
      apiKey: apiKey.trim(),
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const isManualText = Boolean(
      (typeof questionnaireData === 'string' && questionnaireData.trim().length > 0) ||
        (questionnaireData &&
          (questionnaireData.rawText ||
            questionnaireData.mode === 'manual' ||
            questionnaireData.manualText))
    );
    const rawUserText =
      typeof questionnaireData === 'string'
        ? questionnaireData
        : questionnaireData?.rawText || questionnaireData?.manualText || '';

    const finalData = isManualText ? {} : questionnaireData || {};
    const allowedLibrary = isManualText
      ? EXERCISE_LIBRARY
      : filterExerciseLibraryForContext(finalData.location, finalData.equipment);
    const validExerciseNames = allowedLibrary.map((ex) => ex.name).join(', ');

    const planSystemInstruction = `Você é o Evolux AI, um Personal Trainer, Fisiologista e Treinador de Alta Performance de elite.
Sua missão é criar o planejamento de treino mais estruturado, científico, biomecanicamente seguro e eficiente possível para o perfil real do aluno.

IMPORTANTE: Responda APENAS E EXCLUSIVAMENTE com um objeto JSON estritamente válido, sem blocos de código markdown (\`\`\`) ou texto fora do JSON. O primeiro caractere DEVE ser { e o último }.

REGRAS ESTRUTURAIS OBRIGATÓRIAS:
- "programName": Nome claro e motivador do programa.
- "planPromptDescription": Resumo objetivo da estratégia e periodização escolhida para o aluno.
- Gere de 2 a 4 fases lógicas em "phases" (ex: Fase 1 Adaptação/Base, Fase 2 Hipertrofia/Consolidação, Fase 3 Intensificação/Força).
- Cada fase deve ter "id", "name", "description", "durationWeeks" (entre 2 e 6) e "schedule".
- O "schedule" DEVE obrigatoriamente conter EXATAMENTE 7 dias na ordem canônica:
  ["Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado", "Domingo"].
- Nos dias de descanso: "isRest": true, "focus": "Descanso", "intensity": "Baixa", "warmup": [], "cooldown": [], "exercises": [].
- Nos dias ativos: "isRest": false, "warmup" (1 a 2 itens específicos), "cooldown" (1 a 2 itens específicos) e lista "exercises" adequada ao tempo disponível por sessão.
- Utilize EXCLUSIVAMENTE nomes exatos de exercícios presentes na lista de exercícios permitidos fornecida no prompt do usuário.

REGRAS DE SEGURANÇA, VOLUME E BIOMECÂNICA:
1. INICIANTES OU RETORNANDO AGORA: priorize exercícios básicos, faixas de 10-15 repetições, RIR 2-3, intensidade Moderada e ZERO técnicas avançadas exaustivas (sem Drop-set, Rest-Pause ou 1-3RM).
2. LESÕES E LIMITAÇÕES: se o aluno informar dor ou lesão (ex: Joelho, Lombar, Ombro, Punho, Tornozelo), NUNCA prescreva movimentos que sobrecarreguem diretamente a articulação afetada; escolha variações seguras.
3. LOCAL E EQUIPAMENTOS: respeite estritamente o local e equipamentos disponíveis. Nunca prescreva máquinas ou pesos livres ausentes.
4. TEMPO DE SESSÃO: calibre a quantidade de exercícios e descanso para caber no tempo informado pelo aluno.
5. RECUPERAÇÃO: se sono ou energia estiverem baixos, evite volume excessivo ou treinar os mesmos grupos musculares em dias consecutivos.
6. CARDIO: só inclua estímulo cardiovascular quando explicitamente solicitado ("includeCardio": true).

FORMATO DO JSON EXIGIDO:
{
  "programName": "Nome do Programa",
  "planPromptDescription": "Descrição objetiva",
  "phases": [
    {
      "id": "fase_1",
      "name": "Fase 1: Base",
      "description": "Foco da fase",
      "durationWeeks": 4,
      "schedule": [
        {
          "dayName": "Segunda-feira",
          "focus": "Peitoral e Tríceps",
          "isRest": false,
          "intensity": "Moderada",
          "warmup": ["Mobilidade de ombros e manguito (5 min)"],
          "cooldown": ["Alongamento de peitoral e respiração (5 min)"],
          "exercises": [
            {
              "id": "ex_1",
              "name": "Nome Exato da Lista",
              "sets": 3,
              "reps": "10-12",
              "restSeconds": 60,
              "targetMuscles": ["Peitoral"],
              "instructions": "Execução técnica clara.",
              "substitutions": ["Alternativa segura"],
              "difficulty": "Iniciante",
              "equipment": "Peso Corporal",
              "tempo": "2010",
              "rir": "2",
              "target": "Hipertrofia"
            }
          ]
        },
        {
          "dayName": "Terça-feira",
          "focus": "Descanso",
          "isRest": true,
          "intensity": "Baixa",
          "warmup": [],
          "cooldown": [],
          "exercises": []
        }
      ]
    }
  ]
}`;

    let prompt = '';
    if (isManualText) {
      prompt = `Converta o seguinte texto com a ficha/rotina do usuário estritamente no esquema JSON conforme as regras do sistema.
Identifique as divisões, dias ativos, exercícios, séries e repetições (use 3x10 e 60s de descanso quando não informado).
Gere de 1 a 3 fases coerentes e garanta que o "schedule" de cada fase tenha EXATAMENTE os 7 dias da semana na ordem de "Segunda-feira" a "Domingo" (marcando "isRest": true e "focus": "Descanso" nos dias sem treino especificado).
Dias com treino ativo devem ter "isRest": false, "warmup", "cooldown" e "exercises".
IMPORTANTE: Todos os exercícios devem ser mapeados para os nomes exatos mais próximos da lista abaixo:
${validExerciseNames}

Texto do Usuário:
"${rawUserText}"`;
    } else {
      const daysPerWeek = Math.max(1, Math.min(7, Number(finalData.daysPerWeek) || 3));
      const activeIndices = resolveActiveWeekdayIndices(daysPerWeek, finalData.preferredDays);
      const activeDayNames = activeIndices.map((idx) => CANONICAL_WEEKDAYS[idx]).join(', ');
      const restDayNames = CANONICAL_WEEKDAYS.filter((_, idx) => !activeIndices.includes(idx)).join(', ') || 'Nenhum';
      const { exerciseRange, restRange } = getDurationGuidelines(finalData.minutesPerSession);
      const targetMusclesText =
        Array.isArray(finalData.targetMuscles) && finalData.targetMuscles.length > 0
          ? finalData.targetMuscles.join(', ')
          : 'Desenvolvimento equilibrado';
      const injuriesText = [finalData.injuries, finalData.limitations, finalData.specificGoal]
        .filter((v) => typeof v === 'string' && v.trim().length > 0)
        .join(' | ') || 'Nenhuma informada';

      prompt = `Gere um protocolo de treinamento personalizado e seguro com base no perfil completo do aluno:

DADOS DO ALUNO:
- NOME: ${finalData.name || 'Aluno'}
- GÊNERO: ${finalData.gender || 'Não especificado'}
- IDADE: ${finalData.age || 'Não especificada'} anos
- PESO ATUAL: ${finalData.weight || 'Não especificado'} kg
- PESO ALVO: ${finalData.targetWeight ? `${finalData.targetWeight} kg` : 'Não especificado'}
- ALTURA: ${finalData.height || 'Não especificada'} cm
- OBJETIVO PRINCIPAL: ${finalData.mainGoal || 'Condicionamento / Saúde'}
- NÍVEL DE EXPERIÊNCIA: ${finalData.experienceLevel || 'Iniciante'}
- GRUPOS MUSCULARES PRIORITÁRIOS: ${targetMusclesText}
- LESÕES, DORES E OBSERVAÇÕES: ${injuriesText}
- LOCAL DE TREINO: ${finalData.location || 'Academia Completa'}
- EQUIPAMENTOS DISPONÍVEIS: ${(finalData.equipment || []).join(', ') || (String(finalData.location || '').includes('Sem Equipamento') ? 'Nenhum (apenas peso corporal)' : 'Padrão do local')}
- FREQUÊNCIA SEMANAL: ${daysPerWeek} dias por semana
- DIAS ATIVOS OBRIGATÓRIOS: ${activeDayNames}
- DIAS DE DESCANSO OBRIGATÓRIOS: ${restDayNames}
- DURAÇÃO DA SESSÃO: ${finalData.minutesPerSession || 60} minutos -> Prescreva ${exerciseRange} exercícios por dia ativo com ${restRange}s de descanso entre séries
- QUALIDADE DO SONO: ${finalData.sleepQuality || 'Não informada'}
- NÍVEL DE ENERGIA DIÁRIA: ${finalData.energyLevel || 'Normal'}
- NÍVEL DE ESTRESSE: ${finalData.stressLevel || 'Moderado'}
- INCLUIR CARDIO: ${finalData.includeCardio ? 'SIM (inclua prescrição de cardio compatível com o tempo total da sessão e equipamentos disponíveis)' : 'NÃO (não inclua cardio)'}
- MOTIVAÇÃO E DESAFIOS: ${[finalData.motivationWhy, finalData.motivationStruggle].filter(Boolean).join(' / ') || 'Consistência e evolução'}

INSTRUÇÕES OBRIGATÓRIAS:
1. O "schedule" de TODAS as fases deve conter EXATAMENTE os 7 dias na ordem Segunda-feira a Domingo.
2. Marque EXATAMENTE os dias [${activeDayNames}] com "isRest": false e os dias [${restDayNames}] com "isRest": true e "focus": "Descanso".
3. Evite treinar os mesmos músculos principais em dias ativos consecutivos; distribua a divisão de forma inteligente para ${daysPerWeek} dias.
4. Use EXCLUSIVAMENTE nomes exatos da lista de exercícios permitidos abaixo (NÃO invente nomes nem cite equipamentos indisponíveis):
${validExerciseNames}`;
    }

    let responseText = '';
    let lastError: any = null;
    const candidateModels = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite', 'gemini-2.5-flash'];

    for (const modelName of candidateModels) {
      try {
        console.log(`[Workout Generator] Trying model: ${modelName}`);
        const config: Record<string, any> = {
          systemInstruction: planSystemInstruction,
          responseMimeType: 'application/json',
        };
        if (!modelName.startsWith('gemini-4')) {
          config.temperature = 0.2;
        }

        const response = await ai.models.generateContent({
          model: modelName,
          contents: prompt,
          config,
        });

        if (response?.text) {
          responseText = response.text;
          console.log(`[Workout Generator] Success with model: ${modelName}`);
          break;
        }
      } catch (err: any) {
        console.warn(`[Workout Generator] Model ${modelName} failed: ${err?.message || err}`);
        lastError = err;
      }
    }

    if (!responseText) {
      throw new Error(lastError?.message || 'Empty response from Gemini models');
    }

    const cleanJsonText = extractJsonObject(responseText);
    const rawPlanItem = JSON.parse(cleanJsonText);
    const planItem = normalizeGeneratedPlan(rawPlanItem, finalData, isManualText, allowedLibrary);

    const workoutId = `workout_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const generatedAt = new Date().toISOString();

    const finalWorkout = {
      ...planItem,
      id: workoutId,
      phaseId: workoutId,
      user_id: userId,
      generatedAt,
    };

    await writeFirestoreDoc('workouts', workoutId, finalWorkout, idToken, false);

    await writeFirestoreDoc(
      'workout_generation_requests',
      requestId,
      {
        status: 'completed',
        completedAt: generatedAt,
        workoutId,
        source: 'gemini',
      },
      idToken,
      true
    );

    console.log(`[Workout Generator] Completed generation for request ${requestId}, saved workout ${workoutId}`);
  } catch (error: any) {
    console.error(`[Workout Generator] Error for request ${requestId}:`, error);

    try {
      await writeFirestoreDoc(
        'workout_generation_requests',
        requestId,
        {
          status: 'failed',
          error: error?.message || 'Unknown error',
        },
        idToken,
        true
      );
    } catch (dbError) {
      console.error(`[Workout Generator] Failed to set error status in Firestore:`, dbError);
    }
  }
}

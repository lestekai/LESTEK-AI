import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface WorkoutQuestionnaire {
  // 1. Dados
  name?: string;
  age?: number;
  height?: number;
  weight?: number;
  targetWeight?: number;
  gender?: string;

  // 2. Objetivo Principal
  mainGoal?: string; 

  // 3. Meta específica
  specificGoal?: string;

  // 4. Experiência
  experienceLevel?: string;

  // 5. Frequência
  daysPerWeek?: number;
  minutesPerSession?: number;
  preferredDays?: string[];

  // 6. Ambiente
  location?: string;

  // 7. Equipamentos
  equipment?: string[];

  // 8. Histórico 
  injuries?: string;
  limitations?: string;

  // 9. Preferências
  targetMuscles?: string[];
  avoidMuscles?: string[];
  likedExercises?: string;
  dislikedExercises?: string;

  // 10. Rotina
  sleepQuality?: string;
  stressLevel?: string;
  energyLevel?: string;

  // 11. Motivação
  motivationWhy?: string;
  motivationStruggle?: string;

  // 12. Cardio
  includeCardio?: boolean;
}

export interface ExerciseSetConfig {
  setNumber: number;
  reps: string;
  weight: number;
}

export interface ExerciseDefinition {
  id: string;
  libraryId?: string;
  name: string;
  sets: number;
  reps: string;
  weight?: number;
  setDetails?: ExerciseSetConfig[];
  restSeconds: number;
  instructions: string;
  targetMuscles: string[];
  target?: string;
  substitutions?: string[];
  difficulty?: string;
  equipment?: string;
  gifPlaceholder?: string; // e.g., URL for a mini animation
  advancedTechnique?: string; 
  supersetGroup?: string; 
  description?: string;
  commonErrors?: string[];
  rest?: string;
  tempo?: string;
  rir?: string;
}

export interface WorkoutDayPlan {
  dayName: string; 
  focus: string; 
  isRest: boolean;
  warmup?: string[];
  exercises: ExerciseDefinition[];
  cooldown?: string[];
  intensity: string;
}

export interface WorkoutPhaseDef {
  id: string;
  name: string; // e.g., "Fase 1: Hipertrofia Base"
  description: string;
  durationWeeks: number;
  progressionType?: string;
  schedule: WorkoutDayPlan[];
}

export interface WorkoutPlan {
  id: string;
  generatedAt: string;
  
  // Legacy fields
  phaseId?: string;
  phaseName?: string;
  planPromptDescription?: string;
  schedule: WorkoutDayPlan[]; 
  dateOverrides?: Record<string, WorkoutDayPlan>;
  
  // New Program Structure
  programName?: string;
  phases?: WorkoutPhaseDef[];
  currentPhaseIndex?: number;
  currentWeekIndex?: number; // 0 to phases[currentPhaseIndex].durationWeeks - 1
}

export interface WorkoutSetDef {
  setId: string;
  reps: number;
  weight: number;
  completed: boolean;
}

export interface WorkoutLog {
  id: string;
  date: string;
  dayFocus: string;
  durationMinutes: number;
  exercisesCompleted: number;
  totalVolume: number;
  perceivedEffort: number;
  phaseIndex?: number;
  weekIndex?: number;
  phaseName?: string;
  exerciseLogs?: {
    exerciseId: string;
    exerciseName: string;
    advancedTechnique?: string;
    supersetGroup?: string;
    setsLog: {
      setNumber: number;
      reps: number;
      weight: number;
    }[];
  }[];
}

export interface WorkoutSettings {
  preparationTimeSeconds: number;
  preparationEnabled: boolean;
  restTimeEnabled: boolean;
  autoAdvanceEnabled: boolean;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  estimatedSetTimeSeconds: number;
}

export interface ActiveWorkoutSession {
  dayIndex?: number;
  dateKey?: string;
  isFree?: boolean;
  activeExerciseIndex: number;
  completedSetsMap: Record<number, number[]>;
  setLogs: Record<string, { reps: string; weight: string }>;
  restTimer: number;
  isResting: boolean;
  techniqueState: any; 
  startTime: number;
}

const STORE_CANONICAL_WEEKDAYS = [
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
  'Domingo',
] as const;

const STORE_WEEKDAY_TOKENS: { idx: number; tokens: string[] }[] = [
  { idx: 0, tokens: ['segunda', 'seg'] },
  { idx: 1, tokens: ['terca', 'ter'] },
  { idx: 2, tokens: ['quarta', 'qua'] },
  { idx: 3, tokens: ['quinta', 'qui'] },
  { idx: 4, tokens: ['sexta', 'sex'] },
  { idx: 5, tokens: ['sabado', 'sab'] },
  { idx: 6, tokens: ['domingo', 'dom'] },
];

function detectWeekdaySlot(dayName: unknown): number | null {
  const norm = String(dayName || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  if (!norm) return null;
  for (const entry of STORE_WEEKDAY_TOKENS) {
    if (entry.tokens.some((t) => norm === t || norm.startsWith(`${t} `) || norm.startsWith(`${t}-`))) {
      return entry.idx;
    }
  }
  return null;
}

export function normalizeScheduleToWeek(rawSchedule: any[]): WorkoutDayPlan[] {
  const emptyWeek: WorkoutDayPlan[] = STORE_CANONICAL_WEEKDAYS.map((dayName) => ({
    dayName,
    focus: 'Descanso',
    isRest: true,
    warmup: [],
    exercises: [],
    cooldown: [],
    intensity: 'Leve',
  }));

  if (!Array.isArray(rawSchedule) || rawSchedule.length === 0) {
    return emptyWeek;
  }

  const slots: (WorkoutDayPlan | null)[] = new Array(7).fill(null);
  const unplaced: WorkoutDayPlan[] = [];

  for (const rawDay of rawSchedule) {
    if (!rawDay || typeof rawDay !== 'object') continue;
    const dayObj: WorkoutDayPlan = {
      dayName: rawDay.dayName || 'Treino',
      focus: rawDay.isRest ? 'Descanso' : rawDay.focus || 'Treino do Dia',
      isRest: Boolean(rawDay.isRest) || !Array.isArray(rawDay.exercises) || rawDay.exercises.length === 0,
      warmup: Array.isArray(rawDay.warmup) ? rawDay.warmup : [],
      exercises: Array.isArray(rawDay.exercises) ? rawDay.exercises : [],
      cooldown: Array.isArray(rawDay.cooldown) ? rawDay.cooldown : [],
      intensity: rawDay.intensity || (rawDay.isRest ? 'Leve' : 'Média'),
    };
    const slotIdx = detectWeekdaySlot(dayObj.dayName);
    if (slotIdx !== null && slots[slotIdx] === null) {
      slots[slotIdx] = { ...dayObj, dayName: STORE_CANONICAL_WEEKDAYS[slotIdx] };
    } else {
      unplaced.push(dayObj);
    }
  }

  for (const dayObj of unplaced) {
    const freeIdx = slots.findIndex((s) => s === null);
    if (freeIdx === -1) break;
    slots[freeIdx] = { ...dayObj, dayName: STORE_CANONICAL_WEEKDAYS[freeIdx] };
  }

  return slots.map((s, idx) => s ?? emptyWeek[idx]);
}

export function normalizeWorkoutPlan(raw: any): WorkoutPlan {
  const id = raw?.id || `plan_${Date.now()}`;
  const programName = raw?.programName || raw?.phaseName || 'Programa de Treino';
  const normalizedPhases: WorkoutPhaseDef[] | undefined = Array.isArray(raw?.phases) && raw.phases.length > 0
    ? raw.phases.map((ph: any, idx: number) => ({
        id: ph?.id || `fase_${idx + 1}`,
        name: ph?.name || `Fase ${idx + 1}`,
        description: ph?.description || raw?.planPromptDescription || 'Ciclo progressivo de treino.',
        durationWeeks: Math.max(1, Number(ph?.durationWeeks) || 4),
        progressionType: ph?.progressionType,
        schedule: normalizeScheduleToWeek(Array.isArray(ph?.schedule) ? ph.schedule : raw?.schedule || []),
      }))
    : undefined;

  const pIdx = Math.min(
    Math.max(0, Number(raw?.currentPhaseIndex) || 0),
    Math.max(0, (normalizedPhases?.length || 1) - 1)
  );

  const canonicalSchedule = normalizedPhases?.[pIdx]?.schedule
    || normalizeScheduleToWeek(Array.isArray(raw?.schedule) ? raw.schedule : []);

  const fallbackPhase: WorkoutPhaseDef = {
    id: raw?.phaseId || 'fase_1',
    name: raw?.phaseName || programName,
    description: raw?.planPromptDescription || 'Ciclo progressivo de treino.',
    durationWeeks: Math.max(1, Number(raw?.durationWeeks) || 4),
    schedule: canonicalSchedule,
  };

  const finalPhases = normalizedPhases || [fallbackPhase];
  const activePhase = finalPhases[pIdx] || finalPhases[0];
  const wIdx = Math.min(
    Math.max(0, Number(raw?.currentWeekIndex) || 0),
    Math.max(0, (activePhase?.durationWeeks || 4) - 1)
  );

  return {
    ...raw,
    id,
    generatedAt: raw?.generatedAt || new Date().toISOString(),
    programName,
    phaseId: activePhase.id,
    phaseName: activePhase.name,
    planPromptDescription: raw?.planPromptDescription || activePhase.description,
    schedule: canonicalSchedule,
    phases: finalPhases,
    currentPhaseIndex: pIdx,
    currentWeekIndex: wIdx,
    dateOverrides: raw?.dateOverrides || {},
  };
}

interface WorkoutState {
  hasCompletedQuestionnaire: boolean;
  questionnaire: WorkoutQuestionnaire;
  currentPlan: WorkoutPlan | null;
  workoutHistory: WorkoutLog[];
  settings: WorkoutSettings;
  activeFreeWorkout: WorkoutDayPlan | null;
  selectedProgressionWeek: number; // 0 = Auto, 1-4 = manual override
  userTemplates: WorkoutPlan[];
  activeWorkoutSession: ActiveWorkoutSession | null;
  
  setQuestionnaireData: (data: Partial<WorkoutQuestionnaire>) => void;
  setPlan: (plan: WorkoutPlan) => void;
  addUserTemplate: (plan: WorkoutPlan) => void;
  updateUserTemplate: (id: string, plan: WorkoutPlan) => void;
  removeUserTemplate: (id: string) => void;
  updateDayPlan: (dayIndex: number, dayPlan: WorkoutDayPlan) => void;
  updateDateOverride: (dateKey: string, dayPlan: WorkoutDayPlan | null) => void;
  completeWorkout: (log: WorkoutLog) => void;
  updateWorkoutLog: (logId: string, updatedLog: WorkoutLog) => void;
  upsertWorkoutLogForDate: (dateKey: string, log: WorkoutLog) => void;
  removeWorkoutLog: (logId: string) => void;
  resetWorkoutSystem: () => void;
  setWorkoutHistory: (history: WorkoutLog[]) => void;
  updateSettings: (settings: Partial<WorkoutSettings>) => void;
  setFreeWorkout: (workout: WorkoutDayPlan | null) => void;
  updateFreeWorkout: (workout: WorkoutDayPlan) => void;
  setSelectedProgressionWeek: (week: number) => void;
  setActiveWorkoutSession: (session: ActiveWorkoutSession | null) => void;
  updateActiveWorkoutSession: (data: Partial<ActiveWorkoutSession>) => void;
  setUserTemplates: (templates: WorkoutPlan[]) => void;
  deleteCurrentPlan: () => void;
  
  // Progression Controls
  advanceWeek: () => void;
  repeatWeek: () => void;
  advancePhase: () => void;
  restartPhase: () => void;
}

export const useWorkoutStore = create<WorkoutState>()(
  persist(
    (set) => ({
      hasCompletedQuestionnaire: false,
      questionnaire: {},
      currentPlan: null,
      workoutHistory: [],
      userTemplates: [],
      activeWorkoutSession: null,
      settings: {
        preparationTimeSeconds: 15,
        preparationEnabled: true,
        restTimeEnabled: true,
        autoAdvanceEnabled: false,
        soundEnabled: true,
        vibrationEnabled: true,
        estimatedSetTimeSeconds: 45
      },
      activeFreeWorkout: null,
      selectedProgressionWeek: 0,

      setQuestionnaireData: (data) => set((state) => ({
        questionnaire: { ...state.questionnaire, ...data }
      })),

      setPlan: (plan) => set({
        currentPlan: plan,
        hasCompletedQuestionnaire: true
      }),

      addUserTemplate: (plan) => set((state) => ({
        userTemplates: [...(state.userTemplates || []), plan]
      })),

      updateUserTemplate: (id, plan) => set((state) => ({
        userTemplates: (state.userTemplates || []).map(t => t.id === id ? plan : t)
      })),

      removeUserTemplate: (id) => set((state) => ({
        userTemplates: (state.userTemplates || []).filter(t => t.id !== id)
      })),

      setUserTemplates: (templates) => set({
        userTemplates: templates
      }),

      deleteCurrentPlan: () => set({
        currentPlan: null,
        hasCompletedQuestionnaire: false,
        activeWorkoutSession: null,
        activeFreeWorkout: null
      }),

      updateDayPlan: (dayIndex, dayPlan) => set((state) => {
        if (!state.currentPlan) return state;
        const newSchedule = [...(state.currentPlan.schedule || [])];
        newSchedule[dayIndex] = dayPlan;

        let updatedPhases = state.currentPlan.phases;
        if (updatedPhases && updatedPhases.length > 0) {
          const pIdx = state.currentPlan.currentPhaseIndex || 0;
          updatedPhases = updatedPhases.map((phase, idx) => {
            if (idx !== pIdx) return phase;
            const phaseSched = [...(phase.schedule || [])];
            phaseSched[dayIndex] = dayPlan;
            return { ...phase, schedule: phaseSched };
          });
        }

        return {
          currentPlan: {
            ...state.currentPlan,
            schedule: newSchedule,
            ...(updatedPhases ? { phases: updatedPhases } : {})
          }
        };
      }),

      updateDateOverride: (dateKey, dayPlan) => set((state) => {
        if (!state.currentPlan) return state;
        const nextOverrides = { ...(state.currentPlan.dateOverrides || {}) };
        if (dayPlan === null) {
          delete nextOverrides[dateKey];
        } else {
          nextOverrides[dateKey] = dayPlan;
        }
        return {
          currentPlan: {
            ...state.currentPlan,
            dateOverrides: nextOverrides
          }
        };
      }),

      completeWorkout: (log) => set((state) => ({
        workoutHistory: [...(Array.isArray(state.workoutHistory) ? state.workoutHistory : []), log]
      })),

      updateWorkoutLog: (logId, updatedLog) => set((state) => {
        const current = Array.isArray(state.workoutHistory) ? state.workoutHistory : [];
        return {
          workoutHistory: current.map(log => log.id === logId ? updatedLog : log)
        };
      }),

      upsertWorkoutLogForDate: (dateKey, log) => set((state) => {
        const current = Array.isArray(state.workoutHistory) ? state.workoutHistory : [];
        const matchIdx = current.findIndex(item => {
          if (item.id === log.id) return true;
          const d = new Date(item.date);
          const pad = (n: number) => n.toString().padStart(2, '0');
          const itemKey = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
          return itemKey === dateKey;
        });

        if (matchIdx >= 0) {
          const updated = [...current];
          updated[matchIdx] = { ...updated[matchIdx], ...log };
          return { workoutHistory: updated };
        }
        return { workoutHistory: [...current, log] };
      }),

      removeWorkoutLog: (logId) => set((state) => {
        const current = Array.isArray(state.workoutHistory) ? state.workoutHistory : [];
        return {
          workoutHistory: current.filter(log => log.id !== logId)
        };
      }),
      
      setWorkoutHistory: (history) => set({
        workoutHistory: Array.isArray(history) ? history : []
      }),

                  resetWorkoutSystem: () => set({
        hasCompletedQuestionnaire: false,
        questionnaire: {},
        currentPlan: null,
        workoutHistory: [],
        selectedProgressionWeek: 0,
        userTemplates: [],
        activeFreeWorkout: null,
        activeWorkoutSession: null,
        settings: {
          preparationTimeSeconds: 15,
          preparationEnabled: true,
          restTimeEnabled: true,
          autoAdvanceEnabled: false,
          soundEnabled: true,
          vibrationEnabled: true,
          estimatedSetTimeSeconds: 45
        }
      }),

      updateSettings: (newSettings) => set((state) => ({
        settings: { ...state.settings, ...newSettings }
      })),

      setFreeWorkout: (workout) => set({
        activeFreeWorkout: workout
      }),

      updateFreeWorkout: (workout) => set({
        activeFreeWorkout: workout
      }),

      setSelectedProgressionWeek: (week) => set({
        selectedProgressionWeek: week
      }),
      
      setActiveWorkoutSession: (session) => set({
        activeWorkoutSession: session
      }),

      updateActiveWorkoutSession: (data) => set((state) => ({
        activeWorkoutSession: state.activeWorkoutSession 
          ? { ...state.activeWorkoutSession, ...data }
          : null
      })),

      advanceWeek: () => set((state) => {
        if (!state.currentPlan) return state;
        const plan = state.currentPlan;
        const phases = plan.phases && plan.phases.length > 0
          ? plan.phases
          : [{
              id: plan.phaseId || 'fase_1',
              name: plan.phaseName || plan.programName || 'Fase 1',
              description: plan.planPromptDescription || 'Ciclo de evolução.',
              durationWeeks: 4,
              schedule: plan.schedule || [],
            }];
        const phaseIdx = Math.min(plan.currentPhaseIndex || 0, phases.length - 1);
        const phase = phases[phaseIdx];
        const weekIdx = plan.currentWeekIndex || 0;

        if (phase && weekIdx + 1 < phase.durationWeeks) {
          return {
            currentPlan: {
              ...plan,
              phases,
              currentPhaseIndex: phaseIdx,
              currentWeekIndex: weekIdx + 1,
            },
          };
        }
        return state;
      }),

      repeatWeek: () => set((state) => {
        if (!state.currentPlan) return state;
        return {
          currentPlan: {
            ...state.currentPlan,
            currentWeekIndex: state.currentPlan.currentWeekIndex || 0,
          },
        };
      }),

      advancePhase: () => set((state) => {
        if (!state.currentPlan || !state.currentPlan.phases || state.currentPlan.phases.length === 0) {
          return state;
        }
        const plan = state.currentPlan;
        const phases = plan.phases!;
        const phaseIdx = plan.currentPhaseIndex || 0;

        if (phaseIdx + 1 < phases.length) {
          const nextPhase = phases[phaseIdx + 1];
          return {
            currentPlan: {
              ...plan,
              currentPhaseIndex: phaseIdx + 1,
              currentWeekIndex: 0,
              phaseId: nextPhase.id,
              phaseName: nextPhase.name,
              schedule: nextPhase.schedule,
            },
          };
        }
        return state;
      }),

      restartPhase: () => set((state) => {
        if (!state.currentPlan) return state;
        return {
          currentPlan: {
            ...state.currentPlan,
            currentWeekIndex: 0,
          },
        };
      })
    }),
    {
      name: 'evolux-workout-storage'
    }
  )
);

"use client";

import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { useWorkoutStore, WorkoutQuestionnaire } from '@/lib/workoutStore';
import { useAppStore, type UserProfile } from '@/lib/store';
import { deriveWorkoutSeed } from '@/lib/onboarding';
import { hasAIQuotaAvailable, consumeAIQuota, refundAIQuota } from '@/lib/plans';
import { db, auth } from '@/lib/firebase';
import { doc, setDoc, onSnapshot, getDoc } from 'firebase/firestore';
import {
  BrainCircuit,
  Dumbbell,
  User,
  HeartPulse,
  Target,
  Zap,
  ArrowRight,
  ArrowLeft,
  Type,
  AlertTriangle,
  X,
  Check,
} from 'lucide-react';
import { Button } from '@/components/ui/button';

const generateId = () =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : Math.random().toString(36).substring(2, 15);

const STEPS = [
  { id: 'personal', title: 'Dados Pessoais', icon: User },
  { id: 'goal', title: 'Objetivo Principal', icon: Target },
  { id: 'specific', title: 'Experiência & Restrições', icon: Target },
  { id: 'customization', title: 'Local & Equipamentos', icon: Dumbbell },
  { id: 'lifestyle', title: 'Frequência & Rotina', icon: HeartPulse },
];

const MAIN_GOAL_OPTIONS = [
  {
    label: 'Emagrecimento & Definição',
    desc: 'Redução de gordura mantendo massa magra.',
  },
  {
    label: 'Hipertrofia Muscular',
    desc: 'Ganho de volume e densidade muscular.',
  },
  {
    label: 'Força Bruta',
    desc: 'Progressão máxima de carga em básicos.',
  },
  {
    label: 'Condicionamento / Saúde',
    desc: 'Equilíbrio físico, resistência e disposição.',
  },
] as const;

const EXPERIENCE_OPTIONS = [
  'Iniciante (< 6 meses)',
  'Intermediário (1-3 anos)',
  'Avançado (3+ anos)',
  'Retornando agora',
] as const;

const TARGET_MUSCLE_OPTIONS = [
  'Equilibrado',
  'Peitoral',
  'Costas',
  'Ombros',
  'Braços',
  'Quadríceps',
  'Posterior & Glúteos',
  'Abdômen / Core',
] as const;

const INJURY_OPTIONS = [
  'Nenhuma',
  'Joelho',
  'Lombar / Coluna',
  'Ombro',
  'Punho / Cotovelo',
  'Tornozelo',
] as const;

const EQUIPMENT_OPTIONS = [
  'Halteres',
  'Barra',
  'Anilhas',
  'Banco Reto',
  'Banco Inclinável',
  'Barra Fixa / Porta',
  'Máquina Multifuncional',
  'Elásticos',
  'Kettlebell',
  'Esteira',
] as const;

const DURATION_OPTIONS = [30, 45, 60, 75, 90] as const;

const WEEKDAY_OPTIONS = [
  { id: 'Segunda-feira', short: 'Seg' },
  { id: 'Terça-feira', short: 'Ter' },
  { id: 'Quarta-feira', short: 'Qua' },
  { id: 'Quinta-feira', short: 'Qui' },
  { id: 'Sexta-feira', short: 'Sex' },
  { id: 'Sábado', short: 'Sáb' },
  { id: 'Domingo', short: 'Dom' },
] as const;

const DEFAULT_DAY_SPLIT: Record<number, string[]> = {
  1: ['Segunda-feira'],
  2: ['Segunda-feira', 'Quinta-feira'],
  3: ['Segunda-feira', 'Quarta-feira', 'Sexta-feira'],
  4: ['Segunda-feira', 'Terça-feira', 'Quinta-feira', 'Sexta-feira'],
  5: ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira'],
  6: ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'],
  7: WEEKDAY_OPTIONS.map((d) => d.id),
};

function snapMinutes(val?: number): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return 45;
  let closest: number = DURATION_OPTIONS[0];
  let bestDiff = Math.abs(num - closest);
  for (const opt of DURATION_OPTIONS) {
    const diff = Math.abs(num - opt);
    if (diff < bestDiff) {
      bestDiff = diff;
      closest = opt;
    }
  }
  return closest;
}

function normalizeMainGoal(val?: string): string {
  if (!val) return '';
  if (MAIN_GOAL_OPTIONS.some((opt) => opt.label === val)) return val;
  const low = val.toLowerCase();
  if (low.includes('hipertrofia')) return 'Hipertrofia Muscular';
  if (low.includes('emagrec') || low.includes('defini') || low.includes('perda')) {
    return 'Emagrecimento & Definição';
  }
  if (low.includes('força') || low.includes('forca')) return 'Força Bruta';
  if (low.includes('condicion') || low.includes('saúde') || low.includes('saude') || low.includes('energia')) {
    return 'Condicionamento / Saúde';
  }
  return '';
}

function normalizeExperience(val?: string): string {
  if (!val) return '';
  if ((EXPERIENCE_OPTIONS as readonly string[]).includes(val)) return val;
  const low = val.toLowerCase();
  if (low.includes('iniciante')) return 'Iniciante (< 6 meses)';
  if (low.includes('intermedi')) return 'Intermediário (1-3 anos)';
  if (low.includes('avanç') || low.includes('avanc')) return 'Avançado (3+ anos)';
  if (low.includes('retorn')) return 'Retornando agora';
  return '';
}

function normalizeEnergyLevel(val?: string): 'Baixa' | 'Normal' | 'Alta' {
  if (!val) return 'Normal';
  const low = val.toLowerCase();
  if (low === 'baixa' || low.includes('cansado')) return 'Baixa';
  if (low === 'alta' || low.includes('energia alta')) return 'Alta';
  if (low === 'normal' || low.includes('oscilante')) return 'Normal';
  const ratioMatch = val.match(/^(\d+)\s*\/\s*10$/);
  if (ratioMatch) {
    const score = parseInt(ratioMatch[1], 10);
    if (score <= 4) return 'Baixa';
    if (score >= 8) return 'Alta';
    return 'Normal';
  }
  return 'Normal';
}

function normalizeSleepQuality(val?: string): string {
  const allowed = ['Menos de 5h', '5-6h', '6-7h', '7-8h', '8h+'];
  if (val && allowed.includes(val)) return val;
  return '6-7h';
}

function buildInitialQuestionnaire(
  storeQuestionnaire: WorkoutQuestionnaire,
  profile: UserProfile | null
): { initial: WorkoutQuestionnaire; prefilledFromOnboarding: boolean } {
  const onboardingSeed = profile?.onboardingProfile
    ? deriveWorkoutSeed(profile.onboardingProfile, profile.name)
    : {};
  let savedDraft: Partial<WorkoutQuestionnaire> = {};
  if (typeof localStorage !== 'undefined') {
    const rawSaved = localStorage.getItem('workout_q_data');
    if (rawSaved) {
      try {
        savedDraft = JSON.parse(rawSaved);
      } catch {
        savedDraft = {};
      }
    }
  }

  const merged: WorkoutQuestionnaire = {
    ...onboardingSeed,
    ...storeQuestionnaire,
    ...savedDraft,
  };

  const days = Math.max(1, Math.min(7, Number(merged.daysPerWeek) || 3));
  const preferredDays =
    Array.isArray(merged.preferredDays) && merged.preferredDays.length === days
      ? merged.preferredDays
      : DEFAULT_DAY_SPLIT[days] || DEFAULT_DAY_SPLIT[3];

  const prefilledFromOnboarding = Boolean(
    profile?.onboardingProfile && Object.keys(onboardingSeed).length > 0
  );

  return {
    prefilledFromOnboarding,
    initial: {
      ...merged,
      name: merged.name || profile?.name || '',
      mainGoal: normalizeMainGoal(merged.mainGoal),
      experienceLevel: normalizeExperience(merged.experienceLevel),
      daysPerWeek: days,
      preferredDays,
      minutesPerSession: snapMinutes(merged.minutesPerSession),
      energyLevel: normalizeEnergyLevel(merged.energyLevel),
      sleepQuality: normalizeSleepQuality(merged.sleepQuality),
      includeCardio: typeof merged.includeCardio === 'boolean' ? merged.includeCardio : false,
      targetMuscles: Array.isArray(merged.targetMuscles) ? merged.targetMuscles : [],
      equipment: Array.isArray(merged.equipment) ? merged.equipment : [],
      injuries: merged.injuries || 'Nenhuma',
    },
  };
}

export function QuestionnaireWizard({
  setStoreQuestionnaire,
  setPlan,
}: {
  setStoreQuestionnaire?: any;
  setPlan?: any;
}) {
  const navigate = useNavigate();
  const { profile, showPremiumModal } = useAppStore();
  const [method, setMethod] = useState<'ai' | 'manual' | null>(null);
  const [manualText, setManualText] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const storeQuestionnaire = useWorkoutStore((s) => s.questionnaire);
  const [{ initial, prefilledFromOnboarding }] = useState(() =>
    buildInitialQuestionnaire(storeQuestionnaire, profile)
  );
  const [data, setData] = useState<WorkoutQuestionnaire>(initial);

  const [stepIndex, setStepIndex] = useState(() => {
    if (typeof localStorage === 'undefined') return 0;
    const saved = localStorage.getItem('workout_q_step');
    const parsed = saved ? parseInt(saved, 10) : 0;
    return Number.isFinite(parsed) && parsed >= 0 && parsed < STEPS.length ? parsed : 0;
  });

  const goalAdvanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const quotaConsumedRef = useRef(false);

  useEffect(() => {
    return () => {
      if (goalAdvanceTimerRef.current) clearTimeout(goalAdvanceTimerRef.current);
    };
  }, []);

  useEffect(() => {
    localStorage.setItem('workout_q_step', stepIndex.toString());
  }, [stepIndex]);

  useEffect(() => {
    localStorage.setItem('workout_q_data', JSON.stringify(data));
  }, [data]);

  const [isGenerating, setIsGenerating] = useState(
    () =>
      !!(
        typeof localStorage !== 'undefined' &&
        localStorage.getItem('pending_workout_request')
      )
  );
  const globalSetPlan = useWorkoutStore((s) => s.setPlan);
  const globalSetStoreQuestionnaire = useWorkoutStore(
    (s) => s.setQuestionnaireData
  );

  const _setStoreQuestionnaire =
    setStoreQuestionnaire || globalSetStoreQuestionnaire;
  const _setPlan = setPlan || globalSetPlan;

  useEffect(() => {
    const pendingRequestId =
      typeof localStorage !== 'undefined'
        ? localStorage.getItem('pending_workout_request')
        : null;
    if (pendingRequestId) {
      const unsubscribe = onSnapshot(
        doc(db, 'workout_generation_requests', pendingRequestId),
        async (docSnap) => {
          if (docSnap.exists()) {
            const reqData = docSnap.data();
            if (reqData.status === 'completed' && reqData.workoutId) {
              unsubscribe();
              quotaConsumedRef.current = false;
              try {
                const workoutDoc = await getDoc(
                  doc(db, 'workouts', reqData.workoutId)
                );
                if (workoutDoc.exists()) {
                  const newPlan = workoutDoc.data();
                  _setPlan(newPlan);
                  localStorage.removeItem('workout_q_step');
                  localStorage.removeItem('workout_q_data');
                  localStorage.removeItem('pending_workout_request');
                  if (!setPlan) navigate('/workouts');
                }
              } catch (err) {
                console.error(err);
              } finally {
                setIsGenerating(false);
              }
            } else if (reqData.status === 'failed') {
              unsubscribe();
              if (quotaConsumedRef.current) {
                refundAIQuota(profile);
                quotaConsumedRef.current = false;
              }
              setIsGenerating(false);
              localStorage.removeItem('pending_workout_request');
              setErrorMessage(
                'Erro ao gerar treino: ' + (reqData.error || 'Erro desconhecido')
              );
            }
          }
        }
      );
      return () => unsubscribe();
    }
  }, [_setPlan, navigate, setPlan, profile]);

  const ensureAIQuotaAvailable = () => {
    const quota = hasAIQuotaAvailable(profile);
    if (!quota.allowed) {
      const msg = `Você atingiu o limite de ${quota.limit} usos diários de IA no seu plano atual. Evolua para o Orbit (20/dia) ou Nova (ilimitado).`;
      setErrorMessage(msg);
      showPremiumModal(msg);
      return false;
    }
    return true;
  };

  const update = (key: keyof WorkoutQuestionnaire, value: any) =>
    setData((d) => ({ ...d, [key]: value }));

  const currentStepInfo = STEPS[stepIndex];

  const validateCurrentStep = (index: number): string | null => {
    if (index === 0) {
      if (!data.age || data.age < 12 || data.age > 95) {
        return 'Informe uma idade válida entre 12 e 95 anos.';
      }
      if (!data.gender) {
        return 'Selecione o sexo biológico para calibrar recomendações metabólicas e de volume.';
      }
      if (!data.height || data.height < 120 || data.height > 230) {
        return 'Informe sua altura válida em centímetros (ex: 175).';
      }
      if (!data.weight || data.weight < 30 || data.weight > 300) {
        return 'Informe seu peso atual válido em kg (ex: 75).';
      }
      if (data.targetWeight && (data.targetWeight < 30 || data.targetWeight > 300)) {
        return 'O peso alvo deve estar entre 30 e 300 kg.';
      }
    }

    if (index === 1 && !data.mainGoal) {
      return 'Selecione o seu objetivo principal para continuar.';
    }

    if (index === 2 && !data.experienceLevel) {
      return 'Selecione o seu nível de experiência atual.';
    }

    if (index === 3) {
      if (!data.location) {
        return 'Selecione onde você vai treinar.';
      }
      if (
        data.location === 'Em Casa (Com Equipamento)' &&
        (!data.equipment || data.equipment.length === 0)
      ) {
        return 'Selecione ao menos 1 equipamento disponível em casa ou escolha "Em Casa (Sem Equipamento)".';
      }
    }

    if (index === 4) {
      if (!data.daysPerWeek || data.daysPerWeek < 1 || data.daysPerWeek > 7) {
        return 'Defina entre 1 e 7 dias de treino por semana.';
      }
      if (!data.preferredDays || data.preferredDays.length !== data.daysPerWeek) {
        return `Selecione exatamente ${data.daysPerWeek} dia(s) da semana para distribuir os treinos.`;
      }
      if (!data.minutesPerSession) {
        return 'Selecione a duração média de cada sessão.';
      }
    }

    return null;
  };

  const handleNext = () => {
    if (goalAdvanceTimerRef.current) {
      clearTimeout(goalAdvanceTimerRef.current);
      goalAdvanceTimerRef.current = null;
    }
    const validationError = validateCurrentStep(stepIndex);
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }
    setErrorMessage(null);
    if (stepIndex < STEPS.length - 1) {
      setStepIndex((s) => s + 1);
    } else {
      if (ensureAIQuotaAvailable()) generatePlanAI(data);
    }
  };

  const handleBack = () => {
    if (goalAdvanceTimerRef.current) {
      clearTimeout(goalAdvanceTimerRef.current);
      goalAdvanceTimerRef.current = null;
    }
    setErrorMessage(null);
    if (stepIndex > 0) setStepIndex((s) => s - 1);
    else setMethod(null);
  };

  const handleManualSubmit = () => {
    setErrorMessage(null);
    if (!manualText.trim() || manualText.trim().length < 15) {
      setErrorMessage('Cole pelo menos os exercícios e séries do seu treino atual para importação.');
      return;
    }
    if (ensureAIQuotaAvailable()) generatePlanManual(manualText);
  };

  const handleSelectLocation = (loc: string) => {
    const clearsEquipment =
      loc === 'Em Casa (Sem Equipamento)' || loc === 'Academia Completa';
    setData((d) => ({
      ...d,
      location: loc,
      equipment: clearsEquipment ? [] : d.equipment || [],
    }));
  };

  const handleChangeDaysCount = (nextCount: number) => {
    const clamped = Math.max(1, Math.min(7, nextCount));
    setData((d) => ({
      ...d,
      daysPerWeek: clamped,
      preferredDays: DEFAULT_DAY_SPLIT[clamped] || DEFAULT_DAY_SPLIT[3],
    }));
  };

  const handleTogglePreferredDay = (dayId: string) => {
    const current = data.preferredDays || DEFAULT_DAY_SPLIT[data.daysPerWeek || 3] || [];
    const exists = current.includes(dayId);
    if (exists && current.length <= 1) {
      setErrorMessage('Mantenha pelo menos 1 dia ativo na semana.');
      return;
    }
    setErrorMessage(null);
    const nextUnsorted = exists
      ? current.filter((d) => d !== dayId)
      : [...current, dayId];
    const ordered = WEEKDAY_OPTIONS.map((w) => w.id).filter((id) =>
      nextUnsorted.includes(id)
    );
    setData((d) => ({
      ...d,
      preferredDays: ordered,
      daysPerWeek: ordered.length,
    }));
  };

  const handleToggleInjury = (injury: string) => {
    if (injury === 'Nenhuma') {
      update('injuries', 'Nenhuma');
      return;
    }
    const existing = (data.injuries || '')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s && s !== 'Nenhuma');
    const has = existing.includes(injury);
    const next = has ? existing.filter((i) => i !== injury) : [...existing, injury];
    update('injuries', next.length > 0 ? next.join(', ') : 'Nenhuma');
  };

  const handleToggleTargetMuscle = (muscle: string) => {
    if (muscle === 'Equilibrado') {
      update('targetMuscles', ['Equilibrado']);
      return;
    }
    const current = (data.targetMuscles || []).filter((m) => m !== 'Equilibrado');
    const exists = current.includes(muscle);
    const next = exists ? current.filter((m) => m !== muscle) : [...current, muscle];
    update('targetMuscles', next);
  };

  const startWorkoutGeneration = async (payload: any, isManual = false) => {
    if (isManual) {
      _setStoreQuestionnaire({ specificGoal: 'Importado Manualmente' });
    } else {
      _setStoreQuestionnaire(payload);
    }
    setIsGenerating(true);
    setErrorMessage(null);

    try {
      let currentUser = auth.currentUser;
      if (!currentUser) {
        await new Promise((resolve) => {
          const unsub = auth.onAuthStateChanged((u) => {
            currentUser = u;
            unsub();
            resolve(u);
          });
          setTimeout(() => resolve(null), 2000);
        });
      }

      const targetUserId = currentUser?.uid || profile?.id;
      if (!targetUserId || !currentUser) {
        throw new Error(
          'Usuário não autenticado. Por favor, faça login novamente.'
        );
      }

      const quotaCheck = consumeAIQuota(profile);
      if (!quotaCheck.allowed) {
        throw new Error(
          `Limite diário de ${quotaCheck.limit} gerações/análises de IA atingido.`
        );
      }
      quotaConsumedRef.current = true;

      const requestId = `req_${generateId()}`;
      const idToken = await currentUser.getIdToken(true);

      await setDoc(doc(db, 'workout_generation_requests', requestId), {
        status: 'pending',
        user_id: targetUserId,
        mode: isManual ? 'manual' : 'ai',
        createdAt: new Date().toISOString(),
      });
      localStorage.setItem('pending_workout_request', requestId);

      const dispatchRes = await fetch('/api/gemini/generate-workout-async', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          requestId,
          userId: targetUserId,
          questionnaireData: isManual
            ? {
                rawText: payload,
                mode: 'manual',
                specificGoal: 'Importado Manualmente',
              }
            : payload,
        }),
      });

      if (!dispatchRes.ok) {
        const errPayload = await dispatchRes.json().catch(() => ({}));
        throw new Error(
          errPayload?.error || `Falha no servidor (${dispatchRes.status})`
        );
      }

      const unsubscribe = onSnapshot(
        doc(db, 'workout_generation_requests', requestId),
        async (docSnap) => {
          if (docSnap.exists()) {
            const reqData = docSnap.data();
            if (reqData.status === 'completed' && reqData.workoutId) {
              unsubscribe();
              quotaConsumedRef.current = false;
              try {
                const workoutDoc = await getDoc(
                  doc(db, 'workouts', reqData.workoutId)
                );
                if (workoutDoc.exists()) {
                  const newPlan = workoutDoc.data();
                  _setPlan(newPlan);
                  localStorage.removeItem('workout_q_step');
                  localStorage.removeItem('workout_q_data');
                  localStorage.removeItem('pending_workout_request');
                  if (!setPlan) navigate('/workouts');
                }
              } catch (err) {
                console.error('Error fetching completed workout:', err);
              } finally {
                setIsGenerating(false);
              }
            } else if (reqData.status === 'failed') {
              unsubscribe();
              if (quotaConsumedRef.current) {
                refundAIQuota(profile);
                quotaConsumedRef.current = false;
              }
              setIsGenerating(false);
              localStorage.removeItem('pending_workout_request');
              setErrorMessage(
                'Erro ao gerar treino: ' + (reqData.error || 'Erro desconhecido')
              );
            }
          }
        }
      );
    } catch (error: any) {
      console.error('Failed to start generation:', error);
      if (quotaConsumedRef.current) {
        refundAIQuota(profile);
        quotaConsumedRef.current = false;
      }
      localStorage.removeItem('pending_workout_request');
      setIsGenerating(false);
      setErrorMessage(
        'Falha ao iniciar geração: ' + (error?.message || 'Erro desconhecido')
      );
    }
  };

  const generatePlanManual = async (text: string) => {
    await startWorkoutGeneration(text, true);
  };

  const generatePlanAI = async (finalData: WorkoutQuestionnaire) => {
    await startWorkoutGeneration(finalData, false);
  };

  const errorBanner = errorMessage ? (
    <div className="mb-4 p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-semibold flex items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <AlertTriangle size={15} className="shrink-0" />
        <span>{errorMessage}</span>
      </div>
      <button
        type="button"
        onClick={() => setErrorMessage(null)}
        aria-label="Fechar aviso"
        className="w-8 h-8 flex items-center justify-center opacity-70 hover:opacity-100 cursor-pointer shrink-0"
      >
        <X size={14} />
      </button>
    </div>
  ) : null;

  if (isGenerating) {
    return (
      <div className="bg-surface border border-surface-light rounded-2xl p-6 text-center space-y-4">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 2.5, repeat: Infinity, ease: 'linear' }}
          className="w-14 h-14 mx-auto bg-neon-blue/10 text-neon-blue rounded-full flex items-center justify-center border border-neon-blue/25"
        >
          <BrainCircuit size={28} />
        </motion.div>
        <div>
          <h3 className="text-lg font-bold text-text-primary">
            Gerando seu protocolo...
          </h3>
          <p className="text-xs text-text-secondary mt-1 max-w-sm mx-auto leading-relaxed">
            Calibrando exercícios para seus equipamentos, tempo de sessão e recuperação. Você pode navegar livremente pelo aplicativo.
          </p>
        </div>
        <div className="flex gap-2.5 pt-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => navigate('/dashboard')}
            className="flex-1 min-h-[44px]"
          >
            Ir ao Início
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate('/workouts/free')}
            className="flex-1 min-h-[44px]"
          >
            Treino Livre
          </Button>
        </div>
      </div>
    );
  }

  if (!method) {
    return (
      <div className="space-y-3">
        {errorBanner}
        <div className="space-y-1">
          <h2 className="text-base font-bold text-text-primary">
            Criar Plano Principal
          </h2>
          <p className="text-xs text-text-secondary">
            Escolha como deseja configurar sua ficha semanal.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setMethod('ai')}
            className="bg-surface border border-surface-light p-4 rounded-2xl text-left hover:border-neon-blue/50 transition-colors group flex flex-col gap-3 cursor-pointer min-h-[44px]"
          >
            <div className="w-10 h-10 bg-neon-blue/10 text-neon-blue rounded-xl flex items-center justify-center">
              <BrainCircuit size={20} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-text-primary group-hover:text-neon-blue transition-colors">
                Montar com IA
              </h3>
              <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                Questionário rápido para gerar divisão, exercícios e progressão adaptada ao seu local.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setMethod('manual')}
            className="bg-surface border border-surface-light p-4 rounded-2xl text-left hover:border-neon-blue/50 transition-colors group flex flex-col gap-3 cursor-pointer min-h-[44px]"
          >
            <div className="w-10 h-10 bg-neon-blue/10 text-neon-blue rounded-xl flex items-center justify-center">
              <Type size={20} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-text-primary group-hover:text-neon-blue transition-colors">
                Colar Treino Existente
              </h3>
              <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                Cole sua ficha em texto e converta automaticamente para o app.
              </p>
            </div>
          </button>
        </div>
      </div>
    );
  }

  if (method === 'manual') {
    return (
      <div className="bg-surface border border-surface-light rounded-2xl p-4 sm:p-5 space-y-4">
        {errorBanner}
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-text-primary">
              Importar Treino em Texto
            </h2>
            <p className="text-xs text-text-secondary">
              Cole sua ficha para conversão automática em dias e fases.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setErrorMessage(null);
              setMethod(null);
            }}
            aria-label="Voltar"
            className="w-11 h-11 flex items-center justify-center text-text-secondary hover:text-text-primary rounded-xl bg-background border border-surface-light cursor-pointer shrink-0"
          >
            <ArrowLeft size={16} />
          </button>
        </div>

        <textarea
          rows={9}
          value={manualText}
          onChange={(e) => setManualText(e.target.value)}
          className="w-full bg-background border border-surface-light rounded-xl p-3.5 text-text-primary focus:outline-none focus:border-neon-blue leading-relaxed resize-none text-sm placeholder:text-text-secondary/40"
          placeholder="Exemplo:&#10;Segunda: Peito e Tríceps&#10;- Supino Reto 4x10&#10;- Crucifixo Halter 3x12&#10;Quarta: Costas e Bíceps..."
        />

        <Button
          type="button"
          onClick={handleManualSubmit}
          disabled={!manualText.trim()}
          className="w-full gap-2 min-h-[44px]"
        >
          <span>Processar Ficha</span>
          <ArrowRight size={16} />
        </Button>
      </div>
    );
  }

  const StepIcon = currentStepInfo.icon;
  const selectedInjuries = (data.injuries || 'Nenhuma')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <div className="space-y-4">
      {errorBanner}

      {prefilledFromOnboarding && stepIndex === 0 && (
        <p className="text-[11px] text-neon-blue/90 bg-neon-blue/10 border border-neon-blue/25 rounded-xl px-3.5 py-2 font-medium">
          Alguns campos foram pré-preenchidos a partir do seu diagnóstico inicial — revise e ajuste como preferir.
        </p>
      )}

      <div className="space-y-2">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-2">
            <StepIcon size={16} className="text-neon-blue" />
            <h2 className="text-base font-bold text-text-primary">
              {currentStepInfo.title}
            </h2>
          </div>
          <span className="text-xs font-mono tabular-nums text-neon-blue font-semibold">
            {stepIndex + 1}/{STEPS.length}
          </span>
        </div>
        <div className="flex gap-1.5 w-full">
          {STEPS.map((s, i) => (
            <div
              key={s.id}
              className="h-1 flex-1 bg-surface-light rounded-full overflow-hidden"
            >
              <div
                className={`h-full transition-all duration-300 ${
                  i <= stepIndex ? 'bg-neon-blue w-full' : 'w-0'
                }`}
              />
            </div>
          ))}
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={currentStepInfo.id}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          className="bg-surface border border-surface-light p-4 sm:p-5 rounded-2xl space-y-4"
        >
          {stepIndex === 0 && (
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-text-secondary mb-1.5 block">
                  Nome
                </label>
                <input
                  type="text"
                  value={data.name || ''}
                  onChange={(e) => update('name', e.target.value)}
                  className="w-full bg-background border border-surface-light rounded-xl px-3.5 py-3 text-text-primary font-medium outline-none focus:border-neon-blue text-sm min-h-[44px]"
                  placeholder="Seu nome"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-text-secondary mb-1.5 block">
                    Idade *
                  </label>
                  <input
                    type="number"
                    min={12}
                    max={95}
                    value={data.age ?? ''}
                    onChange={(e) =>
                      update('age', parseInt(e.target.value, 10) || undefined)
                    }
                    className="w-full bg-background border border-surface-light rounded-xl px-3.5 py-3 text-text-primary font-mono font-semibold outline-none focus:border-neon-blue text-sm tabular-nums min-h-[44px]"
                    placeholder="25"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-text-secondary mb-1.5 block">
                    Sexo Biológico *
                  </label>
                  <select
                    value={data.gender || ''}
                    onChange={(e) => update('gender', e.target.value)}
                    className="w-full bg-background border border-surface-light rounded-xl px-3.5 py-3 text-text-primary font-medium outline-none focus:border-neon-blue text-sm cursor-pointer min-h-[44px]"
                  >
                    <option value="">Selecione...</option>
                    <option value="Masculino">Masculino</option>
                    <option value="Feminino">Feminino</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-text-secondary mb-1.5 block">
                    Altura (cm) *
                  </label>
                  <input
                    type="number"
                    min={120}
                    max={230}
                    value={data.height ?? ''}
                    onChange={(e) =>
                      update(
                        'height',
                        parseInt(e.target.value, 10) || undefined
                      )
                    }
                    className="w-full bg-background border border-surface-light rounded-xl px-3.5 py-3 text-text-primary font-mono font-semibold outline-none focus:border-neon-blue text-sm tabular-nums min-h-[44px]"
                    placeholder="175"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-text-secondary mb-1.5 block">
                    Peso Atual (kg) *
                  </label>
                  <input
                    type="number"
                    min={30}
                    max={300}
                    value={data.weight ?? ''}
                    onChange={(e) =>
                      update(
                        'weight',
                        parseInt(e.target.value, 10) || undefined
                      )
                    }
                    className="w-full bg-background border border-surface-light rounded-xl px-3.5 py-3 text-text-primary font-mono font-semibold outline-none focus:border-neon-blue text-sm tabular-nums min-h-[44px]"
                    placeholder="80"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-text-secondary mb-1.5 block">
                  Peso Alvo (kg) — opcional
                </label>
                <input
                  type="number"
                  min={30}
                  max={300}
                  value={data.targetWeight ?? ''}
                  onChange={(e) =>
                    update(
                      'targetWeight',
                      parseInt(e.target.value, 10) || undefined
                    )
                  }
                  className="w-full bg-background border border-surface-light rounded-xl px-3.5 py-3 text-text-primary font-mono font-semibold outline-none focus:border-neon-blue text-sm tabular-nums min-h-[44px]"
                  placeholder="Ex: 75"
                />
              </div>
            </div>
          )}

          {stepIndex === 1 && (
            <div className="space-y-2.5">
              {MAIN_GOAL_OPTIONS.map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => {
                    if (goalAdvanceTimerRef.current) {
                      clearTimeout(goalAdvanceTimerRef.current);
                    }
                    update('mainGoal', opt.label);
                    setErrorMessage(null);
                    goalAdvanceTimerRef.current = setTimeout(() => {
                      goalAdvanceTimerRef.current = null;
                      setStepIndex((s) => (s === 1 ? 2 : s));
                    }, 180);
                  }}
                  className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer min-h-[44px] ${
                    data.mainGoal === opt.label
                      ? 'border-neon-blue bg-neon-blue/10'
                      : 'border-surface-light bg-background hover:border-neon-blue/30'
                  }`}
                >
                  <h4
                    className={`text-sm font-bold ${
                      data.mainGoal === opt.label
                        ? 'text-neon-blue'
                        : 'text-text-primary'
                    }`}
                  >
                    {opt.label}
                  </h4>
                  <p className="text-xs text-text-secondary mt-0.5">
                    {opt.desc}
                  </p>
                </button>
              ))}
            </div>
          )}

          {stepIndex === 2 && (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-medium text-text-secondary mb-2 block">
                  Nível de Experiência *
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {EXPERIENCE_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => update('experienceLevel', opt)}
                      className={`p-3.5 rounded-xl border text-xs font-semibold transition-colors text-left cursor-pointer min-h-[44px] ${
                        data.experienceLevel === opt
                          ? 'bg-neon-blue text-black border-neon-blue'
                          : 'bg-background border-surface-light text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-text-secondary mb-2 block">
                  Prioridade Muscular (Opcional)
                </label>
                <div className="flex flex-wrap gap-2">
                  {TARGET_MUSCLE_OPTIONS.map((muscle) => {
                    const isSelected = (data.targetMuscles || []).includes(muscle);
                    return (
                      <button
                        key={muscle}
                        type="button"
                        onClick={() => handleToggleTargetMuscle(muscle)}
                        className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer min-h-[38px] ${
                          isSelected
                            ? 'border-neon-blue bg-neon-blue/15 text-neon-blue'
                            : 'border-surface-light bg-background text-text-secondary hover:text-text-primary'
                        }`}
                      >
                        {muscle}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-text-secondary mb-2 block">
                  Dores ou Restrições Articulares
                </label>
                <div className="flex flex-wrap gap-2">
                  {INJURY_OPTIONS.map((injury) => {
                    const isSelected = selectedInjuries.includes(injury);
                    return (
                      <button
                        key={injury}
                        type="button"
                        onClick={() => handleToggleInjury(injury)}
                        className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer min-h-[38px] ${
                          isSelected
                            ? injury === 'Nenhuma'
                              ? 'border-neon-blue bg-neon-blue/15 text-neon-blue'
                              : 'border-amber-400/60 bg-amber-500/15 text-amber-300'
                            : 'border-surface-light bg-background text-text-secondary hover:text-text-primary'
                        }`}
                      >
                        {injury}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-text-secondary mb-1.5 block">
                  Observações Extras (Opcional)
                </label>
                <textarea
                  rows={2}
                  value={data.specificGoal || ''}
                  onChange={(e) => update('specificGoal', e.target.value)}
                  className="w-full bg-background border border-surface-light rounded-xl p-3 text-text-primary outline-none focus:border-neon-blue resize-none text-sm"
                  placeholder="Ex: Evitar corrida por dor no joelho, foco em barra fixa..."
                />
              </div>
            </div>
          )}

          {stepIndex === 3 && (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-medium text-text-secondary mb-2 block">
                  Ambiente Principal *
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {[
                    'Academia Completa',
                    'Academia de Prédio',
                    'Em Casa (Com Equipamento)',
                    'Em Casa (Sem Equipamento)',
                  ].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => handleSelectLocation(opt)}
                      className={`p-3.5 rounded-xl border text-xs font-semibold transition-colors text-left cursor-pointer min-h-[44px] ${
                        data.location === opt
                          ? 'bg-neon-blue/15 text-neon-blue border-neon-blue'
                          : 'bg-background border-surface-light text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              {[
                'Academia de Prédio',
                'Em Casa (Com Equipamento)',
              ].includes(data.location || '') && (
                <div>
                  <label className="text-xs font-medium text-text-secondary mb-2 block">
                    Equipamentos Disponíveis
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {EQUIPMENT_OPTIONS.map((opt) => {
                      const isSelected = (data.equipment || []).includes(opt);
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            const eq = data.equipment || [];
                            update(
                              'equipment',
                              isSelected
                                ? eq.filter((e) => e !== opt)
                                : [...eq, opt]
                            );
                          }}
                          className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer min-h-[38px] ${
                            isSelected
                              ? 'border-neon-blue bg-neon-blue/15 text-neon-blue'
                              : 'border-surface-light bg-background text-text-secondary hover:text-text-primary'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {data.location === 'Em Casa (Sem Equipamento)' && (
                <p className="text-xs text-text-secondary bg-background border border-surface-light rounded-xl px-3.5 py-2.5">
                  Apenas exercícios de peso corporal e calistenia serão incluídos na sua ficha.
                </p>
              )}
            </div>
          )}

          {stepIndex === 4 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between bg-background rounded-xl p-3.5 border border-surface-light">
                <div>
                  <span className="text-xs font-semibold text-text-primary block">
                    Dias por Semana
                  </span>
                  <span className="text-[11px] text-text-secondary">
                    Frequência semanal
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleChangeDaysCount((data.daysPerWeek || 3) - 1)}
                    aria-label="Diminuir dias"
                    className="w-11 h-11 rounded-lg bg-surface border border-surface-light font-bold text-lg cursor-pointer"
                  >
                    -
                  </button>
                  <span className="font-mono font-bold text-2xl text-neon-blue w-6 text-center tabular-nums">
                    {data.daysPerWeek || 3}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleChangeDaysCount((data.daysPerWeek || 3) + 1)}
                    aria-label="Aumentar dias"
                    className="w-11 h-11 rounded-lg bg-surface border border-surface-light font-bold text-lg cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-text-secondary mb-2 block">
                  Quais dias prefere treinar?
                </label>
                <div className="grid grid-cols-7 gap-1.5">
                  {WEEKDAY_OPTIONS.map((day) => {
                    const active = (data.preferredDays || []).includes(day.id);
                    return (
                      <button
                        key={day.id}
                        type="button"
                        onClick={() => handleTogglePreferredDay(day.id)}
                        className={`min-h-[44px] rounded-xl border text-xs font-bold transition-colors flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                          active
                            ? 'bg-neon-blue text-black border-neon-blue'
                            : 'bg-background border-surface-light text-text-secondary hover:text-text-primary'
                        }`}
                      >
                        <span>{day.short}</span>
                        {active && <Check size={11} strokeWidth={3} />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-text-secondary mb-1.5 block">
                    Duração (min)
                  </label>
                  <select
                    value={snapMinutes(data.minutesPerSession)}
                    onChange={(e) =>
                      update('minutesPerSession', parseInt(e.target.value, 10))
                    }
                    className="w-full bg-background border border-surface-light rounded-xl px-3 py-3 text-text-primary font-mono font-semibold outline-none focus:border-neon-blue text-sm cursor-pointer min-h-[44px]"
                  >
                    {DURATION_OPTIONS.map((mins) => (
                      <option key={mins} value={mins}>
                        {mins} min
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-text-secondary mb-1.5 block">
                    Nível de Energia
                  </label>
                  <select
                    value={normalizeEnergyLevel(data.energyLevel)}
                    onChange={(e) => update('energyLevel', e.target.value)}
                    className="w-full bg-background border border-surface-light rounded-xl px-3 py-3 text-text-primary font-medium outline-none focus:border-neon-blue text-sm cursor-pointer min-h-[44px]"
                  >
                    <option value="Normal">Normal</option>
                    <option value="Alta">Alta</option>
                    <option value="Baixa">Baixa</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-text-secondary mb-1.5 block">
                  Média de Sono por Noite
                </label>
                <select
                  value={normalizeSleepQuality(data.sleepQuality)}
                  onChange={(e) => update('sleepQuality', e.target.value)}
                  className="w-full bg-background border border-surface-light rounded-xl px-3 py-3 text-text-primary font-medium outline-none focus:border-neon-blue text-sm cursor-pointer min-h-[44px]"
                >
                  <option value="Menos de 5h">Menos de 5h (recuperação crítica)</option>
                  <option value="5-6h">5h a 6h (sono curto)</option>
                  <option value="6-7h">6h a 7h (moderado)</option>
                  <option value="7-8h">7h a 8h (bom)</option>
                  <option value="8h+">8h+ (ótimo)</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-text-secondary mb-1.5 block">
                  Incluir Cardio?
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { value: true, label: 'Sim, incluir', Icon: HeartPulse },
                    { value: false, label: 'Não, apenas peso', Icon: Zap },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => update('includeCardio', opt.value)}
                      className={`p-3 rounded-xl border text-xs font-semibold transition-colors flex items-center gap-2 cursor-pointer min-h-[44px] ${
                        data.includeCardio === opt.value
                          ? 'bg-neon-blue/15 text-neon-blue border-neon-blue'
                          : 'bg-background border-surface-light text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      <opt.Icon size={16} />
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <div className="flex gap-3 items-center pt-1">
        <Button
          type="button"
          variant="secondary"
          size="icon"
          onClick={handleBack}
          aria-label="Voltar"
          className="min-h-[44px] min-w-[44px]"
        >
          <ArrowLeft size={18} />
        </Button>
        <Button type="button" onClick={handleNext} className="flex-1 gap-2 min-h-[44px]">
          <span>
            {stepIndex < STEPS.length - 1 ? 'Próxima Etapa' : 'Gerar Plano'}
          </span>
          <ArrowRight size={16} />
        </Button>
      </div>
    </div>
  );
}

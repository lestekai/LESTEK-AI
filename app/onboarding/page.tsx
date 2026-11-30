'use client';

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { useAppStore, getLocalDateStr } from '@/lib/store';
import { useWorkoutStore } from '@/lib/workoutStore';
import { EVOLUX_PLANS, PlanId } from '@/lib/plans';
import { auth, db } from '@/lib/firebase';
import { doc, updateDoc, setDoc, collection, addDoc, deleteField } from 'firebase/firestore';
import {
  AI_TONE_OPTIONS,
  GOAL_PILLAR_OPTIONS,
  NotificationPreferences,
  OBSTACLE_OPTIONS,
  ONBOARDING_DRAFT_STORAGE_KEY,
  OnboardingDraft,
  OnboardingFormState,
  OnboardingProfile,
  PreferredShift,
  SHIFT_OPTIONS,
  buildQuickGoalSuggestions,
  computeOnboardingDiagnostic,
  deriveWorkoutSeed,
  generatePersonalizedTasks,
  getDefaultNotificationPreferences,
  getDefaultNotificationTimes,
  getDefaultOnboardingFormState,
  getLevelBandLabel,
  normalizeOnboardingDraft,
  pickNewestOnboardingDraft,
} from '@/lib/onboarding';
import { dispatchBrowserNotification } from '@/components/ReminderScheduler';
import { usePWA } from '@/lib/pwa';
import { PWAInstallButton } from '@/components/PWAInstallUI';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BellRing,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  Dumbbell,
  Infinity as InfinityIcon,
  Minus,
  MonitorSmartphone,
  Plus,
  ShieldCheck,
  Sparkles,
  Star,
  Target,
  Zap,
} from 'lucide-react';

function stripUndefinedDeep<T>(obj: T): T {
  if (obj === null || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) {
    return obj.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (v !== undefined) {
      clean[k] = stripUndefinedDeep(v);
    }
  }
  return clean as T;
}

function readLocalOnboardingDraft(expectedUid?: string): OnboardingDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const rawDraft = localStorage.getItem(ONBOARDING_DRAFT_STORAGE_KEY);
    if (rawDraft) {
      const parsed = normalizeOnboardingDraft(JSON.parse(rawDraft), expectedUid);
      if (parsed) return parsed;
    }

    const legacyStepRaw = localStorage.getItem('onboarding_step');
    const legacyAnswersRaw = localStorage.getItem('onboarding_answers');
    if (legacyStepRaw !== null || legacyAnswersRaw !== null) {
      const parsedStep = legacyStepRaw ? parseInt(legacyStepRaw, 10) : 0;
      const parsedAnswers = legacyAnswersRaw ? JSON.parse(legacyAnswersRaw) : {};
      return normalizeOnboardingDraft(
        {
          step: Number.isNaN(parsedStep) ? 0 : parsedStep,
          answers: parsedAnswers,
          updatedAt: '',
        },
        expectedUid
      );
    }
  } catch {
    // Ignore corrupt local draft
  }
  return null;
}

function clearLocalOnboardingDraftKeys() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem('onboarding_step');
    localStorage.removeItem('onboarding_answers');
    localStorage.removeItem(ONBOARDING_DRAFT_STORAGE_KEY);
    localStorage.removeItem('evolux_pending_plan');
  } catch {
    // Ignore storage cleanup error
  }
}

export default function OnboardingPage() {
  const navigate = useNavigate();
  const { profile, completeOnboarding, addLocalNotification } = useAppStore();
  const { setQuestionnaireData } = useWorkoutStore();
  const { isInstalled, markPostOnboardingPending } = usePWA();

  const initialLocalDraft = useMemo(() => readLocalOnboardingDraft(), []);

  const [step, setStep] = useState<number>(() => initialLocalDraft?.step ?? 0);

  const [answers, setAnswers] = useState<OnboardingFormState>(
    () => initialLocalDraft?.answers ?? getDefaultOnboardingFormState()
  );

  const [pendingPlanIntent, setPendingPlanIntent] = useState<PlanId | null>(() => {
    if (initialLocalDraft?.pendingPlanIntent) {
      return initialLocalDraft.pendingPlanIntent;
    }
    if (typeof window === 'undefined') return null;
    const saved = localStorage.getItem('evolux_pending_plan') as PlanId | null;
    return saved && ['base', 'orbit', 'nova', 'infinite'].includes(saved) ? saved : null;
  });

  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>(() => {
    const granted =
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted';
    if (initialLocalDraft?.notifPrefs) {
      return {
        ...initialLocalDraft.notifPrefs,
        browserPermissionGranted:
          granted || initialLocalDraft.notifPrefs.browserPermissionGranted,
      };
    }
    return getDefaultNotificationPreferences(
      initialLocalDraft?.answers.preferredShift ?? 'morning',
      granted
    );
  });

  const [notifStatusMessage, setNotifStatusMessage] = useState<string | null>(null);
  const [hasCustomizedTimes, setHasCustomizedTimes] = useState<boolean>(
    () => Boolean(initialLocalDraft?.hasCustomizedTimes)
  );
  const [validationHint, setValidationHint] = useState<string | null>(null);

  const diagnostic = useMemo(
    () => computeOnboardingDiagnostic(answers, pendingPlanIntent),
    [answers, pendingPlanIntent]
  );

  const [selectedPaidPlan, setSelectedPaidPlan] = useState<'orbit' | 'nova' | 'infinite'>(() => {
    if (initialLocalDraft?.selectedPaidPlan) {
      return initialLocalDraft.selectedPaidPlan;
    }
    if (pendingPlanIntent && pendingPlanIntent !== 'base') {
      return pendingPlanIntent;
    }
    return 'nova';
  });

  const [isFinishing, setIsFinishing] = useState(false);
  const [setupStep, setSetupStep] = useState(0);

  const hydratedUidRef = useRef<string | null>(null);
  const hasUserInteractedRef = useRef(false);
  const lastSavedRemoteJsonRef = useRef<string>('');
  const goalTextareaRef = useRef<HTMLTextAreaElement>(null);
  const finishTimersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      finishTimersRef.current.forEach((id) => window.clearTimeout(id));
      finishTimersRef.current = [];
    };
  }, []);

  // Redirect if onboarding is already completed for this account
  useEffect(() => {
    if (profile?.isOnboarded === true && !isFinishing) {
      navigate('/dashboard', { replace: true });
    }
  }, [profile?.isOnboarded, isFinishing, navigate]);

  // Hydrate draft from Firestore once profile loads (essential for iOS standalone PWA or new browser session)
  useEffect(() => {
    const uid = profile?.id;
    if (!uid || profile.isOnboarded === true) return;
    if (hydratedUidRef.current === uid) return;

    hydratedUidRef.current = uid;
    const localDraft = readLocalOnboardingDraft(uid);
    const remoteDraft = profile.onboardingDraft ?? null;

    if (!remoteDraft) return;

    const chosen = hasUserInteractedRef.current
      ? pickNewestOnboardingDraft(localDraft, remoteDraft)
      : pickNewestOnboardingDraft(localDraft, remoteDraft);

    if (chosen && chosen === remoteDraft) {
      const browserGranted =
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted';

      setStep(chosen.step);
      setAnswers(chosen.answers);
      if (chosen.notifPrefs) {
        setNotifPrefs({
          ...chosen.notifPrefs,
          browserPermissionGranted:
            browserGranted || chosen.notifPrefs.browserPermissionGranted,
        });
      }
      if (chosen.selectedPaidPlan) {
        setSelectedPaidPlan(chosen.selectedPaidPlan);
      }
      if (chosen.pendingPlanIntent) {
        setPendingPlanIntent(chosen.pendingPlanIntent);
      }
      setHasCustomizedTimes(Boolean(chosen.hasCustomizedTimes));
      lastSavedRemoteJsonRef.current = JSON.stringify(remoteDraft);
    }
  }, [profile?.id, profile?.isOnboarded, profile?.onboardingDraft]);

  const buildDraftPayload = useCallback(
    (overrides?: Partial<OnboardingDraft>): OnboardingDraft => {
      const uid = auth.currentUser?.uid || profile?.id;
      return stripUndefinedDeep({
        uid,
        step,
        answers,
        notifPrefs,
        selectedPaidPlan,
        pendingPlanIntent,
        hasCustomizedTimes,
        updatedAt: new Date().toISOString(),
        ...overrides,
      });
    },
    [
      profile?.id,
      step,
      answers,
      notifPrefs,
      selectedPaidPlan,
      pendingPlanIntent,
      hasCustomizedTimes,
    ]
  );

  const persistLocalDraft = useCallback((draft: OnboardingDraft) => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(ONBOARDING_DRAFT_STORAGE_KEY, JSON.stringify(draft));
      localStorage.setItem('onboarding_step', String(draft.step));
      localStorage.setItem('onboarding_answers', JSON.stringify(draft.answers));
    } catch {
      // Ignore storage error
    }
  }, []);

  const persistRemoteDraft = useCallback(
    async (draft: OnboardingDraft) => {
      const uid = auth.currentUser?.uid || profile?.id;
      if (!uid || isFinishing || profile?.isOnboarded === true) return;

      const comparable = JSON.stringify({ ...draft, updatedAt: '' });
      if (comparable === lastSavedRemoteJsonRef.current) return;

      try {
        lastSavedRemoteJsonRef.current = comparable;
        useAppStore.getState().updateProfile({ onboardingDraft: draft });
        await updateDoc(doc(db, 'profiles', uid), {
          onboarding_draft: draft,
          updated_at: new Date().toISOString(),
        });
      } catch {
        // Allow retry on next edit/step change if offline
        lastSavedRemoteJsonRef.current = '';
      }
    },
    [profile?.id, profile?.isOnboarded, isFinishing]
  );

  const flushDraftNow = useCallback(
    (overrides?: Partial<OnboardingDraft>) => {
      if (isFinishing) return;
      const draft = buildDraftPayload(overrides);
      persistLocalDraft(draft);
      void persistRemoteDraft(draft);
    },
    [isFinishing, buildDraftPayload, persistLocalDraft, persistRemoteDraft]
  );

  // Persist locally immediately & debounce remote Firestore sync on any form state edit
  useEffect(() => {
    if (isFinishing || profile?.isOnboarded === true) return;
    const draft = buildDraftPayload();
    persistLocalDraft(draft);

    const timer = window.setTimeout(() => {
      void persistRemoteDraft(draft);
    }, 350);

    return () => window.clearTimeout(timer);
  }, [
    step,
    answers,
    notifPrefs,
    selectedPaidPlan,
    pendingPlanIntent,
    hasCustomizedTimes,
    isFinishing,
    profile?.isOnboarded,
    buildDraftPayload,
    persistLocalDraft,
    persistRemoteDraft,
  ]);

  // Flush draft when app goes to background (e.g., user switches out to Home Screen / Safari install)
  useEffect(() => {
    const handleBackground = () => {
      if (document.visibilityState === 'hidden') {
        flushDraftNow();
      }
    };
    const handlePageHide = () => {
      flushDraftNow();
    };
    document.addEventListener('visibilitychange', handleBackground);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleBackground);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [flushDraftNow]);

  const markInteracted = useCallback(() => {
    hasUserInteractedRef.current = true;
    setValidationHint(null);
  }, []);

  const toggleNotifSlot = useCallback(
    (slotKey: 'morningEnabled' | 'focusOrWorkoutEnabled' | 'sleepEnabled') => {
      markInteracted();
      setNotifPrefs((p) => ({ ...p, [slotKey]: !p[slotKey] }));
    },
    [markInteracted]
  );

  const updateNotifSlotTime = useCallback(
    (slotKey: 'morningTime' | 'focusOrWorkoutTime' | 'sleepTime', val: string) => {
      markInteracted();
      setHasCustomizedTimes(true);
      setNotifPrefs((p) => ({ ...p, [slotKey]: val }));
    },
    [markInteracted]
  );

  const handleSelectShift = (shift: PreferredShift) => {
    markInteracted();
    setAnswers((p) => ({ ...p, preferredShift: shift }));
    if (!hasCustomizedTimes) {
      const defaults = getDefaultNotificationTimes(shift);
      setNotifPrefs((prev) => ({
        ...prev,
        morningTime: defaults.morningTime,
        focusOrWorkoutTime: defaults.focusOrWorkoutTime,
        sleepTime: defaults.sleepTime,
      }));
    }
  };

  const steps = [
    'Objetivos',
    'Autoavaliação',
    'Rotina & Turno',
    'Obstáculos',
    'Tom do Coach IA',
    'Meta de 90 Dias',
    'Diagnóstico & Ativação',
    'Plano Ideal',
  ];

  const goToStep = (nextStep: number) => {
    const bounded = Math.min(steps.length - 1, Math.max(0, nextStep));
    hasUserInteractedRef.current = true;
    setValidationHint(null);
    setStep(bounded);
    flushDraftNow({ step: bounded });
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleGoalToggle = (val: string) => {
    markInteracted();
    setAnswers((prev) => ({
      ...prev,
      goals: prev.goals.includes(val)
        ? prev.goals.filter((g) => g !== val)
        : [...prev.goals, val],
    }));
  };

  const handleDifficultyToggle = (val: string) => {
    markInteracted();
    setAnswers((prev) => ({
      ...prev,
      difficulties: prev.difficulties.includes(val)
        ? prev.difficulties.filter((g) => g !== val)
        : [...prev.difficulties, val],
    }));
  };

  const handleLevelAdjust = (attr: string, nextScore: number) => {
    markInteracted();
    const clamped = Math.min(10, Math.max(1, Math.round(nextScore)));
    setAnswers((p) => ({
      ...p,
      levels: { ...p.levels, [attr]: clamped },
    }));
  };

  const handleRequestNotif = async () => {
    markInteracted();
    if (typeof window === 'undefined' || !('Notification' in window)) {
      const nextNotif = { ...notifPrefs, enabled: true, browserPermissionGranted: false };
      setNotifPrefs(nextNotif);
      setNotifStatusMessage(
        'Alertas internos da Central de Avisos ativados. Este navegador não suporta push externo.'
      );
      flushDraftNow({ notifPrefs: nextNotif });
      return;
    }

    try {
      const res = await Notification.requestPermission();
      if (res === 'granted') {
        const nextNotif = { ...notifPrefs, enabled: true, browserPermissionGranted: true };
        setNotifPrefs(nextNotif);
        setNotifStatusMessage('Notificações do dispositivo ativadas nos seus horários.');
        flushDraftNow({ notifPrefs: nextNotif });
      } else if (res === 'denied') {
        const nextNotif = { ...notifPrefs, enabled: true, browserPermissionGranted: false };
        setNotifPrefs(nextNotif);
        setNotifStatusMessage(
          'Permissão bloqueada no navegador. Seus lembretes continuarão na Central de Avisos do app.'
        );
        flushDraftNow({ notifPrefs: nextNotif });
      } else {
        const nextNotif = { ...notifPrefs, enabled: true, browserPermissionGranted: false };
        setNotifPrefs(nextNotif);
        setNotifStatusMessage(
          'Alertas configurados dentro do Evolux. Você pode liberar no navegador depois.'
        );
        flushDraftNow({ notifPrefs: nextNotif });
      }
    } catch {
      const nextNotif = { ...notifPrefs, enabled: true, browserPermissionGranted: false };
      setNotifPrefs(nextNotif);
      setNotifStatusMessage('Alertas internos configurados com segurança.');
      flushDraftNow({ notifPrefs: nextNotif });
    }
  };

  const finishOnboarding = async (chosenPlan: PlanId) => {
    if (isFinishing) return;
    setIsFinishing(true);
    setSetupStep(1);

    const nowIso = new Date().toISOString();
    const todayStr = getLocalDateStr(new Date());

    const finalOnboardingProfile: OnboardingProfile = {
      goals: answers.goals,
      levels: answers.levels,
      sleep: answers.sleep,
      exercise: answers.exercise,
      freetime: answers.freetime,
      preferredShift: answers.preferredShift,
      difficulties: answers.difficulties,
      aiTone: answers.aiTone || 'Equilibrada',
      mainGoal: answers.mainGoal.trim(),
      completedAt: nowIso,
    };

    const finalNotificationPrefs: NotificationPreferences = {
      ...notifPrefs,
      lastTriggeredMap: notifPrefs.lastTriggeredMap || {},
    };

    const starterTasks = generatePersonalizedTasks(
      finalOnboardingProfile,
      finalNotificationPrefs,
      todayStr
    );

    const workoutSeed = deriveWorkoutSeed(finalOnboardingProfile, profile?.name);
    setQuestionnaireData(workoutSeed);

    // IMPORTANT: Never grant paid plans directly from onboarding.
    // All new accounts start on 'base' until PIX approval on /checkout.
    useAppStore.setState((state) => ({
      profile: state.profile
        ? {
            ...state.profile,
            isOnboarded: true,
            plan: 'base',
            ai_personality: finalOnboardingProfile.aiTone,
            onboardingProfile: finalOnboardingProfile,
            onboardingDraft: undefined,
            notificationPreferences: finalNotificationPrefs,
          }
        : null,
    }));

    completeOnboarding(starterTasks, {
      onboardingProfile: finalOnboardingProfile,
      notificationPreferences: finalNotificationPrefs,
      aiPersonality: finalOnboardingProfile.aiTone,
      initialGoalTitle: finalOnboardingProfile.mainGoal,
    });

    addLocalNotification({
      title: 'Sistema Evolux calibrado',
      message: `Criamos ${starterTasks.length} missões diárias no seu turno escolhido${
        finalOnboardingProfile.mainGoal
          ? ` e ativamos sua meta de 90 dias: "${finalOnboardingProfile.mainGoal.slice(0, 70)}".`
          : '.'
      }`,
      category: 'welcome',
    });

    if (finalNotificationPrefs.browserPermissionGranted) {
      dispatchBrowserNotification(
        'Evolux pronto para você',
        `Suas ${starterTasks.length} missões diárias e lembretes (${finalNotificationPrefs.morningTime}) já estão ativos.`
      );
    }

    if (!isInstalled && chosenPlan === 'base') {
      markPostOnboardingPending();
    }

    clearLocalOnboardingDraftKeys();

    const user = auth.currentUser;
    if (user) {
      const syncPromise = Promise.allSettled([
        updateDoc(doc(db, 'profiles', user.uid), {
          isOnboarded: true,
          avatar_level: Math.max(2, profile?.avatarLevel || 1),
          xp: Math.max(50, profile?.xp || 0),
          ai_personality: finalOnboardingProfile.aiTone,
          onboarding_profile: finalOnboardingProfile,
          notification_preferences: finalNotificationPrefs,
          onboarding_draft: deleteField(),
          'equipped_cosmetics.plan': 'base',
        }),
        setDoc(
          doc(db, 'ai_memory', user.uid),
          {
            user_id: user.uid,
            onboarding_profile: finalOnboardingProfile,
            notification_preferences: finalNotificationPrefs,
            preferences: {
              aiTone: finalOnboardingProfile.aiTone,
              mainGoal: finalOnboardingProfile.mainGoal,
              preferredShift: finalOnboardingProfile.preferredShift,
            },
            updated_at: nowIso,
          },
          { merge: true }
        ),
        ...starterTasks.map((t) =>
          addDoc(collection(db, 'tasks'), {
            user_id: user.uid,
            title: t.title,
            points: t.xpReward || 15,
            category: t.category || 'routine',
            scheduled_time: t.scheduledTime || null,
            priority: t.priority || 'medium',
            status: 'pending',
            created_at: nowIso,
            type: 'daily',
          })
        ),
      ]);

      await Promise.race([
        syncPromise,
        new Promise((resolve) => window.setTimeout(resolve, 3500)),
      ]);
    }

    const t1 = window.setTimeout(() => setSetupStep(2), 450);
    const t2 = window.setTimeout(() => setSetupStep(3), 950);
    const t3 = window.setTimeout(() => {
      if (chosenPlan === 'base') {
        navigate('/dashboard', { replace: true });
      } else {
        navigate(`/checkout?plan=${chosenPlan}&from=onboarding`, { replace: true });
      }
    }, 1450);
    finishTimersRef.current = [t1, t2, t3];
  };

  if (isFinishing) {
    return (
      <div className="min-h-[100dvh] bg-background flex flex-col items-center justify-center px-safe-6 pt-safe-6 pb-safe-6 text-center">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 3, repeat: Infinity, ease: 'linear' }}
        >
          <div className="w-20 h-20 rounded-full border-4 border-surface-light border-t-neon-blue border-r-neon-purple" />
        </motion.div>

        <div className="mt-8 relative h-20 w-full max-w-sm">
          <AnimatePresence mode="wait">
            {setupStep === 1 && (
              <motion.div
                key="1"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="absolute inset-0"
              >
                <h2 className="text-lg font-bold font-display text-text-primary">
                  Salvando seu diagnóstico e meta de 90 dias...
                </h2>
                <p className="text-xs text-text-secondary mt-1">
                  Conectando seu perfil ao Coach IA e ao módulo de treinos.
                </p>
              </motion.div>
            )}
            {setupStep === 2 && (
              <motion.div
                key="2"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="absolute inset-0"
              >
                <h2 className="text-lg font-bold font-display text-text-primary">
                  Agendando missões e lembretes...
                </h2>
                <p className="text-xs text-text-secondary mt-1">
                  Configurando horários personalizados na sua agenda diária.
                </p>
              </motion.div>
            )}
            {setupStep >= 3 && (
              <motion.div
                key="3"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="absolute inset-0"
              >
                <h2 className="text-xl font-bold font-display text-neon-blue">
                  Ambiente Evolux pronto!
                </h2>
                <p className="text-xs text-text-secondary mt-1">
                  Redirecionando você agora...
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    );
  }

  const paidPlans = EVOLUX_PLANS.filter((p) => p.id !== 'base') as Array<
    (typeof EVOLUX_PLANS)[number] & { id: 'orbit' | 'nova' | 'infinite' }
  >;

  const planAccentMap = {
    orbit: {
      text: 'text-neon-blue',
      border: 'border-neon-blue',
      iconBg: 'bg-neon-blue/10 text-neon-blue',
      icon: Star,
    },
    nova: {
      text: 'text-neon-purple',
      border: 'border-neon-purple',
      iconBg: 'bg-neon-purple/15 text-neon-purple',
      icon: Zap,
    },
    infinite: {
      text: 'text-neon-pink',
      border: 'border-neon-pink',
      iconBg: 'bg-neon-pink/15 text-neon-pink',
      icon: InfinityIcon,
    },
  } as const;

  const canAdvance =
    (step === 0 && answers.goals.length > 0) ||
    step === 1 ||
    (step === 2 && Boolean(answers.sleep && answers.exercise && answers.freetime)) ||
    (step === 3 && answers.difficulties.length > 0) ||
    (step === 4 && Boolean(answers.aiTone)) ||
    (step === 5 && answers.mainGoal.trim().length > 2) ||
    step === 6 ||
    step === 7;

  const handlePrimaryAction = () => {
    if (!canAdvance) {
      if (step === 0) {
        setValidationHint('Selecione pelo menos 1 objetivo acima para continuar.');
      } else if (step === 2) {
        if (!answers.sleep) {
          setValidationHint('Escolha quantas horas você dorme por noite para continuar.');
          document.getElementById('step2-sleep')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } else if (!answers.exercise) {
          setValidationHint('Informe sua frequência atual de exercícios para continuar.');
          document.getElementById('step2-exercise')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } else {
          setValidationHint('Selecione seu tempo livre dedicado por dia para continuar.');
          document.getElementById('step2-freetime')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      } else if (step === 3) {
        setValidationHint('Selecione pelo menos 1 obstáculo acima para continuar.');
      } else if (step === 4) {
        setValidationHint('Escolha o tom do seu Coach IA para continuar.');
      } else if (step === 5) {
        setValidationHint('Escreva sua meta (mínimo de 3 caracteres) ou toque em uma sugestão abaixo.');
        goalTextareaRef.current?.focus();
      }
      return;
    }

    if (step < steps.length - 1) {
      goToStep(step + 1);
      return;
    }
    void finishOnboarding(selectedPaidPlan);
  };

  const quickGoalSuggestions = buildQuickGoalSuggestions(answers.goals);
  const progressPercent = Math.round(((step + 1) / steps.length) * 100);
  const selectedPaidPlanObj = EVOLUX_PLANS.find((p) => p.id === selectedPaidPlan);
  const wantsWorkout =
    answers.goals.includes('Academia / físico') || answers.goals.includes('Saúde');

  return (
    <div className="min-h-[100dvh] bg-background flex flex-col overflow-x-clip selection:bg-neon-blue/30">
      {/* Sticky Progress Header */}
      <header className="sticky top-0 z-30 bg-background/95 backdrop-blur-md border-b border-surface-light/60 pt-safe-4 pb-3 px-safe-4">
        <div className="max-w-2xl mx-auto w-full">
          <div className="flex justify-between items-center gap-2 mb-2 text-xs text-text-secondary">
            <span className="font-semibold truncate">
              Etapa {step + 1} de {steps.length} · {steps[step]}
            </span>
            <span className="font-mono tabular-nums font-bold text-neon-blue shrink-0">
              {progressPercent}%
            </span>
          </div>
          <div className="h-1.5 bg-surface-light rounded-full overflow-hidden">
            <motion.div
              animate={{ width: `${progressPercent}%` }}
              transition={{ duration: 0.2 }}
              className="h-full bg-gradient-to-r from-neon-blue via-neon-purple to-neon-pink"
            />
          </div>
        </div>
      </header>

      {/* Main Scrollable Content (natural document flow, no nested scroll trap) */}
      <main className="flex-1 max-w-2xl mx-auto w-full px-safe-4 pt-5 pb-40">
        {/* STEP 0: OBJETIVOS */}
        {step === 0 && (
          <motion.div
            key="step0"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
            className="w-full space-y-5"
          >
            <div>
              <h1 className="text-2xl sm:text-3xl font-display font-bold text-text-primary leading-tight text-balance">
                O que você quer evoluir primeiro?
              </h1>
              <p className="text-sm text-text-secondary mt-1.5 leading-relaxed">
                Suas escolhas calibram suas missões diárias, seu Coach IA e o plano inicial.
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              {GOAL_PILLAR_OPTIONS.map((opt) => {
                const active = answers.goals.includes(opt);
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handleGoalToggle(opt)}
                    className={`min-h-[44px] px-4 py-2.5 rounded-xl font-semibold text-xs sm:text-sm transition-colors border cursor-pointer ${
                      active
                        ? 'bg-neon-blue/15 border-neon-blue text-text-primary'
                        : 'bg-surface border-surface-light text-text-secondary hover:border-text-primary/25 hover:text-text-primary'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}

        {/* STEP 1: AUTOAVALIAÇÃO */}
        {step === 1 && (
          <motion.div
            key="step1"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
            className="w-full space-y-6"
          >
            <div>
              <h1 className="text-2xl sm:text-3xl font-display font-bold text-text-primary leading-tight text-balance">
                Como você se avalia hoje?
              </h1>
              <p className="text-sm text-text-secondary mt-1.5">
                De 1 (crítico) a 10 (sólido). Arraste ou use os botões - / + para ajustar cada pilar.
              </p>
            </div>

            <div className="space-y-4 bg-surface border border-surface-light rounded-2xl p-4 sm:p-5">
              {Object.keys(answers.levels).map((attr) => {
                const score = answers.levels[attr];
                const band = getLevelBandLabel(score);
                return (
                  <div key={attr} className="space-y-2 pb-2 border-b border-surface-light/50 last:border-b-0 last:pb-0">
                    <div className="flex justify-between items-center text-xs sm:text-sm gap-2">
                      <span className="font-semibold text-text-primary">{attr}</span>
                      <span className="font-mono tabular-nums text-text-secondary">
                        <strong className="text-neon-blue">{score}</strong>/10 · {band}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        aria-label={`Diminuir nota de ${attr}`}
                        onClick={() => handleLevelAdjust(attr, score - 1)}
                        disabled={score <= 1}
                        className="w-9 h-9 rounded-lg bg-background border border-surface-light text-text-primary flex items-center justify-center shrink-0 hover:border-neon-blue/50 disabled:opacity-35 cursor-pointer"
                      >
                        <Minus size={14} />
                      </button>
                      <input
                        type="range"
                        min="1"
                        max="10"
                        value={score}
                        onChange={(e) => handleLevelAdjust(attr, parseInt(e.target.value, 10))}
                        className="w-full accent-neon-blue h-3 bg-background rounded-full cursor-pointer touch-pan-y"
                      />
                      <button
                        type="button"
                        aria-label={`Aumentar nota de ${attr}`}
                        onClick={() => handleLevelAdjust(attr, score + 1)}
                        disabled={score >= 10}
                        className="w-9 h-9 rounded-lg bg-background border border-surface-light text-text-primary flex items-center justify-center shrink-0 hover:border-neon-blue/50 disabled:opacity-35 cursor-pointer"
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}

        {/* STEP 2: ROTINA & TURNO */}
        {step === 2 && (
          <motion.div
            key="step2"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
            className="w-full space-y-6"
          >
            <div>
              <h1 className="text-2xl sm:text-3xl font-display font-bold text-text-primary leading-tight text-balance">
                Mapeamento da sua rotina
              </h1>
              <p className="text-sm text-text-secondary mt-1.5">
                Definimos a duração das suas tarefas e os horários dos seus lembretes a partir daqui.
              </p>
            </div>

            <div className="space-y-5">
              <div id="step2-sleep" className="scroll-mt-24">
                <p className="text-xs font-bold text-text-secondary mb-2.5 flex items-center justify-between">
                  <span>Quantas horas você dorme por noite?</span>
                  {!answers.sleep && <span className="text-[11px] text-neon-blue">Obrigatório</span>}
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {['Menos de 5h', '5-6h', '7-8h', '9h+'].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        markInteracted();
                        setAnswers((p) => ({ ...p, sleep: opt }));
                      }}
                      className={`min-h-[44px] px-3 py-3 rounded-xl font-semibold text-xs sm:text-sm border transition-colors cursor-pointer ${
                        answers.sleep === opt
                          ? 'bg-neon-blue/15 border-neon-blue text-text-primary'
                          : 'bg-surface border-surface-light text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div id="step2-exercise" className="scroll-mt-24">
                <p className="text-xs font-bold text-text-secondary mb-2.5 flex items-center justify-between">
                  <span>Frequência atual de exercícios físicos</span>
                  {!answers.exercise && <span className="text-[11px] text-neon-blue">Obrigatório</span>}
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {['Nunca', '1-2x semana', '3-4x semana', '5x+'].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        markInteracted();
                        setAnswers((p) => ({ ...p, exercise: opt }));
                      }}
                      className={`min-h-[44px] px-3 py-3 rounded-xl font-semibold text-xs sm:text-sm border transition-colors cursor-pointer ${
                        answers.exercise === opt
                          ? 'bg-neon-blue/15 border-neon-blue text-text-primary'
                          : 'bg-surface border-surface-light text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div id="step2-freetime" className="scroll-mt-24">
                <p className="text-xs font-bold text-text-secondary mb-2.5 flex items-center justify-between">
                  <span>Tempo livre dedicado por dia</span>
                  {!answers.freetime && <span className="text-[11px] text-neon-blue">Obrigatório</span>}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {['15 min', '30 min', '1h', '2h+'].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        markInteracted();
                        setAnswers((p) => ({ ...p, freetime: opt }));
                      }}
                      className={`min-h-[44px] px-3 py-3 rounded-xl font-semibold text-xs sm:text-sm border transition-colors cursor-pointer ${
                        answers.freetime === opt
                          ? 'bg-neon-blue/15 border-neon-blue text-text-primary'
                          : 'bg-surface border-surface-light text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-bold text-text-secondary mb-2.5">
                  Melhor turno para executar suas missões e treinos
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {SHIFT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectShift(opt.id)}
                      className={`min-h-[44px] p-3.5 rounded-xl text-left border transition-colors cursor-pointer ${
                        answers.preferredShift === opt.id
                          ? 'bg-neon-purple/15 border-neon-purple text-text-primary'
                          : 'bg-surface border-surface-light text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      <div className="text-xs sm:text-sm font-bold text-text-primary">
                        {opt.label}
                      </div>
                      <div className="text-[11px] text-text-secondary mt-0.5 leading-snug">
                        {opt.desc}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* STEP 3: OBSTÁCULOS */}
        {step === 3 && (
          <motion.div
            key="step3"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
            className="w-full space-y-5"
          >
            <div>
              <h1 className="text-2xl sm:text-3xl font-display font-bold text-text-primary leading-tight text-balance">
                O que mais atrapalha sua evolução hoje?
              </h1>
              <p className="text-sm text-text-secondary mt-1.5">
                Selecione seus maiores gargalos para que o Coach IA e as missões combatam eles direto.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {OBSTACLE_OPTIONS.map((opt) => {
                const active = answers.difficulties.includes(opt);
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handleDifficultyToggle(opt)}
                    className={`min-h-[48px] px-4 py-3 rounded-xl flex items-center justify-between font-semibold text-xs sm:text-sm transition-colors border cursor-pointer ${
                      active
                        ? 'bg-neon-pink/12 border-neon-pink text-text-primary'
                        : 'bg-surface border-surface-light text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    <span>{opt}</span>
                    {active && <Check size={16} className="text-neon-pink shrink-0" />}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}

        {/* STEP 4: TOM DO COACH IA */}
        {step === 4 && (
          <motion.div
            key="step4"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
            className="w-full space-y-5"
          >
            <div>
              <h1 className="text-2xl sm:text-3xl font-display font-bold text-text-primary leading-tight text-balance">
                Como seu Coach IA deve falar com você?
              </h1>
              <p className="text-sm text-text-secondary mt-1.5">
                Essa personalidade será aplicada de verdade nas respostas do seu Coach Evolux.
              </p>
            </div>

            <div className="space-y-2.5">
              {AI_TONE_OPTIONS.map((opt) => {
                const active = answers.aiTone === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      markInteracted();
                      setAnswers((p) => ({ ...p, aiTone: opt.id }));
                    }}
                    className={`w-full p-4 rounded-xl text-left transition-colors border cursor-pointer space-y-1.5 ${
                      active
                        ? 'bg-neon-purple/15 border-neon-purple'
                        : 'bg-surface border-surface-light hover:border-text-primary/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3
                        className={`font-bold text-sm ${
                          active ? 'text-neon-purple' : 'text-text-primary'
                        }`}
                      >
                        {opt.id}
                      </h3>
                      {active && <CheckCircle2 size={16} className="text-neon-purple shrink-0" />}
                    </div>
                    <p className="text-xs text-text-secondary leading-relaxed">{opt.desc}</p>
                    <p className="text-xs text-text-primary/85 italic border-t border-surface-light pt-2">
                      &ldquo;{opt.sample}&rdquo;
                    </p>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}

        {/* STEP 5: META PRINCIPAL DE 90 DIAS */}
        {step === 5 && (
          <motion.div
            key="step5"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
            className="w-full space-y-5"
          >
            <div>
              <h1 className="text-2xl sm:text-3xl font-display font-bold text-text-primary leading-tight text-balance">
                Qual sua meta para os próximos 90 dias?
              </h1>
              <p className="text-sm text-text-secondary mt-1.5 leading-relaxed">
                Vamos registrá-la como sua primeira Meta de Longo Prazo e usá-la nas recomendações do Coach IA.
              </p>
            </div>

            <textarea
              ref={goalTextareaRef}
              value={answers.mainGoal}
              onChange={(e) => {
                markInteracted();
                setAnswers((p) => ({ ...p, mainGoal: e.target.value }));
              }}
              placeholder="Ex: Treinar 4x por semana, quitar minhas contas e dormir 7h por noite..."
              className="w-full h-36 bg-surface border border-surface-light rounded-2xl p-4 text-base sm:text-sm text-text-primary placeholder:text-text-secondary/50 focus:outline-none focus:border-neon-blue resize-none scroll-mt-24"
            />

            <div className="space-y-2">
              <p className="text-xs font-semibold text-text-secondary">
                Sugestões rápidas com base nos seus objetivos:
              </p>
              <div className="flex flex-col gap-2">
                {quickGoalSuggestions.map((suggestion) => {
                  const selected = answers.mainGoal.trim() === suggestion.trim();
                  return (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => {
                        markInteracted();
                        setAnswers((p) => ({ ...p, mainGoal: suggestion }));
                      }}
                      className={`min-h-[44px] text-left px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm transition-colors cursor-pointer ${
                        selected
                          ? 'bg-neon-blue/15 border-neon-blue text-text-primary font-semibold'
                          : 'bg-surface border-surface-light hover:border-neon-blue/50 text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      {suggestion}
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}

        {/* STEP 6: TELA ÚNICA — DIAGNÓSTICO + NOTIFICAÇÕES/HORÁRIOS + INSTALAÇÃO DO APP */}
        {step === 6 && (
          <motion.div
            key="step6"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
            className="w-full space-y-5"
          >
            <div>
              <h1 className="text-2xl sm:text-3xl font-display font-bold text-text-primary leading-tight text-balance">
                Seu diagnóstico e ativação do app
              </h1>
              <p className="text-sm text-text-secondary mt-1.5 leading-relaxed">
                Tudo pronto para conectar sua rotina: confira seus pontos prioritários, ajuste horários de lembrete e instale o Evolux no dispositivo.
              </p>
            </div>

            {/* Bloco A: Diagnóstico Real Baseado nas Respostas */}
            <section className="bg-surface border border-surface-light rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <span className="text-xs font-semibold text-neon-blue">
                    Diagnóstico Inicial · Dados Reais
                  </span>
                  <h2 className="text-base font-bold text-text-primary mt-0.5">
                    Índice de Base: {diagnostic.statusLabel}
                  </h2>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <span className="text-2xl font-bold text-text-primary">
                    {diagnostic.overallAverage}
                  </span>
                  <span className="text-xs text-text-secondary"> / 10</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-surface-light">
                <div>
                  <p className="text-xs font-semibold text-text-secondary mb-1.5">
                    2 pilares prioritários para destravar
                  </p>
                  <ul className="space-y-1 text-xs text-text-primary">
                    {diagnostic.topBottlenecks.map((item) => (
                      <li key={item.pillar} className="flex items-center justify-between">
                        <span>{item.pillar}</span>
                        <span className="font-mono tabular-nums text-amber-400 font-bold">
                          {item.score}/10
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <p className="text-xs font-semibold text-text-secondary mb-1.5">
                    O que será conectado agora
                  </p>
                  <ul className="space-y-1 text-xs text-text-secondary">
                    <li className="flex items-center gap-1.5">
                      <Target size={13} className="text-neon-blue shrink-0" />
                      <span>Meta de 90 dias + missões com horário</span>
                    </li>
                    <li className="flex items-center gap-1.5">
                      <Bot size={13} className="text-neon-purple shrink-0" />
                      <span>Coach IA calibrado ({answers.aiTone || 'Equilibrada'})</span>
                    </li>
                    {wantsWorkout && (
                      <li className="flex items-center gap-1.5">
                        <Dumbbell size={13} className="text-emerald-400 shrink-0" />
                        <span>Perfil de treino pré-preenchido</span>
                      </li>
                    )}
                  </ul>
                </div>
              </div>
            </section>

            {/* Bloco B: Notificações & Horários Reais */}
            <section className="bg-surface border border-surface-light rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-neon-blue/10 border border-neon-blue/30 text-neon-blue flex items-center justify-center shrink-0">
                    <BellRing size={18} />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-text-primary">
                      Lembretes Automáticos e Horários
                    </h2>
                    <p className="text-xs text-text-secondary mt-0.5 leading-relaxed">
                      Defina quando o Evolux deve avisar você no app e no navegador.
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-surface-light">
                {[
                  {
                    key: 'morning' as const,
                    label: 'Check-in Matinal & Prioridades',
                    enabledKey: 'morningEnabled' as const,
                    timeKey: 'morningTime' as const,
                    enabled: notifPrefs.morningEnabled,
                    time: notifPrefs.morningTime,
                  },
                  {
                    key: 'workout' as const,
                    label: 'Janela de Treino & Bloco de Foco',
                    enabledKey: 'focusOrWorkoutEnabled' as const,
                    timeKey: 'focusOrWorkoutTime' as const,
                    enabled: notifPrefs.focusOrWorkoutEnabled,
                    time: notifPrefs.focusOrWorkoutTime,
                  },
                  {
                    key: 'sleep' as const,
                    label: 'Encerramento & Higiene do Sono',
                    enabledKey: 'sleepEnabled' as const,
                    timeKey: 'sleepTime' as const,
                    enabled: notifPrefs.sleepEnabled,
                    time: notifPrefs.sleepTime,
                  },
                ].map((slot) => (
                  <div
                    key={slot.key}
                    className="flex items-center justify-between gap-3 py-2 border-b border-surface-light/60 last:border-b-0"
                  >
                    <button
                      type="button"
                      onClick={() => toggleNotifSlot(slot.enabledKey)}
                      className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
                    >
                      <div
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          slot.enabled
                            ? 'bg-neon-blue border-neon-blue text-black'
                            : 'border-surface-light bg-background text-transparent'
                        }`}
                      >
                        <Check size={13} />
                      </div>
                      <span className="text-xs sm:text-sm font-medium text-text-primary truncate">
                        {slot.label}
                      </span>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <Clock size={13} className="text-text-secondary" />
                      <input
                        type="time"
                        value={slot.time}
                        disabled={!slot.enabled}
                        onChange={(e) => updateNotifSlotTime(slot.timeKey, e.target.value)}
                        className="bg-background border border-surface-light rounded-lg px-2.5 py-1.5 text-base sm:text-xs font-mono tabular-nums text-text-primary disabled:opacity-40 focus:outline-none focus:border-neon-blue"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={handleRequestNotif}
                className={`w-full min-h-[46px] px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  notifPrefs.browserPermissionGranted
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/40'
                    : 'bg-neon-blue text-black hover:bg-neon-blue/90'
                }`}
              >
                {notifPrefs.browserPermissionGranted ? (
                  <>
                    <CheckCircle2 size={17} /> Notificações do dispositivo ativadas
                  </>
                ) : (
                  <>
                    <BellRing size={17} /> Ativar Notificações no Dispositivo
                  </>
                )}
              </button>

              {notifStatusMessage && (
                <p className="text-xs text-text-secondary leading-relaxed">
                  {notifStatusMessage}
                </p>
              )}
            </section>

            {/* Bloco C: Instalação PWA no Dispositivo */}
            <section className="bg-surface border border-surface-light rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-neon-purple/15 border border-neon-purple/30 text-neon-purple flex items-center justify-center shrink-0">
                  <MonitorSmartphone size={18} />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-text-primary">
                    Instale o Evolux no seu celular ou PC
                  </h2>
                  <p className="text-xs text-text-secondary mt-0.5 leading-relaxed">
                    Gratuito, sem loja de apps: abre em tela cheia em 1 toque. Seu questionário fica salvo na conta para continuar daqui após abrir o app.
                  </p>
                </div>
              </div>

              <PWAInstallButton
                variant="card"
                inOnboarding
                onInstallAttempt={() =>
                  flushDraftNow({ installInitiatedAt: new Date().toISOString() })
                }
                onInstalled={() => flushDraftNow()}
              />
            </section>
          </motion.div>
        )}

        {/* STEP 7: OFERTA PERSUASIVA DE PLANOS ANUAIS */}
        {step === 7 && (
          <motion.div
            key="step7"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
            className="w-full space-y-5"
          >
            {/* Recomendação Conectada ao Diagnóstico */}
            <div className="bg-surface border border-neon-purple/40 rounded-2xl p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
                <span className="font-semibold text-neon-purple flex items-center gap-1.5">
                  <Sparkles size={14} /> {diagnostic.recommendationHighlight}
                </span>
                <span className="font-mono tabular-nums text-text-secondary">
                  Acesso anual de 365 dias via PIX
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-display font-bold text-text-primary leading-tight text-balance">
                Destrave todo o potencial para sua meta de 90 dias
              </h1>
              <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                {diagnostic.recommendationReason}
              </p>
            </div>

            {/* Cards Anuais */}
            <div className="space-y-3">
              {paidPlans.map((plan) => {
                const accent = planAccentMap[plan.id];
                const Icon = accent.icon;
                const isSelected = selectedPaidPlan === plan.id;
                const isPreselectedFromLanding = pendingPlanIntent === plan.id;

                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => {
                      markInteracted();
                      setSelectedPaidPlan(plan.id);
                    }}
                    className={`w-full text-left p-4 rounded-2xl border transition-colors cursor-pointer ${
                      isSelected
                        ? `bg-surface ${accent.border} ring-1 ring-inset ring-white/10`
                        : 'bg-surface/60 border-surface-light hover:border-text-primary/25'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${accent.iconBg}`}
                        >
                          <Icon size={18} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm sm:text-base font-bold text-text-primary">
                              {plan.name}
                            </h3>
                            {(isPreselectedFromLanding || plan.popular) && (
                              <span className={`text-[11px] font-semibold ${accent.text}`}>
                                ·{' '}
                                {isPreselectedFromLanding
                                  ? 'Escolhido no cadastro'
                                  : plan.badge}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-text-secondary">{plan.audience}</p>
                        </div>
                      </div>

                      <div className="text-right shrink-0 font-mono tabular-nums">
                        <div className={`text-base sm:text-lg font-bold ${accent.text}`}>
                          {plan.priceDisplay}
                          <span className="text-xs font-normal text-text-secondary">
                            {plan.cadence}
                          </span>
                        </div>
                        <div className="text-[11px] text-text-secondary">
                          {plan.id === 'orbit'
                            ? 'R$ 0,75/mês'
                            : plan.id === 'nova'
                              ? 'R$ 2,42/mês'
                              : 'R$ 4,08/mês'}
                        </div>
                      </div>
                    </div>

                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-3 mt-3 border-t border-surface-light">
                      {plan.features.map((feat) => (
                        <li
                          key={feat}
                          className="flex items-start gap-1.5 text-xs text-text-secondary leading-snug"
                        >
                          <Check size={13} className={`${accent.text} shrink-0 mt-0.5`} />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-3 flex-wrap pt-1 text-xs text-text-secondary">
              <span className="flex items-center gap-1.5">
                <ShieldCheck size={14} className="text-emerald-400" />
                Pagamento único anual via PIX · Sem renovação automática
              </span>
              <button
                type="button"
                onClick={() => void finishOnboarding('base')}
                className="font-semibold text-text-primary hover:text-neon-blue underline underline-offset-4 cursor-pointer py-1"
              >
                Continuar grátis no Plano Base
              </button>
            </div>
          </motion.div>
        )}
      </main>

      {/* Bottom Sticky Action Bar (Strict Mobile Ergonomics) */}
      <div className="fixed bottom-0 left-0 right-0 px-safe-4 pt-3 pb-safe-3 bg-background/95 backdrop-blur-md border-t border-surface-light z-50">
        <div className="max-w-2xl mx-auto space-y-2">
          {validationHint && !canAdvance && (
            <div
              role="alert"
              className="flex items-center gap-2 text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl px-3 py-2"
            >
              <AlertCircle size={14} className="shrink-0 text-amber-400" />
              <span>{validationHint}</span>
            </div>
          )}

          <div className="flex items-center gap-3">
            {step > 0 && (
              <button
                type="button"
                onClick={() => goToStep(step - 1)}
                className="min-h-[48px] px-4 rounded-xl bg-surface border border-surface-light text-text-primary text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 hover:border-text-primary/30 transition-colors shrink-0 cursor-pointer"
              >
                <ArrowLeft size={16} />
                <span>Voltar</span>
              </button>
            )}

            <button
              type="button"
              onClick={handlePrimaryAction}
              aria-disabled={!canAdvance}
              className={`flex-1 min-h-[48px] px-4 sm:px-5 rounded-xl bg-gradient-to-r from-neon-blue to-neon-purple text-black font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-opacity text-center leading-tight cursor-pointer ${
                !canAdvance ? 'opacity-55' : 'hover:opacity-95'
              }`}
            >
              {step === steps.length - 1 ? (
                <>
                  <span>
                    Ir para PIX · Assinar {selectedPaidPlanObj?.shortName || 'Nova'} (
                    {selectedPaidPlanObj?.priceDisplay}/ano)
                  </span>
                  <ArrowRight size={17} className="shrink-0" />
                </>
              ) : (
                <>
                  <span>{step === 6 ? 'Ver Plano Recomendado' : 'Continuar'}</span>
                  <ArrowRight size={17} className="shrink-0" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

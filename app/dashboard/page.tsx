'use client';

import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Clock,
  Cpu,
  Dumbbell,
  Eye,
  EyeOff,
  Flame,
  Globe,
  Inbox,
  MessageSquare,
  Play,
  Plus,
  Shield,
  Target,
  Wallet,
} from 'lucide-react';
import { useAppStore, getLocalDateStr } from '@/lib/store';
import { getUserEntitlements } from '@/lib/plans';
import { useSystemStore } from '@/lib/systemStore';
import { useWorkoutStore } from '@/lib/workoutStore';
import { BottomNav } from '@/components/BottomNav';
import { GlobalNotifications } from '@/components/GlobalNotifications';
import { ProfileMenu } from '@/components/ProfileMenu';
import {
  PLANET_MISSIONS,
  calculateAvatarLevel,
  calculateEvoluxScore,
  getPlanetTextureStyle,
  getRankTier,
  getUnlockedPlanets,
} from '@/lib/evolux';
import {
  doesTaskApplyOnDate,
  isTaskOverdue,
  parseNaturalTaskInput,
} from '@/lib/taskUtils';
import {
  calculateFinanceSnapshot,
  formatBRL,
  getMonthKey,
} from '@/lib/financeUtils';

export default function DashboardPage() {
  const navigate = useNavigate();
  const {
    profile,
    tasks,
    addTask,
    toggleTask,
    checkStreak,
    showPremiumModal,
    transactions,
    financeRecurring,
    paidRecurringMonths,
    financeBoxes,
    financePrivacyMode,
    toggleFinancePrivacyMode,
  } = useAppStore();
  const { features, loaded: systemLoaded } = useSystemStore();
  const { currentPlan, workoutHistory } = useWorkoutStore();

  const [taskFilter, setTaskFilter] = useState<'pending' | 'all'>('pending');
  const [quickTaskInput, setQuickTaskInput] = useState('');
  const [quickTaskNotice, setQuickTaskNotice] = useState<string | null>(null);
  const [completingTaskIds, setCompletingTaskIds] = useState<Record<string, boolean>>({});

  // Collapsible sections (Treino & Finanças start collapsed by default)
  const [isWorkoutExpanded, setIsWorkoutExpanded] = useState(false);
  const [isFinanceExpanded, setIsFinanceExpanded] = useState(false);
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [feedbackState, setFeedbackState] = useState<{
    status: 'idle' | 'loading' | 'success' | 'error';
    message: string;
  }>({ status: 'idle', message: '' });

  const isOnboarded = Boolean(profile?.isOnboarded);
  const hasProfile = Boolean(profile);

  useEffect(() => {
    if (!hasProfile) {
      navigate('/login');
      return;
    }
    if (!isOnboarded) {
      navigate('/onboarding');
      return;
    }

    checkStreak();

    const { tasks: currentTasks, goals: currentGoals, setTasks, setGoals, addTask: storeAddTask } =
      useAppStore.getState();

    const hasDuplicateTasks = currentTasks.some(
      (t, i) => currentTasks.findIndex((o) => o.id === t.id) !== i
    );
    if (hasDuplicateTasks) {
      setTasks(currentTasks);
    }

    const hasDuplicateGoals = currentGoals.some(
      (g, i) => currentGoals.findIndex((o) => o.id === g.id) !== i
    );
    if (hasDuplicateGoals) {
      setGoals(currentGoals);
    }

    const hasRecurringTasks = currentTasks.some((t) => t.isRecurring);
    if (!hasRecurringTasks && currentTasks.length === 0) {
      storeAddTask({ title: 'Hidratação Diária (2L+)', category: 'routine', xpReward: 10, isRecurring: true });
      storeAddTask({ title: 'Protocolo Físico (Treino ou Cardio Livre)', category: 'workout', xpReward: 25, isRecurring: true });
      storeAddTask({ title: 'Foco Total / Leitura (Sem distrações)', category: 'routine', xpReward: 20, isRecurring: true });
      storeAddTask({ title: 'Higiene do Sono (Telas off 1h antes)', category: 'routine', xpReward: 20, isRecurring: true });
    }
  }, [hasProfile, isOnboarded, navigate, checkStreak]);

  const [{ todayStr, currentMonthKey, todayIndex }] = useState(() => {
    const d = new Date();
    return {
      todayStr: getLocalDateStr(d),
      currentMonthKey: getMonthKey(d),
      todayIndex: d.getDay() === 0 ? 6 : d.getDay() - 1,
    };
  });
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
  const firstName = (profile?.name || 'Operador').trim().split(/\s+/)[0];

  const todaysTasks = useMemo(() => {
    return tasks
      .filter((t) => doesTaskApplyOnDate(t, todayStr))
      .sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        if (a.scheduledTime && b.scheduledTime) return a.scheduledTime.localeCompare(b.scheduledTime);
        if (a.scheduledTime) return -1;
        if (b.scheduledTime) return 1;
        const prioOrder = { high: 0, medium: 1, low: 2 };
        return (prioOrder[a.priority || 'medium'] ?? 1) - (prioOrder[b.priority || 'medium'] ?? 1);
      });
  }, [tasks, todayStr]);

  const completedTasksCount = useMemo(
    () => todaysTasks.filter((t) => t.completed).length,
    [todaysTasks]
  );
  const pendingTasksCount = todaysTasks.length - completedTasksCount;
  const tasksProgress = todaysTasks.length > 0 ? Math.round((completedTasksCount / todaysTasks.length) * 100) : 0;

  const overdueCount = useMemo(
    () => tasks.filter((t) => isTaskOverdue(t, todayStr)).length,
    [tasks, todayStr]
  );
  const inboxCount = useMemo(
    () => tasks.filter((t) => !t.completed && t.date === 'inbox').length,
    [tasks]
  );

  const visibleTasks = useMemo(() => {
    const filtered = taskFilter === 'pending' ? todaysTasks.filter((t) => !t.completed) : todaysTasks;
    return filtered.slice(0, 6);
  }, [todaysTasks, taskFilter]);

  const financeSnapshot = useMemo(
    () =>
      calculateFinanceSnapshot({
        transactions,
        recurring: financeRecurring,
        paidRecurringMonths,
        boxes: financeBoxes,
        selectedMonthKey: currentMonthKey,
      }),
    [transactions, financeRecurring, paidRecurringMonths, financeBoxes, currentMonthKey]
  );

  const pendingRecurringBillsCount = useMemo(() => {
    const paidIds = paidRecurringMonths[currentMonthKey] || [];
    return financeRecurring.filter((b) => b.type === 'expense' && !paidIds.includes(b.id)).length;
  }, [financeRecurring, paidRecurringMonths, currentMonthKey]);

  const schedule = currentPlan?.schedule || [];
  const todaysWorkout = currentPlan?.dateOverrides?.[todayStr] || schedule[todayIndex];

  const todayWorkoutDone = useMemo(() => {
    return (workoutHistory || []).some((log) => {
      if (!log?.date) return false;
      if (log.date.slice(0, 10) === todayStr) return true;
      const parsed = new Date(log.date);
      return !Number.isNaN(parsed.getTime()) && getLocalDateStr(parsed) === todayStr;
    });
  }, [workoutHistory, todayStr]);

  if (!profile) return null;

  // Level, XP & Rank
  const level = Math.max(1, profile.avatarLevel || calculateAvatarLevel(profile.xp));
  const currentXp = profile.xp || 0;
  const prevLevelXp = Math.pow(level - 1, 2) * 50;
  const nextLevelXp = Math.pow(level, 2) * 50;
  const xpIntoCurrentLevel = Math.max(0, currentXp - prevLevelXp);
  const xpNeededForNext = Math.max(1, nextLevelXp - prevLevelXp);
  const levelProgress = Math.max(0, Math.min(100, Math.round((xpIntoCurrentLevel / xpNeededForNext) * 100)));

  const evoluxScore = calculateEvoluxScore(profile.streak, profile.xp, profile.totalTasksCompleted);
  const rank = getRankTier(level);
  const unlockedPlanets = getUnlockedPlanets(profile.streak);
  const currentPlanet =
    unlockedPlanets.length > 0
      ? unlockedPlanets[unlockedPlanets.length - 1]
      : { name: 'Órbita Inicial', color: '#64748b' };
  const nextPlanet = PLANET_MISSIONS.find((p) => p.streakReq > profile.streak);
  const planetProgress = nextPlanet
    ? Math.max(4, Math.min(100, Math.round((profile.streak / nextPlanet.streakReq) * 100)))
    : 100;

  // Contextual AI Guidance
  let aiMessage = 'Constância em alta. Execute suas prioridades antes de abrir novas frentes.';
  if (profile.streak === 0) {
    aiMessage =
      'Sistemas reiniciados. Conclua uma missão hoje para reativar sua ofensiva e retomar a órbita.';
  } else if (overdueCount > 0) {
    aiMessage = `Você tem ${overdueCount} ${overdueCount === 1 ? 'tarefa atrasada' : 'tarefas atrasadas'}. Use o reagendamento em Tarefas para limpar o backlog.`;
  } else if (pendingTasksCount > 0) {
    aiMessage = `Faltam ${pendingTasksCount} ${pendingTasksCount === 1 ? 'missão' : 'missões'} hoje. Mantenha o ritmo para proteger sua ofensiva de ${profile.streak} dias.`;
  } else if (!todayWorkoutDone && todaysWorkout && !todaysWorkout.isRest) {
    aiMessage = `Missões em dia! Falta apenas concluir o protocolo físico de hoje: ${todaysWorkout.focus}.`;
  } else if (financeSnapshot.freeToSpend < 0) {
    aiMessage =
      'Atenção ao Saldo Livre negativo neste mês. Revise gastos ou contas pendentes em Finanças.';
  } else {
    aiMessage = `Execução exemplar: ofensiva de ${profile.streak} dias e ${profile.totalTasksCompleted} missões concluídas no sistema.`;
  }

  const quickDraftPreview = quickTaskInput.trim()
    ? parseNaturalTaskInput(quickTaskInput, todayStr)
    : null;

  const handleToggleTaskAnimated = (taskId: string, currentlyCompleted: boolean) => {
    if (completingTaskIds[taskId]) return;
    if (!currentlyCompleted) {
      setCompletingTaskIds((prev) => ({ ...prev, [taskId]: true }));
      setTimeout(() => {
        toggleTask(taskId);
        setCompletingTaskIds((prev) => {
          const next = { ...prev };
          delete next[taskId];
          return next;
        });
      }, 260);
    } else {
      toggleTask(taskId);
    }
  };

  const handleQuickAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickTaskInput.trim();
    if (!trimmed) return;

    const draft = parseNaturalTaskInput(trimmed, todayStr);
    const isLongTermDraft = draft.category === 'long_term';
    const entitlements = getUserEntitlements(profile);
    if (isLongTermDraft && !entitlements.canUseLongTermGoals) {
      showPremiumModal('Metas de Longo Prazo estão disponíveis a partir do Evolux Orbit (R$ 9/ano).');
      return;
    }
    if (
      entitlements.maxDailyTasks !== Infinity &&
      todaysTasks.length >= entitlements.maxDailyTasks &&
      !isLongTermDraft &&
      draft.date !== 'inbox'
    ) {
      showPremiumModal(
        `O Plano Base é limitado a ${entitlements.maxDailyTasks} tarefas por dia. Assine o Orbit (R$ 9/ano) para missões ilimitadas.`
      );
      return;
    }

    addTask({
      title: draft.title,
      date: draft.date,
      scheduledTime: draft.scheduledTime,
      durationMinutes: draft.durationMinutes,
      category: draft.category,
      priority: draft.priority,
      isRecurring: draft.isRecurring,
      recurrenceType: draft.recurrenceType,
      recurrenceWeekdays: draft.recurrenceWeekdays,
      recurrenceMonthDay: draft.recurrenceMonthDay,
      recurrenceIntervalDays: draft.recurrenceIntervalDays,
      targetAmount: draft.targetAmount,
      unit: draft.unit,
      xpReward: draft.xpReward,
      baseDate: draft.isRecurring ? draft.date : undefined,
    });

    setQuickTaskInput('');
    setQuickTaskNotice(
      draft.date === 'inbox'
        ? 'Salva no Inbox'
        : draft.scheduledTime
          ? `Adicionada às ${draft.scheduledTime}`
          : 'Missão adicionada'
    );
    setTimeout(() => setQuickTaskNotice(null), 2500);
  };

  const handleFeedbackSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const formData = new FormData(form);
    const message = ((formData.get('message') as string) || '').trim();
    const category = ((formData.get('category') as string) || 'feedback').trim();

    if (!message) return;

    setFeedbackState({ status: 'loading', message: 'Transmitindo mensagem...' });
    try {
      const { auth, db, handleFirestoreError } = await import('@/lib/firebase');
      const { collection, addDoc } = await import('firebase/firestore');
      const user = auth.currentUser;

      if (user) {
        try {
          await addDoc(collection(db, 'feedbacks'), {
            user_id: user.uid,
            category,
            message,
            status: 'aberto',
            created_at: new Date().toISOString(),
          });
          setFeedbackState({
            status: 'success',
            message: 'Feedback enviado com sucesso ao Centro de Comando!',
          });
          form.reset();
        } catch (firestoreErr: unknown) {
          handleFirestoreError(firestoreErr, 'create', 'feedbacks');
          const errMsg = firestoreErr instanceof Error ? firestoreErr.message : 'falha de permissão ou rede.';
          setFeedbackState({
            status: 'error',
            message: `Erro ao enviar feedback: ${errMsg}`,
          });
        }
      } else {
        setFeedbackState({
          status: 'success',
          message: 'Feedback registrado no diário de bordo.',
        });
        form.reset();
      }
    } catch (err) {
      console.error('Feedback catch error:', err);
      setFeedbackState({
        status: 'error',
        message: 'Ocorreu um erro no módulo de comunicação.',
      });
    }

    setTimeout(() => {
      setFeedbackState((prev) => (prev.status !== 'loading' ? { status: 'idle', message: '' } : prev));
    }, 5000);
  };

  const workoutSummaryLabel = todayWorkoutDone
    ? 'Concluído'
    : !currentPlan || !todaysWorkout
      ? 'Sem ficha'
      : todaysWorkout.isRest
        ? 'Descanso'
        : todaysWorkout.focus;

  return (
    <div className="min-h-[100dvh] bg-background pb-safe-nav overflow-x-clip selection:bg-neon-blue/30 selection:text-text-primary">
      {/* Sticky Command Header with Animated Nv. Badge & XP Bar */}
      <header className="sticky top-0 z-[100] bg-surface/85 backdrop-blur-md border-b border-surface-light">
        <div className="max-w-6xl mx-auto px-safe-4 sm:px-6 pt-safe-4 pb-3.5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              {/* Animated Level Button */}
              <motion.button
                type="button"
                onClick={() => navigate('/avatar')}
                aria-label="Abrir avatar e customização"
                whileHover={{ scale: 1.07, y: -1 }}
                whileTap={{ scale: 0.93 }}
                transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                className="relative h-12 w-12 rounded-2xl p-[1.5px] shrink-0 cursor-pointer group overflow-hidden"
              >
                {/* Rotating gradient energy border */}
                <motion.div
                  aria-hidden="true"
                  animate={{ rotate: 360 }}
                  transition={{ duration: 7, repeat: Infinity, ease: 'linear' }}
                  className="absolute inset-[-60%] bg-[conic-gradient(from_0deg,transparent_0deg,rgba(0,210,255,0.8)_90deg,rgba(168,85,247,0.85)_180deg,transparent_270deg)] opacity-65 group-hover:opacity-100 transition-opacity"
                />
                <div className="relative h-full w-full rounded-[14px] bg-background flex flex-col items-center justify-center overflow-hidden">
                  <motion.div
                    key={currentXp}
                    initial={{ opacity: 0.6, scale: 0.7 }}
                    animate={{ opacity: 0, scale: 1.5 }}
                    transition={{ duration: 0.65, ease: 'easeOut' }}
                    className="absolute inset-0 bg-neon-blue/25 rounded-[14px] pointer-events-none"
                  />
                  <span className="text-[9px] text-text-secondary font-semibold leading-none mb-0.5 relative z-10">
                    Nv.
                  </span>
                  <AnimatePresence mode="wait">
                    <motion.span
                      key={level}
                      initial={{ y: -6, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      exit={{ y: 6, opacity: 0 }}
                      transition={{ type: 'spring', stiffness: 360, damping: 20 }}
                      className="text-lg font-bold text-text-primary font-mono tabular-nums leading-none relative z-10"
                    >
                      {level}
                    </motion.span>
                  </AnimatePresence>
                </div>
              </motion.button>

              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-bold font-display text-text-primary truncate">
                  {greeting}, {firstName}
                </h1>
                <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                  <span className={`text-xs font-semibold ${rank.color}`}>{rank.name}</span>
                  <span className="text-text-secondary/40 text-xs">·</span>
                  <span className="text-xs font-mono tabular-nums text-neon-blue font-semibold">
                    {evoluxScore.toLocaleString('pt-BR')} pts
                  </span>
                </div>
              </div>
            </div>

            <div data-tour="dashboard-header-actions" className="flex items-center gap-2.5 shrink-0">
              <GlobalNotifications />
              <ProfileMenu />
            </div>
          </div>

          {/* Animated XP Progress Bar with Shimmer & Leading Pulse */}
          <div className="mt-3 flex items-center gap-3">
            <div className="flex-1 h-2 bg-background rounded-full overflow-hidden border border-surface-light relative">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${levelProgress}%` }}
                transition={{ type: 'spring', stiffness: 120, damping: 20 }}
                className="relative h-full rounded-full bg-gradient-to-r from-neon-blue via-sky-400 to-purple-500 overflow-hidden"
              >
                {/* Continuous subtle shimmer sweep */}
                <motion.div
                  aria-hidden="true"
                  animate={{ x: ['-100%', '260%'] }}
                  transition={{ duration: 2.1, repeat: Infinity, repeatDelay: 2.2, ease: 'easeInOut' }}
                  className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent skew-x-[-20deg]"
                />
                {/* Leading luminous edge */}
                <div className="absolute right-0 top-0 bottom-0 w-1.5 bg-white/80 rounded-full shadow-[0_0_8px_rgba(0,210,255,0.9)]" />
              </motion.div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 text-[11px] font-mono tabular-nums">
              <span className="text-neon-blue font-bold">{levelProgress}%</span>
              <span className="text-text-secondary/50">·</span>
              <span className="text-text-secondary">
                {currentXp.toLocaleString('pt-BR')} / {nextLevelXp.toLocaleString('pt-BR')} XP
              </span>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 space-y-4">
        {/* Compact 4-Tile Executive Summary Strip */}
        <section data-tour="dashboard-kpis" aria-label="Resumo operacional do dia" className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5">
          {/* Tile 1: Missões */}
          <Link
            to="/tasks"
            className="bg-surface border border-surface-light hover:border-purple-500/40 rounded-xl px-3 py-2.5 transition-colors flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[11px] font-medium text-text-secondary truncate">Missões Hoje</span>
              <CheckCircle2 size={14} className="text-purple-400 shrink-0" />
            </div>
            <div className="mt-1">
              <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-text-primary leading-tight">
                {completedTasksCount}
                <span className="text-xs font-normal text-text-secondary"> / {todaysTasks.length}</span>
              </div>
              <p className="text-[11px] text-text-secondary leading-tight mt-0.5 tabular-nums truncate">
                {tasksProgress}% concluído
              </p>
            </div>
          </Link>

          {/* Tile 2: Ofensiva */}
          <Link
            to="/ranking"
            className="bg-surface border border-surface-light hover:border-amber-500/40 rounded-xl px-3 py-2.5 transition-colors flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[11px] font-medium text-text-secondary truncate">Ofensiva</span>
              <Flame size={14} className="text-amber-400 shrink-0" />
            </div>
            <div className="mt-1">
              <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-text-primary leading-tight">
                {profile.streak}
                <span className="text-xs font-normal text-text-secondary"> dias</span>
              </div>
              <p className="text-[11px] text-text-secondary leading-tight mt-0.5 truncate">
                {currentPlanet.name}
              </p>
            </div>
          </Link>

          {/* Tile 3: Treino */}
          <Link
            to="/workouts"
            className="bg-surface border border-surface-light hover:border-neon-blue/40 rounded-xl px-3 py-2.5 transition-colors flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[11px] font-medium text-text-secondary truncate">Treino Hoje</span>
              <Dumbbell size={14} className="text-neon-blue shrink-0" />
            </div>
            <div className="mt-1">
              <div className="text-sm sm:text-base font-bold text-text-primary leading-tight truncate">
                {workoutSummaryLabel}
              </div>
              <p className="text-[11px] text-text-secondary leading-tight mt-0.5 truncate">
                {todayWorkoutDone
                  ? 'Registrado hoje'
                  : todaysWorkout && !todaysWorkout.isRest
                    ? `${todaysWorkout.exercises?.length || 0} exercícios`
                    : 'Ver cronograma'}
              </p>
            </div>
          </Link>

          {/* Tile 4: Saldo Livre */}
          <Link
            to="/finance"
            className="bg-surface border border-surface-light hover:border-emerald-500/40 rounded-xl px-3 py-2.5 transition-colors flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[11px] font-medium text-text-secondary truncate">Saldo Livre</span>
              <button
                type="button"
                aria-label={financePrivacyMode ? 'Mostrar valores financeiros' : 'Ocultar valores financeiros'}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  toggleFinancePrivacyMode();
                }}
                className="text-text-secondary hover:text-text-primary p-1 -m-1 rounded-lg transition-colors cursor-pointer"
              >
                {financePrivacyMode ? <EyeOff size={13} /> : <Eye size={13} />}
              </button>
            </div>
            <div className="mt-1">
              <div
                className={`text-base sm:text-lg font-bold font-mono tabular-nums leading-tight truncate ${
                  financeSnapshot.freeToSpend < 0 ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {formatBRL(financeSnapshot.freeToSpend, financePrivacyMode)}
              </div>
              <p className="text-[11px] text-text-secondary leading-tight mt-0.5 truncate">
                {pendingRecurringBillsCount > 0
                  ? `${pendingRecurringBillsCount} conta(s) pendente(s)`
                  : 'Contas do mês em dia'}
              </p>
            </div>
          </Link>
        </section>

        {/* Main Two-Column Responsive Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Primary Left Column (7 cols): Missões + IA Insight */}
          <div className="lg:col-span-7 space-y-4">
            {!currentPlan &&
              (profile.onboardingProfile?.goals?.includes('Academia / físico') ||
                profile.onboardingProfile?.goals?.includes('Saúde')) && (
                <Link
                  to="/workouts"
                  className="bg-surface border border-neon-blue/35 hover:border-neon-blue rounded-2xl p-4 flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-neon-blue/10 border border-neon-blue/30 text-neon-blue flex items-center justify-center shrink-0">
                      <Dumbbell size={18} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-text-primary truncate">
                        Seu perfil físico já está pré-carregado
                      </p>
                      <p className="text-xs text-text-secondary truncate">
                        Finalize sua ficha de treino personalizada em menos de 1 minuto.
                      </p>
                    </div>
                  </div>
                  <ArrowRight size={18} className="text-neon-blue shrink-0" />
                </Link>
              )}

            {/* Missões do Dia */}
            <section data-tour="dashboard-missions" className="bg-surface border border-surface-light rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-purple-600/15 border border-purple-500/30 flex items-center justify-center text-purple-400 shrink-0">
                    <Target size={16} />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-text-primary leading-tight">
                      Missões de Hoje
                    </h2>
                    <p className="text-xs text-text-secondary tabular-nums">
                      {completedTasksCount} de {todaysTasks.length} concluídas ({tasksProgress}%)
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="inline-flex bg-background border border-surface-light rounded-xl p-0.5">
                    <button
                      type="button"
                      onClick={() => setTaskFilter('pending')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                        taskFilter === 'pending'
                          ? 'bg-purple-600 text-white'
                          : 'text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      Pendentes ({pendingTasksCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setTaskFilter('all')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                        taskFilter === 'all'
                          ? 'bg-purple-600 text-white'
                          : 'text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      Todas
                    </button>
                  </div>

                  <Link
                    to="/tasks"
                    className="px-3 py-2 rounded-xl text-xs font-semibold text-neon-blue hover:bg-neon-blue/10 transition-colors whitespace-nowrap shrink-0"
                  >
                    Abrir painel
                  </Link>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="h-1.5 bg-background rounded-full overflow-hidden border border-surface-light">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${tasksProgress}%` }}
                  transition={{ duration: 0.4, ease: 'easeOut' }}
                  className="h-full bg-purple-500 rounded-full"
                />
              </div>

              {/* Inline Natural-Language Quick Add */}
              <form onSubmit={handleQuickAddTask} className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={quickTaskInput}
                    onChange={(e) => setQuickTaskInput(e.target.value)}
                    placeholder="Adicionar missão rápida (ex: Ler 15p às 20h #mental)..."
                    className="flex-1 min-h-[44px] bg-background border border-surface-light rounded-xl px-3.5 py-2 text-sm text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-purple-500/50"
                  />
                  <button
                    type="submit"
                    disabled={!quickTaskInput.trim()}
                    aria-label="Adicionar missão"
                    className="min-h-[44px] px-4 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors cursor-pointer"
                  >
                    <Plus size={16} />
                    <span className="hidden sm:inline">Adicionar</span>
                  </button>
                </div>

                {quickDraftPreview && quickDraftPreview.detectedHints.length > 0 && (
                  <div className="flex items-center gap-2 flex-wrap px-1 text-[11px] text-purple-300">
                    <span>Detectado:</span>
                    {quickDraftPreview.detectedHints.map((hint) => (
                      <span
                        key={hint}
                        className="px-2 py-0.5 rounded-md bg-purple-500/15 border border-purple-500/30"
                      >
                        {hint}
                      </span>
                    ))}
                  </div>
                )}

                {quickTaskNotice && (
                  <p className="text-xs text-emerald-400 px-1 font-medium">{quickTaskNotice}</p>
                )}
              </form>

              {/* Animated Checklist */}
              <div className="space-y-2">
                {visibleTasks.length === 0 ? (
                  <div className="py-7 px-4 text-center bg-background border border-dashed border-surface-light rounded-xl">
                    <p className="text-sm font-medium text-text-primary">
                      {todaysTasks.length > 0 && pendingTasksCount === 0
                        ? 'Todas as missões de hoje foram concluídas.'
                        : 'Nenhuma missão agendada para hoje.'}
                    </p>
                    <p className="text-xs text-text-secondary mt-1">
                      Adicione uma tarefa acima ou gerencie sua agenda completa em Tarefas.
                    </p>
                  </div>
                ) : (
                  <AnimatePresence initial={false}>
                    {visibleTasks.map((task) => {
                      const subDone = task.subTasks?.filter((s) => s.completed).length || 0;
                      const subTotal = task.subTasks?.length || 0;
                      const isJustCompleting = Boolean(completingTaskIds[task.id]);
                      const showDoneVisual = task.completed || isJustCompleting;

                      return (
                        <motion.button
                          key={task.id}
                          layout
                          type="button"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{
                            opacity: isJustCompleting ? 0.88 : task.completed ? 0.72 : 1,
                            y: 0,
                            scale: isJustCompleting ? 0.99 : 1,
                          }}
                          exit={{
                            opacity: 0,
                            x: 18,
                            height: 0,
                            marginBottom: 0,
                            transition: { duration: 0.22, ease: 'easeOut' },
                          }}
                          whileTap={{ scale: 0.985 }}
                          onClick={() => handleToggleTaskAnimated(task.id, task.completed)}
                          className={`relative overflow-hidden w-full min-h-[46px] flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                            isJustCompleting
                              ? 'bg-emerald-500/12 border-emerald-500/45'
                              : task.completed
                                ? 'bg-background/60 border-surface-light/60'
                                : 'bg-background border-surface-light hover:border-purple-500/40'
                          }`}
                        >
                          {/* Quick completion sweep flash */}
                          {isJustCompleting && (
                            <motion.div
                              aria-hidden="true"
                              initial={{ x: '-100%', opacity: 0.5 }}
                              animate={{ x: '110%', opacity: 0 }}
                              transition={{ duration: 0.35, ease: 'easeOut' }}
                              className="absolute inset-0 bg-gradient-to-r from-transparent via-emerald-400/25 to-transparent pointer-events-none"
                            />
                          )}

                          <div className="flex items-center gap-3 min-w-0 relative z-10">
                            <motion.div
                              animate={isJustCompleting ? { scale: [1, 1.35, 1] } : { scale: 1 }}
                              transition={{ type: 'tween', duration: 0.35, ease: 'easeOut' }}
                              className="shrink-0"
                            >
                              {showDoneVisual ? (
                                <CheckCircle2
                                  size={18}
                                  className={isJustCompleting ? 'text-emerald-400' : 'text-purple-400'}
                                />
                              ) : (
                                <Circle size={18} className="text-text-secondary" />
                              )}
                            </motion.div>
                            <span
                              className={`text-sm font-medium truncate transition-colors ${
                                showDoneVisual
                                  ? 'line-through text-text-secondary'
                                  : 'text-text-primary'
                              }`}
                            >
                              {task.title}
                            </span>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0 text-xs font-mono tabular-nums text-text-secondary relative z-10">
                            {task.scheduledTime && (
                              <span className="inline-flex items-center gap-1 text-neon-blue">
                                <Clock size={12} />
                                {task.scheduledTime}
                              </span>
                            )}
                            {subTotal > 0 && (
                              <span>
                                {subDone}/{subTotal}
                              </span>
                            )}
                            <motion.span
                              animate={isJustCompleting ? { y: -3, scale: 1.15 } : { y: 0, scale: 1 }}
                              className={`font-semibold ${
                                isJustCompleting ? 'text-emerald-400' : 'text-purple-400'
                              }`}
                            >
                              +{task.xpReward || 10} XP
                            </motion.span>
                          </div>
                        </motion.button>
                      );
                    })}
                  </AnimatePresence>
                )}

                {((taskFilter === 'pending' && pendingTasksCount > 6) ||
                  (taskFilter === 'all' && todaysTasks.length > 6)) && (
                  <Link
                    to="/tasks"
                    className="block text-center py-2 text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors"
                  >
                    Ver todas as missões em Tarefas →
                  </Link>
                )}
              </div>

              {/* Compact Overdue / Inbox Nudge */}
              {(overdueCount > 0 || inboxCount > 0) && (
                <div className="pt-2 border-t border-surface-light flex items-center justify-between gap-3 flex-wrap text-xs">
                  <div className="flex items-center gap-4 flex-wrap">
                    {overdueCount > 0 && (
                      <Link
                        to="/tasks"
                        className="inline-flex items-center gap-1.5 text-rose-400 hover:underline font-medium"
                      >
                        <AlertCircle size={14} />
                        <span className="tabular-nums">{overdueCount} atrasada(s)</span>
                      </Link>
                    )}
                    {inboxCount > 0 && (
                      <Link
                        to="/tasks"
                        className="inline-flex items-center gap-1.5 text-text-secondary hover:text-text-primary font-medium"
                      >
                        <Inbox size={14} />
                        <span className="tabular-nums">{inboxCount} no Inbox</span>
                      </Link>
                    )}
                  </div>
                  <Link
                    to="/tasks"
                    className="text-neon-blue font-semibold hover:underline inline-flex items-center gap-1"
                  >
                    <span>Reagendar / Organizar</span>
                    <ArrowRight size={13} />
                  </Link>
                </div>
              )}
            </section>

            {/* IA Evolux Insight Card */}
            <section data-tour="dashboard-ai-coach">
              {systemLoaded && !features.ai_coach ? (
                <div className="bg-surface border border-surface-light p-4 rounded-2xl flex items-center gap-3.5 opacity-75">
                  <div className="w-10 h-10 rounded-xl bg-background border border-surface-light flex items-center justify-center shrink-0">
                    <Cpu size={18} className="text-text-secondary" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-text-secondary">
                      IA Coach pausada pelo administrador
                    </p>
                    <p className="text-xs text-text-secondary/80 mt-0.5">
                      O módulo de conversa com IA está temporariamente indisponível.
                    </p>
                  </div>
                </div>
              ) : (
                <Link
                  to="/ai-coach"
                  className="bg-surface border border-neon-blue/25 hover:border-neon-blue/50 p-4 rounded-2xl flex items-center gap-3.5 group transition-colors"
                >
                  <div className="w-10 h-10 rounded-xl bg-neon-blue/10 border border-neon-blue/30 flex items-center justify-center shrink-0 text-neon-blue">
                    <Cpu size={18} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <span className="text-xs font-bold text-neon-blue inline-flex items-center gap-1">
                        <Activity size={13} />
                        Orientação Evolux IA
                      </span>
                      <span className="text-xs font-semibold text-text-secondary group-hover:text-neon-blue inline-flex items-center gap-1 whitespace-nowrap transition-colors">
                        Conversar
                        <ArrowRight size={12} />
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-text-primary leading-relaxed">
                      {aiMessage}
                    </p>
                  </div>
                </Link>
              )}
            </section>
          </div>

          {/* Secondary Right Column (5 cols): Domínio Espacial -> Centro de Comunicação -> Treino (collapsed) -> Finanças (collapsed) */}
          <div data-tour="dashboard-right-col" className="lg:col-span-5 space-y-4">
            {/* 1. Domínio Espacial (Moved ABOVE Treino de Hoje) */}
            <section>
              <Link
                to="/ranking"
                className="block bg-surface border border-surface-light hover:border-blue-500/40 rounded-2xl p-4 sm:p-5 transition-colors group"
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold text-text-secondary inline-flex items-center gap-1.5">
                    <Globe size={14} className="text-blue-400" />
                    Domínio Espacial
                  </span>
                  <span className="text-xs font-semibold text-blue-400 group-hover:underline">
                    Ver conquistas →
                  </span>
                </div>

                <div className="flex items-center gap-4">
                  <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
                    <div
                      className="absolute inset-0 rounded-full overflow-hidden flex items-center justify-center"
                      style={{
                        backgroundColor: currentPlanet.color,
                        border: `1px solid ${currentPlanet.color}`,
                        boxShadow: `inset -5px -5px 10px rgba(0,0,0,0.75), inset 3px 3px 6px rgba(255,255,255,0.45)`,
                      }}
                    >
                      <div
                        className="absolute inset-0 opacity-65"
                        style={{
                          background:
                            'radial-gradient(circle at 30% 30%, transparent 30%, rgba(0,0,0,0.88) 90%)',
                        }}
                      />
                      <div
                        className="absolute inset-0 opacity-50 mix-blend-overlay"
                        style={getPlanetTextureStyle(currentPlanet.name)}
                      />
                    </div>
                  </div>

                  <div className="flex-1 min-w-0">
                    <h3 className="text-base sm:text-lg font-bold text-text-primary truncate">
                      {currentPlanet.name}
                    </h3>

                    {nextPlanet ? (
                      <div className="mt-1.5 space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-text-secondary truncate">
                            Próximo: {nextPlanet.name}
                          </span>
                          <span className="font-mono tabular-nums font-semibold text-text-primary shrink-0">
                            {Math.max(0, nextPlanet.streakReq - profile.streak)}d restantes
                          </span>
                        </div>
                        <div className="h-1.5 bg-background rounded-full overflow-hidden border border-surface-light">
                          <div
                            className="h-full bg-blue-500 rounded-full transition-all duration-500"
                            style={{ width: `${planetProgress}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs font-semibold text-neon-blue mt-1">
                        Sistema Solar Dominado
                      </p>
                    )}
                  </div>
                </div>
              </Link>
            </section>

            {/* 2. Centro de Comunicação (Moved ABOVE Treino de Hoje) */}
            <section className="bg-surface border border-surface-light rounded-2xl overflow-hidden">
              <button
                type="button"
                aria-expanded={isFeedbackOpen}
                onClick={() => setIsFeedbackOpen((prev) => !prev)}
                className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-surface-light/40 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                    <MessageSquare size={15} />
                  </div>
                  <div className="min-w-0">
                    <span className="text-sm font-bold text-text-primary block leading-tight">
                      Centro de Comunicação
                    </span>
                    <span className="text-xs text-text-secondary block truncate">
                      Feedbacks, sugestões ou suporte
                    </span>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-background border border-surface-light text-[11px] font-semibold text-text-secondary shrink-0">
                  <span>{isFeedbackOpen ? 'Ocultar' : 'Abrir'}</span>
                  {isFeedbackOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </span>
              </button>

              <AnimatePresence>
                {isFeedbackOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden border-t border-surface-light"
                  >
                    <form onSubmit={handleFeedbackSubmit} className="p-4 space-y-3">
                      {feedbackState.message && (
                        <div
                          className={`p-3 rounded-xl text-xs font-medium border ${
                            feedbackState.status === 'success'
                              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                              : feedbackState.status === 'error'
                                ? 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                                : 'bg-blue-500/10 text-blue-400 border-blue-500/20'
                          }`}
                        >
                          {feedbackState.message}
                        </div>
                      )}

                      <select
                        name="category"
                        className="w-full bg-background border border-surface-light rounded-xl px-3 py-2.5 text-sm text-text-primary focus:outline-none focus:border-amber-500/50"
                      >
                        <option value="feedback">Feedback Geral</option>
                        <option value="sugestao">Sugestão de Melhoria</option>
                        <option value="problema">Reportar Bug / Problema</option>
                        <option value="denuncia">Denúncia</option>
                      </select>

                      <div className="flex gap-2">
                        <input
                          name="message"
                          type="text"
                          placeholder="Descreva aqui sua mensagem..."
                          required
                          className="flex-1 min-h-[42px] bg-background border border-surface-light rounded-xl px-3.5 py-2 text-sm text-text-primary placeholder:text-text-secondary/50 focus:outline-none focus:border-amber-500/50"
                        />
                        <button
                          type="submit"
                          disabled={feedbackState.status === 'loading'}
                          className="min-h-[42px] px-4 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/30 text-amber-400 text-xs font-bold whitespace-nowrap disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          {feedbackState.status === 'loading' ? 'Enviando...' : 'Enviar'}
                        </button>
                      </div>
                    </form>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>

            {/* 3. Treino de Hoje (Starts collapsed with Expand button beside it) */}
            <section className="bg-surface border border-surface-light rounded-2xl overflow-hidden">
              <div className="px-4 py-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                    <Dumbbell size={16} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-bold text-text-primary leading-tight">
                        Treino de Hoje
                      </h2>
                      {todayWorkoutDone && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[10px] font-semibold whitespace-nowrap">
                          Concluído
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-text-secondary truncate">
                      {workoutSummaryLabel}
                      {currentPlan && todaysWorkout && !todaysWorkout.isRest
                        ? ` · ${todaysWorkout.exercises?.length || 0} ex.`
                        : ''}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  aria-expanded={isWorkoutExpanded}
                  onClick={() => setIsWorkoutExpanded((prev) => !prev)}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-background border border-surface-light hover:border-amber-500/40 text-[11px] font-semibold text-text-secondary hover:text-text-primary inline-flex items-center gap-1 shrink-0 whitespace-nowrap transition-colors cursor-pointer"
                >
                  <span>{isWorkoutExpanded ? 'Recolher' : 'Expandir'}</span>
                  {isWorkoutExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </button>
              </div>

              <AnimatePresence initial={false}>
                {isWorkoutExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.22, ease: 'easeOut' }}
                    className="overflow-hidden border-t border-surface-light"
                  >
                    <div className="p-4 space-y-3">
                      {currentPlan && todaysWorkout ? (
                        todaysWorkout.isRest ? (
                          <div className="flex items-center justify-between gap-3 bg-background border border-surface-light rounded-xl p-3.5">
                            <div className="flex items-center gap-3 min-w-0">
                              <Shield size={18} className="text-neon-blue shrink-0" />
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-text-primary">Dia de Descanso</p>
                                <p className="text-xs text-text-secondary truncate">
                                  Recuperação ativa e sono em prioridade.
                                </p>
                              </div>
                            </div>
                            <Link
                              to="/workouts"
                              className="px-3 py-2 rounded-xl bg-surface-light hover:bg-neon-blue/15 text-xs font-semibold text-text-primary whitespace-nowrap shrink-0 transition-colors"
                            >
                              Ver ficha
                            </Link>
                          </div>
                        ) : (
                          <>
                            <div className="bg-background border border-surface-light rounded-xl p-3.5">
                              <p className="text-[11px] text-amber-400 font-semibold mb-0.5">
                                {todaysWorkout.dayName}
                              </p>
                              <h3 className="text-base font-bold text-text-primary truncate">
                                {todaysWorkout.focus}
                              </h3>
                              <p className="text-xs text-text-secondary font-mono tabular-nums mt-1">
                                {todaysWorkout.exercises?.length || 0} exercícios · Intensidade{' '}
                                {todaysWorkout.intensity || 'Alta'}
                              </p>
                            </div>

                            <div className="flex items-center gap-2">
                              {todayWorkoutDone ? (
                                <Link
                                  to="/workouts"
                                  className="flex-1 min-h-[42px] rounded-xl bg-background border border-surface-light hover:border-neon-blue/40 text-text-primary text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                                >
                                  <span>Ver protocolo e histórico</span>
                                  <ArrowRight size={14} />
                                </Link>
                              ) : (
                                <>
                                  <Link
                                    to={`/workouts/active?dayIndex=${todayIndex}`}
                                    className="flex-1 min-h-[42px] rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                                  >
                                    <Play size={15} className="fill-current" />
                                    <span>Iniciar Treino</span>
                                  </Link>
                                  <Link
                                    to="/workouts"
                                    className="min-h-[42px] px-3.5 rounded-xl bg-background border border-surface-light hover:border-text-primary/20 text-text-secondary hover:text-text-primary text-xs font-semibold flex items-center justify-center whitespace-nowrap transition-colors"
                                  >
                                    Ficha
                                  </Link>
                                </>
                              )}
                            </div>
                          </>
                        )
                      ) : (
                        <div className="bg-background border border-dashed border-surface-light rounded-xl p-4 text-center space-y-2.5">
                          <p className="text-sm font-semibold text-text-primary">Nenhum treino ativo</p>
                          <p className="text-xs text-text-secondary">
                            Monte sua ficha semanal para acompanhar séries e cargas aqui.
                          </p>
                          <Link
                            to="/workouts"
                            className="inline-flex min-h-[40px] items-center justify-center px-4 py-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 hover:bg-amber-500/25 text-xs font-semibold transition-colors"
                          >
                            Criar Treino
                          </Link>
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>

            {/* 4. Finanças do Mês (Starts collapsed with Expand button beside it) */}
            <section className="bg-surface border border-surface-light rounded-2xl overflow-hidden">
              <div className="px-4 py-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                    <Wallet size={16} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold text-text-primary leading-tight">
                      Finanças do Mês
                    </h2>
                    <p className="text-xs text-text-secondary truncate font-mono tabular-nums">
                      Livre:{' '}
                      <span
                        className={
                          financeSnapshot.freeToSpend < 0 ? 'text-rose-400' : 'text-emerald-400'
                        }
                      >
                        {formatBRL(financeSnapshot.freeToSpend, financePrivacyMode)}
                      </span>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  aria-expanded={isFinanceExpanded}
                  onClick={() => setIsFinanceExpanded((prev) => !prev)}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-background border border-surface-light hover:border-emerald-500/40 text-[11px] font-semibold text-text-secondary hover:text-text-primary inline-flex items-center gap-1 shrink-0 whitespace-nowrap transition-colors cursor-pointer"
                >
                  <span>{isFinanceExpanded ? 'Recolher' : 'Expandir'}</span>
                  {isFinanceExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </button>
              </div>

              <AnimatePresence initial={false}>
                {isFinanceExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.22, ease: 'easeOut' }}
                    className="overflow-hidden border-t border-surface-light"
                  >
                    <div className="p-4 space-y-3">
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="bg-background border border-surface-light rounded-xl p-3">
                          <span className="text-[11px] text-text-secondary block">Saldo em conta</span>
                          <span className="text-sm font-bold font-mono tabular-nums text-text-primary mt-0.5 block">
                            {formatBRL(financeSnapshot.currentBalance, financePrivacyMode)}
                          </span>
                        </div>
                        <div className="bg-background border border-surface-light rounded-xl p-3">
                          <span className="text-[11px] text-text-secondary block">Saldo livre</span>
                          <span
                            className={`text-sm font-bold font-mono tabular-nums mt-0.5 block ${
                              financeSnapshot.freeToSpend < 0 ? 'text-rose-400' : 'text-emerald-400'
                            }`}
                          >
                            {formatBRL(financeSnapshot.freeToSpend, financePrivacyMode)}
                          </span>
                        </div>
                        <div className="bg-background border border-surface-light rounded-xl p-3">
                          <span className="text-[11px] text-text-secondary block">Entradas (mês)</span>
                          <span className="text-sm font-semibold font-mono tabular-nums text-emerald-400 mt-0.5 block">
                            {formatBRL(financeSnapshot.monthIncome, financePrivacyMode)}
                          </span>
                        </div>
                        <div className="bg-background border border-surface-light rounded-xl p-3">
                          <span className="text-[11px] text-text-secondary block">Saídas (mês)</span>
                          <span className="text-sm font-semibold font-mono tabular-nums text-rose-400 mt-0.5 block">
                            {formatBRL(financeSnapshot.monthExpense, financePrivacyMode)}
                          </span>
                        </div>
                      </div>

                      <Link
                        to="/finance"
                        className="w-full min-h-[42px] rounded-xl bg-background border border-surface-light hover:border-emerald-500/40 text-xs font-semibold text-text-primary flex items-center justify-between px-4 transition-colors"
                      >
                        <span>
                          {pendingRecurringBillsCount > 0
                            ? `${pendingRecurringBillsCount} conta(s) recorrente(s) aguardando pagamento`
                            : 'Abrir módulo e lançar movimentação'}
                        </span>
                        <ArrowRight size={14} className="text-emerald-400 shrink-0" />
                      </Link>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>
          </div>
        </div>
      </main>

      <BottomNav />
    </div>
  );
}

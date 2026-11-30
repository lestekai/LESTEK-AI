'use client';

import { useState, useMemo, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWorkoutStore } from '@/lib/workoutStore';
import { useAppStore } from '@/lib/store';
import { getUserEntitlements } from '@/lib/plans';
import { BottomNav } from '@/components/BottomNav';
import { EXERCISE_LIBRARY } from '@/lib/exerciseLibrary';
import {
  ArrowLeft,
  Clock,
  Activity,
  Flame,
  Zap,
  TrendingUp,
  ChevronLeft,
  ChevronRight,
  Trophy,
  Dumbbell,
  Edit3,
  ChevronDown,
  ChevronUp,
  Trash2,
  CheckCircle2,
  X,
} from 'lucide-react';
import { CalendarDayEditorModal, formatDateKey } from '@/components/ui/calendar';
import { motion, AnimatePresence } from 'motion/react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from 'recharts';

function getMusclesForExercise(exerciseName: string): string[] {
  if (!exerciseName || typeof exerciseName !== 'string') return ['Geral'];
  const normName = exerciseName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

  const found = EXERCISE_LIBRARY.find((ex) => {
    if (!ex || !ex.name) return false;
    const exNorm = ex.name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
    return (
      exNorm === normName ||
      (exNorm && normName && (normName.includes(exNorm) || exNorm.includes(normName)))
    );
  });

  if (found && found.targetMuscles && found.targetMuscles.length > 0) {
    return found.targetMuscles;
  }

  const muscles: string[] = [];
  if (
    normName.includes('supino') ||
    normName.includes('peito') ||
    normName.includes('peitoral') ||
    normName.includes('crucifixo') ||
    normName.includes('voador') ||
    normName.includes('flexao')
  )
    muscles.push('Peitoral');
  if (
    normName.includes('rosca') ||
    normName.includes('biceps') ||
    normName.includes('braco') ||
    normName.includes('concentrada')
  )
    muscles.push('Bíceps');
  if (
    normName.includes('triceps') ||
    normName.includes('paralelas') ||
    normName.includes('testa') ||
    normName.includes('pulley')
  )
    muscles.push('Tríceps');
  if (
    normName.includes('agachamento') ||
    normName.includes('leg press') ||
    normName.includes('quadriceps') ||
    normName.includes('extensora') ||
    normName.includes('perna') ||
    normName.includes('abdutor') ||
    normName.includes('adutor') ||
    normName.includes('flexora') ||
    normName.includes('passada') ||
    normName.includes('avanco') ||
    normName.includes('stiff')
  )
    muscles.push('Quadríceps', 'Isquiotibiais', 'Glúteos');
  if (
    normName.includes('puxada') ||
    normName.includes('remada') ||
    normName.includes('costas') ||
    normName.includes('dorsal') ||
    normName.includes('lombar') ||
    normName.includes('barra fixa')
  )
    muscles.push('Costas');
  if (
    normName.includes('ombro') ||
    normName.includes('desenvolvimento') ||
    normName.includes('lateral') ||
    normName.includes('deltoide') ||
    normName.includes('elevacao')
  )
    muscles.push('Ombros');
  if (
    normName.includes('gemeos') ||
    normName.includes('panturrilha') ||
    normName.includes('soleo')
  )
    muscles.push('Panturrilhas');
  if (
    normName.includes('abdominal') ||
    normName.includes('abd') ||
    normName.includes('prancha') ||
    normName.includes('infra') ||
    normName.includes('supra')
  )
    muscles.push('Abdômen');

  return muscles.length > 0 ? muscles : ['Geral'];
}

export default function HistoryPage() {
  const navigate = useNavigate();
  const { workoutHistory: rawHistory, currentPlan, removeWorkoutLog } = useWorkoutStore();
  const { profile } = useAppStore();
  const entitlements = getUserEntitlements(profile);

  const workoutHistory = useMemo(
    () => (Array.isArray(rawHistory) ? rawHistory : []),
    [rawHistory]
  );

  const sortedHistoryAsc = useMemo(
    () =>
      [...workoutHistory].sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
      ),
    [workoutHistory]
  );

  const sortedHistoryDesc = useMemo(
    () => [...sortedHistoryAsc].reverse(),
    [sortedHistoryAsc]
  );

  const [activeTab, setActiveTab] = useState<
    'timeline' | 'calendar' | 'metrics' | 'history_chart' | 'prs'
  >('timeline');
  const isMounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedEvolutionEx, setSelectedEvolutionEx] = useState<string>('');
  const [actionToast, setActionToast] = useState<string | null>(null);

  const [calendarYear, setCalendarYear] = useState(new Date().getFullYear());
  const [calendarMonth, setCalendarMonth] = useState(new Date().getMonth());
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<Date | null>(
    new Date()
  );
  const [editingDateModal, setEditingDateModal] = useState<Date | null>(null);

  const showToast = (msg: string) => {
    setActionToast(msg);
    setTimeout(() => setActionToast(null), 3500);
  };

  const statsVolume = useMemo(() => {
    const now = new Date();
    let dailyVolume = 0;
    let weeklyVolume = 0;
    let monthlyVolume = 0;
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(now.getDate() - 7);
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(now.getDate() - 30);

    workoutHistory.forEach((log) => {
      const logDate = new Date(log.date);
      const logVol = log.totalVolume || 0;
      if (logDate >= startOfToday) dailyVolume += logVol;
      if (logDate >= sevenDaysAgo) weeklyVolume += logVol;
      if (logDate >= thirtyDaysAgo) monthlyVolume += logVol;
    });

    return { dailyVolume, weeklyVolume, monthlyVolume };
  }, [workoutHistory]);

  const muscleGroupsStats = useMemo(() => {
    const setsByMuscle: Record<string, number> = {};
    const volByMuscle: Record<string, number> = {};

    workoutHistory.forEach((log) => {
      if (!log.exerciseLogs) return;
      log.exerciseLogs.forEach((exLog) => {
        const muscles = getMusclesForExercise(exLog.exerciseName);
        const setQuantity = exLog.setsLog?.length || 0;
        const exerciseTotalVol =
          exLog.setsLog?.reduce((sum, s) => sum + s.reps * (s.weight || 0), 0) || 0;

        muscles.forEach((m) => {
          setsByMuscle[m] = (setsByMuscle[m] || 0) + setQuantity;
          volByMuscle[m] = (volByMuscle[m] || 0) + exerciseTotalVol;
        });
      });
    });

    return Object.keys(setsByMuscle)
      .map((muscle) => ({
        muscle,
        sets: setsByMuscle[muscle],
        volume: volByMuscle[muscle],
      }))
      .sort((a, b) => b.sets - a.sets);
  }, [workoutHistory]);

  const uniqueExercisesInHistory = useMemo(() => {
    const list = new Set<string>();
    workoutHistory.forEach((log) => {
      log.exerciseLogs?.forEach((el) => {
        if (el.exerciseName) list.add(el.exerciseName);
      });
    });
    return Array.from(list).sort();
  }, [workoutHistory]);

  const activeExToUse = selectedEvolutionEx || uniqueExercisesInHistory[0] || '';

  const exerciseEvolutionData = useMemo(() => {
    if (!activeExToUse) return [];
    const normSelected = activeExToUse.toLowerCase().trim();
    const timelineData: { date: string; maxWeight: number; totalVolume: number }[] = [];

    sortedHistoryAsc.forEach((log) => {
      const match = log.exerciseLogs?.find(
        (el) => el.exerciseName.toLowerCase().trim() === normSelected
      );
      if (match && match.setsLog && match.setsLog.length > 0) {
        const maxWeightInSession = Math.max(...match.setsLog.map((s) => s.weight || 0));
        const sessionVolume = match.setsLog.reduce(
          (sum, s) => sum + s.reps * (s.weight || 0),
          0
        );
        const d = new Date(log.date);
        const dateStr = d.toLocaleDateString('pt-BR', {
          day: '2-digit',
          month: '2-digit',
        });
        timelineData.push({
          date: dateStr,
          maxWeight: maxWeightInSession,
          totalVolume: sessionVolume,
        });
      }
    });

    return timelineData;
  }, [sortedHistoryAsc, activeExToUse]);

  const exercisePRs = useMemo(() => {
    const prRecords: Record<
      string,
      { exerciseName: string; maxWeight: number; maxReps: number; maxVolume: number }
    > = {};
    workoutHistory.forEach((log) => {
      log.exerciseLogs?.forEach((exLog) => {
        const name = exLog.exerciseName;
        if (!prRecords[name])
          prRecords[name] = {
            exerciseName: name,
            maxWeight: 0,
            maxReps: 0,
            maxVolume: 0,
          };
        let currentSessionVolume = 0;
        exLog.setsLog.forEach((s) => {
          if (s.weight > prRecords[name].maxWeight) prRecords[name].maxWeight = s.weight;
          if (s.reps > prRecords[name].maxReps) prRecords[name].maxReps = s.reps;
          currentSessionVolume += s.reps * s.weight;
        });
        if (currentSessionVolume > prRecords[name].maxVolume) {
          prRecords[name].maxVolume = currentSessionVolume;
        }
      });
    });
    return Object.values(prRecords).sort((a, b) => b.maxWeight - a.maxWeight);
  }, [workoutHistory]);

  const calendarDays = useMemo(() => {
    const year = calendarYear;
    const month = calendarMonth;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDayIndex = new Date(year, month, 1).getDay();
    const daysArray: { day: number; date: Date; isCurrentMonth: boolean }[] = [];
    const daysInPrevMonth = new Date(year, month, 0).getDate();

    for (let i = firstDayIndex - 1; i >= 0; i--) {
      const prevDay = daysInPrevMonth - i;
      daysArray.push({
        day: prevDay,
        date: new Date(year, month - 1, prevDay),
        isCurrentMonth: false,
      });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      daysArray.push({
        day,
        date: new Date(year, month, day),
        isCurrentMonth: true,
      });
    }
    return daysArray;
  }, [calendarMonth, calendarYear]);

  const calendarMetrics = useMemo(() => {
    const now = new Date();
    const isCurrentMonth =
      calendarMonth === now.getMonth() && calendarYear === now.getFullYear();
    const maxDay = isCurrentMonth
      ? now.getDate()
      : new Date(calendarYear, calendarMonth + 1, 0).getDate();

    let completedThisMonth = 0;
    let completedPlannedDays = 0;
    let plannedWorkoutDays = 0;
    let absencesCount = 0;
    const schedule = currentPlan?.schedule || [];
    const overrides = currentPlan?.dateOverrides || {};
    const hasPlan = schedule.length > 0;

    for (let d = 1; d <= maxDay; d++) {
      const loopDate = new Date(calendarYear, calendarMonth, d);
      const dateKey = formatDateKey(loopDate);
      const hasWorkoutCompleted = workoutHistory.some((log) => {
        if (!log.date) return false;
        const dLog = new Date(log.date);
        return (
          dLog.getDate() === d &&
          dLog.getMonth() === calendarMonth &&
          dLog.getFullYear() === calendarYear
        );
      });

      if (hasWorkoutCompleted) completedThisMonth++;

      const overridePlan = overrides[dateKey];
      const jsDay = loopDate.getDay();
      const planIndex = jsDay === 0 ? 6 : jsDay - 1;
      const dayPlan = overridePlan || (hasPlan ? schedule[planIndex] : undefined);

      if (dayPlan && !dayPlan.isRest && (dayPlan.exercises?.length || 0) > 0) {
        plannedWorkoutDays++;
        if (hasWorkoutCompleted) {
          completedPlannedDays++;
        } else if (
          !(isCurrentMonth && d === now.getDate())
        ) {
          absencesCount++;
        }
      }
    }

    const frequencyRate =
      plannedWorkoutDays > 0
        ? Math.min(100, Math.round((completedPlannedDays / plannedWorkoutDays) * 100))
        : completedThisMonth > 0
          ? 100
          : 0;

    return { completedThisMonth, plannedWorkoutDays, absencesCount, frequencyRate };
  }, [workoutHistory, calendarMonth, calendarYear, currentPlan]);

  const getWorkoutDetailsOnDate = (date: Date) => {
    return workoutHistory.find((log) => {
      const d = new Date(log.date);
      return (
        d.getDate() === date.getDate() &&
        d.getMonth() === date.getMonth() &&
        d.getFullYear() === date.getFullYear()
      );
    });
  };

  const clickedDayWorkout = selectedCalendarDate
    ? getWorkoutDetailsOnDate(selectedCalendarDate)
    : null;

  const prevMonth = () => {
    if (calendarMonth === 0) {
      setCalendarMonth(11);
      setCalendarYear((y) => y - 1);
    } else {
      setCalendarMonth((m) => m - 1);
    }
    setSelectedCalendarDate(null);
  };

  const nextMonth = () => {
    if (calendarMonth === 11) {
      setCalendarMonth(0);
      setCalendarYear((y) => y + 1);
    } else {
      setCalendarMonth((m) => m + 1);
    }
    setSelectedCalendarDate(null);
  };

  const monthNames = [
    'Janeiro',
    'Fevereiro',
    'Março',
    'Abril',
    'Maio',
    'Junho',
    'Julho',
    'Agosto',
    'Setembro',
    'Outubro',
    'Novembro',
    'Dezembro',
  ];

  const navItems = [
    { id: 'timeline', label: 'Feed' },
    { id: 'calendar', label: 'Calendário' },
    { id: 'metrics', label: 'Métricas' },
    { id: 'history_chart', label: 'Cargas' },
    { id: 'prs', label: 'PRs' },
  ] as const;

  const maxMuscleSets =
    muscleGroupsStats.length > 0
      ? Math.max(...muscleGroupsStats.map((m) => m.sets)) || 1
      : 1;

  return (
    <div className="min-h-[100dvh] bg-background pb-safe-nav overflow-x-clip text-text-primary font-sans">
      <header className="px-safe-4 pt-safe-4 pb-3.5 sticky top-0 bg-background/95 backdrop-blur-xl z-30 border-b border-surface-light">
        <div className="max-w-3xl mx-auto flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Voltar"
            className="w-11 h-11 flex items-center justify-center bg-surface border border-surface-light rounded-xl text-text-secondary hover:text-text-primary transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <h1 className="text-lg font-bold text-text-primary leading-tight">
              Histórico
            </h1>
            <p className="text-xs text-neon-blue font-medium">
              Sua jornada e evolução
            </p>
          </div>
        </div>
      </header>

      <main className="p-4 max-w-3xl mx-auto space-y-4">
        <AnimatePresence>
          {actionToast && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-emerald-400"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 size={15} />
                <span>{actionToast}</span>
              </div>
              <button
                type="button"
                onClick={() => setActionToast(null)}
                aria-label="Fechar aviso"
                className="text-emerald-400/70 hover:text-emerald-300 cursor-pointer"
              >
                <X size={14} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Navegação em Abas */}
        <div className="flex bg-surface p-1 rounded-xl border border-surface-light overflow-x-auto hide-scrollbar gap-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex-1 min-w-[68px] h-10 px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === item.id
                  ? 'bg-neon-blue text-black font-bold'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {workoutHistory.length === 0 ? (
          <div className="bg-surface border border-dashed border-surface-light p-8 rounded-2xl text-center flex flex-col items-center justify-center mt-4 space-y-3">
            <div className="w-14 h-14 bg-background border border-surface-light rounded-2xl flex items-center justify-center text-text-secondary">
              <Dumbbell size={26} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-text-primary">Sem histórico</h2>
              <p className="text-xs text-text-secondary max-w-[260px] mx-auto mt-1">
                Sua evolução aparecerá aqui assim que você concluir seu primeiro treino.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/workouts')}
              className="h-11 px-6 bg-neon-blue text-black text-xs font-bold rounded-xl hover:brightness-110 transition-all cursor-pointer"
            >
              Ir para Treinos
            </button>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            {/* 1. FEED */}
            {activeTab === 'timeline' && (
              <motion.div
                key="timeline"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="space-y-3"
              >
                {sortedHistoryDesc.map((log, i) => {
                  const rowKey = log.id || `${log.date}-${i}`;
                  const isExpanded = expandedLogId === rowKey;
                  const d = new Date(log.date);
                  const xpEarned = Math.floor(
                    (200 + (log.durationMinutes || 0) * 10) *
                      entitlements.xpMultiplier
                  );

                  return (
                    <div
                      key={rowKey}
                      className="bg-surface border border-surface-light rounded-2xl overflow-hidden transition-colors hover:border-text-primary/20"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          setExpandedLogId(isExpanded ? null : rowKey);
                        }}
                        className="w-full p-4 flex items-center justify-between gap-3 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="w-11 h-11 bg-background border border-surface-light rounded-xl flex flex-col items-center justify-center shrink-0">
                            <span className="text-base font-bold font-mono tabular-nums text-text-primary leading-none">
                              {d.getDate()}
                            </span>
                            <span className="text-[10px] font-semibold uppercase text-neon-blue mt-0.5 leading-none">
                              {d
                                .toLocaleString('pt-BR', { month: 'short' })
                                .replace('.', '')}
                            </span>
                          </div>
                          <div className="min-w-0">
                            <h3 className="font-bold text-text-primary text-sm truncate">
                              {log.dayFocus}
                            </h3>
                            <p className="text-xs text-text-secondary font-mono tabular-nums mt-0.5 flex items-center gap-1.5 flex-wrap">
                              <span className="inline-flex items-center gap-1">
                                <Clock size={11} />
                                {log.durationMinutes || 0}m
                              </span>
                              <span>·</span>
                              <span>{log.exercisesCompleted || 0} exs</span>
                              <span>·</span>
                              <span>{(log.totalVolume || 0).toLocaleString('pt-BR')} kg</span>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className="text-xs font-mono tabular-nums font-bold text-emerald-400">
                            +{xpEarned} XP
                          </span>
                          {isExpanded ? (
                            <ChevronUp size={16} className="text-text-secondary" />
                          ) : (
                            <ChevronDown size={16} className="text-text-secondary" />
                          )}
                        </div>
                      </button>

                      <AnimatePresence>
                        {isExpanded && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            className="overflow-hidden bg-background/60 border-t border-surface-light"
                          >
                            <div className="p-4 space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-text-secondary">
                                  Exercícios executados
                                </span>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setEditingDateModal(new Date(log.date))}
                                    className="h-9 px-3 rounded-lg bg-neon-blue/10 text-neon-blue border border-neon-blue/30 hover:bg-neon-blue hover:text-black text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                                  >
                                    <Edit3 size={12} />
                                    <span>Editar Cargas & Reps</span>
                                  </button>

                                  {confirmDeleteId === log.id ? (
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          removeWorkoutLog(log.id);
                                          setConfirmDeleteId(null);
                                          setExpandedLogId(null);
                                          showToast('Registro removido do histórico.');
                                        }}
                                        className="h-9 px-3 rounded-lg bg-red-500 text-white text-xs font-bold cursor-pointer"
                                      >
                                        Confirmar
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteId(null)}
                                        className="h-9 px-2.5 rounded-lg bg-surface border border-surface-light text-text-secondary text-xs font-semibold cursor-pointer"
                                      >
                                        Cancelar
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(log.id)}
                                      aria-label="Excluir registro"
                                      className="h-9 w-9 rounded-lg bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  )}
                                </div>
                              </div>

                              {log.exerciseLogs && log.exerciseLogs.length > 0 ? (
                                <div className="divide-y divide-surface-light">
                                  {log.exerciseLogs.map((el, elIdx) => (
                                    <div
                                      key={elIdx}
                                      className="flex justify-between items-center gap-3 py-2 text-xs"
                                    >
                                      <span className="text-text-primary font-medium truncate">
                                        {el.exerciseName}
                                      </span>
                                      <span className="font-mono tabular-nums text-neon-blue font-semibold shrink-0">
                                        {
                                          el.setsLog.filter((s) => s.setNumber !== 99)
                                            .length
                                        }
                                        s ·{' '}
                                        {el.setsLog
                                          .reduce(
                                            (acc, s) => acc + s.weight * s.reps,
                                            0
                                          )
                                          .toLocaleString('pt-BR')}
                                        kg
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-xs text-text-secondary">
                                  Detalhes não encontrados.
                                </p>
                              )}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </motion.div>
            )}

            {/* 2. CALENDÁRIO */}
            {activeTab === 'calendar' && (
              <motion.div
                key="calendar"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="space-y-4"
              >
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="bg-surface border border-surface-light p-3.5 rounded-2xl text-center">
                    <span className="block text-[11px] font-medium text-text-secondary">
                      Treinos
                    </span>
                    <span className="text-2xl font-bold font-mono tabular-nums text-text-primary mt-0.5 block">
                      {calendarMetrics.completedThisMonth}
                    </span>
                  </div>
                  <div className="bg-surface border border-surface-light p-3.5 rounded-2xl text-center">
                    <span className="block text-[11px] font-medium text-text-secondary">
                      Frequência
                    </span>
                    <span className="text-2xl font-bold font-mono tabular-nums text-emerald-400 mt-0.5 block">
                      {calendarMetrics.frequencyRate}%
                    </span>
                  </div>
                  <div className="bg-surface border border-surface-light p-3.5 rounded-2xl text-center">
                    <span className="block text-[11px] font-medium text-text-secondary">
                      Faltas
                    </span>
                    <span className="text-2xl font-bold font-mono tabular-nums text-red-400 mt-0.5 block">
                      {calendarMetrics.absencesCount}
                    </span>
                  </div>
                </div>

                <div className="bg-surface border border-surface-light p-4 rounded-2xl space-y-4">
                  <div className="flex justify-between items-center">
                    <button
                      type="button"
                      onClick={prevMonth}
                      aria-label="Mês anterior"
                      className="w-10 h-10 flex items-center justify-center bg-background border border-surface-light hover:border-neon-blue/40 text-text-primary rounded-xl transition-colors cursor-pointer"
                    >
                      <ChevronLeft size={18} />
                    </button>
                    <h3 className="font-bold text-sm text-text-primary">
                      {monthNames[calendarMonth]}{' '}
                      <span className="text-neon-blue font-mono tabular-nums">
                        {calendarYear}
                      </span>
                    </h3>
                    <button
                      type="button"
                      onClick={nextMonth}
                      aria-label="Próximo mês"
                      className="w-10 h-10 flex items-center justify-center bg-background border border-surface-light hover:border-neon-blue/40 text-text-primary rounded-xl transition-colors cursor-pointer"
                    >
                      <ChevronRight size={18} />
                    </button>
                  </div>

                  <div className="grid grid-cols-7 gap-1.5 text-center font-semibold text-[11px] text-text-secondary">
                    <span>Dom</span>
                    <span>Seg</span>
                    <span>Ter</span>
                    <span>Qua</span>
                    <span>Qui</span>
                    <span>Sex</span>
                    <span>Sáb</span>
                  </div>

                  <div className="grid grid-cols-7 gap-1.5">
                    {calendarDays.map((dayItem, idx) => {
                      const details = getWorkoutDetailsOnDate(dayItem.date);
                      const isToday =
                        new Date().toDateString() === dayItem.date.toDateString();
                      const isPastDay =
                        dayItem.date <
                        new Date(
                          new Date().getFullYear(),
                          new Date().getMonth(),
                          new Date().getDate()
                        );

                      let isFalta = false;
                      const schedule = currentPlan?.schedule || [];
                      const overrides = currentPlan?.dateOverrides || {};
                      if (
                        dayItem.isCurrentMonth &&
                        isPastDay &&
                        !details
                      ) {
                        const dKey = formatDateKey(dayItem.date);
                        const overrideDay = overrides[dKey];
                        const jsDay = dayItem.date.getDay();
                        const planIndex = jsDay === 0 ? 6 : jsDay - 1;
                        const plannedDay = overrideDay || schedule[planIndex];
                        if (plannedDay && !plannedDay.isRest && (plannedDay.exercises?.length || 0) > 0) {
                          isFalta = true;
                        }
                      }

                      const isSelected =
                        selectedCalendarDate?.toDateString() ===
                        dayItem.date.toDateString();

                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            if (dayItem.isCurrentMonth) {
                              setSelectedCalendarDate(dayItem.date);
                            }
                          }}
                          disabled={!dayItem.isCurrentMonth}
                          className={`h-11 rounded-xl text-xs font-mono tabular-nums font-bold flex items-center justify-center transition-colors cursor-pointer ${
                            !dayItem.isCurrentMonth
                              ? 'opacity-15 cursor-not-allowed text-text-secondary'
                              : isSelected
                                ? 'bg-neon-blue text-black'
                                : isToday
                                  ? 'bg-background text-neon-blue border border-neon-blue'
                                  : details
                                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                    : isFalta
                                      ? 'bg-red-500/10 text-red-400 border border-red-500/25'
                                      : 'bg-background border border-surface-light text-text-secondary hover:text-text-primary'
                          }`}
                        >
                          {dayItem.day}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <AnimatePresence mode="wait">
                  {selectedCalendarDate && clickedDayWorkout && (
                    <motion.div
                      key={selectedCalendarDate.toDateString()}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="bg-surface border border-surface-light p-4 rounded-2xl space-y-3"
                    >
                      <div className="flex justify-between items-start gap-3">
                        <div className="min-w-0">
                          <span className="text-[11px] font-semibold text-neon-blue block">
                            Treino realizado
                          </span>
                          <h4 className="font-bold text-base text-text-primary truncate">
                            {clickedDayWorkout.dayFocus}
                          </h4>
                          <p className="text-xs text-text-secondary font-mono tabular-nums mt-0.5">
                            {clickedDayWorkout.durationMinutes || 0} min ·{' '}
                            {(clickedDayWorkout.totalVolume || 0).toLocaleString('pt-BR')} kg
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setEditingDateModal(selectedCalendarDate)}
                          className="h-9 px-3 rounded-xl bg-neon-blue text-black text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
                        >
                          <Edit3 size={13} />
                          <span>Editar</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-surface-light">
                        {clickedDayWorkout.exerciseLogs?.map((ex, i) => (
                          <div
                            key={i}
                            className="bg-background px-3 py-2 rounded-xl text-xs font-medium text-text-primary truncate border border-surface-light"
                          >
                            {ex.exerciseName}
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            )}

            {/* 3. MÉTRICAS */}
            {activeTab === 'metrics' && (
              <motion.div
                key="metrics"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="bg-surface border border-surface-light p-4 rounded-2xl flex items-center justify-between">
                    <div>
                      <span className="block text-xs text-text-secondary">
                        Volume hoje
                      </span>
                      <span className="text-xl font-bold font-mono tabular-nums text-text-primary">
                        {statsVolume.dailyVolume.toLocaleString('pt-BR')}{' '}
                        <span className="text-xs font-normal text-text-secondary">kg</span>
                      </span>
                    </div>
                    <Flame size={22} className="text-neon-blue" />
                  </div>
                  <div className="bg-surface border border-surface-light p-4 rounded-2xl flex items-center justify-between">
                    <div>
                      <span className="block text-xs text-text-secondary">
                        Vol. semanal
                      </span>
                      <span className="text-xl font-bold font-mono tabular-nums text-text-primary">
                        {statsVolume.weeklyVolume.toLocaleString('pt-BR')}{' '}
                        <span className="text-xs font-normal text-text-secondary">kg</span>
                      </span>
                    </div>
                    <Zap size={22} className="text-neon-blue" />
                  </div>
                  <div className="bg-surface border border-surface-light p-4 rounded-2xl flex items-center justify-between">
                    <div>
                      <span className="block text-xs text-text-secondary">
                        Vol. mensal
                      </span>
                      <span className="text-xl font-bold font-mono tabular-nums text-neon-blue">
                        {statsVolume.monthlyVolume.toLocaleString('pt-BR')}{' '}
                        <span className="text-xs font-normal text-text-secondary">kg</span>
                      </span>
                    </div>
                    <TrendingUp size={22} className="text-neon-blue" />
                  </div>
                </div>

                <div className="bg-surface border border-surface-light p-4 rounded-2xl space-y-4">
                  <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                    <Activity size={16} className="text-neon-blue" />
                    Esforço por grupo muscular
                  </h3>

                  <div className="space-y-4">
                    {muscleGroupsStats.length === 0 ? (
                      <p className="text-xs text-text-secondary">
                        Sem dados musculares registrados.
                      </p>
                    ) : (
                      muscleGroupsStats.map((item, idx) => {
                        const percentage = Math.max(
                          6,
                          Math.round((item.sets / maxMuscleSets) * 100)
                        );

                        return (
                          <div key={idx} className="space-y-1.5">
                            <div className="flex justify-between items-center text-xs">
                              <span className="font-semibold text-text-primary">
                                {item.muscle}
                              </span>
                              <span className="font-mono tabular-nums text-text-secondary">
                                <span className="text-text-primary font-semibold">
                                  {item.sets}
                                </span>{' '}
                                séries ·{' '}
                                <span className="text-neon-blue font-semibold">
                                  {item.volume.toLocaleString('pt-BR')}
                                </span>{' '}
                                kg
                              </span>
                            </div>
                            <div className="h-2 w-full bg-background rounded-full overflow-hidden border border-surface-light">
                              <motion.div
                                initial={{ width: 0 }}
                                animate={{ width: `${percentage}%` }}
                                transition={{ duration: 0.6, delay: idx * 0.04 }}
                                className={`h-full rounded-full ${
                                  idx === 0 ? 'bg-neon-blue' : 'bg-neon-blue/65'
                                }`}
                              />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {/* 4. EVOLUÇÃO DE CARGAS */}
            {activeTab === 'history_chart' && (
              <motion.div
                key="chart"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="bg-surface border border-surface-light p-4 rounded-2xl space-y-4"
              >
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-text-secondary">
                    Evolução de cargas por exercício
                  </label>
                  {uniqueExercisesInHistory.length > 0 && (
                    <select
                      value={activeExToUse}
                      onChange={(e) => setSelectedEvolutionEx(e.target.value)}
                      className="w-full h-11 bg-background border border-surface-light px-3.5 rounded-xl text-sm font-semibold text-text-primary outline-none focus:border-neon-blue cursor-pointer"
                    >
                      {uniqueExercisesInHistory.map((ex, idx) => (
                        <option key={idx} value={ex} className="bg-surface text-text-primary">
                          {ex}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {activeExToUse ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="bg-background p-3.5 rounded-xl border border-surface-light">
                        <span className="block text-[11px] text-text-secondary">
                          Carga máxima
                        </span>
                        <span className="text-xl font-bold font-mono tabular-nums text-text-primary">
                          {exerciseEvolutionData.length > 0
                            ? Math.max(...exerciseEvolutionData.map((d) => d.maxWeight))
                            : 0}{' '}
                          <span className="text-xs font-normal text-text-secondary">kg</span>
                        </span>
                      </div>
                      <div className="bg-background p-3.5 rounded-xl border border-surface-light">
                        <span className="block text-[11px] text-text-secondary">
                          Maior volume
                        </span>
                        <span className="text-xl font-bold font-mono tabular-nums text-neon-blue">
                          {exerciseEvolutionData.length > 0
                            ? Math.max(
                                ...exerciseEvolutionData.map((d) => d.totalVolume)
                              ).toLocaleString('pt-BR')
                            : 0}{' '}
                          <span className="text-xs font-normal text-text-secondary">kg</span>
                        </span>
                      </div>
                    </div>

                    {exerciseEvolutionData.length > 0 ? (
                      <div className="h-[260px] w-full pt-2">
                        {isMounted && (
                          <ResponsiveContainer
                            width="100%"
                            height="100%"
                            minWidth={0}
                            minHeight={0}
                          >
                            <LineChart
                              data={exerciseEvolutionData}
                              margin={{ top: 10, right: 10, left: -24, bottom: 0 }}
                            >
                              <CartesianGrid
                                strokeDasharray="3 3"
                                vertical={false}
                                stroke="rgba(255,255,255,0.06)"
                              />
                              <XAxis
                                dataKey="date"
                                axisLine={false}
                                tickLine={false}
                                tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 600 }}
                              />
                              <YAxis
                                axisLine={false}
                                tickLine={false}
                                tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 600 }}
                              />
                              <Tooltip
                                contentStyle={{
                                  backgroundColor: '#070a14',
                                  border: '1px solid rgba(255,255,255,0.12)',
                                  borderRadius: '12px',
                                  padding: '10px 12px',
                                }}
                                itemStyle={{
                                  color: '#00d2ff',
                                  fontSize: '12px',
                                  fontWeight: '700',
                                }}
                                labelStyle={{
                                  color: '#94a3b8',
                                  fontSize: '11px',
                                  marginBottom: '4px',
                                }}
                              />
                              <Legend
                                wrapperStyle={{ fontSize: '11px', paddingTop: '12px' }}
                              />
                              <Line
                                name="Carga (kg)"
                                type="monotone"
                                dataKey="maxWeight"
                                stroke="#00d2ff"
                                strokeWidth={3}
                                dot={{ r: 4, strokeWidth: 2, fill: '#070a14' }}
                                activeDot={{ r: 6 }}
                              />
                            </LineChart>
                          </ResponsiveContainer>
                        )}
                      </div>
                    ) : (
                      <div className="p-6 border border-dashed border-surface-light rounded-xl text-center text-xs text-text-secondary">
                        Dados insuficientes para este exercício.
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-6 text-center text-xs text-text-secondary border border-dashed border-surface-light rounded-xl">
                    Nenhum exercício registrado ainda.
                  </div>
                )}
              </motion.div>
            )}

            {/* 5. RECORDES (PRs) */}
            {activeTab === 'prs' && (
              <motion.div
                key="prs"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="space-y-3"
              >
                {exercisePRs.length === 0 ? (
                  <p className="text-xs text-text-secondary text-center py-10 border border-dashed border-surface-light rounded-2xl">
                    Sem recordes registrados no momento.
                  </p>
                ) : (
                  exercisePRs.map((pr, idx) => (
                    <div
                      key={idx}
                      className={`bg-surface border p-4 rounded-2xl ${
                        idx === 0 ? 'border-neon-blue/50' : 'border-surface-light'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3 mb-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold font-mono text-sm shrink-0 ${
                              idx === 0
                                ? 'bg-neon-blue/15 text-neon-blue'
                                : 'bg-background text-text-secondary border border-surface-light'
                            }`}
                          >
                            {idx === 0 ? <Trophy size={16} /> : idx + 1}
                          </div>
                          <span
                            className={`font-bold text-sm truncate ${
                              idx === 0 ? 'text-neon-blue' : 'text-text-primary'
                            }`}
                          >
                            {pr.exerciseName}
                          </span>
                        </div>
                        {idx === 0 && (
                          <span className="text-[11px] font-semibold text-neon-blue shrink-0">
                            Maior carga
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="bg-background p-3 rounded-xl border border-surface-light">
                          <span className="block text-[11px] text-text-secondary">
                            Carga máxima
                          </span>
                          <span className="text-lg font-bold font-mono tabular-nums text-text-primary">
                            {pr.maxWeight} kg
                          </span>
                        </div>
                        <div className="bg-background p-3 rounded-xl border border-surface-light">
                          <span className="block text-[11px] text-text-secondary">
                            Máx. repetições
                          </span>
                          <span className="text-lg font-bold font-mono tabular-nums text-text-primary">
                            {pr.maxReps} reps
                          </span>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </main>

      {editingDateModal && (
        <CalendarDayEditorModal
          date={editingDateModal}
          onClose={() => setEditingDateModal(null)}
          onSaved={(msg) => showToast(msg)}
        />
      )}

      <BottomNav />
    </div>
  );
}

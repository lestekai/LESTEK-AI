'use client';

import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { useAppStore, Task, TaskCategory, TaskRecurrenceType, TaskStatusColumn } from '@/lib/store';
import { Header } from '@/components/Header';
import { BottomNav } from '@/components/BottomNav';
import {
  Plus,
  CheckCircle2,
  Target,
  Zap,
  Dumbbell,
  Wallet,
  Activity,
  X,
  PlusCircle,
  LayoutList,
  Kanban,
  CalendarClock,
  AlertTriangle,
  Brain,
  Star,
  Bot,
  ChevronLeft,
  ChevronRight,
  Clock,
  Repeat,
  Play,
  Edit3,
  Link2,
  FileText,
  Command,
  Search,
  RefreshCw,
  Cloud,
  CloudOff,
  Inbox,
  Lock,
} from 'lucide-react';
import { getUserEntitlements, isDateWithinHistoryLimit } from '@/lib/plans';
import confetti from 'canvas-confetti';
import {
  doesTaskApplyOnDate,
  formatRecurrenceLabel,
  isTaskOverdue,
  sanitizeExternalUrl,
} from '@/lib/taskUtils';
import { TaskSmartCapture } from '@/components/tasks/TaskSmartCapture';
import { TaskFocusModal } from '@/components/tasks/TaskFocusModal';
import { TaskDetailModal } from '@/components/tasks/TaskDetailModal';
import { TaskTimeBlockingView } from '@/components/tasks/TaskTimeBlockingView';
import { TaskKanbanView } from '@/components/tasks/TaskKanbanView';
import { TaskCommandPalette, TasksScope, TasksViewMode } from '@/components/tasks/TaskCommandPalette';

const WEEKDAY_SHORT = [
  { id: 0, label: 'Dom' },
  { id: 1, label: 'Seg' },
  { id: 2, label: 'Ter' },
  { id: 3, label: 'Qua' },
  { id: 4, label: 'Qui' },
  { id: 5, label: 'Sex' },
  { id: 6, label: 'Sáb' },
];

export default function TasksPage() {
  const location = useLocation();
  const {
    tasks,
    addTask,
    updateTask,
    removeTask,
    addSubTask,
    toggleTask,
    updateTaskProgress,
    toggleSubTask,
    logTaskFocusMinutes,
    rescheduleOverdueTasks,
    profile,
    showPremiumModal,
  } = useAppStore();

  const entitlements = getUserEntitlements(profile);

  const smartInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [viewMode, setViewMode] = useState<TasksViewMode>('list');
  const [activeScope, setActiveScope] = useState<TasksScope>('today');
  const [categoryFilter, setCategoryFilter] = useState<'all' | TaskCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<Date>(() => new Date());
  const [calendarViewDate, setCalendarViewDate] = useState<Date>(() => new Date());

  // Modals & Overlays
  const [showAddForm, setShowAddForm] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [showStuckModal, setShowStuckModal] = useState(false);
  const [focusTask, setFocusTask] = useState<Task | null>(null);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Advanced Create Form Fields
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskCategory, setNewTaskCategory] = useState<TaskCategory>('routine');
  const [newTaskMode, setNewTaskMode] = useState<'dated' | 'inbox' | 'long_term'>('dated');
  const [newTaskPriority, setNewTaskPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [newScheduledTime, setNewScheduledTime] = useState('');
  const [newDurationMinutes, setNewDurationMinutes] = useState(45);
  const [newRecurrenceType, setNewRecurrenceType] = useState<TaskRecurrenceType>('none');
  const [newWeekdays, setNewWeekdays] = useState<number[]>([1, 3, 5]);
  const [newMonthDay, setNewMonthDay] = useState(10);
  const [newIntervalDays, setNewIntervalDays] = useState(7);
  const [hasTarget, setHasTarget] = useState(false);
  const [targetAmount, setTargetAmount] = useState<number>(0);
  const [targetUnit, setTargetUnit] = useState('');
  const [subTasks, setSubTasks] = useState<{ title: string }[]>([]);
  const [newSubTask, setNewSubTask] = useState('');

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Auto-focus capture bar when opened via PWA shortcut /tasks?new=1
  useEffect(() => {
    if (location.search.includes('new=1')) {
      const timer = setTimeout(() => {
        smartInputRef.current?.focus();
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [location.search]);

  const showNotice = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((cur) => (cur === msg ? null : cur));
    }, 3500);
  }, []);

  const getLocalDateStr = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  const todayStr = getLocalDateStr(new Date());
  const selectedStr = getLocalDateStr(selectedCalendarDate);

  const todaysTasks = useMemo(
    () => tasks.filter((t) => doesTaskApplyOnDate(t, selectedStr)),
    [tasks, selectedStr]
  );

  const inboxTasks = useMemo(
    () => tasks.filter((t) => t.date === 'inbox' && !t.isLongTerm),
    [tasks]
  );

  const longTermTasks = useMemo(
    () => tasks.filter((t) => t.isLongTerm || t.date === 'long_term'),
    [tasks]
  );

  const overdueTasks = useMemo(
    () => tasks.filter((t) => isTaskOverdue(t, todayStr)),
    [tasks, todayStr]
  );

  const scopeBaseTasks = useMemo(() => {
    if (activeScope === 'inbox') return inboxTasks;
    if (activeScope === 'long_term') return longTermTasks;
    if (activeScope === 'all') return tasks;
    return todaysTasks;
  }, [activeScope, inboxTasks, longTermTasks, tasks, todaysTasks]);

  const scopedTasks = useMemo(() => {
    return scopeBaseTasks.filter((t) => {
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        if (!t.title.toLowerCase().includes(q) && !(t.notes || '').toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [scopeBaseTasks, categoryFilter, searchQuery]);

  const calendarDays = useMemo(() => {
    const year = calendarViewDate.getFullYear();
    const month = calendarViewDate.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDayIndex = new Date(year, month, 1).getDay();
    const prevMonthDays = new Date(year, month, 0).getDate();

    const days: {
      dayNumber: number;
      isCurrentMonth: boolean;
      isToday: boolean;
      isSelected: boolean;
      date: Date;
    }[] = [];

    for (let i = firstDayIndex - 1; i >= 0; i--) {
      const d = new Date(year, month - 1, prevMonthDays - i);
      const dStr = getLocalDateStr(d);
      days.push({
        dayNumber: prevMonthDays - i,
        isCurrentMonth: false,
        isToday: dStr === todayStr,
        isSelected: dStr === selectedStr,
        date: d,
      });
    }

    for (let i = 1; i <= daysInMonth; i++) {
      const d = new Date(year, month, i);
      const dStr = getLocalDateStr(d);
      days.push({
        dayNumber: i,
        isCurrentMonth: true,
        isToday: dStr === todayStr,
        isSelected: dStr === selectedStr,
        date: d,
      });
    }

    const totalSlots = Math.ceil(days.length / 7) * 7;
    let nextPos = 1;
    while (days.length < totalSlots) {
      const d = new Date(year, month + 1, nextPos);
      const dStr = getLocalDateStr(d);
      days.push({
        dayNumber: nextPos++,
        isCurrentMonth: false,
        isToday: dStr === todayStr,
        isSelected: dStr === selectedStr,
        date: d,
      });
    }

    return days;
  }, [calendarViewDate, todayStr, selectedStr]);

  const handleSelectCalendarDate = useCallback(
    (date: Date) => {
      const targetStr = getLocalDateStr(date);
      if (!isDateWithinHistoryLimit(targetStr, entitlements)) {
        showPremiumModal(
          `O Plano Base mantém histórico de ${entitlements.historyDaysLimit} dias. Assine o Evolux Orbit (R$ 9/ano) para acessar todo o histórico.`
        );
        return;
      }
      setSelectedCalendarDate(date);
      setCalendarViewDate(new Date(date.getFullYear(), date.getMonth(), 1));
      if (activeScope === 'inbox' || activeScope === 'long_term') {
        setActiveScope('today');
      }
    },
    [activeScope, entitlements, showPremiumModal]
  );

  const completedTodayCount = todaysTasks.filter((t) => t.completed).length;
  const dailyProgressPct =
    todaysTasks.length > 0 ? Math.round((completedTodayCount / todaysTasks.length) * 100) : 0;
  const totalFocusMinutesToday = todaysTasks.reduce((acc, t) => acc + (t.focusMinutesSpent || 0), 0);

  const canCreateDailyTask = useCallback(
    (isLongTermFlag?: boolean, dateValue?: string) => {
      if (isLongTermFlag && !entitlements.canUseLongTermGoals) {
        showPremiumModal('Metas de Longo Prazo estão disponíveis a partir do Evolux Orbit (R$ 9/ano).');
        return false;
      }
      if (
        entitlements.maxDailyTasks !== Infinity &&
        todaysTasks.length >= entitlements.maxDailyTasks &&
        !isLongTermFlag &&
        dateValue !== 'inbox'
      ) {
        showPremiumModal(
          `O Plano Base é limitado a ${entitlements.maxDailyTasks} tarefas por dia. Assine o Orbit (R$ 9/ano) para missões ilimitadas.`
        );
        return false;
      }
      return true;
    },
    [entitlements.canUseLongTermGoals, entitlements.maxDailyTasks, todaysTasks.length, showPremiumModal]
  );

  const handleCreateFromCapture = (draft: Partial<Task>): boolean => {
    if (!canCreateDailyTask(draft.isLongTerm, draft.date)) return false;
    addTask(draft);
    showNotice(`Tarefa adicionada${draft.scheduledTime ? ` às ${draft.scheduledTime}` : ''}.`);
    return true;
  };

  const handleBatchCreate = (drafts: Partial<Task>[]) => {
    let added = 0;
    for (const d of drafts) {
      if (
        entitlements.maxDailyTasks !== Infinity &&
        todaysTasks.length + added >= entitlements.maxDailyTasks &&
        d.date !== 'inbox'
      ) {
        showPremiumModal(
          `O Plano Base é limitado a ${entitlements.maxDailyTasks} tarefas por dia. Assine o Orbit (R$ 9/ano) para missões ilimitadas.`
        );
        break;
      }
      addTask(d);
      added += 1;
    }
    if (added > 0) showNotice(`${added} tarefa(s) importada(s) da mensagem.`);
  };

  const handleSwitchView = useCallback(
    (mode: TasksViewMode) => {
      if (mode === 'kanban' && !entitlements.canUseKanban) {
        showPremiumModal('O Quadro Kanban está disponível a partir do Evolux Orbit (R$ 9/ano).');
        return;
      }
      if (mode === 'schedule' && !entitlements.canUseTimeBlocking) {
        showPremiumModal('A Agenda & Time Blocking (.ICS) está disponível a partir do Evolux Orbit (R$ 9/ano).');
        return;
      }
      setViewMode(mode);
    },
    [entitlements.canUseKanban, entitlements.canUseTimeBlocking, showPremiumModal]
  );

  const handleSwitchScope = useCallback(
    (scope: TasksScope) => {
      if (scope === 'long_term' && !entitlements.canUseLongTermGoals) {
        showPremiumModal('Metas de Longo Prazo estão disponíveis a partir do Evolux Orbit (R$ 9/ano).');
        return;
      }
      setActiveScope(scope);
    },
    [entitlements.canUseLongTermGoals, showPremiumModal]
  );

  const handleStartFocus = useCallback(
    (task: Task) => {
      if (!entitlements.canUseFocusMode) {
        showPremiumModal('O Modo Foco Pomodoro integrado está disponível a partir do Evolux Orbit (R$ 9/ano).');
        return;
      }
      setFocusTask(task);
    },
    [entitlements.canUseFocusMode, showPremiumModal]
  );

  const handleOpenAIImport = useCallback(() => {
    if (!entitlements.canExtractTasksAI) {
      showPremiumModal(
        'A extração automática de tarefas via IA está disponível a partir do Evolux Orbit (R$ 9/ano).'
      );
      return;
    }
    setShowImportModal(true);
  }, [entitlements.canExtractTasksAI, showPremiumModal]);

  const handleAdvancedSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;

    const isLongTerm = newTaskMode === 'long_term';
    const targetDate = isLongTerm ? 'long_term' : newTaskMode === 'inbox' ? 'inbox' : selectedStr;

    if (!canCreateDailyTask(isLongTerm, targetDate)) return;

    let xp = 10;
    if (newTaskCategory === 'workout') xp = 30;
    else if (newTaskCategory === 'finance') xp = 20;
    else if (newTaskCategory === 'goal') xp = 40;
    if (isLongTerm) xp = 100;
    if (newTaskPriority === 'high') xp += 10;

    const isRecurring = !isLongTerm && newTaskMode === 'dated' && newRecurrenceType !== 'none';

    addTask({
      title: newTaskTitle.trim(),
      category: newTaskCategory,
      priority: newTaskPriority,
      xpReward: xp,
      date: targetDate,
      isLongTerm,
      isRecurring,
      recurrenceType: isRecurring ? newRecurrenceType : 'none',
      recurrenceWeekdays: newRecurrenceType === 'weekly' ? newWeekdays : undefined,
      recurrenceMonthDay: newRecurrenceType === 'monthly' ? newMonthDay : undefined,
      recurrenceIntervalDays: newRecurrenceType === 'after_completion' ? newIntervalDays : undefined,
      baseDate: newTaskMode === 'dated' ? selectedStr : undefined,
      scheduledTime: newTaskMode === 'dated' && newScheduledTime ? newScheduledTime : undefined,
      durationMinutes: newTaskMode === 'dated' && newScheduledTime ? newDurationMinutes : undefined,
      targetAmount: hasTarget && targetAmount > 0 ? targetAmount : undefined,
      unit: hasTarget && targetUnit ? targetUnit : undefined,
      subTasks:
        subTasks.length > 0
          ? subTasks.map((st) => ({
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              title: st.title,
              completed: false,
            }))
          : undefined,
    });

    setNewTaskTitle('');
    setShowAddForm(false);
    setHasTarget(false);
    setTargetAmount(0);
    setTargetUnit('');
    setSubTasks([]);
    setNewScheduledTime('');
    setNewRecurrenceType('none');
    showNotice('Missão criada com sucesso.');
  };

  const handleToggle = (task: Task) => {
    const willComplete = !task.completed;
    toggleTask(task.id);

    if (willComplete && task.recurrenceType === 'after_completion') {
      const days = task.recurrenceIntervalDays || 7;
      showNotice(`Concluída! Próxima repetição agendada para daqui a ${days} dia(s).`);
      return;
    }

    if (willComplete) {
      const remaining = todaysTasks.filter((t) => !t.completed && t.id !== task.id).length;
      if (remaining === 0 && todaysTasks.length > 0) {
        confetti({
          particleCount: 140,
          spread: 80,
          origin: { y: 0.6 },
          colors: ['#00f0ff', '#b026ff', '#ffffff', '#ff007f'],
        });
      }
    }
  };

  const handleRescheduleOverdue = useCallback(() => {
    const moved = rescheduleOverdueTasks(todayStr);
    if (moved > 0) {
      setSelectedCalendarDate(new Date());
      showNotice(`${moved} tarefa(s) atrasada(s) reagendada(s) para hoje.`);
    }
  }, [rescheduleOverdueTasks, todayStr, showNotice]);

  // Global keyboard shortcuts inside /tasks
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCommandPalette((v) => !v);
        return;
      }

      if (e.key === 'Escape') {
        setShowCommandPalette(false);
        setShowStuckModal(false);
        setShowImportModal(false);
        setEditingTask(null);
        setFocusTask(null);
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (isTyping || showCommandPalette || focusTask || editingTask) return;

      const k = e.key.toLowerCase();
      if (k === 'c' || k === 'n') {
        e.preventDefault();
        smartInputRef.current?.focus();
      } else if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === '1') {
        handleSwitchView('list');
      } else if (e.key === '2') {
        handleSwitchView('kanban');
      } else if (e.key === '3') {
        handleSwitchView('schedule');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showCommandPalette, focusTask, editingTask, handleSwitchView]);

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) return 'Bom dia';
    if (hour >= 12 && hour < 18) return 'Boa tarde';
    return 'Boa noite';
  };

  const getCategoryConfig = (cat?: TaskCategory) => {
    switch (cat) {
      case 'workout':
        return { icon: <Dumbbell size={16} />, color: 'text-amber-400', bg: 'bg-amber-500/10', label: 'Saúde Física' };
      case 'finance':
        return { icon: <Wallet size={16} />, color: 'text-emerald-400', bg: 'bg-emerald-500/10', label: 'Finanças' };
      case 'goal':
        return { icon: <Brain size={16} />, color: 'text-purple-400', bg: 'bg-purple-500/15', label: 'Mentalidade' };
      case 'routine':
        return { icon: <Star size={16} />, color: 'text-neon-blue', bg: 'bg-neon-blue/10', label: 'Prioridade' };
      default:
        return { icon: <Activity size={16} />, color: 'text-text-primary', bg: 'bg-text-primary/10', label: 'Trabalho / Geral' };
    }
  };

  const userName = profile?.name?.split(' ')[0] || 'Evoluner';

  // Keep live task reference for Focus / Edit modals
  const activeFocusTask = focusTask ? tasks.find((t) => t.id === focusTask.id) || focusTask : null;

  return (
    <div className="min-h-[100dvh] bg-background pb-safe-nav relative overflow-x-clip">
      <Header title="Tarefas" subtitle="Missões diárias, foco e agenda." />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 space-y-5">
        {/* Greeting above Calendar */}
        <div>
          <h2 className="text-xl sm:text-2xl font-display font-bold text-text-primary">
            {getGreeting()}, <span className="text-neon-blue">{userName}</span>
          </h2>
          <p className="text-xs sm:text-sm text-text-secondary mt-1">
            Central de execução: linguagem natural, time blocking e modo foco integrado.
          </p>
        </div>

        {/* Full Interactive Monthly Calendar */}
        <section
          data-tour="tasks-calendar"
          aria-label="Calendário Completo"
          className="bg-surface border border-surface-light rounded-2xl p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-bold text-text-primary capitalize">
              {calendarViewDate.toLocaleString('pt-BR', { month: 'long', year: 'numeric' })}
            </h3>
            <div className="flex items-center gap-1.5">
              {selectedStr !== todayStr && (
                <button
                  type="button"
                  onClick={() => handleSelectCalendarDate(new Date())}
                  className="px-2.5 py-1.5 rounded-lg bg-neon-blue/15 text-neon-blue text-[11px] font-bold hover:bg-neon-blue hover:text-black transition-colors whitespace-nowrap"
                >
                  Hoje
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  setCalendarViewDate(
                    new Date(calendarViewDate.getFullYear(), calendarViewDate.getMonth() - 1, 1)
                  )
                }
                aria-label="Mês anterior"
                className="w-8 h-8 rounded-lg bg-background border border-surface-light hover:border-text-primary/20 flex items-center justify-center text-text-primary"
              >
                <ChevronLeft size={15} />
              </button>
              <button
                type="button"
                onClick={() =>
                  setCalendarViewDate(
                    new Date(calendarViewDate.getFullYear(), calendarViewDate.getMonth() + 1, 1)
                  )
                }
                aria-label="Próximo mês"
                className="w-8 h-8 rounded-lg bg-background border border-surface-light hover:border-text-primary/20 flex items-center justify-center text-text-primary"
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-text-secondary">
            {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {calendarDays.map((day, idx) => {
              const dayStr = getLocalDateStr(day.date);
              const dayTasks = tasks.filter((t) => doesTaskApplyOnDate(t, dayStr));
              const hasTasks = dayTasks.length > 0;
              const allCompleted = hasTasks && dayTasks.every((t) => t.completed);
              const withinLimit = isDateWithinHistoryLimit(dayStr, entitlements);

              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSelectCalendarDate(day.date)}
                  className={`h-9 sm:h-10 w-full rounded-xl text-xs font-mono tabular-nums flex flex-col items-center justify-center relative transition-colors cursor-pointer ${
                    !withinLimit
                      ? 'text-text-secondary/25 hover:bg-background/30 cursor-not-allowed'
                      : day.isSelected
                        ? 'bg-amber-500 text-black font-bold shadow-sm'
                        : day.isToday
                          ? 'bg-neon-blue text-black font-bold'
                          : day.isCurrentMonth
                            ? 'text-text-primary hover:bg-background'
                            : 'text-text-secondary/35 hover:bg-background/50'
                  }`}
                >
                  <span className={hasTasks ? '-mt-0.5 leading-none' : 'leading-none'}>{day.dayNumber}</span>
                  {hasTasks && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full absolute bottom-1 ${
                        day.isSelected || day.isToday
                          ? 'bg-black/80'
                          : allCompleted
                            ? 'bg-emerald-500'
                            : 'bg-neon-purple'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-secondary pt-2 border-t border-surface-light">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>Concluído</span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-neon-purple">
                <span className="h-2 w-2 rounded-full bg-neon-purple" />
                <span>Planejado</span>
              </span>
            </div>
            <span className="font-mono tabular-nums">
              {selectedCalendarDate.toLocaleDateString('pt-BR')} · {todaysTasks.filter((t) => !t.completed).length} pendente(s) · {completedTodayCount} feita(s)
            </span>
          </div>
        </section>

        {/* Action Strip below Calendar */}
        <div data-tour="tasks-actions" className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold ${
              isOnline
                ? 'bg-surface border-surface-light text-text-secondary'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
            }`}
          >
            {isOnline ? <Cloud size={14} className="text-emerald-400" /> : <CloudOff size={14} />}
            {isOnline ? 'Nuvem ativa' : 'Offline (salvo local)'}
          </span>

          <button
            type="button"
            onClick={() => setShowCommandPalette(true)}
            className="px-3.5 py-2 rounded-xl bg-surface border border-surface-light hover:border-neon-blue/40 text-xs font-semibold text-text-primary flex items-center gap-2 min-h-[40px] whitespace-nowrap"
          >
            <Command size={14} className="text-neon-blue" />
            <span>Comandos</span>
            <kbd className="hidden sm:inline text-[10px] font-mono bg-background border border-surface-light px-1.5 py-0.5 rounded text-text-secondary">
              ⌘K
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => setShowStuckModal(true)}
            className="px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/35 hover:bg-amber-500/20 text-amber-400 text-xs font-bold flex items-center gap-1.5 min-h-[40px] whitespace-nowrap"
          >
            <AlertTriangle size={14} /> Estou Travado
          </button>
        </div>

        {/* AI Daily Reflection + 4 KPI Strip + Smart Capture */}
        <section className="space-y-4">
          <div className="bg-surface border border-surface-light rounded-2xl p-4 flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center shrink-0">
              <Bot size={20} className="text-purple-400" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-purple-400">
                Reflexão IA Evolux
              </p>
              <p className="text-xs sm:text-sm text-text-primary font-medium mt-1 leading-relaxed">
                {todaysTasks.length === 0
                  ? 'Sem missões para esta data. Digite abaixo ou puxe itens da sua Inbox.'
                  : todaysTasks.every((t) => t.completed)
                    ? 'Todas as missões deste dia foram concluídas. Excelente consistência.'
                    : `${todaysTasks.filter((t) => !t.completed).length} missão(ões) pendente(s) para ${
                        selectedStr === todayStr
                          ? 'hoje'
                          : selectedCalendarDate.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
                      }. Use o Modo Foco para liquidar uma por vez.`}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-surface border border-surface-light rounded-2xl p-3.5 flex flex-col justify-between">
              <span className="text-[11px] text-text-secondary font-medium">Progresso Dia</span>
              <span className="text-xl font-bold font-mono tabular-nums text-neon-blue mt-1">
                {dailyProgressPct}%
              </span>
            </div>
            <div className="bg-surface border border-surface-light rounded-2xl p-3.5 flex flex-col justify-between">
              <span className="text-[11px] text-text-secondary font-medium">Ofensiva</span>
              <span className="text-xl font-bold font-mono tabular-nums text-amber-400 mt-1">
                {profile?.streak || 0}d
              </span>
            </div>
            <div className="bg-surface border border-surface-light rounded-2xl p-3.5 flex flex-col justify-between">
              <span className="text-[11px] text-text-secondary font-medium">Foco Dia</span>
              <span className="text-xl font-bold font-mono tabular-nums text-emerald-400 mt-1">
                {totalFocusMinutesToday}m
              </span>
            </div>
            <div className="bg-surface border border-surface-light rounded-2xl p-3.5 flex flex-col justify-between">
              <span className="text-[11px] text-text-secondary font-medium">Poder (XP)</span>
              <span className="text-xl font-bold font-mono tabular-nums text-text-primary mt-1">
                {(profile?.xp || 0).toLocaleString('pt-BR')}
              </span>
            </div>
          </div>

          {/* Zero-Friction Natural Language Capture */}
          <div data-tour="tasks-capture">
            <TaskSmartCapture
              selectedDateStr={selectedStr}
              inputRef={smartInputRef}
              onCreateTask={handleCreateFromCapture}
              onCreateBatch={handleBatchCreate}
              onOpenAdvancedModal={() => setShowAddForm((v) => !v)}
              showImportModal={showImportModal}
              setShowImportModal={setShowImportModal}
            />
          </div>
        </section>

        {/* Toast feedback */}
        {toastMessage && (
          <div className="bg-neon-blue/10 border border-neon-blue/30 text-neon-blue text-xs font-semibold px-4 py-2.5 rounded-xl flex items-center justify-between">
            <span>{toastMessage}</span>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              aria-label="Fechar aviso"
              className="p-1"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* Collapsible Advanced Creation Form */}
        <AnimatePresence>
          {showAddForm && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <form
                onSubmit={handleAdvancedSubmit}
                className="bg-surface p-5 rounded-3xl border border-surface-light space-y-4 shadow-xl"
              >
                <div className="flex items-center justify-between border-b border-surface-light pb-3">
                  <h2 className="text-sm font-bold text-text-primary">Criação Completa de Tarefa</h2>
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="p-1.5 text-text-secondary hover:text-text-primary"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'dated', label: 'Agendada (Data)', locked: false },
                      { id: 'inbox', label: 'Inbox (Sem Data)', locked: false },
                      { id: 'long_term', label: 'Meta Longo Prazo', locked: !entitlements.canUseLongTermGoals },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        if (m.locked) {
                          showPremiumModal(
                            'Metas de Longo Prazo estão disponíveis a partir do Evolux Orbit (R$ 9/ano).'
                          );
                          return;
                        }
                        setNewTaskMode(m.id);
                      }}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        newTaskMode === m.id
                          ? 'bg-neon-blue text-black border-neon-blue'
                          : 'bg-background border-surface-light text-text-secondary'
                      }`}
                    >
                      <span>{m.label}</span>
                      {m.locked && <Lock size={11} className="opacity-75" />}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-6">
                    <label className="text-xs text-text-secondary block mb-1">Título</label>
                    <input
                      type="text"
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                      placeholder="Ex: Revisar contratos, Beber 2000 ml..."
                      className="w-full bg-background border border-surface-light rounded-xl px-3.5 py-2.5 text-sm text-text-primary focus:outline-none focus:border-neon-blue"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="text-xs text-text-secondary block mb-1">Categoria</label>
                    <select
                      value={newTaskCategory}
                      onChange={(e) => setNewTaskCategory(e.target.value as TaskCategory)}
                      className="w-full bg-background border border-surface-light rounded-xl px-3 py-2.5 text-xs font-semibold text-text-primary min-h-[42px]"
                    >
                      <option value="routine">Prioridade</option>
                      <option value="workout">Saúde Física</option>
                      <option value="finance">Finanças</option>
                      <option value="goal">Mentalidade</option>
                      <option value="custom">Trabalho / Geral</option>
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="text-xs text-text-secondary block mb-1">Prioridade</label>
                    <select
                      value={newTaskPriority}
                      onChange={(e) => setNewTaskPriority(e.target.value as 'low' | 'medium' | 'high')}
                      className="w-full bg-background border border-surface-light rounded-xl px-3 py-2.5 text-xs font-semibold text-text-primary min-h-[42px]"
                    >
                      <option value="high">Alta</option>
                      <option value="medium">Média</option>
                      <option value="low">Baixa</option>
                    </select>
                  </div>
                </div>

                {newTaskMode === 'dated' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-background/60 p-3.5 rounded-2xl border border-surface-light">
                    <div>
                      <label className="text-xs text-text-secondary block mb-1">Horário (Time Block)</label>
                      <input
                        type="time"
                        value={newScheduledTime}
                        onChange={(e) => setNewScheduledTime(e.target.value)}
                        className="w-full bg-surface border border-surface-light rounded-xl px-3 py-2 text-xs font-mono text-text-primary"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-text-secondary block mb-1">Duração</label>
                      <select
                        value={newDurationMinutes}
                        onChange={(e) => setNewDurationMinutes(Number(e.target.value))}
                        className="w-full bg-surface border border-surface-light rounded-xl px-3 py-2 text-xs text-text-primary"
                      >
                        <option value={15}>15 min</option>
                        <option value={30}>30 min</option>
                        <option value={45}>45 min</option>
                        <option value={60}>1 hora</option>
                        <option value={90}>1h 30m</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-text-secondary block mb-1">Repetição</label>
                      <select
                        value={newRecurrenceType}
                        onChange={(e) => setNewRecurrenceType(e.target.value as TaskRecurrenceType)}
                        className="w-full bg-surface border border-surface-light rounded-xl px-3 py-2 text-xs text-text-primary"
                      >
                        <option value="none">Única</option>
                        <option value="daily">Diária</option>
                        <option value="weekly">Semanal</option>
                        <option value="monthly">Mensal</option>
                        <option value="after_completion">Após concluir</option>
                      </select>
                    </div>

                    {newRecurrenceType === 'weekly' && (
                      <div className="sm:col-span-3 flex flex-wrap gap-1.5 pt-1">
                        {WEEKDAY_SHORT.map((wd) => {
                          const active = newWeekdays.includes(wd.id);
                          return (
                            <button
                              key={wd.id}
                              type="button"
                              onClick={() =>
                                setNewWeekdays((prev) =>
                                  active ? (prev.length > 1 ? prev.filter((x) => x !== wd.id) : prev) : [...prev, wd.id]
                                )
                              }
                              className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                                active
                                  ? 'bg-neon-purple text-white border-neon-purple'
                                  : 'bg-surface border-surface-light text-text-secondary'
                              }`}
                            >
                              {wd.label}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {newRecurrenceType === 'monthly' && (
                      <div className="sm:col-span-3 flex items-center gap-2 text-xs text-text-secondary">
                        <span>Todo dia</span>
                        <input
                          type="number"
                          min={1}
                          max={31}
                          value={newMonthDay}
                          onChange={(e) => setNewMonthDay(Math.min(31, Math.max(1, Number(e.target.value) || 1)))}
                          className="w-16 bg-surface border border-surface-light rounded-lg px-2 py-1 text-center font-mono text-text-primary"
                        />
                        <span>do mês</span>
                      </div>
                    )}

                    {newRecurrenceType === 'after_completion' && (
                      <div className="sm:col-span-3 flex items-center gap-2 text-xs text-text-secondary">
                        <span>Repetir</span>
                        <input
                          type="number"
                          min={1}
                          max={365}
                          value={newIntervalDays}
                          onChange={(e) => setNewIntervalDays(Math.max(1, Number(e.target.value) || 7))}
                          className="w-16 bg-surface border border-surface-light rounded-lg px-2 py-1 text-center font-mono text-text-primary"
                        />
                        <span>dia(s) após concluir</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Target + Subtasks */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="bg-background/60 p-3.5 rounded-2xl border border-surface-light space-y-2.5">
                    <label className="flex items-center gap-2 text-xs font-bold text-text-primary cursor-pointer">
                      <input
                        type="checkbox"
                        checked={hasTarget}
                        onChange={(e) => setHasTarget(e.target.checked)}
                        className="accent-neon-blue w-4 h-4"
                      />
                      Meta Quantitativa (ex: 2000 ml, 5 km)
                    </label>
                    {hasTarget && (
                      <div className="flex gap-2">
                        <input
                          type="number"
                          min={1}
                          value={targetAmount || ''}
                          onChange={(e) => setTargetAmount(parseInt(e.target.value, 10) || 0)}
                          placeholder="Qtd"
                          className="w-1/2 bg-surface border border-surface-light rounded-xl px-3 py-2 text-xs text-text-primary"
                        />
                        <input
                          type="text"
                          value={targetUnit}
                          onChange={(e) => setTargetUnit(e.target.value)}
                          placeholder="Unidade (ml, pág)"
                          className="w-1/2 bg-surface border border-surface-light rounded-xl px-3 py-2 text-xs text-text-primary"
                        />
                      </div>
                    )}
                  </div>

                  <div className="bg-background/60 p-3.5 rounded-2xl border border-surface-light space-y-2">
                    <label className="text-xs font-bold text-text-primary block">Subtarefas (Micropassos)</label>
                    {subTasks.length > 0 && (
                      <div className="space-y-1">
                        {subTasks.map((st, idx) => (
                          <div key={idx} className="flex items-center justify-between text-xs bg-surface px-2.5 py-1.5 rounded-lg">
                            <span>{st.title}</span>
                            <button
                              type="button"
                              onClick={() => setSubTasks(subTasks.filter((_, i) => i !== idx))}
                              className="text-red-400"
                            >
                              <X size={13} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newSubTask}
                        onChange={(e) => setNewSubTask(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && newSubTask.trim()) {
                            e.preventDefault();
                            setSubTasks([...subTasks, { title: newSubTask.trim() }]);
                            setNewSubTask('');
                          }
                        }}
                        placeholder="Adicionar micropasso..."
                        className="flex-1 bg-surface border border-surface-light rounded-xl px-3 py-2 text-xs text-text-primary"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (newSubTask.trim()) {
                            setSubTasks([...subTasks, { title: newSubTask.trim() }]);
                            setNewSubTask('');
                          }
                        }}
                        className="px-3 rounded-xl bg-surface border border-surface-light text-text-primary hover:border-neon-purple"
                      >
                        <PlusCircle size={16} />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="px-4 py-2.5 rounded-xl bg-background border border-surface-light text-xs font-semibold text-text-secondary"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={!newTaskTitle.trim() || (hasTarget && targetAmount <= 0)}
                    className="px-6 py-2.5 rounded-xl bg-neon-blue text-black font-bold text-xs uppercase tracking-wider disabled:opacity-40"
                  >
                    Salvar Missão
                  </button>
                </div>
              </form>
            </motion.div>
          )}
        </AnimatePresence>

        {/* View Mode + Scope + Category Sub-Tabs */}
        <section className="space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* View Mode Switcher */}
            <div data-tour="tasks-views" className="w-full md:w-auto flex bg-surface border border-surface-light rounded-2xl p-1 hide-scrollbar overflow-x-auto">
              {(
                [
                  { id: 'list', label: 'Lista', icon: LayoutList, locked: false },
                  { id: 'kanban', label: 'Kanban', icon: Kanban, locked: !entitlements.canUseKanban },
                  { id: 'schedule', label: 'Agenda', icon: CalendarClock, locked: !entitlements.canUseTimeBlocking },
                ] as const
              ).map((mode) => {
                const Icon = mode.icon;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => handleSwitchView(mode.id)}
                    className={`flex-1 md:flex-initial px-4 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer ${
                      viewMode === mode.id
                        ? 'bg-neon-blue text-black'
                        : 'text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    <Icon size={15} />
                    <span>{mode.label}</span>
                    {mode.locked && <Lock size={11} className="opacity-75" />}
                  </button>
                );
              })}
            </div>

            {/* Search Input */}
            {viewMode !== 'schedule' && (
              <div className="relative w-full md:w-64">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary pointer-events-none"
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filtrar tarefas... (/)"
                  className="w-full bg-surface border border-surface-light rounded-xl pl-8 pr-8 py-2 text-xs text-text-primary placeholder:text-text-secondary focus:outline-none focus:border-neon-blue min-h-[40px]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Limpar busca"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-secondary hover:text-text-primary"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Scope Sub-Tabs & Category Sub-Tabs (Always cleanly separated) */}
          {viewMode !== 'schedule' && (
            <div className="space-y-2.5">
              {/* Row 1: Scope Sub-Tabs */}
              <div className="flex gap-2 overflow-x-auto sm:flex-wrap hide-scrollbar pb-0.5">
                {(
                  [
                    {
                      id: 'today',
                      label:
                        selectedStr === todayStr
                          ? `Hoje (${todaysTasks.length})`
                          : `Dia ${selectedCalendarDate.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} (${todaysTasks.length})`,
                      locked: false,
                    },
                    { id: 'inbox', label: `Inbox (${inboxTasks.length})`, locked: false },
                    {
                      id: 'long_term',
                      label: `Longo Prazo (${longTermTasks.length})`,
                      locked: !entitlements.canUseLongTermGoals,
                    },
                    { id: 'all', label: `Todas (${tasks.length})`, locked: false },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleSwitchScope(s.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors min-h-[40px] cursor-pointer ${
                      activeScope === s.id
                        ? 'bg-text-primary text-background border-text-primary'
                        : 'bg-surface border-surface-light text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    <span>{s.label}</span>
                    {s.locked && <Lock size={11} className="opacity-75" />}
                  </button>
                ))}
              </div>

              {/* Row 2: Category / Area Sub-Tabs */}
              <div className="flex gap-2 overflow-x-auto sm:flex-wrap hide-scrollbar pb-0.5">
                {(
                  [
                    { id: 'all', label: 'Geral', activeClass: 'bg-surface-light text-text-primary border-text-primary/30' },
                    { id: 'routine', label: 'Máxima', activeClass: 'bg-neon-blue text-black border-neon-blue' },
                    { id: 'goal', label: 'Mental', activeClass: 'bg-purple-600 text-white border-purple-500' },
                    { id: 'workout', label: 'Físico', activeClass: 'bg-amber-500 text-black border-amber-500' },
                    { id: 'finance', label: 'Finanças', activeClass: 'bg-emerald-500 text-black border-emerald-500' },
                    { id: 'custom', label: 'Trabalho', activeClass: 'bg-sky-500 text-black border-sky-500' },
                  ] as const
                ).map((cat) => {
                  const catCount =
                    cat.id === 'all'
                      ? scopeBaseTasks.length
                      : scopeBaseTasks.filter((t) => t.category === cat.id).length;
                  const isActive = categoryFilter === cat.id;

                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryFilter(cat.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 border transition-colors min-h-[38px] flex items-center gap-1.5 ${
                        isActive
                          ? cat.activeClass
                          : 'bg-background border-surface-light text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      <span>{cat.label}</span>
                      <span className={`font-mono tabular-nums text-[11px] ${isActive ? 'opacity-80' : 'opacity-60'}`}>
                        {catCount}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Overdue Tasks Smart Reschedule Alert */}
        {overdueTasks.length > 0 && viewMode !== 'schedule' && (
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <AlertTriangle size={18} className="text-amber-400 shrink-0" />
              <div>
                <p className="text-xs font-bold text-text-primary">
                  Você tem {overdueTasks.length} tarefa(s) atrasada(s) de dias anteriores
                </p>
                <p className="text-[11px] text-text-secondary">
                  Reagende tudo para hoje em um clique e mantenha seu plano sob controle.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRescheduleOverdue}
              className="px-4 py-2 rounded-xl bg-amber-500 text-black font-bold text-xs flex items-center gap-1.5 hover:bg-amber-400 whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <RefreshCw size={14} /> Mover Atrasadas para Hoje
            </button>
          </div>
        )}

        {/* MAIN VIEWPORT */}
        {viewMode === 'schedule' ? (
          <TaskTimeBlockingView
            tasks={tasks}
            selectedDate={selectedCalendarDate}
            onSelectDate={handleSelectCalendarDate}
            onScheduleTask={(taskId, dateStr, hourStr, dur) => {
              updateTask(taskId, {
                date: dateStr,
                isLongTerm: false,
                scheduledTime: hourStr,
                durationMinutes: dur || 45,
              });
              showNotice(`Bloco reservado para ${hourStr}.`);
            }}
            onUnscheduleTime={(taskId) => {
              updateTask(taskId, { scheduledTime: undefined });
            }}
            onToggleTask={handleToggle}
            onStartFocus={handleStartFocus}
            onInspectTask={(t) => setEditingTask(t)}
            overdueCount={overdueTasks.length}
            onRescheduleOverdue={handleRescheduleOverdue}
          />
        ) : viewMode === 'kanban' ? (
          <TaskKanbanView
            tasks={scopedTasks}
            onMoveStatus={(task, targetStatus: TaskStatusColumn) => {
              if (targetStatus === 'done' && !task.completed) {
                handleToggle(task);
              } else if (targetStatus !== 'done' && task.completed) {
                toggleTask(task.id);
                updateTask(task.id, { status: targetStatus });
              } else {
                updateTask(task.id, { status: targetStatus });
              }
            }}
            onStartFocus={handleStartFocus}
            onInspectTask={(t) => setEditingTask(t)}
          />
        ) : (
          /* LIST VIEW */
          <section className="space-y-3">
            {scopedTasks.length === 0 ? (
              <div className="py-14 bg-surface/40 border border-dashed border-surface-light rounded-3xl text-center space-y-3 px-4">
                {activeScope === 'inbox' ? (
                  <Inbox size={36} className="mx-auto text-text-secondary/40" />
                ) : (
                  <Target size={36} className="mx-auto text-text-secondary/40" />
                )}
                <div>
                  <p className="font-bold text-sm text-text-primary">
                    {activeScope === 'inbox' ? 'Inbox limpa' : 'Nenhuma tarefa neste filtro'}
                  </p>
                  <p className="text-xs text-text-secondary max-w-sm mx-auto mt-1">
                    {activeScope === 'inbox'
                      ? 'Use #inbox ou "sem data" na barra rápida para capturar ideias sem compromisso.'
                      : 'Digite uma missão acima ou pressione C no teclado para criar instantaneamente.'}
                  </p>
                </div>
              </div>
            ) : (
              scopedTasks.map((task) => {
                const config = getCategoryConfig(task.category);
                const recLabel = formatRecurrenceLabel(task);
                const subDone = task.subTasks?.filter((s) => s.completed).length || 0;
                const subTotal = task.subTasks?.length || 0;

                return (
                  <div
                    key={task.id}
                    className={`p-4 rounded-2xl border transition-colors ${
                      task.completed
                        ? 'bg-surface/50 border-surface-light opacity-65'
                        : task.priority === 'high'
                          ? 'bg-surface border-amber-500/35'
                          : 'bg-surface border-surface-light hover:border-text-primary/20'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3.5 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => handleToggle(task)}
                          aria-label={task.completed ? 'Reabrir tarefa' : 'Concluir tarefa'}
                          className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors border ${
                            task.completed
                              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                              : `${config.bg} border-surface-light ${config.color}`
                          }`}
                        >
                          {task.completed ? <CheckCircle2 size={20} /> : config.icon}
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-text-secondary">
                            <span className={`font-semibold ${config.color}`}>{config.label}</span>
                            {task.priority === 'high' && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-amber-400 font-semibold">Alta prioridade</span>
                              </>
                            )}
                            {task.scheduledTime && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums text-neon-blue inline-flex items-center gap-1">
                                  <Clock size={11} /> {task.scheduledTime} ({task.durationMinutes || 45}m)
                                </span>
                              </>
                            )}
                            {recLabel && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1 text-purple-400">
                                  <Repeat size={11} /> {recLabel}
                                </span>
                              </>
                            )}
                            {(task.focusMinutesSpent || 0) > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums text-emerald-400">
                                  {task.focusMinutesSpent}m foco
                                </span>
                              </>
                            )}
                          </div>

                          <p
                            className={`text-sm sm:text-base font-bold mt-1 leading-snug ${
                              task.completed ? 'line-through text-text-secondary' : 'text-text-primary'
                            }`}
                          >
                            {task.title}
                          </p>

                          {task.notes && (
                            <p className="text-xs text-text-secondary mt-1 flex items-center gap-1.5 line-clamp-1">
                              <FileText size={12} className="shrink-0" /> {task.notes}
                            </p>
                          )}

                          {task.links && task.links.length > 0 && (
                            <div className="flex flex-wrap gap-3 mt-1.5">
                              {task.links.map((lk) => {
                                const safe = sanitizeExternalUrl(lk.url);
                                if (!safe) return null;
                                return (
                                  <a
                                    key={lk.id}
                                    href={safe}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[11px] text-neon-blue hover:underline inline-flex items-center gap-1"
                                  >
                                    <Link2 size={11} /> {lk.label}
                                  </a>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Right Actions */}
                      <div className="flex items-center justify-end gap-2 shrink-0">
                        <span className="text-xs font-mono tabular-nums text-text-secondary mr-1">
                          +{task.xpReward || 10} XP
                        </span>
                        {!task.completed && (
                          <button
                            type="button"
                            onClick={() => handleStartFocus(task)}
                            className="px-3 py-2 rounded-xl bg-neon-blue/15 border border-neon-blue/30 text-neon-blue text-xs font-bold flex items-center gap-1.5 hover:bg-neon-blue hover:text-black transition-colors min-h-[40px] whitespace-nowrap cursor-pointer"
                          >
                            <Play size={13} />
                            <span>Focar</span>
                            {!entitlements.canUseFocusMode && <Lock size={11} className="opacity-75" />}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setEditingTask(task)}
                          aria-label="Editar tarefa e subtarefas"
                          className="min-w-[40px] min-h-[40px] rounded-xl bg-background border border-surface-light text-text-secondary hover:text-text-primary flex items-center justify-center"
                        >
                          <Edit3 size={15} />
                        </button>
                      </div>
                    </div>

                    {/* Target Progress */}
                    {task.targetAmount && !task.subTasks?.length && (
                      <div className="mt-3 pt-3 border-t border-surface-light">
                        <div className="flex justify-between items-center text-xs mb-1.5 font-mono tabular-nums">
                          <span className="text-text-secondary">
                            Progresso: {task.currentAmount || 0} / {task.targetAmount} {task.unit}
                          </span>
                          <span className="font-bold text-neon-blue">
                            {Math.round(((task.currentAmount || 0) / task.targetAmount) * 100)}%
                          </span>
                        </div>
                        <div className="flex gap-2 items-center">
                          <div className="flex-1 h-2.5 bg-background rounded-full overflow-hidden border border-surface-light">
                            <div
                              className="h-full bg-neon-blue transition-all"
                              style={{
                                width: `${Math.min(
                                  100,
                                  Math.max(0, ((task.currentAmount || 0) / task.targetAmount) * 100)
                                )}%`,
                              }}
                            />
                          </div>
                          {!task.completed && (
                            <button
                              type="button"
                              onClick={() =>
                                updateTaskProgress(task.id, Math.max(1, Math.round(task.targetAmount! * 0.25)))
                              }
                              aria-label="Incrementar progresso"
                              className="min-w-[36px] min-h-[36px] flex items-center justify-center bg-neon-blue/15 text-neon-blue rounded-lg border border-neon-blue/30 hover:bg-neon-blue hover:text-black transition-colors"
                            >
                              <Plus size={15} />
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Subtasks Checklist */}
                    {subTotal > 0 && (
                      <div className="mt-3 pt-3 border-t border-surface-light space-y-1.5">
                        <p className="text-[11px] font-semibold text-text-secondary font-mono tabular-nums mb-1">
                          Subtarefas ({subDone}/{subTotal})
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {task.subTasks!.map((st) => (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => toggleSubTask(task.id, st.id)}
                              className={`flex items-center gap-2.5 p-2.5 rounded-xl text-left border transition-colors ${
                                st.completed
                                  ? 'bg-background/40 border-transparent opacity-60'
                                  : 'bg-background border-surface-light hover:border-neon-purple/40'
                              }`}
                            >
                              <div
                                className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                                  st.completed
                                    ? 'bg-emerald-400 border-emerald-400 text-black'
                                    : 'border-text-secondary'
                                }`}
                              >
                                {st.completed && <CheckCircle2 size={11} />}
                              </div>
                              <span
                                className={`text-xs truncate ${
                                  st.completed ? 'line-through text-text-secondary' : 'text-text-primary'
                                }`}
                              >
                                {st.title}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </section>
        )}

        {/* Quiet keyboard shortcut legend on desktop */}
        <p className="hidden md:block text-[11px] text-text-secondary text-center pt-2 font-mono">
          Atalhos: C nova tarefa · / filtrar · 1 Lista · 2 Kanban · 3 Agenda · ⌘K comandos rápidos
        </p>
      </main>

      {/* Anti-Procrastination Modal ("Estou Travado") */}
      <AnimatePresence>
        {showStuckModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-background/90 z-[120] flex items-center justify-center p-4 backdrop-blur-md"
            onClick={() => setShowStuckModal(false)}
          >
            <motion.div
              initial={{ scale: 0.94, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.94, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-surface border border-surface-light w-full max-w-sm rounded-3xl p-6 text-center shadow-2xl space-y-5"
            >
              <Bot size={36} className="text-purple-400 mx-auto" />
              <div>
                <h3 className="text-lg font-display font-bold text-text-primary">Quebrando a Inércia</h3>
                <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                  Escolha uma ação imediata para destravar seu dia sem sobrecarga mental.
                </p>
              </div>

              <div className="space-y-2.5 text-left">
                <button
                  type="button"
                  onClick={() => {
                    const firstPending = todaysTasks.find((t) => !t.completed);
                    setShowStuckModal(false);
                    if (firstPending) {
                      handleStartFocus(firstPending);
                    } else if (canCreateDailyTask(false, selectedStr)) {
                      addTask({
                        title: 'Focar 5 minutos na maior prioridade',
                        category: 'routine',
                        xpReward: 40,
                        date: selectedStr,
                      });
                      showNotice('Missão de 5 minutos criada!');
                    }
                  }}
                  className="w-full bg-purple-500/15 border border-purple-500/35 text-purple-400 font-bold px-4 py-3 rounded-xl hover:bg-purple-600 hover:text-white transition-colors text-xs uppercase tracking-wider flex justify-between items-center min-h-[44px] cursor-pointer"
                >
                  <span>Regra dos 5 Minutos (Iniciar Foco)</span>
                  {entitlements.canUseFocusMode ? <Zap size={15} /> : <Lock size={14} />}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowStuckModal(false);
                    setShowAddForm(true);
                    setNewTaskMode(entitlements.canUseLongTermGoals ? 'long_term' : 'dated');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="w-full bg-background border border-surface-light text-text-primary font-bold px-4 py-3 rounded-xl hover:border-text-primary/30 transition-colors text-xs uppercase tracking-wider flex justify-between items-center min-h-[44px] cursor-pointer"
                >
                  <span>Quebrar em Micropassos</span>
                  <LayoutList size={15} />
                </button>

                {overdueTasks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      handleRescheduleOverdue();
                      setShowStuckModal(false);
                    }}
                    className="w-full bg-amber-500/15 border border-amber-500/35 text-amber-400 font-bold px-4 py-3 rounded-xl hover:bg-amber-500 hover:text-black transition-colors text-xs uppercase tracking-wider flex justify-between items-center min-h-[44px]"
                  >
                    <span>Reagendar {overdueTasks.length} Atrasada(s)</span>
                    <RefreshCw size={15} />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowStuckModal(false)}
                className="text-xs text-text-secondary hover:text-text-primary font-semibold py-2"
              >
                Voltar às tarefas
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Integrated Pomodoro / Focus Mode Modal */}
      {activeFocusTask && (
        <TaskFocusModal
          key={activeFocusTask.id}
          task={activeFocusTask}
          onClose={() => setFocusTask(null)}
          onLogMinutes={logTaskFocusMinutes}
          onCompleteTask={handleToggle}
          onToggleSubTask={toggleSubTask}
          onAddSubTask={addSubTask}
        />
      )}

      {/* Task Details / Edit Modal */}
      {editingTask && (
        <TaskDetailModal
          key={editingTask.id}
          task={editingTask}
          onClose={() => setEditingTask(null)}
          onSave={(id, updates) => {
            updateTask(id, updates);
            showNotice('Alterações salvas.');
          }}
          onDelete={(id) => {
            removeTask(id);
            showNotice('Tarefa removida.');
          }}
          onStartFocus={handleStartFocus}
        />
      )}

      {/* Cmd/Ctrl + K Command Palette */}
      <TaskCommandPalette
        open={showCommandPalette}
        onClose={() => setShowCommandPalette(false)}
        tasks={tasks}
        onSwitchView={handleSwitchView}
        onSwitchScope={handleSwitchScope}
        onFocusQuickInput={() => smartInputRef.current?.focus()}
        onOpenAIExtract={handleOpenAIImport}
        onRescheduleOverdue={handleRescheduleOverdue}
        onStartFocus={handleStartFocus}
        onInspectTask={(t) => setEditingTask(t)}
      />

      <BottomNav />
    </div>
  );
}

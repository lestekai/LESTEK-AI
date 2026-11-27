'use client';

import { useState, useMemo } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  GripVertical,
  Play,
  RefreshCw,
  X,
  CheckCircle2,
  Edit3,
} from 'lucide-react';
import { Task, getLocalDateStr } from '@/lib/store';
import { addDaysToDateStr, doesTaskApplyOnDate, exportTasksToICS } from '@/lib/taskUtils';

interface TaskTimeBlockingViewProps {
  tasks: Task[];
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  onScheduleTask: (taskId: string, dateStr: string, hourStr: string, durationMinutes?: number) => void;
  onUnscheduleTime: (taskId: string) => void;
  onToggleTask: (task: Task) => void;
  onStartFocus: (task: Task) => void;
  onInspectTask: (task: Task) => void;
  overdueCount: number;
  onRescheduleOverdue: () => void;
}

const HOURS = Array.from({ length: 17 }, (_, i) => i + 6); // 06:00 to 22:00

export function TaskTimeBlockingView({
  tasks,
  selectedDate,
  onSelectDate,
  onScheduleTask,
  onUnscheduleTime,
  onToggleTask,
  onStartFocus,
  onInspectTask,
  overdueCount,
  onRescheduleOverdue,
}: TaskTimeBlockingViewProps) {
  const [showMonthGrid, setShowMonthGrid] = useState(false);
  const [monthCursor, setMonthCursor] = useState<Date>(selectedDate);
  const [dragTaskId, setDragTaskId] = useState<string | null>(null);
  const [hoverHour, setHoverHour] = useState<number | null>(null);
  const [mobileScheduleTaskId, setMobileScheduleTaskId] = useState<string | null>(null);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);

  const selectedStr = getLocalDateStr(selectedDate);
  const todayStr = getLocalDateStr(new Date());

  // 7-day strip centered around selectedDate
  const weekDays = useMemo(() => {
    const startOfWeek = new Date(selectedDate);
    startOfWeek.setDate(selectedDate.getDate() - selectedDate.getDay());
    return Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(startOfWeek.getFullYear(), startOfWeek.getMonth(), startOfWeek.getDate() + idx);
      return d;
    });
  }, [selectedDate]);

  const calendarDays = useMemo(() => {
    const year = monthCursor.getFullYear();
    const month = monthCursor.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDayIndex = new Date(year, month, 1).getDay();
    const prevMonthDays = new Date(year, month, 0).getDate();

    const days: { dayNumber: number; isCurrentMonth: boolean; date: Date }[] = [];
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      days.push({
        dayNumber: prevMonthDays - i,
        isCurrentMonth: false,
        date: new Date(year, month - 1, prevMonthDays - i),
      });
    }
    for (let i = 1; i <= daysInMonth; i++) {
      days.push({
        dayNumber: i,
        isCurrentMonth: true,
        date: new Date(year, month, i),
      });
    }
    const totalSlots = Math.ceil(days.length / 7) * 7;
    let nextDay = 1;
    while (days.length < totalSlots) {
      days.push({
        dayNumber: nextDay++,
        isCurrentMonth: false,
        date: new Date(year, month + 1, nextDay - 1),
      });
    }
    return days;
  }, [monthCursor]);

  const dayTasks = useMemo(
    () => tasks.filter((t) => doesTaskApplyOnDate(t, selectedStr)),
    [tasks, selectedStr]
  );

  const scheduledByHour = useMemo(() => {
    const map = new Map<number, Task[]>();
    for (const h of HOURS) map.set(h, []);
    for (const t of dayTasks) {
      if (!t.scheduledTime) continue;
      const hourNum = parseInt(t.scheduledTime.split(':')[0], 10);
      if (hourNum >= 6 && hourNum <= 22) {
        map.get(hourNum)?.push(t);
      }
    }
    return map;
  }, [dayTasks]);

  const unscheduledTray = useMemo(() => {
    const todayNoTime = dayTasks.filter((t) => !t.scheduledTime && !t.completed);
    const inboxTasks = tasks.filter((t) => t.date === 'inbox' && !t.completed && !t.isLongTerm);
    return { todayNoTime, inboxTasks };
  }, [dayTasks, tasks]);

  const handleDropOnHour = (hour: number) => {
    if (!dragTaskId) return;
    const hourStr = `${String(hour).padStart(2, '0')}:00`;
    onScheduleTask(dragTaskId, selectedStr, hourStr);
    setDragTaskId(null);
    setHoverHour(null);
  };

  const handleExportICS = () => {
    const ok = exportTasksToICS(tasks);
    setExportFeedback(
      ok
        ? 'Arquivo .ics baixado! Abra no Google Agenda, Apple Calendar ou Outlook.'
        : 'Nenhuma tarefa pendente com data para exportar.'
    );
    setTimeout(() => setExportFeedback(null), 4000);
  };

  return (
    <div className="space-y-5">
      {/* Date Navigation & Actions Strip */}
      <div className="bg-surface border border-surface-light rounded-2xl p-4 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSelectDate(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate() - 7))}
              aria-label="Semana anterior"
              className="min-w-[40px] min-h-[40px] rounded-xl bg-background border border-surface-light flex items-center justify-center text-text-secondary hover:text-text-primary"
            >
              <ChevronLeft size={16} />
            </button>

            <button
              type="button"
              onClick={() => {
                setMonthCursor(selectedDate);
                setShowMonthGrid((v) => !v);
              }}
              className="px-3.5 py-2 rounded-xl bg-background border border-surface-light text-xs font-bold text-text-primary capitalize flex items-center gap-2 min-h-[40px]"
            >
              <Calendar size={14} className="text-neon-blue" />
              {selectedDate.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}
            </button>

            <button
              type="button"
              onClick={() => onSelectDate(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate() + 7))}
              aria-label="Próxima semana"
              className="min-w-[40px] min-h-[40px] rounded-xl bg-background border border-surface-light flex items-center justify-center text-text-secondary hover:text-text-primary"
            >
              <ChevronRight size={16} />
            </button>

            {selectedStr !== todayStr && (
              <button
                type="button"
                onClick={() => onSelectDate(new Date())}
                className="px-3 py-2 rounded-xl bg-neon-blue/10 text-neon-blue border border-neon-blue/30 text-xs font-bold min-h-[40px] whitespace-nowrap"
              >
                Hoje
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {overdueCount > 0 && (
              <button
                type="button"
                onClick={onRescheduleOverdue}
                className="px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-400 text-xs font-bold flex items-center gap-1.5 hover:bg-amber-500/25 min-h-[40px] whitespace-nowrap"
              >
                <RefreshCw size={14} /> Reagendar {overdueCount} Atrasada(s) para Hoje
              </button>
            )}

            <button
              type="button"
              onClick={handleExportICS}
              className="px-3.5 py-2 rounded-xl bg-background border border-surface-light hover:border-neon-blue/40 text-xs font-semibold text-text-primary flex items-center gap-1.5 min-h-[40px] whitespace-nowrap"
            >
              <Download size={14} className="text-neon-blue" /> Exportar Agenda (.ics)
            </button>
          </div>
        </div>

        {exportFeedback && (
          <p className="text-xs text-neon-blue bg-neon-blue/10 border border-neon-blue/25 rounded-xl px-3 py-2">
            {exportFeedback}
          </p>
        )}

        {/* Horizontal 7-Day Scroller */}
        <div className="grid grid-cols-7 gap-1.5">
          {weekDays.map((d) => {
            const dStr = getLocalDateStr(d);
            const isSelected = dStr === selectedStr;
            const isToday = dStr === todayStr;
            const dayCount = tasks.filter((t) => doesTaskApplyOnDate(t, dStr) && !t.completed).length;

            return (
              <button
                key={dStr}
                type="button"
                onClick={() => onSelectDate(d)}
                className={`py-2.5 px-1 rounded-xl border flex flex-col items-center justify-center transition-colors min-h-[60px] ${
                  isSelected
                    ? 'bg-neon-blue text-black border-neon-blue font-bold'
                    : isToday
                      ? 'bg-neon-blue/10 border-neon-blue/40 text-text-primary'
                      : 'bg-background border-surface-light text-text-secondary hover:text-text-primary'
                }`}
              >
                <span className="text-[10px] uppercase tracking-wider">
                  {d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}
                </span>
                <span className="text-sm font-bold font-mono tabular-nums mt-0.5">{d.getDate()}</span>
                {dayCount > 0 && (
                  <span
                    className={`text-[10px] font-mono tabular-nums mt-0.5 ${
                      isSelected ? 'text-black/80' : 'text-amber-400'
                    }`}
                  >
                    {dayCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Collapsible Full Month Grid */}
        {showMonthGrid && (
          <div className="pt-3 border-t border-surface-light space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold capitalize text-text-primary">
                {monthCursor.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setMonthCursor(new Date(monthCursor.getFullYear(), monthCursor.getMonth() - 1, 1))
                  }
                  className="p-2 rounded-lg bg-background border border-surface-light text-text-primary"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setMonthCursor(new Date(monthCursor.getFullYear(), monthCursor.getMonth() + 1, 1))
                  }
                  className="p-2 rounded-lg bg-background border border-surface-light text-text-primary"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-text-secondary">
              {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((l, idx) => (
                <div key={idx}>{l}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {calendarDays.map((cell, idx) => {
                const cStr = getLocalDateStr(cell.date);
                const isSel = cStr === selectedStr;
                const hasItems = tasks.some((t) => doesTaskApplyOnDate(t, cStr));
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      onSelectDate(cell.date);
                      setShowMonthGrid(false);
                    }}
                    className={`h-9 rounded-lg text-xs font-mono tabular-nums flex flex-col items-center justify-center transition-colors ${
                      isSel
                        ? 'bg-neon-blue text-black font-bold'
                        : cell.isCurrentMonth
                          ? 'text-text-primary hover:bg-background'
                          : 'text-text-secondary/35'
                    }`}
                  >
                    <span>{cell.dayNumber}</span>
                    {hasItems && !isSel && <span className="w-1 h-1 rounded-full bg-amber-400" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Main Split: Unscheduled Drawer + Hourly Time Blocks */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Unscheduled / Inbox Tray */}
        <div className="lg:col-span-4 bg-surface border border-surface-light rounded-2xl p-4 space-y-4">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary">
              Arrastar para a Agenda
            </h3>
            <p className="text-[11px] text-text-secondary mt-0.5">
              Arraste uma tarefa para um horário ao lado ou toque em &quot;Agendar&quot;.
            </p>
          </div>

          {unscheduledTray.todayNoTime.length === 0 && unscheduledTray.inboxTasks.length === 0 ? (
            <p className="text-xs text-text-secondary py-6 text-center bg-background/50 rounded-xl border border-dashed border-surface-light">
              Todas as tarefas pendentes já possuem bloco de horário.
            </p>
          ) : (
            <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
              {[...unscheduledTray.todayNoTime, ...unscheduledTray.inboxTasks].map((task) => {
                const isPickingMobile = mobileScheduleTaskId === task.id;
                return (
                  <div
                    key={task.id}
                    draggable
                    onDragStart={() => setDragTaskId(task.id)}
                    onDragEnd={() => {
                      setDragTaskId(null);
                      setHoverHour(null);
                    }}
                    className="p-3 rounded-xl bg-background border border-surface-light hover:border-neon-blue/40 cursor-grab active:cursor-grabbing space-y-2"
                  >
                    <div className="flex items-start gap-2">
                      <GripVertical size={15} className="text-text-secondary shrink-0 mt-0.5" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-text-primary leading-snug">{task.title}</p>
                        <p className="text-[11px] text-text-secondary mt-0.5">
                          {task.date === 'inbox' ? 'Inbox (Sem data)' : 'Para este dia'} ·{' '}
                          {task.durationMinutes || 30}m
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setMobileScheduleTaskId(isPickingMobile ? null : task.id)
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-surface border border-surface-light text-[11px] font-semibold text-neon-blue hover:border-neon-blue/50 flex items-center gap-1"
                      >
                        <Clock size={12} /> Agendar horário
                      </button>
                      <button
                        type="button"
                        onClick={() => onInspectTask(task)}
                        className="text-[11px] text-text-secondary hover:text-text-primary px-2 py-1"
                      >
                        Editar
                      </button>
                    </div>

                    {isPickingMobile && (
                      <div className="grid grid-cols-4 gap-1 pt-1 border-t border-surface-light">
                        {[8, 9, 10, 11, 14, 15, 16, 19].map((hr) => (
                          <button
                            key={hr}
                            type="button"
                            onClick={() => {
                              onScheduleTask(task.id, selectedStr, `${String(hr).padStart(2, '0')}:00`);
                              setMobileScheduleTaskId(null);
                            }}
                            className="py-1.5 rounded-lg bg-surface text-[11px] font-mono text-text-primary hover:bg-neon-blue hover:text-black"
                          >
                            {String(hr).padStart(2, '0')}h
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Hourly Timeline */}
        <div className="lg:col-span-8 bg-surface border border-surface-light rounded-2xl p-4 space-y-2">
          <div className="flex items-center justify-between pb-2 border-b border-surface-light">
            <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary">
              Blocos de Tempo · {selectedDate.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })}
            </h3>
            <span className="text-[11px] font-mono tabular-nums text-text-secondary">
              {dayTasks.filter((t) => Boolean(t.scheduledTime)).length} bloco(s) agendado(s)
            </span>
          </div>

          <div className="divide-y divide-surface-light/60">
            {HOURS.map((hour) => {
              const slotTasks = scheduledByHour.get(hour) || [];
              const hourLabel = `${String(hour).padStart(2, '0')}:00`;
              const isDropTarget = hoverHour === hour;

              return (
                <div
                  key={hour}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (hoverHour !== hour) setHoverHour(hour);
                  }}
                  onDragLeave={() => {
                    if (hoverHour === hour) setHoverHour(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleDropOnHour(hour);
                  }}
                  className={`flex items-stretch gap-3 py-2 px-2 rounded-xl transition-colors min-h-[56px] ${
                    isDropTarget ? 'bg-neon-blue/10 ring-1 ring-neon-blue/50' : ''
                  }`}
                >
                  <span className="w-12 shrink-0 text-xs font-mono tabular-nums text-text-secondary pt-1">
                    {hourLabel}
                  </span>

                  <div className="flex-1 space-y-1.5">
                    {slotTasks.length === 0 ? (
                      <div className="h-full min-h-[40px] flex items-center text-[11px] text-text-secondary/40">
                        {isDropTarget ? 'Soltar tarefa neste horário' : 'Disponível'}
                      </div>
                    ) : (
                      slotTasks.map((task) => (
                        <div
                          key={task.id}
                          draggable
                          onDragStart={() => setDragTaskId(task.id)}
                          className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                            task.completed
                              ? 'bg-background/50 border-surface-light opacity-60'
                              : 'bg-neon-blue/10 border-neon-blue/40'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => onToggleTask(task)}
                              aria-label="Concluir tarefa"
                              className="shrink-0 text-text-secondary hover:text-emerald-400"
                            >
                              <CheckCircle2
                                size={17}
                                className={task.completed ? 'text-emerald-400' : ''}
                              />
                            </button>
                            <div className="min-w-0">
                              <p
                                className={`text-xs font-bold truncate ${
                                  task.completed ? 'line-through text-text-secondary' : 'text-text-primary'
                                }`}
                              >
                                {task.title}
                              </p>
                              <p className="text-[11px] font-mono tabular-nums text-text-secondary">
                                {task.scheduledTime} · {task.durationMinutes || 45} min
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {!task.completed && (
                              <button
                                type="button"
                                onClick={() => onStartFocus(task)}
                                aria-label="Iniciar foco"
                                className="p-2 rounded-lg bg-neon-blue text-black hover:bg-neon-blue/90"
                              >
                                <Play size={13} />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onInspectTask(task)}
                              aria-label="Editar tarefa"
                              className="p-2 rounded-lg bg-background border border-surface-light text-text-secondary hover:text-text-primary"
                            >
                              <Edit3 size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onUnscheduleTime(task.id)}
                              aria-label="Remover horário"
                              className="p-2 rounded-lg bg-background border border-surface-light text-text-secondary hover:text-red-400"
                            >
                              <X size={13} />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Next day quick tip */}
      <div className="text-right text-[11px] text-text-secondary">
        Dica: arraste tarefas entre horários ou avance para{' '}
        <button
          type="button"
          onClick={() => {
            const nextStr = addDaysToDateStr(selectedStr, 1);
            const [y, m, d] = nextStr.split('-').map(Number);
            onSelectDate(new Date(y, (m || 1) - 1, d || 1));
          }}
          className="text-neon-blue underline font-medium"
        >
          amanhã
        </button>
        .
      </div>
    </div>
  );
}

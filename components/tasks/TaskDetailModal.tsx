'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Plus,
  Trash2,
  Link2,
  ExternalLink,
  CheckCircle2,
  Clock,
  Repeat,
  FileText,
  Play,
  Lock,
} from 'lucide-react';
import { Task, TaskCategory, TaskLink, TaskRecurrenceType, useAppStore } from '@/lib/store';
import { getUserEntitlements } from '@/lib/plans';
import { sanitizeExternalUrl } from '@/lib/taskUtils';

interface TaskDetailModalProps {
  task: Task | null;
  onClose: () => void;
  onSave: (id: string, updates: Partial<Task>) => void;
  onDelete: (id: string) => void;
  onStartFocus: (task: Task) => void;
}

const WEEKDAYS = [
  { id: 0, label: 'Dom' },
  { id: 1, label: 'Seg' },
  { id: 2, label: 'Ter' },
  { id: 3, label: 'Qua' },
  { id: 4, label: 'Qui' },
  { id: 5, label: 'Sex' },
  { id: 6, label: 'Sáb' },
];

export function TaskDetailModal({
  task,
  onClose,
  onSave,
  onDelete,
  onStartFocus,
}: TaskDetailModalProps) {
  const { profile, showPremiumModal } = useAppStore();
  const entitlements = getUserEntitlements(profile);

  const [title, setTitle] = useState(task?.title || '');
  const [category, setCategory] = useState<TaskCategory>(task?.category || 'routine');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>(task?.priority || 'medium');
  const [dateMode, setDateMode] = useState<'date' | 'inbox' | 'long_term'>(
    task?.isLongTerm || task?.date === 'long_term'
      ? 'long_term'
      : task?.date === 'inbox'
        ? 'inbox'
        : 'date'
  );
  const [dateVal, setDateVal] = useState(
    task?.date && /^\d{4}-\d{2}-\d{2}$/.test(task.date)
      ? task.date
      : new Date().toISOString().split('T')[0]
  );
  const [scheduledTime, setScheduledTime] = useState(task?.scheduledTime || '');
  const [durationMinutes, setDurationMinutes] = useState<number>(task?.durationMinutes || 30);

  const [recurrenceType, setRecurrenceType] = useState<TaskRecurrenceType>(
    task?.recurrenceType || (task?.isRecurring ? 'daily' : 'none')
  );
  const [weekdays, setWeekdays] = useState<number[]>(task?.recurrenceWeekdays || [1, 3, 5]);
  const [monthDay, setMonthDay] = useState<number>(task?.recurrenceMonthDay || 10);
  const [intervalDays, setIntervalDays] = useState<number>(task?.recurrenceIntervalDays || 7);

  const [subTasks, setSubTasks] = useState(task?.subTasks || []);
  const [newSubTitle, setNewSubTitle] = useState('');

  const [notes, setNotes] = useState(task?.notes || '');
  const [links, setLinks] = useState<TaskLink[]>(task?.links || []);
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);

  if (!task) return null;

  const handleAddSub = () => {
    if (!newSubTitle.trim()) return;
    setSubTasks((prev) => [
      ...prev,
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, title: newSubTitle.trim(), completed: false },
    ]);
    setNewSubTitle('');
  };

  const handleAddLink = () => {
    const safeUrl = sanitizeExternalUrl(linkUrl);
    if (!safeUrl) {
      setLinkError('Informe uma URL válida (ex: https://exemplo.com).');
      return;
    }
    setLinkError(null);
    setLinks((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label: linkLabel.trim() || new URL(safeUrl).hostname,
        url: safeUrl,
      },
    ]);
    setLinkLabel('');
    setLinkUrl('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const finalDate =
      dateMode === 'long_term' ? 'long_term' : dateMode === 'inbox' ? 'inbox' : dateVal;
    const isLongTerm = dateMode === 'long_term';
    const isRecurring = !isLongTerm && recurrenceType !== 'none';

    onSave(task.id, {
      title: title.trim(),
      category,
      priority,
      date: finalDate,
      baseDate: !isLongTerm && finalDate !== 'inbox' ? finalDate : task.baseDate,
      isLongTerm,
      isRecurring,
      recurrenceType: isLongTerm ? 'none' : recurrenceType,
      recurrenceWeekdays: recurrenceType === 'weekly' ? weekdays : undefined,
      recurrenceMonthDay: recurrenceType === 'monthly' ? monthDay : undefined,
      recurrenceIntervalDays: recurrenceType === 'after_completion' ? intervalDays : undefined,
      scheduledTime: scheduledTime || undefined,
      durationMinutes: scheduledTime ? durationMinutes : undefined,
      subTasks,
      notes: notes.trim() || undefined,
      links,
    });
    onClose();
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-background/90 z-[120] flex items-center justify-center p-4 backdrop-blur-md"
        onClick={onClose}
      >
        <motion.div
          initial={{ scale: 0.95, y: 12 }}
          animate={{ scale: 1, y: 0 }}
          exit={{ scale: 0.95, y: 12 }}
          onClick={(e) => e.stopPropagation()}
          className="bg-surface border border-surface-light w-full max-w-xl rounded-3xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto space-y-5"
        >
          <div className="flex items-center justify-between gap-3 border-b border-surface-light pb-4">
            <div>
              <h3 className="text-base font-bold text-text-primary">Editar Tarefa & Detalhes</h3>
              <p className="text-xs text-text-secondary">
                Subtarefas, recorrência inteligente, bloco de horário, notas e links.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!entitlements.canUseFocusMode) {
                    showPremiumModal(
                      'O Modo Foco Pomodoro integrado está disponível a partir do Evolux Orbit (R$ 9/ano).'
                    );
                    return;
                  }
                  onClose();
                  onStartFocus(task);
                }}
                className="px-3 py-2 rounded-xl bg-neon-blue/15 text-neon-blue border border-neon-blue/30 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap min-h-[40px] cursor-pointer"
              >
                <Play size={13} />
                <span>Focar</span>
                {!entitlements.canUseFocusMode && <Lock size={11} className="opacity-80" />}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar edição"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-background border border-surface-light text-text-secondary hover:text-text-primary"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Title */}
            <div>
              <label className="text-xs font-semibold text-text-secondary block mb-1.5">Título</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="w-full bg-background border border-surface-light rounded-xl px-3.5 py-2.5 text-sm text-text-primary focus:outline-none focus:border-neon-blue"
              />
            </div>

            {/* Category & Priority */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-text-secondary block mb-1.5">Categoria</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as TaskCategory)}
                  className="w-full bg-background border border-surface-light rounded-xl px-3 py-2.5 text-xs font-semibold text-text-primary focus:outline-none focus:border-neon-blue min-h-[42px]"
                >
                  <option value="routine">Prioridade Máxima</option>
                  <option value="workout">Saúde Física</option>
                  <option value="finance">Finanças</option>
                  <option value="goal">Mentalidade</option>
                  <option value="custom">Trabalho / Geral</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-text-secondary block mb-1.5">Prioridade</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as 'low' | 'medium' | 'high')}
                  className="w-full bg-background border border-surface-light rounded-xl px-3 py-2.5 text-xs font-semibold text-text-primary focus:outline-none focus:border-neon-blue min-h-[42px]"
                >
                  <option value="high">Alta</option>
                  <option value="medium">Média</option>
                  <option value="low">Baixa</option>
                </select>
              </div>
            </div>

            {/* Scheduling & Time Blocking */}
            <div className="bg-background/60 border border-surface-light rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-text-primary">
                <Clock size={14} className="text-neon-blue" /> Agendamento & Time Blocking
              </div>

              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'date', label: 'Data Específica' },
                    { id: 'inbox', label: 'Inbox (Sem Data)' },
                    { id: 'long_term', label: 'Meta Longo Prazo' },
                  ] as const
                ).map((mode) => {
                  const locked = mode.id === 'long_term' && !entitlements.canUseLongTermGoals;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => {
                        if (locked) {
                          showPremiumModal(
                            'Metas de Longo Prazo estão disponíveis a partir do Evolux Orbit (R$ 9/ano).'
                          );
                          return;
                        }
                        setDateMode(mode.id);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        dateMode === mode.id
                          ? 'bg-neon-blue text-black border-neon-blue'
                          : 'bg-surface border-surface-light text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      <span>{mode.label}</span>
                      {locked && <Lock size={11} className="opacity-75" />}
                    </button>
                  );
                })}
              </div>

              {dateMode === 'date' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                  <div>
                    <label className="text-[11px] text-text-secondary block mb-1">Data</label>
                    <input
                      type="date"
                      value={dateVal}
                      onChange={(e) => setDateVal(e.target.value)}
                      className="w-full bg-surface border border-surface-light rounded-xl px-3 py-2 text-xs text-text-primary font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-text-secondary block mb-1">Horário (opcional)</label>
                    <input
                      type="time"
                      value={scheduledTime}
                      onChange={(e) => setScheduledTime(e.target.value)}
                      className="w-full bg-surface border border-surface-light rounded-xl px-3 py-2 text-xs text-text-primary font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-text-secondary block mb-1">Duração (min)</label>
                    <select
                      value={durationMinutes}
                      onChange={(e) => setDurationMinutes(Number(e.target.value))}
                      className="w-full bg-surface border border-surface-light rounded-xl px-3 py-2 text-xs text-text-primary font-mono"
                    >
                      <option value={15}>15 min</option>
                      <option value={30}>30 min</option>
                      <option value={45}>45 min</option>
                      <option value={60}>1 hora</option>
                      <option value={90}>1h 30m</option>
                      <option value={120}>2 horas</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            {/* Flexible Recurrence Rules */}
            {dateMode === 'date' && (
              <div className="bg-background/60 border border-surface-light rounded-2xl p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-text-primary">
                  <Repeat size={14} className="text-neon-purple" /> Regra de Recorrência
                </div>

                <select
                  value={recurrenceType}
                  onChange={(e) => setRecurrenceType(e.target.value as TaskRecurrenceType)}
                  className="w-full bg-surface border border-surface-light rounded-xl px-3 py-2.5 text-xs font-semibold text-text-primary"
                >
                  <option value="none">Não se repete (única)</option>
                  <option value="daily">Todos os dias</option>
                  <option value="weekly">Dias específicos da semana</option>
                  <option value="monthly">Mensal (dia fixo do mês)</option>
                  <option value="after_completion">X dias após concluir esta tarefa</option>
                </select>

                {recurrenceType === 'weekly' && (
                  <div className="flex flex-wrap gap-1.5">
                    {WEEKDAYS.map((wd) => {
                      const active = weekdays.includes(wd.id);
                      return (
                        <button
                          key={wd.id}
                          type="button"
                          onClick={() =>
                            setWeekdays((prev) =>
                              active
                                ? prev.length > 1
                                  ? prev.filter((d) => d !== wd.id)
                                  : prev
                                : [...prev, wd.id]
                            )
                          }
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border ${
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

                {recurrenceType === 'monthly' && (
                  <div className="flex items-center gap-2 text-xs text-text-secondary">
                    <span>Repetir todo dia</span>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={monthDay}
                      onChange={(e) => setMonthDay(Math.min(31, Math.max(1, Number(e.target.value) || 1)))}
                      className="w-16 bg-surface border border-surface-light rounded-lg px-2 py-1 text-center font-mono text-text-primary"
                    />
                    <span>de cada mês</span>
                  </div>
                )}

                {recurrenceType === 'after_completion' && (
                  <div className="flex items-center gap-2 text-xs text-text-secondary">
                    <span>Agendar novamente</span>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={intervalDays}
                      onChange={(e) => setIntervalDays(Math.max(1, Number(e.target.value) || 7))}
                      className="w-16 bg-surface border border-surface-light rounded-lg px-2 py-1 text-center font-mono text-text-primary"
                    />
                    <span>dia(s) após a conclusão</span>
                  </div>
                )}
              </div>
            )}

            {/* Subtasks Checklist */}
            <div className="bg-background/60 border border-surface-light rounded-2xl p-4 space-y-2.5">
              <p className="text-xs font-bold text-text-primary">Subtarefas (Checklist Interno)</p>
              <div className="space-y-1.5">
                {subTasks.map((st) => (
                  <div
                    key={st.id}
                    className="flex items-center justify-between gap-2 bg-surface px-3 py-2 rounded-xl border border-surface-light"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setSubTasks((prev) =>
                          prev.map((item) =>
                            item.id === st.id ? { ...item, completed: !item.completed } : item
                          )
                        )
                      }
                      className="flex items-center gap-2 text-left flex-1 min-w-0"
                    >
                      <CheckCircle2
                        size={15}
                        className={st.completed ? 'text-emerald-400 shrink-0' : 'text-text-secondary shrink-0'}
                      />
                      <span
                        className={`text-xs truncate ${
                          st.completed ? 'line-through text-text-secondary' : 'text-text-primary'
                        }`}
                      >
                        {st.title}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubTasks((prev) => prev.filter((item) => item.id !== st.id))}
                      aria-label="Remover subtarefa"
                      className="text-text-secondary hover:text-red-400 p-1"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newSubTitle}
                  onChange={(e) => setNewSubTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddSub();
                    }
                  }}
                  placeholder="Novo passo..."
                  className="flex-1 bg-surface border border-surface-light rounded-xl px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-neon-purple"
                />
                <button
                  type="button"
                  onClick={handleAddSub}
                  className="px-3 py-2 rounded-xl bg-surface border border-surface-light text-xs font-semibold text-text-primary hover:border-neon-purple/50 flex items-center gap-1"
                >
                  <Plus size={14} /> Passo
                </button>
              </div>
            </div>

            {/* Notes & Links */}
            <div className="bg-background/60 border border-surface-light rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-text-primary">
                <FileText size={14} className="text-emerald-400" /> Notas & Links de Apoio
              </div>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Anotações, contexto ou pauta..."
                className="w-full bg-surface border border-surface-light rounded-xl p-3 text-xs text-text-primary focus:outline-none focus:border-neon-blue"
              />

              {links.length > 0 && (
                <div className="space-y-1.5">
                  {links.map((lk) => (
                    <div
                      key={lk.id}
                      className="flex items-center justify-between gap-2 bg-surface px-3 py-2 rounded-xl border border-surface-light"
                    >
                      <a
                        href={lk.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-neon-blue hover:underline flex items-center gap-1.5 truncate"
                      >
                        <ExternalLink size={12} /> {lk.label}
                      </a>
                      <button
                        type="button"
                        onClick={() => setLinks((prev) => prev.filter((item) => item.id !== lk.id))}
                        aria-label="Remover link"
                        className="text-text-secondary hover:text-red-400 p-1"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={linkLabel}
                  onChange={(e) => setLinkLabel(e.target.value)}
                  placeholder="Nome do link"
                  className="sm:col-span-4 bg-surface border border-surface-light rounded-xl px-3 py-2 text-xs text-text-primary"
                />
                <input
                  type="text"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://..."
                  className="sm:col-span-6 bg-surface border border-surface-light rounded-xl px-3 py-2 text-xs text-text-primary"
                />
                <button
                  type="button"
                  onClick={handleAddLink}
                  className="sm:col-span-2 py-2 px-3 rounded-xl bg-surface border border-surface-light text-xs font-semibold text-text-primary hover:border-neon-blue flex items-center justify-center gap-1"
                >
                  <Link2 size={13} /> Anexar
                </button>
              </div>
              {linkError && <p className="text-[11px] text-red-400">{linkError}</p>}
            </div>

            {/* Footer Actions */}
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-surface-light">
              <button
                type="button"
                onClick={() => {
                  onDelete(task.id);
                  onClose();
                }}
                className="px-4 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-bold flex items-center gap-1.5 hover:bg-red-500/20 min-h-[44px]"
              >
                <Trash2 size={15} /> Excluir
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl bg-background border border-surface-light text-xs font-semibold text-text-secondary hover:text-text-primary min-h-[44px]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-neon-blue text-black font-bold text-xs uppercase tracking-wider min-h-[44px]"
                >
                  Salvar Alterações
                </button>
              </div>
            </div>
          </form>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

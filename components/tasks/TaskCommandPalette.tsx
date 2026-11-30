'use client';

import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  X,
  Plus,
  LayoutList,
  Kanban,
  CalendarClock,
  Inbox,
  RefreshCw,
  Play,
  Edit3,
  MessageSquareText,
} from 'lucide-react';
import { Task } from '@/lib/store';

export type TasksViewMode = 'list' | 'kanban' | 'schedule';
export type TasksScope = 'today' | 'inbox' | 'long_term' | 'all';

interface TaskCommandPaletteProps {
  open: boolean;
  onClose: () => void;
  tasks: Task[];
  onSwitchView: (mode: TasksViewMode) => void;
  onSwitchScope: (scope: TasksScope) => void;
  onFocusQuickInput: () => void;
  onOpenAIExtract: () => void;
  onRescheduleOverdue: () => void;
  onStartFocus: (task: Task) => void;
  onInspectTask: (task: Task) => void;
}

export function TaskCommandPalette({
  open,
  onClose,
  tasks,
  onSwitchView,
  onSwitchScope,
  onFocusQuickInput,
  onOpenAIExtract,
  onRescheduleOverdue,
  onStartFocus,
  onInspectTask,
}: TaskCommandPaletteProps) {
  const [query, setQuery] = useState('');

  const matchingTasks = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? tasks.filter((t) => t.title.toLowerCase().includes(q) || (t.notes || '').toLowerCase().includes(q))
      : tasks.filter((t) => !t.completed);
    return list.slice(0, 8);
  }, [tasks, query]);

  if (!open) return null;

  const actions = [
    {
      label: 'Criar nova tarefa',
      shortcut: 'C',
      icon: Plus,
      run: () => {
        onClose();
        onFocusQuickInput();
      },
    },
    {
      label: 'Extrair tarefas de WhatsApp / E-mail (IA)',
      shortcut: 'IA',
      icon: MessageSquareText,
      run: () => {
        onClose();
        onOpenAIExtract();
      },
    },
    {
      label: 'Ver em Lista',
      shortcut: '1',
      icon: LayoutList,
      run: () => {
        onSwitchView('list');
        onClose();
      },
    },
    {
      label: 'Ver Quadro Kanban',
      shortcut: '2',
      icon: Kanban,
      run: () => {
        onSwitchView('kanban');
        onClose();
      },
    },
    {
      label: 'Ver Agenda & Time Blocking',
      shortcut: '3',
      icon: CalendarClock,
      run: () => {
        onSwitchView('schedule');
        onClose();
      },
    },
    {
      label: 'Abrir Caixa de Entrada (Inbox)',
      shortcut: 'I',
      icon: Inbox,
      run: () => {
        onSwitchView('list');
        onSwitchScope('inbox');
        onClose();
      },
    },
    {
      label: 'Reagendar tarefas atrasadas para Hoje',
      shortcut: 'R',
      icon: RefreshCw,
      run: () => {
        onRescheduleOverdue();
        onClose();
      },
    },
  ];

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-background/85 z-[120] flex items-start justify-center px-safe-4 pt-[calc(var(--safe-top)+4rem)] pb-safe-6 backdrop-blur-md"
        onClick={onClose}
      >
        <motion.div
          initial={{ scale: 0.96, y: -8 }}
          animate={{ scale: 1, y: 0 }}
          exit={{ scale: 0.96, y: -8 }}
          onClick={(e) => e.stopPropagation()}
          className="bg-surface border border-surface-light w-full max-w-xl rounded-3xl shadow-2xl overflow-hidden"
        >
          <div className="flex items-center gap-3 px-4 py-3 border-b border-surface-light">
            <Search size={17} className="text-neon-blue shrink-0" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar tarefa ou comando rápido..."
              className="flex-1 bg-transparent text-sm text-text-primary placeholder:text-text-secondary focus:outline-none min-h-[40px]"
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar paleta de comandos"
              className="min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center text-text-secondary hover:text-text-primary"
            >
              <X size={17} />
            </button>
          </div>

          <div className="max-h-[65vh] overflow-y-auto p-3 space-y-4">
            {/* Commands */}
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-text-secondary px-2 mb-1.5">
                Comandos Rápidos
              </p>
              <div className="space-y-1">
                {actions.map((act) => {
                  const Icon = act.icon;
                  return (
                    <button
                      key={act.label}
                      type="button"
                      onClick={act.run}
                      className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium text-text-primary hover:bg-background transition-colors"
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon size={15} className="text-neon-blue" />
                        {act.label}
                      </span>
                      <kbd className="text-[10px] font-mono bg-background border border-surface-light px-1.5 py-0.5 rounded text-text-secondary">
                        {act.shortcut}
                      </kbd>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tasks */}
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-text-secondary px-2 mb-1.5">
                Tarefas ({matchingTasks.length})
              </p>
              {matchingTasks.length === 0 ? (
                <p className="text-xs text-text-secondary px-3 py-3">Nenhuma tarefa correspondente.</p>
              ) : (
                <div className="space-y-1">
                  {matchingTasks.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-background transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onInspectTask(t);
                        }}
                        className="flex-1 text-left min-w-0"
                      >
                        <p
                          className={`text-xs font-semibold truncate ${
                            t.completed ? 'line-through text-text-secondary' : 'text-text-primary'
                          }`}
                        >
                          {t.title}
                        </p>
                        <p className="text-[10px] text-text-secondary font-mono">
                          {t.date} {t.scheduledTime ? `· ${t.scheduledTime}` : ''}
                        </p>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        {!t.completed && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onStartFocus(t);
                            }}
                            title="Iniciar Modo Foco"
                            className="p-1.5 rounded-lg bg-neon-blue/15 text-neon-blue hover:bg-neon-blue hover:text-black"
                          >
                            <Play size={13} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onInspectTask(t);
                          }}
                          title="Editar tarefa"
                          className="p-1.5 rounded-lg bg-surface border border-surface-light text-text-secondary hover:text-text-primary"
                        >
                          <Edit3 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

'use client';

import { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Edit3,
  GripVertical,
  Play,
  ArrowLeft,
  ArrowRight,
  Repeat,
} from 'lucide-react';
import { Task, TaskStatusColumn } from '@/lib/store';
import { formatRecurrenceLabel } from '@/lib/taskUtils';

interface TaskKanbanViewProps {
  tasks: Task[];
  onMoveStatus: (task: Task, targetStatus: TaskStatusColumn) => void;
  onStartFocus: (task: Task) => void;
  onInspectTask: (task: Task) => void;
}

const COLUMNS: { id: TaskStatusColumn; title: string; subtitle: string }[] = [
  { id: 'todo', title: 'A Fazer', subtitle: 'Backlog & Inbox' },
  { id: 'doing', title: 'Em Progresso', subtitle: 'Execução ativa' },
  { id: 'done', title: 'Concluídas', subtitle: 'Finalizadas' },
];

export function TaskKanbanView({
  tasks,
  onMoveStatus,
  onStartFocus,
  onInspectTask,
}: TaskKanbanViewProps) {
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [hoverCol, setHoverCol] = useState<TaskStatusColumn | null>(null);

  const resolveColumn = (t: Task): TaskStatusColumn => {
    if (t.completed) return 'done';
    if (t.status === 'doing') return 'doing';
    return 'todo';
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
      {COLUMNS.map((col) => {
        const colTasks = tasks.filter((t) => resolveColumn(t) === col.id);
        const isHovered = hoverCol === col.id;

        return (
          <div
            key={col.id}
            onDragOver={(e) => {
              e.preventDefault();
              if (hoverCol !== col.id) setHoverCol(col.id);
            }}
            onDragLeave={() => {
              if (hoverCol === col.id) setHoverCol(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (draggedTaskId) {
                const targetTask = tasks.find((t) => t.id === draggedTaskId);
                if (targetTask) onMoveStatus(targetTask, col.id);
              }
              setDraggedTaskId(null);
              setHoverCol(null);
            }}
            className={`bg-surface border rounded-2xl p-4 space-y-3 min-h-[320px] transition-colors ${
              isHovered ? 'border-neon-blue bg-neon-blue/5' : 'border-surface-light'
            }`}
          >
            <div className="flex items-center justify-between border-b border-surface-light pb-3">
              <div>
                <h3 className="text-sm font-bold text-text-primary">{col.title}</h3>
                <p className="text-[11px] text-text-secondary">{col.subtitle}</p>
              </div>
              <span className="text-xs font-mono tabular-nums font-bold text-text-secondary bg-background border border-surface-light px-2.5 py-1 rounded-lg">
                {colTasks.length}
              </span>
            </div>

            {colTasks.length === 0 ? (
              <div className="py-10 text-center text-xs text-text-secondary border border-dashed border-surface-light rounded-xl">
                Arraste ou mova cartões para esta etapa.
              </div>
            ) : (
              <div className="space-y-2.5">
                {colTasks.map((task) => {
                  const recLabel = formatRecurrenceLabel(task);
                  const subDone = task.subTasks?.filter((s) => s.completed).length || 0;
                  const subTotal = task.subTasks?.length || 0;

                  return (
                    <div
                      key={task.id}
                      draggable
                      onDragStart={() => setDraggedTaskId(task.id)}
                      onDragEnd={() => {
                        setDraggedTaskId(null);
                        setHoverCol(null);
                      }}
                      className={`p-3.5 rounded-xl border bg-background transition-colors cursor-grab active:cursor-grabbing space-y-2.5 ${
                        task.completed
                          ? 'border-surface-light opacity-65'
                          : task.priority === 'high'
                            ? 'border-amber-500/40'
                            : 'border-surface-light hover:border-text-primary/25'
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <GripVertical size={15} className="text-text-secondary shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          <p
                            className={`text-sm font-semibold leading-snug ${
                              task.completed ? 'line-through text-text-secondary' : 'text-text-primary'
                            }`}
                          >
                            {task.title}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-text-secondary mt-1 font-mono tabular-nums">
                            <span>{task.date === 'inbox' ? 'Inbox' : task.date === 'long_term' ? 'Longo Prazo' : task.date}</span>
                            {task.scheduledTime && (
                              <span className="inline-flex items-center gap-1 text-neon-blue">
                                <Clock size={11} /> {task.scheduledTime}
                              </span>
                            )}
                            {recLabel && (
                              <span className="inline-flex items-center gap-1 text-neon-purple">
                                <Repeat size={11} /> {recLabel}
                              </span>
                            )}
                            {subTotal > 0 && (
                              <span>
                                {subDone}/{subTotal} passos
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-surface-light/70">
                        <div className="flex items-center gap-1">
                          {col.id !== 'todo' && (
                            <button
                              type="button"
                              onClick={() => onMoveStatus(task, col.id === 'done' ? 'doing' : 'todo')}
                              aria-label="Mover para coluna anterior"
                              className="p-1.5 rounded-lg bg-surface border border-surface-light text-text-secondary hover:text-text-primary"
                            >
                              <ArrowLeft size={13} />
                            </button>
                          )}
                          {col.id !== 'done' && (
                            <button
                              type="button"
                              onClick={() => onMoveStatus(task, col.id === 'todo' ? 'doing' : 'done')}
                              aria-label="Avançar para próxima coluna"
                              className="p-1.5 rounded-lg bg-surface border border-surface-light text-text-secondary hover:text-emerald-400"
                            >
                              {col.id === 'doing' ? <CheckCircle2 size={13} /> : <ArrowRight size={13} />}
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          {!task.completed && (
                            <button
                              type="button"
                              onClick={() => onStartFocus(task)}
                              className="px-2.5 py-1 rounded-lg bg-neon-blue/15 text-neon-blue text-[11px] font-bold flex items-center gap-1 hover:bg-neon-blue hover:text-black transition-colors"
                            >
                              <Play size={11} /> Focar
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onInspectTask(task)}
                            aria-label="Editar tarefa"
                            className="p-1.5 rounded-lg bg-surface border border-surface-light text-text-secondary hover:text-text-primary"
                          >
                            <Edit3 size={13} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

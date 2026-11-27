'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Play, Pause, RotateCcw, CheckCircle2, X, Plus, Clock, Zap } from 'lucide-react';
import { Task } from '@/lib/store';

interface TaskFocusModalProps {
  task: Task | null;
  onClose: () => void;
  onLogMinutes: (taskId: string, minutes: number) => void;
  onCompleteTask: (task: Task) => void;
  onToggleSubTask: (taskId: string, subTaskId: string) => void;
  onAddSubTask: (taskId: string, title: string) => void;
}

const PRESETS = [
  { label: '5m Início', seconds: 5 * 60 },
  { label: '15m Sprint', seconds: 15 * 60 },
  { label: '25m Pomodoro', seconds: 25 * 60 },
  { label: '50m Deep Work', seconds: 50 * 60 },
];

export function TaskFocusModal({
  task,
  onClose,
  onLogMinutes,
  onCompleteTask,
  onToggleSubTask,
  onAddSubTask,
}: TaskFocusModalProps) {
  const defaultSec = (task?.durationMinutes && task.durationMinutes <= 90 ? task.durationMinutes : 25) * 60;
  const [totalSeconds, setTotalSeconds] = useState(defaultSec);
  const [secondsLeft, setSecondsLeft] = useState(defaultSec);
  const [running, setRunning] = useState(false);
  const [elapsedFocusSec, setElapsedFocusSec] = useState(0);
  const [newSubTitle, setNewSubTitle] = useState('');

  useEffect(() => {
    if (!running) return;
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
      setElapsedFocusSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [running]);

  if (!task) return null;

  const commitElapsedTime = () => {
    const mins = Math.floor(elapsedFocusSec / 60);
    if (mins > 0) {
      onLogMinutes(task.id, mins);
      setElapsedFocusSec(0);
    }
  };

  const handleClose = () => {
    setRunning(false);
    commitElapsedTime();
    onClose();
  };

  const handleComplete = () => {
    setRunning(false);
    const mins = Math.max(1, Math.round(elapsedFocusSec / 60));
    if (elapsedFocusSec >= 30) {
      onLogMinutes(task.id, mins);
      setElapsedFocusSec(0);
    }
    onCompleteTask(task);
    onClose();
  };

  const selectPreset = (sec: number) => {
    setRunning(false);
    setTotalSeconds(sec);
    setSecondsLeft(sec);
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const pct = totalSeconds > 0 ? Math.round(((totalSeconds - secondsLeft) / totalSeconds) * 100) : 0;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-background/95 z-[120] flex items-center justify-center p-4 backdrop-blur-xl"
      >
        <motion.div
          initial={{ scale: 0.95, y: 12 }}
          animate={{ scale: 1, y: 0 }}
          exit={{ scale: 0.95, y: 12 }}
          className="bg-surface border border-surface-light w-full max-w-md rounded-3xl p-6 space-y-6 shadow-2xl relative"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="text-[11px] font-bold uppercase tracking-widest text-neon-blue flex items-center gap-1.5">
                <Zap size={12} /> Modo Foco Ativo
              </span>
              <h2 className="text-lg font-bold text-text-primary mt-1 leading-snug">{task.title}</h2>
              <p className="text-xs text-text-secondary font-mono tabular-nums mt-0.5">
                Tempo acumulado na tarefa: {(task.focusMinutesSpent || 0) + Math.floor(elapsedFocusSec / 60)} min
              </p>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Sair do modo foco"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-background border border-surface-light text-text-secondary hover:text-text-primary shrink-0"
            >
              <X size={18} />
            </button>
          </div>

          {/* Preset Selector */}
          <div className="grid grid-cols-4 gap-1.5 bg-background p-1 rounded-xl border border-surface-light">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => selectPreset(p.seconds)}
                className={`py-2 px-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  totalSeconds === p.seconds
                    ? 'bg-surface-light text-text-primary'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Timer Display */}
          <div className="flex flex-col items-center justify-center py-4">
            <div className="text-6xl font-black font-mono tabular-nums tracking-tight text-text-primary">
              {mm}:{ss}
            </div>
            <div className="w-full max-w-xs h-2 bg-background rounded-full overflow-hidden mt-4 border border-surface-light">
              <div
                className="h-full bg-neon-blue transition-all duration-500"
                style={{ width: `${pct}%` }}
              />
            </div>

            <div className="flex items-center gap-3 mt-6">
              <button
                type="button"
                onClick={() => setRunning((r) => !r)}
                className={`px-6 py-3 rounded-xl font-bold text-xs uppercase tracking-wider flex items-center gap-2 min-h-[44px] transition-colors ${
                  running
                    ? 'bg-amber-500 text-black hover:bg-amber-400'
                    : 'bg-neon-blue text-black hover:bg-neon-blue/90'
                }`}
              >
                {running ? <Pause size={16} /> : <Play size={16} />}
                {running ? 'Pausar' : secondsLeft === 0 ? 'Reiniciar' : 'Iniciar'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setRunning(false);
                  setSecondsLeft(totalSeconds);
                }}
                aria-label="Resetar cronômetro"
                className="min-w-[44px] min-h-[44px] rounded-xl bg-background border border-surface-light flex items-center justify-center text-text-secondary hover:text-text-primary"
              >
                <RotateCcw size={16} />
              </button>

              <button
                type="button"
                onClick={() => setSecondsLeft((s) => s + 300)}
                className="px-3 py-2.5 rounded-xl bg-background border border-surface-light text-xs font-mono font-semibold text-text-secondary hover:text-text-primary min-h-[44px] flex items-center gap-1"
              >
                <Clock size={13} /> +5m
              </button>
            </div>
          </div>

          {/* Subtasks Inside Focus Mode */}
          <div className="border-t border-surface-light pt-4 space-y-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-text-secondary">
              Micropassos ({task.subTasks?.filter((s) => s.completed).length || 0}/{task.subTasks?.length || 0})
            </p>
            <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
              {(task.subTasks || []).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onToggleSubTask(task.id, st.id)}
                  className="w-full text-left flex items-center gap-2.5 p-2.5 rounded-xl bg-background border border-surface-light hover:border-neon-purple/40 transition-colors"
                >
                  <div
                    className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                      st.completed ? 'bg-emerald-400 border-emerald-400 text-black' : 'border-text-secondary'
                    }`}
                  >
                    {st.completed && <CheckCircle2 size={11} />}
                  </div>
                  <span
                    className={`text-xs ${
                      st.completed ? 'line-through text-text-secondary' : 'text-text-primary'
                    }`}
                  >
                    {st.title}
                  </span>
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={newSubTitle}
                onChange={(e) => setNewSubTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newSubTitle.trim()) {
                    e.preventDefault();
                    onAddSubTask(task.id, newSubTitle.trim());
                    setNewSubTitle('');
                  }
                }}
                placeholder="Adicionar micropasso..."
                className="flex-1 bg-background border border-surface-light rounded-xl px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-neon-purple min-h-[40px]"
              />
              <button
                type="button"
                onClick={() => {
                  if (newSubTitle.trim()) {
                    onAddSubTask(task.id, newSubTitle.trim());
                    setNewSubTitle('');
                  }
                }}
                aria-label="Adicionar micropasso"
                className="min-w-[40px] min-h-[40px] rounded-xl bg-surface-light text-text-primary flex items-center justify-center hover:bg-neon-purple hover:text-white transition-colors"
              >
                <Plus size={16} />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={handleComplete}
            className="w-full py-3 rounded-xl bg-emerald-500 text-black font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-emerald-400 transition-colors min-h-[44px]"
          >
            <CheckCircle2 size={16} /> Concluir Missão e Registrar Foco
          </button>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

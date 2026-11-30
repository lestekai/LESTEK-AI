'use client';

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWorkoutStore } from '@/lib/workoutStore';
import { motion, AnimatePresence } from 'motion/react';
import {
  CheckCircle2,
  Flame,
  RotateCcw,
  ArrowLeft,
  ChevronUp,
  ChevronDown,
  Check,
  Clock,
  Dumbbell,
  Info,
  Activity,
  Lock,
} from 'lucide-react';
import { BottomNav } from '@/components/BottomNav';
import { useAppStore } from '@/lib/store';
import { getUserEntitlements } from '@/lib/plans';

export default function ProgressionPage() {
  const {
    currentPlan,
    workoutHistory: rawWorkoutHistory,
    advanceWeek,
    repeatWeek,
    advancePhase,
    restartPhase,
  } = useWorkoutStore();
  const workoutHistory = Array.isArray(rawWorkoutHistory) ? rawWorkoutHistory : [];
  const navigate = useNavigate();
  const { profile } = useAppStore();
  const entitlements = getUserEntitlements(profile);

  const currentPhaseIndex = currentPlan?.currentPhaseIndex || 0;
  const [manualPhaseSelection, setManualPhaseSelection] = useState<{
    basePhaseIndex: number;
    selected: number;
  } | null>(null);
  const selectedPhaseIndex =
    manualPhaseSelection && manualPhaseSelection.basePhaseIndex === currentPhaseIndex
      ? manualPhaseSelection.selected
      : currentPhaseIndex;
  const setSelectedPhaseIndex = (idx: number) =>
    setManualPhaseSelection({ basePhaseIndex: currentPhaseIndex, selected: idx });
  const [showPhaseInfo, setShowPhaseInfo] = useState(false);
  const [actionToast, setActionToast] = useState<string | null>(null);

  const triggerToast = (msg: string) => {
    setActionToast(msg);
    setTimeout(() => setActionToast(null), 3200);
  };

  if (!entitlements.canUseWorkoutProgression) {
    return (
      <div className="min-h-[100dvh] bg-background flex flex-col items-center justify-center px-safe-6 pt-safe-6 pb-safe-nav text-center space-y-4 font-sans">
        <div className="w-12 h-12 rounded-2xl bg-neon-blue/10 border border-neon-blue/30 flex items-center justify-center text-neon-blue">
          <Lock size={22} />
        </div>
        <h2 className="text-xl font-bold text-text-primary">Progressão Semanal por Fases</h2>
        <p className="text-xs text-text-secondary max-w-xs leading-relaxed">
          O controle de semanas, ciclos e evolução por fases é liberado a partir do plano Evolux Orbit (R$ 9/ano).
        </p>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/workouts')}
            className="h-11 px-5 bg-surface border border-surface-light text-text-primary rounded-xl font-semibold text-xs cursor-pointer"
          >
            Voltar
          </button>
          <button
            type="button"
            onClick={() => navigate('/plans')}
            className="h-11 px-6 bg-neon-blue text-black rounded-xl font-bold text-xs cursor-pointer"
          >
            Ver Planos
          </button>
        </div>
        <BottomNav />
      </div>
    );
  }

  if (!currentPlan) {
    return (
      <div className="min-h-[100dvh] bg-background flex flex-col items-center justify-center px-safe-6 pt-safe-6 pb-safe-nav text-center space-y-4 font-sans">
        <h2 className="text-xl font-bold text-text-primary">Sem plano ativo</h2>
        <p className="text-xs text-text-secondary max-w-xs">
          Crie ou selecione um plano de treino para acompanhar sua progressão semanal.
        </p>
        <button
          type="button"
          onClick={() => navigate('/workouts')}
          className="h-11 px-6 bg-neon-blue text-black rounded-xl font-bold text-xs cursor-pointer"
        >
          Ir para Treinos
        </button>
        <BottomNav />
      </div>
    );
  }

  const phases =
    currentPlan.phases && currentPlan.phases.length > 0
      ? currentPlan.phases
      : [
          {
            id: currentPlan.phaseId || 'fase_1',
            name: currentPlan.phaseName || currentPlan.programName || 'Fase Única',
            description:
              currentPlan.planPromptDescription || 'Evolução contínua.',
            durationWeeks: 4,
            schedule: currentPlan.schedule || [],
          },
        ];

  const safePhaseIdx = Math.min(currentPhaseIndex, phases.length - 1);
  const safeSelectedIdx = Math.min(selectedPhaseIndex, phases.length - 1);
  const currentWeekIndex = currentPlan.currentWeekIndex || 0;
  const selectedPhase = phases[safeSelectedIdx] || phases[0];

  const totalWeeksAllPhases = phases.reduce(
    (acc, p) => acc + Math.max(1, p.durationWeeks || 4),
    0
  );
  let completedWeeksAllPhases = 0;
  for (let i = 0; i < safePhaseIdx; i++) {
    completedWeeksAllPhases += Math.max(1, phases[i].durationWeeks || 4);
  }
  completedWeeksAllPhases += currentWeekIndex;
  const overallProgress =
    totalWeeksAllPhases > 0
      ? Math.min(100, Math.round((completedWeeksAllPhases / totalWeeksAllPhases) * 100))
      : 0;

  const selectedPhaseProgress =
    safeSelectedIdx < safePhaseIdx
      ? 100
      : safeSelectedIdx === safePhaseIdx
        ? Math.min(
            100,
            Math.round(
              (currentWeekIndex / Math.max(1, selectedPhase.durationWeeks || 4)) * 100
            )
          )
        : 0;

  const handleRepeatWeek = () => {
    repeatWeek();
    triggerToast(`Semana ${currentWeekIndex + 1} mantida para repetição e consolidação.`);
  };

  const handleAdvanceWeek = () => {
    advanceWeek();
    triggerToast(`Avançou para a Semana ${currentWeekIndex + 2}!`);
  };

  const handleAdvancePhase = () => {
    const nextIdx = Math.min(phases.length - 1, safePhaseIdx + 1);
    advancePhase();
    setManualPhaseSelection(null);
    triggerToast(`Fase ${nextIdx + 1} ativada no seu cronograma!`);
  };

  const handleRestartPhase = () => {
    restartPhase();
    triggerToast('Ciclo reiniciado na Semana 1.');
  };

  return (
    <div className="min-h-[100dvh] bg-background pb-safe-nav overflow-x-clip font-sans text-text-primary">
      <header className="px-safe-4 pt-safe-4 pb-3.5 sticky top-0 bg-background/95 backdrop-blur-xl z-20 border-b border-surface-light">
        <div className="max-w-3xl mx-auto flex justify-between items-center gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label="Voltar"
              className="w-11 h-11 shrink-0 flex items-center justify-center bg-surface border border-surface-light rounded-xl text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
            >
              <ArrowLeft size={18} />
            </button>
            <div className="min-w-0">
              <h1 className="text-base font-bold text-text-primary truncate">
                {currentPlan.programName || 'Treino Personalizado'}
              </h1>
              <p className="text-xs text-neon-blue font-medium truncate">
                {phases[safePhaseIdx]?.name || currentPlan.phaseName || 'Evolução'}
              </p>
            </div>
          </div>

          <div className="text-right shrink-0">
            <span className="block text-[11px] text-text-secondary">Progresso</span>
            <span className="text-base font-bold font-mono tabular-nums text-neon-blue">
              {overallProgress}%
            </span>
          </div>
        </div>
      </header>

      <main className="px-4 max-w-3xl mx-auto space-y-6 mt-4">
        <AnimatePresence>
          {actionToast && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold flex items-center gap-2"
            >
              <CheckCircle2 size={15} />
              <span>{actionToast}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Seletor de Fases */}
        <section className="space-y-2.5">
          <h2 className="text-xs font-semibold text-text-secondary">
            Fases do programa
          </h2>
          <div className="flex overflow-x-auto gap-2.5 pb-1 hide-scrollbar snap-x">
            {phases.map((p, idx) => {
              const isSelected = safeSelectedIdx === idx;
              const isCompleted = idx < safePhaseIdx;
              const isActive = idx === safePhaseIdx;

              return (
                <button
                  key={p.id || idx}
                  type="button"
                  onClick={() => setSelectedPhaseIndex(idx)}
                  className={`shrink-0 snap-start w-48 p-3.5 rounded-2xl border transition-colors text-left cursor-pointer ${
                    isSelected
                      ? 'bg-surface border-neon-blue'
                      : 'bg-surface border-surface-light opacity-75 hover:opacity-100'
                  }`}
                >
                  <div className="flex justify-between items-center gap-2 mb-1">
                    <span
                      className={`text-sm font-bold truncate ${
                        isSelected ? 'text-neon-blue' : 'text-text-primary'
                      }`}
                    >
                      {idx + 1}. {p.name.replace(/^Fase \d+:\s*/i, '')}
                    </span>
                    {isCompleted && (
                      <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
                    )}
                    {isActive && (
                      <Flame size={14} className="text-neon-blue shrink-0" />
                    )}
                  </div>
                  <span className="text-xs font-mono tabular-nums text-text-secondary block">
                    {p.durationWeeks} semanas
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Resumo da Fase Selecionada */}
        <section className="bg-surface border border-surface-light rounded-2xl p-4 space-y-3">
          <div className="flex justify-between items-start gap-3">
            <div>
              <h2 className="text-base font-bold text-text-primary">
                Fase {safeSelectedIdx + 1}:{' '}
                {selectedPhase.name.replace(/^Fase \d+:\s*/i, '')}
              </h2>
              <p className="text-xs font-mono tabular-nums text-text-secondary mt-0.5">
                {safeSelectedIdx === safePhaseIdx
                  ? `Semana ${currentWeekIndex + 1} de ${selectedPhase.durationWeeks}`
                  : `${selectedPhase.durationWeeks} semanas`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowPhaseInfo((prev) => !prev)}
              aria-label="Informações da fase"
              className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                showPhaseInfo
                  ? 'bg-neon-blue/15 border-neon-blue text-neon-blue'
                  : 'bg-background border-surface-light text-text-secondary hover:text-text-primary'
              }`}
            >
              <Info size={16} />
            </button>
          </div>

          {showPhaseInfo && selectedPhase.description && (
            <p className="text-xs text-text-secondary bg-background p-3 rounded-xl border border-surface-light leading-relaxed">
              {selectedPhase.description}
            </p>
          )}

          <div className="h-2 bg-background rounded-full overflow-hidden border border-surface-light">
            <div
              className="h-full bg-neon-blue rounded-full transition-all duration-500"
              style={{ width: `${selectedPhaseProgress}%` }}
            />
          </div>
        </section>

        {/* Semanas da Fase */}
        <section className="space-y-3">
          {Array.from({ length: Math.max(1, selectedPhase.durationWeeks || 4) }).map((_, weekNum) => {
            const isCompleted =
              safeSelectedIdx < safePhaseIdx ||
              (safeSelectedIdx === safePhaseIdx && weekNum < currentWeekIndex);
            const isActive =
              safeSelectedIdx === safePhaseIdx && weekNum === currentWeekIndex;

            return (
              <PhaseWeekItem
                key={`${safeSelectedIdx}-${weekNum}`}
                weekNum={weekNum + 1}
                isCompleted={isCompleted}
                isActive={isActive}
                phase={selectedPhase}
                phaseIndex={safeSelectedIdx}
                isLastWeek={weekNum === Math.max(1, selectedPhase.durationWeeks || 4) - 1}
                isLastPhase={safeSelectedIdx === phases.length - 1}
                advanceWeek={handleAdvanceWeek}
                repeatWeek={handleRepeatWeek}
                advancePhase={handleAdvancePhase}
                restartPhase={handleRestartPhase}
                workoutHistory={workoutHistory}
              />
            );
          })}
        </section>
      </main>
      <BottomNav />
    </div>
  );
}

function PhaseWeekItem({
  weekNum,
  isCompleted,
  isActive,
  phase,
  phaseIndex,
  isLastWeek,
  isLastPhase,
  advanceWeek,
  repeatWeek,
  advancePhase,
  restartPhase,
  workoutHistory,
}: any) {
  const [expanded, setExpanded] = useState(isActive);
  const [prevIsActive, setPrevIsActive] = useState(isActive);

  if (isActive !== prevIsActive) {
    setPrevIsActive(isActive);
    if (isActive) {
      setExpanded(true);
    }
  }

  const trainingDays = (phase.schedule || []).filter((s: any) => !s.isRest);
  const totalExercises = trainingDays.reduce(
    (acc: number, d: any) => acc + (d.exercises?.length || 0),
    0
  );

  const weekLogs = workoutHistory.filter(
    (log: any) => (log.phaseIndex || 0) === phaseIndex && (log.weekIndex || 0) === weekNum - 1
  );
  const realWorkoutsCount = weekLogs.length;

  return (
    <div className="bg-surface border border-surface-light rounded-2xl overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="w-full p-4 flex items-center justify-between text-left cursor-pointer"
      >
        <div className="flex items-center gap-2.5">
          <h4
            className={`text-sm font-bold ${
              isCompleted
                ? 'text-emerald-400'
                : isActive
                  ? 'text-neon-blue'
                  : 'text-text-primary'
            }`}
          >
            Semana {weekNum}
          </h4>
          {isActive && <Flame size={14} className="text-neon-blue" />}
          {isCompleted && <CheckCircle2 size={14} className="text-emerald-400" />}
        </div>
        {expanded ? (
          <ChevronUp size={18} className="text-text-secondary" />
        ) : (
          <ChevronDown size={18} className="text-text-secondary" />
        )}
      </button>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-t border-surface-light"
          >
            <div className="p-4 space-y-4">
              {/* Lista de dias */}
              <div className="relative pl-4 space-y-2.5">
                <div className="absolute left-[22px] top-4 bottom-4 w-px bg-surface-light" />

                {trainingDays.map((day: any, i: number) => {
                  const isDayCompleted =
                    isCompleted || (isActive && i < realWorkoutsCount);

                  return (
                    <div key={i} className="relative flex items-center gap-3 z-10">
                      <div
                        className={`w-3.5 h-3.5 rounded-full flex items-center justify-center shrink-0 border ${
                          isDayCompleted
                            ? 'bg-emerald-500 border-emerald-500 text-black'
                            : 'bg-background border-surface-light'
                        }`}
                      >
                        {isDayCompleted && <Check size={9} strokeWidth={4} />}
                      </div>

                      <div
                        className={`flex-1 bg-background rounded-xl p-3 border ${
                          isDayCompleted ? 'border-emerald-500/30' : 'border-surface-light'
                        }`}
                      >
                        <div className="flex justify-between items-center gap-2">
                          <div className="min-w-0">
                            <span
                              className={`text-[11px] font-semibold block ${
                                isDayCompleted ? 'text-emerald-400' : 'text-neon-blue'
                              }`}
                            >
                              {day.dayName}
                            </span>
                            <h5 className="font-bold text-text-primary text-sm truncate">
                              {day.focus}
                            </h5>
                          </div>
                          {isDayCompleted && (
                            <Check size={16} className="text-emerald-400 shrink-0" />
                          )}
                        </div>
                        <p className="text-[11px] text-text-secondary font-mono tabular-nums mt-1.5 flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1">
                            <Activity size={11} /> {day.intensity || 'Média'}
                          </span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1">
                            <Clock size={11} /> {(day.exercises?.length || 0) * 8} min
                          </span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1">
                            <Dumbbell size={11} /> {day.exercises?.length || 0} exs
                          </span>
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Métricas e Ações da Semana */}
              <div className="bg-background rounded-xl p-3.5 border border-surface-light space-y-3">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div>
                    <span className="block text-[11px] text-text-secondary">Treinos</span>
                    <span className="text-sm font-bold font-mono tabular-nums text-text-primary">
                      {isCompleted
                        ? trainingDays.length
                        : Math.min(realWorkoutsCount, trainingDays.length)}
                      /{trainingDays.length}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-text-secondary">
                      Exercícios
                    </span>
                    <span className="text-sm font-bold font-mono tabular-nums text-text-primary">
                      {totalExercises}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-text-secondary">Volume</span>
                    <span
                      className={`text-sm font-bold font-mono tabular-nums ${
                        isCompleted ? 'text-emerald-400' : 'text-neon-blue'
                      }`}
                    >
                      {weekLogs
                        .reduce((acc: number, log: any) => acc + (Number(log.totalVolume) || 0), 0)
                        .toLocaleString('pt-BR')}{' '}
                      kg
                    </span>
                  </div>
                </div>

                {isActive && (
                  <div className="flex gap-2.5 pt-2 border-t border-surface-light">
                    <button
                      type="button"
                      onClick={repeatWeek}
                      className="flex-1 h-11 px-3 bg-surface border border-surface-light hover:border-neon-blue/40 rounded-xl text-text-primary font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <RotateCcw size={13} />
                      <span>Repetir</span>
                    </button>
                    {!isLastWeek ? (
                      <button
                        type="button"
                        onClick={advanceWeek}
                        className="flex-[1.5] h-11 px-3 bg-neon-blue text-black rounded-xl font-bold text-xs hover:brightness-110 transition-all cursor-pointer"
                      >
                        Próxima Semana
                      </button>
                    ) : !isLastPhase ? (
                      <button
                        type="button"
                        onClick={advancePhase}
                        className="flex-[1.5] h-11 px-3 bg-neon-blue text-black rounded-xl font-bold text-xs hover:brightness-110 transition-all cursor-pointer"
                      >
                        Avançar Fase
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={restartPhase}
                        className="flex-[1.5] h-11 px-3 bg-neon-blue text-black rounded-xl font-bold text-xs hover:brightness-110 transition-all cursor-pointer"
                      >
                        Reiniciar Ciclo
                      </button>
                    )}
                  </div>
                )}

                {isCompleted && (
                  <div className="flex justify-center pt-1">
                    <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                      <CheckCircle2 size={14} /> Semana concluída
                    </span>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

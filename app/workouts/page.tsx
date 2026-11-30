'use client';

import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWorkoutStore, normalizeWorkoutPlan } from '@/lib/workoutStore';
import { useAppStore } from '@/lib/store';
import { Header } from '@/components/Header';
import { BottomNav } from '@/components/BottomNav';
import { motion, AnimatePresence } from 'motion/react';
import {
  Dumbbell,
  Shield,
  Play,
  Edit3,
  Plus,
  Trash2,
  AlertTriangle,
  ChevronRight,
  Lock,
} from 'lucide-react';
import { getUserEntitlements } from '@/lib/plans';

import { QuestionnaireWizard } from '@/components/workout/QuestionnaireWizard';
import { WorkoutEditor } from '@/components/workout/WorkoutEditor';
import { WorkoutManagementSection } from '@/components/workout/WorkoutManagementSection';
import { Calendar, formatDateKey } from '@/components/ui/calendar';
import { EXERCISE_LIBRARY } from '@/lib/exerciseLibrary';
import { Button } from '@/components/ui/button';

if (typeof globalThis !== 'undefined') {
  (globalThis as any).EXERCISE_LIBRARY_CACHE = EXERCISE_LIBRARY;
}

const CANONICAL_DAY_NAMES = [
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
  'Domingo',
];

export default function WorkoutsPage() {
  const { hasCompletedQuestionnaire, currentPlan } = useWorkoutStore();
  const { profile } = useAppStore();

  if (!profile) return null;

  return (
    <div className="min-h-[100dvh] bg-background pb-safe-nav overflow-x-clip font-sans">
      <Header title="Treinos" subtitle="Consistência diária e evolução." />

      <main className="px-4 sm:px-6 max-w-xl lg:max-w-5xl mx-auto space-y-5 mt-3">
        {!hasCompletedQuestionnaire || !currentPlan ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div data-tour="workouts-calendar" className="lg:col-span-5">
              <Calendar />
            </div>
            <div className="lg:col-span-7 space-y-5">
              <div data-tour="workouts-wizard">
                <QuestionnaireWizard />
              </div>
              <div data-tour="workouts-management">
                <WorkoutManagementSection />
              </div>
            </div>
          </div>
        ) : (
          <WorkoutDashboard plan={currentPlan} />
        )}
      </main>

      <BottomNav />
    </div>
  );
}

function WorkoutDashboard({ plan }: { plan: any }) {
  const {
    userTemplates,
    setFreeWorkout,
    setPlan,
  } = useWorkoutStore();
  const { profile, showPremiumModal } = useAppStore();
  const entitlements = getUserEntitlements(profile);

  const navigate = useNavigate();
  const [editingDayIndex, setEditingDayIndex] = useState<number | null>(null);
  const [editingTemplate, setEditingTemplate] = useState<{
    id: string;
    dayIndex: number;
  } | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
    isDestructive?: boolean;
  } | null>(null);

  const todayIndex = new Date().getDay() === 0 ? 6 : new Date().getDay() - 1;
  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(todayIndex);
  const todayDateKey = formatDateKey(new Date());

  const schedule = Array.isArray(plan.schedule) ? plan.schedule : [];
  const fallbackRestDay = {
    dayName: CANONICAL_DAY_NAMES[selectedDayIdx] || `Dia ${selectedDayIdx + 1}`,
    focus: 'Descanso',
    isRest: true,
    exercises: [],
    intensity: 'Leve',
  };

  const activeDayPlan =
    selectedDayIdx === todayIndex
      ? plan.dateOverrides?.[todayDateKey] || schedule[todayIndex] || fallbackRestDay
      : schedule[selectedDayIdx] || fallbackRestDay;

  const phases = plan.phases || [];
  const currentPhaseIndex = plan.currentPhaseIndex || 0;
  const currentWeekIndex = plan.currentWeekIndex || 0;
  const currentPhase = phases[currentPhaseIndex] || {
    name: plan.phaseName || plan.programName || 'Fase Atual',
    durationWeeks: 4,
  };

  const displayWeek = currentWeekIndex + 1;
  const totalWeeks = currentPhase.durationWeeks || 4;
  const progressPercent =
    totalWeeks > 0
      ? Math.min(100, Math.round((currentWeekIndex / totalWeeks) * 100))
      : 0;

  const exerciseCount = activeDayPlan?.exercises?.length || 0;
  const estimatedMinutes = Math.max(20, exerciseCount * 8);

  const activeWorkoutHref =
    selectedDayIdx === todayIndex
      ? `/workouts/active?dayIndex=${selectedDayIdx}&dateKey=${todayDateKey}`
      : `/workouts/active?dayIndex=${selectedDayIdx}`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* 1. CALENDÁRIO */}
      <section data-tour="workouts-calendar" className="lg:col-span-6">
        <Calendar onOpenRoutineEditor={(dayIdx) => setEditingDayIndex(dayIdx)} />
      </section>

      <div className="lg:col-span-6 space-y-5">
        {/* 2. TREINO DE HOJE (CARD FOCAL ÚNICO) */}
        <section data-tour="workouts-today-card" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs text-text-secondary flex items-center gap-1.5 shrink-0">
              <span className="font-bold text-text-primary text-sm">
                {selectedDayIdx === todayIndex ? 'Treino de Hoje' : activeDayPlan?.dayName || 'Treino do Dia'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Sem. {displayWeek}/{totalWeeks}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!entitlements.canUseWorkoutProgression) {
                  showPremiumModal(
                    'A progressão semanal detalhada por fases está disponível a partir do Evolux Orbit (R$ 9/ano).'
                  );
                  return;
                }
                navigate('/workouts/progression');
              }}
              className="min-h-[36px] text-xs font-semibold text-neon-blue hover:underline flex items-center gap-1 cursor-pointer min-w-0"
            >
              {!entitlements.canUseWorkoutProgression && <Lock size={11} className="shrink-0 opacity-80" />}
              <span className="max-w-[160px] sm:max-w-[220px] truncate">{currentPhase.name}</span>
              <ChevronRight size={14} className="shrink-0" />
            </button>
          </div>

          <div className="bg-surface border border-surface-light rounded-2xl p-4 sm:p-5 space-y-4">
            {/* Seletor compacto dos dias da ficha */}
            {schedule.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar pb-0.5">
                {schedule.map((d: any, idx: number) => {
                  const isSelected = idx === selectedDayIdx;
                  const shortLabel = (d.dayName || `D${idx + 1}`).split('-')[0].slice(0, 3);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedDayIdx(idx)}
                      className={`h-10 px-3 rounded-xl text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-neon-blue text-black font-bold'
                          : 'bg-background text-text-secondary border border-surface-light hover:text-text-primary'
                      }`}
                    >
                      {shortLabel}
                      {idx === todayIndex ? ' · Hoje' : ''}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Conteúdo principal */}
            {activeDayPlan?.isRest ? (
              <div className="flex items-center justify-between gap-4 py-2">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-neon-blue/10 text-neon-blue flex items-center justify-center shrink-0">
                    <Shield size={18} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-text-primary">Dia de Descanso</h3>
                    <p className="text-xs text-text-secondary mt-0.5">
                      Recuperação muscular. Alongamento ou cardio leve opcionais.
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditingDayIndex(selectedDayIdx)}
                  className="h-10 w-10 p-0 shrink-0"
                  aria-label="Editar dia"
                >
                  <Edit3 size={15} />
                </Button>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-xl font-bold text-text-primary tracking-tight truncate">
                      {activeDayPlan?.focus || 'Treino do Dia'}
                    </h3>
                    <p className="text-xs text-text-secondary font-mono tabular-nums mt-1">
                      {exerciseCount} exercícios · ~{estimatedMinutes} min · {activeDayPlan?.intensity || 'Alta'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingDayIndex(selectedDayIdx)}
                    aria-label="Editar ficha"
                    className="h-10 w-10 rounded-xl bg-background border border-surface-light text-text-secondary hover:text-neon-blue hover:border-neon-blue/40 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                  >
                    <Edit3 size={16} />
                  </button>
                </div>

                {/* Barra simples de progresso da fase */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-text-secondary">
                    <span>Ciclo atual</span>
                    <span className="font-mono tabular-nums text-neon-blue font-semibold">
                      {progressPercent}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-background rounded-full overflow-hidden">
                    <div
                      style={{ width: `${progressPercent}%` }}
                      className="h-full bg-neon-blue rounded-full transition-all duration-500"
                    />
                  </div>
                </div>

                <Button
                  type="button"
                  size="lg"
                  onClick={() => navigate(activeWorkoutHref)}
                  className="w-full h-12 gap-2 font-bold"
                >
                  <Play size={16} className="fill-current" />
                  <span>Iniciar Treino</span>
                </Button>
              </>
            )}
          </div>
        </section>

        {/* 3. TREINOS EXTRAS */}
        <section data-tour="workouts-extras" className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-text-secondary">
              Treinos Extras{' '}
              {userTemplates && userTemplates.length > 0 && (
                <span className="font-mono tabular-nums text-text-primary">
                  ({userTemplates.length}
                  {entitlements.maxExtraWorkoutTemplates !== Infinity
                    ? `/${entitlements.maxExtraWorkoutTemplates}`
                    : ''}
                  )
                </span>
              )}
            </h2>
            <button
              type="button"
              onClick={() => navigate('/workouts/free')}
              className="min-h-[36px] text-xs font-semibold text-neon-blue hover:underline flex items-center gap-1 cursor-pointer"
            >
              <Plus size={14} />
              <span>Criar novo</span>
            </button>
          </div>

          <div className="flex gap-3 overflow-x-auto pb-2 hide-scrollbar snap-x">
            {(userTemplates || []).length === 0 ? (
              <button
                type="button"
                onClick={() => navigate('/workouts/free')}
                className="w-full bg-surface border border-dashed border-surface-light hover:border-neon-blue/40 rounded-2xl p-4 flex items-center justify-between text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-neon-blue/10 text-neon-blue flex items-center justify-center shrink-0">
                    <Plus size={18} />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-text-primary">Criar Treino Extra</p>
                    <p className="text-xs text-text-secondary">
                      Monte um treino avulso personalizado para fazer quando quiser.
                    </p>
                  </div>
                </div>
                <ChevronRight size={16} className="text-text-secondary" />
              </button>
            ) : (
              (userTemplates || []).map((tpl, i) => {
                const isSingleDay = tpl.schedule && tpl.schedule.length === 1;
                const exercisesCount = isSingleDay
                  ? tpl.schedule[0]?.exercises?.length || 0
                  : tpl.schedule.reduce(
                      (acc: number, day: any) => acc + (day.exercises?.length || 0),
                      0
                    );
                const activeDaysCount = tpl.schedule
                  ? tpl.schedule.filter((day: any) => !day.isRest).length
                  : 0;
                const tplTitle = tpl.programName || tpl.phaseName || 'Treino Extra';

                return (
                  <div
                    key={tpl.id || `user-${i}`}
                    className="snap-start shrink-0 w-[235px] bg-surface border border-surface-light rounded-2xl p-4 flex flex-col justify-between gap-3 hover:border-neon-blue/40 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[11px] font-medium text-neon-blue">
                          {isSingleDay ? 'Avulso' : 'Programa'}
                        </span>
                        <h3 className="font-bold text-text-primary text-sm truncate mt-0.5">
                          {tplTitle}
                        </h3>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setEditingTemplate({ id: tpl.id, dayIndex: 0 })}
                          aria-label="Editar treino extra"
                          className="w-9 h-9 rounded-lg bg-background border border-surface-light text-text-secondary hover:text-neon-blue flex items-center justify-center cursor-pointer"
                        >
                          <Edit3 size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmAction({
                              title: 'Excluir Treino',
                              message: 'Tem certeza que deseja excluir este treino extra?',
                              isDestructive: true,
                              onConfirm: () => {
                                useWorkoutStore.getState().removeUserTemplate(tpl.id);
                              },
                            });
                          }}
                          aria-label="Excluir treino extra"
                          className="w-9 h-9 rounded-lg bg-background border border-surface-light text-text-secondary hover:text-red-400 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-surface-light">
                      <span className="text-xs font-mono tabular-nums text-text-secondary flex items-center gap-1.5">
                        <Dumbbell size={12} />
                        {isSingleDay ? `${exercisesCount} exs` : `${activeDaysCount} dias`}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (isSingleDay) {
                            setFreeWorkout(tpl.schedule[0]);
                            navigate('/workouts/active?free=true');
                          } else {
                            setConfirmAction({
                              title: 'Aplicar Programa',
                              message: `Deseja aplicar "${tplTitle}" como seu plano principal?`,
                              onConfirm: () => setPlan(normalizeWorkoutPlan(tpl)),
                            });
                          }
                        }}
                        className="min-h-[36px] px-2 text-xs font-bold text-neon-blue hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <span>{isSingleDay ? 'Treinar' : 'Aplicar'}</span>
                        <ChevronRight size={13} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* 4. ATALHOS & GESTÃO */}
        <div data-tour="workouts-management">
          <WorkoutManagementSection />
        </div>
      </div>

      {/* MODAL DE CONFIRMAÇÃO */}
      <AnimatePresence>
        {confirmAction && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-background/85 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="bg-surface w-full max-w-sm rounded-2xl p-5 border border-surface-light space-y-4"
            >
              <h3
                className={`text-lg font-bold flex items-center gap-2 ${
                  confirmAction.isDestructive ? 'text-red-400' : 'text-text-primary'
                }`}
              >
                {confirmAction.isDestructive && <AlertTriangle size={18} />}
                {confirmAction.title}
              </h3>
              <p className="text-text-secondary text-xs leading-relaxed">
                {confirmAction.message}
              </p>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="flex-1 h-11 rounded-xl bg-background border border-surface-light text-text-primary font-semibold text-xs cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    confirmAction.onConfirm();
                    setConfirmAction(null);
                  }}
                  className={`flex-1 h-11 rounded-xl font-bold text-xs cursor-pointer ${
                    confirmAction.isDestructive
                      ? 'bg-red-500 text-white'
                      : 'bg-neon-blue text-black'
                  }`}
                >
                  {confirmAction.isDestructive ? 'Excluir' : 'Confirmar'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {editingDayIndex !== null && (
        <WorkoutEditor
          fullPlan={plan || undefined}
          dayIndex={editingDayIndex}
          onClose={() => setEditingDayIndex(null)}
        />
      )}

      {editingTemplate !== null && (
        <TemplateEditor
          templateId={editingTemplate.id}
          initialDayIndex={editingTemplate.dayIndex}
          onClose={() => setEditingTemplate(null)}
        />
      )}
    </div>
  );
}

function TemplateEditor({
  templateId,
  initialDayIndex,
  onClose,
}: {
  templateId: string;
  initialDayIndex: number;
  onClose: () => void;
}) {
  const { userTemplates, updateUserTemplate } = useWorkoutStore();
  const template = userTemplates?.find((t) => t.id === templateId);

  useEffect(() => {
    if (!template) {
      onClose();
    }
  }, [template, onClose]);

  if (!template) {
    return null;
  }

  return (
    <WorkoutEditor
      fullPlan={template}
      dayIndex={initialDayIndex}
      onSaveFullPlan={(updatedPlan) => updateUserTemplate(templateId, updatedPlan)}
      onClose={onClose}
    />
  );
}

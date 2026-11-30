'use client';

import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  useWorkoutStore,
  ExerciseDefinition,
  WorkoutDayPlan,
  WorkoutPlan,
} from '@/lib/workoutStore';
import { ExerciseLibraryItem, searchExercises } from '@/lib/exerciseLibrary';
import {
  X,
  Save,
  Trash2,
  Plus,
  Search,
  Replace,
  GripVertical,
  RotateCcw,
} from 'lucide-react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ExerciseMedia } from './ExerciseMedia';
import { Button } from '@/components/ui/button';

let editorDndCounter = 0;
function nextEditorDndId(prefix: string): string {
  editorDndCounter += 1;
  return `${prefix}-${editorDndCounter}`;
}

type EditorExercise = ExerciseDefinition & { _dndId?: string };

interface WorkoutEditorProps {
  fullPlan?: WorkoutPlan;
  dayIndex?: number;
  initialDayPlan?: WorkoutDayPlan;
  onSavePlan?: (plan: WorkoutDayPlan) => void;
  onSaveFullPlan?: (plan: WorkoutPlan) => void;
  onClose: () => void;
}

export function WorkoutEditor({
  fullPlan,
  dayIndex = 0,
  initialDayPlan,
  onSavePlan,
  onSaveFullPlan,
  onClose,
}: WorkoutEditorProps) {
  const { currentPlan, setPlan, updateDayPlan, updateUserTemplate } =
    useWorkoutStore();

  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, []);

  const [schedule, setSchedule] = useState<WorkoutDayPlan[]>(() => {
    if (fullPlan?.schedule && fullPlan.schedule.length > 0) {
      return fullPlan.schedule;
    }
    if (initialDayPlan) {
      return [initialDayPlan];
    }
    if (currentPlan?.schedule && currentPlan.schedule.length > 0) {
      return currentPlan.schedule;
    }
    return [
      {
        dayName: 'Dia 1',
        focus: 'Treino A',
        isRest: false,
        warmup: [],
        cooldown: [],
        exercises: [],
        intensity: 'Média',
      },
    ];
  });

  const [programName, setProgramName] = useState<string>(
    fullPlan?.programName ||
      fullPlan?.phaseName ||
      currentPlan?.programName ||
      currentPlan?.phaseName ||
      'Programa de Treino'
  );

  const [activeDayIdx, setActiveDayIdx] = useState<number>(() => {
    if (dayIndex >= 0 && dayIndex < schedule.length) return dayIndex;
    return 0;
  });

  const activeDay = schedule[activeDayIdx] || {
    dayName: `Dia ${activeDayIdx + 1}`,
    focus: 'Geral',
    isRest: false,
    warmup: [],
    cooldown: [],
    exercises: [],
    intensity: 'Média',
  };

  const [dayPlan, setDayPlan] = useState<
    Omit<WorkoutDayPlan, 'exercises'> & { exercises: EditorExercise[] }
  >(() => ({
    ...activeDay,
    exercises: (activeDay.exercises || []).map((ex, i) => ({
      ...ex,
      _dndId: ex.id
        ? `${ex.id}-${i}-${Math.random().toString(36).substring(2, 6)}`
        : `ex-${i}-${Math.random().toString(36).substring(2, 6)}`,
    })),
  }));

  const syncCurrentDayToSchedule = (
    dayToSync: Omit<WorkoutDayPlan, 'exercises'> & { exercises: EditorExercise[] }
  ) => {
    const cleanedDay: WorkoutDayPlan = {
      ...dayToSync,
      exercises: dayToSync.exercises.map((e) => {
        const { _dndId, ...ex } = e as EditorExercise;
        void _dndId;
        return ex as ExerciseDefinition;
      }),
    };

    setSchedule((prev) => {
      const copy = [...prev];
      copy[activeDayIdx] = cleanedDay;
      return copy;
    });

    return cleanedDay;
  };

  const handleSwitchDay = (targetIdx: number) => {
    if (targetIdx === activeDayIdx) return;
    const cleaned = syncCurrentDayToSchedule(dayPlan);
    const updatedSchedule = [...schedule];
    updatedSchedule[activeDayIdx] = cleaned;

    const nextDay = updatedSchedule[targetIdx] || {
      dayName: `Dia ${targetIdx + 1}`,
      focus: 'Geral',
      isRest: false,
      warmup: [],
      cooldown: [],
      exercises: [],
      intensity: 'Média',
    };

    setDayPlan({
      ...nextDay,
      exercises: (nextDay.exercises || []).map((ex, i) => ({
        ...ex,
        _dndId: ex.id
          ? `${ex.id}-${i}-${Math.random().toString(36).substring(2, 6)}`
          : `ex-${i}-${Math.random().toString(36).substring(2, 6)}`,
      })),
    });

    setActiveDayIdx(targetIdx);
    setReplacementTarget(null);
    setIsAddingMode(false);
  };

  const handleAddDay = () => {
    const cleaned = syncCurrentDayToSchedule(dayPlan);
    const updatedSchedule = [...schedule];
    updatedSchedule[activeDayIdx] = cleaned;

    const newDayNum = updatedSchedule.length + 1;
    const newDay: WorkoutDayPlan = {
      dayName: `Dia ${newDayNum}`,
      focus: `Treino ${String.fromCharCode(64 + newDayNum)}`,
      isRest: false,
      warmup: [],
      cooldown: [],
      exercises: [],
      intensity: 'Média',
    };

    const newSchedule = [...updatedSchedule, newDay];
    setSchedule(newSchedule);
    setActiveDayIdx(newSchedule.length - 1);
    setDayPlan({ ...newDay, exercises: [] });
    setReplacementTarget(null);
    setIsAddingMode(false);
  };

  const handleDeleteDay = (idxToDelete: number) => {
    if (schedule.length <= 1) return;
    const updatedSchedule = schedule.filter((_, i) => i !== idxToDelete);
    setSchedule(updatedSchedule);

    let nextActive = activeDayIdx;
    if (idxToDelete === activeDayIdx) {
      nextActive = Math.max(0, idxToDelete - 1);
    } else if (idxToDelete < activeDayIdx) {
      nextActive = activeDayIdx - 1;
    }

    setActiveDayIdx(nextActive);
    const nextDay = updatedSchedule[nextActive];
    setDayPlan({
      ...nextDay,
      exercises: (nextDay.exercises || []).map((ex, i) => ({
        ...ex,
        _dndId: ex.id
          ? `${ex.id}-${i}-${Math.random().toString(36).substring(2, 6)}`
          : `ex-${i}-${Math.random().toString(36).substring(2, 6)}`,
      })),
    });
  };

  const [replacementTarget, setReplacementTarget] = useState<number | null>(
    null
  );
  const [isAddingMode, setIsAddingMode] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState('');

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setDayPlan((prev) => {
        const oldIndex = prev.exercises.findIndex(
          (ex) => (ex as EditorExercise)._dndId === active.id
        );
        const newIndex = prev.exercises.findIndex(
          (ex) => (ex as EditorExercise)._dndId === over.id
        );
        return {
          ...prev,
          exercises: arrayMove(prev.exercises, oldIndex, newIndex),
        };
      });
    }
  };

  const handleSave = () => {
    const cleanedActiveDay = {
      ...dayPlan,
      exercises: dayPlan.exercises.map((e) => {
        const { _dndId, ...ex } = e as EditorExercise;
        return ex as ExerciseDefinition;
      }),
    };

    const updatedSchedule = [...schedule];
    updatedSchedule[activeDayIdx] = cleanedActiveDay;

    const baseSource = fullPlan || currentPlan;
    const pIdx = baseSource?.currentPhaseIndex || 0;
    const cleanTitle = programName.trim() || 'Programa de Treino';
    let updatedPhases = baseSource?.phases;
    if (updatedPhases && updatedPhases.length > 0) {
      updatedPhases = updatedPhases.map((phase, idx) =>
        idx === pIdx ? { ...phase, schedule: updatedSchedule } : phase
      );
    }

    const updatedFullPlan: WorkoutPlan = {
      ...(baseSource || {}),
      id: fullPlan?.id || currentPlan?.id || `plan_${Date.now()}`,
      generatedAt:
        fullPlan?.generatedAt ||
        currentPlan?.generatedAt ||
        new Date().toISOString(),
      programName: cleanTitle,
      phaseName:
        updatedPhases?.[pIdx]?.name ||
        baseSource?.phaseName ||
        cleanTitle,
      planPromptDescription:
        fullPlan?.planPromptDescription ||
        currentPlan?.planPromptDescription ||
        `${updatedSchedule.length} dias de treino`,
      schedule: updatedSchedule,
      ...(updatedPhases ? { phases: updatedPhases } : {}),
    };

    if (onSaveFullPlan) {
      onSaveFullPlan(updatedFullPlan);
    } else if (onSavePlan) {
      onSavePlan(cleanedActiveDay);
    } else if (
      fullPlan?.id &&
      currentPlan?.id &&
      fullPlan.id !== currentPlan.id
    ) {
      updateUserTemplate(fullPlan.id, updatedFullPlan);
    } else if (currentPlan) {
      setPlan(updatedFullPlan);
    } else if (dayIndex !== undefined) {
      updateDayPlan(activeDayIdx, cleanedActiveDay);
    }

    onClose();
  };

  const handleUpdateExercise = (
    index: number,
    updates: Partial<ExerciseDefinition>
  ) => {
    const newEx = [...dayPlan.exercises];
    const current = { ...newEx[index], ...updates };
    if (updates.rest !== undefined) {
      const parsedSecs = parseInt(String(updates.rest).replace(/\D/g, ''), 10);
      if (Number.isFinite(parsedSecs) && parsedSecs > 0) {
        current.restSeconds = parsedSecs;
      }
    }
    if (updates.restSeconds !== undefined) {
      current.rest = `${updates.restSeconds}s`;
    }
    if (updates.weight !== undefined && current.setDetails) {
      current.setDetails = current.setDetails.map((s) => ({
        ...s,
        weight: Number(updates.weight) || 0,
      }));
    }
    if (updates.reps !== undefined && current.setDetails) {
      current.setDetails = current.setDetails.map((s) => ({
        ...s,
        reps: String(updates.reps),
      }));
    }
    newEx[index] = current;
    setDayPlan({ ...dayPlan, exercises: newEx });
  };

  const handleRemoveExercise = (index: number) => {
    const newEx = dayPlan.exercises.filter((_, i) => i !== index);
    setDayPlan({ ...dayPlan, exercises: newEx });
  };

  const commitReplacement = (libItem: ExerciseLibraryItem) => {
    const newExercise: EditorExercise = {
      id: libItem.id,
      libraryId: libItem.id,
      name: libItem.name,
      sets: 3,
      reps: '8-12',
      restSeconds: 60,
      rest: '60s',
      instructions: libItem.instructions,
      targetMuscles: libItem.targetMuscles,
      difficulty: libItem.difficulty,
      gifPlaceholder: libItem.gifPlaceholder,
      equipment: libItem.equipment,
      _dndId: nextEditorDndId(libItem.id),
    };

    if (replacementTarget !== null) {
      const oldEx = dayPlan.exercises[replacementTarget];
      newExercise.sets = oldEx.sets;
      newExercise.reps = oldEx.reps;
      newExercise.restSeconds = oldEx.restSeconds || 60;
      newExercise.rest = oldEx.rest || `${newExercise.restSeconds}s`;
      const newExArray = [...dayPlan.exercises];
      newExArray[replacementTarget] = newExercise;
      setDayPlan({ ...dayPlan, exercises: newExArray });
      setReplacementTarget(null);
    } else if (isAddingMode) {
      setDayPlan({
        ...dayPlan,
        exercises: [...dayPlan.exercises, newExercise],
        isRest: false,
      });
      setIsAddingMode(false);
    }
    setSearchQuery('');
  };

  const libraryResults = searchExercises(searchQuery).slice(0, 60);

  if (typeof window === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] bg-background flex flex-col font-sans text-text-primary">
      {/* Compact Header */}
      <div className="flex-shrink-0 border-b border-surface-light bg-surface px-safe-4 sm:px-6 pt-safe-4 pb-3">
        <div className="max-w-3xl mx-auto space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex-1 min-w-0">
              <span className="text-[11px] font-semibold text-neon-blue block">
                Editar Programa
              </span>
              <input
                type="text"
                value={programName}
                onChange={(e) => setProgramName(e.target.value)}
                placeholder="Nome do Programa"
                className="font-bold text-text-primary text-base sm:text-lg bg-transparent border-b border-surface-light focus:border-neon-blue focus:outline-none w-full py-0.5 transition-colors"
              />
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar editor"
              className="w-11 h-11 flex items-center justify-center bg-background border border-surface-light rounded-xl text-text-secondary hover:text-text-primary transition-colors cursor-pointer shrink-0"
            >
              <X size={18} />
            </button>
          </div>

          {/* Day Switcher */}
          <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar pb-0.5">
            {schedule.map((dayItem, idx) => {
              const isActive = idx === activeDayIdx;
              return (
                <div
                  key={idx}
                  className={`flex items-center shrink-0 rounded-lg border transition-colors ${
                    isActive
                      ? 'bg-neon-blue text-black border-neon-blue'
                      : 'bg-background text-text-secondary border-surface-light hover:text-text-primary'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSwitchDay(idx)}
                    className="px-3 py-1.5 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>{dayItem.dayName || `Dia ${idx + 1}`}</span>
                    {dayItem.focus && (
                      <span
                        className={`text-[11px] max-w-[85px] truncate ${
                          isActive ? 'text-black/75' : 'text-text-secondary'
                        }`}
                      >
                        · {dayItem.focus}
                      </span>
                    )}
                  </button>

                  {schedule.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteDay(idx);
                      }}
                      title="Excluir dia"
                      className={`pr-2 pl-1 py-1.5 cursor-pointer ${
                        isActive
                          ? 'text-black/60 hover:text-red-900'
                          : 'text-text-secondary/60 hover:text-red-400'
                      }`}
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              );
            })}

            <button
              type="button"
              onClick={handleAddDay}
              className="shrink-0 px-3 py-1.5 rounded-lg bg-background border border-surface-light text-neon-blue hover:border-neon-blue/40 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Plus size={14} />
              <span>Novo Dia</span>
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto w-full custom-scrollbar">
        <div className="p-4 sm:p-6 pb-28 max-w-3xl mx-auto w-full">
          {replacementTarget !== null || isAddingMode ? (
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <h3 className="font-bold text-text-primary text-base">
                  Selecionar Exercício
                </h3>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setReplacementTarget(null);
                    setIsAddingMode(false);
                  }}
                >
                  Voltar
                </Button>
              </div>

              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-secondary w-4 h-4" />
                <input
                  type="text"
                  placeholder="Buscar exercício..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-surface border border-surface-light rounded-xl py-3 pl-10 pr-4 text-sm text-text-primary focus:border-neon-blue focus:outline-none"
                />
              </div>

              <div className="divide-y divide-surface-light rounded-2xl border border-surface-light bg-surface overflow-hidden">
                {libraryResults.length > 0 ? (
                  libraryResults.map((lib) => (
                    <button
                      key={lib.id}
                      type="button"
                      onClick={() => commitReplacement(lib)}
                      className="w-full text-left p-3 flex items-center justify-between hover:bg-surface-light transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-12 h-12 rounded-lg overflow-hidden bg-background relative shrink-0 border border-surface-light">
                          <ExerciseMedia
                            exerciseNameOrId={lib.name || lib.id}
                            name={lib.name}
                            id={lib.id}
                            fallbackMuscle={lib.targetMuscles[0]}
                          />
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-semibold text-text-primary text-sm group-hover:text-neon-blue transition-colors truncate">
                            {lib.name}
                          </h4>
                          <p className="text-xs text-text-secondary truncate mt-0.5">
                            {lib.targetMuscles.join(' · ')} · {lib.equipment}
                          </p>
                        </div>
                      </div>
                      <div className="w-10 h-10 rounded-lg bg-neon-blue/10 text-neon-blue flex items-center justify-center group-hover:bg-neon-blue group-hover:text-black transition-colors shrink-0 ml-2">
                        <Plus size={16} />
                      </div>
                    </button>
                  ))
                ) : (
                  <div className="p-6 text-center text-xs text-text-secondary flex flex-col items-center gap-2">
                    <span>Nenhum exercício encontrado para &ldquo;{searchQuery}&rdquo;.</span>
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="text-neon-blue font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw size={12} /> Limpar busca
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Day settings */}
              <div className="bg-surface border border-surface-light rounded-2xl p-4 space-y-3">
                <div>
                  <label className="text-xs font-medium text-text-secondary mb-1.5 block">
                    Foco Muscular / Nome do Dia
                  </label>
                  <input
                    type="text"
                    value={dayPlan.focus}
                    onChange={(e) =>
                      setDayPlan({ ...dayPlan, focus: e.target.value })
                    }
                    className="w-full bg-background border border-surface-light rounded-xl px-3.5 py-2.5 text-sm font-semibold text-text-primary focus:outline-none focus:border-neon-blue"
                  />
                </div>
                <label className="flex items-center justify-between p-2.5 rounded-xl bg-background border border-surface-light cursor-pointer">
                  <span className="text-xs font-medium text-text-primary">
                    Marcar como dia de descanso
                  </span>
                  <input
                    type="checkbox"
                    checked={dayPlan.isRest}
                    onChange={(e) =>
                      setDayPlan({
                        ...dayPlan,
                        isRest: e.target.checked,
                        exercises: e.target.checked ? [] : dayPlan.exercises,
                      })
                    }
                    className="w-4 h-4 accent-neon-blue rounded"
                  />
                </label>
              </div>

              {!dayPlan.isRest && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-text-primary">
                      Exercícios ({dayPlan.exercises.length})
                    </h3>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setIsAddingMode(true)}
                      className="gap-1.5"
                    >
                      <Plus size={14} />
                      <span>Adicionar</span>
                    </Button>
                  </div>

                  <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragEnd={handleDragEnd}
                  >
                    <SortableContext
                      items={dayPlan.exercises.map(
                        (ex) => (ex as EditorExercise)._dndId as string
                      )}
                      strategy={verticalListSortingStrategy}
                    >
                      <div className="space-y-3">
                        {dayPlan.exercises.map((ex, idx) => (
                          <SortableExerciseItem
                            key={(ex as EditorExercise)._dndId}
                            ex={ex as EditorExercise}
                            idx={idx}
                            handleUpdateExercise={handleUpdateExercise}
                            setReplacementTarget={setReplacementTarget}
                            handleRemoveExercise={handleRemoveExercise}
                          />
                        ))}
                      </div>
                    </SortableContext>
                  </DndContext>

                  <button
                    type="button"
                    onClick={() => setIsAddingMode(true)}
                    className="w-full py-3 border border-dashed border-surface-light rounded-2xl text-text-secondary hover:text-neon-blue hover:border-neon-blue/40 flex items-center justify-center gap-2 font-semibold text-xs transition-colors cursor-pointer"
                  >
                    <Plus size={16} />
                    <span>Adicionar Exercício</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Save Bar */}
      {replacementTarget === null && !isAddingMode && (
        <div className="fixed bottom-0 left-0 right-0 px-safe-4 pt-3.5 pb-safe-3 bg-surface/95 backdrop-blur-md border-t border-surface-light z-[110]">
          <div className="max-w-3xl mx-auto flex items-center gap-3">
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              className="w-1/3"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={handleSave}
              className="flex-1 gap-2"
            >
              <Save size={16} />
              <span>Salvar Alterações</span>
            </Button>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
}

interface SortableExerciseItemProps {
  ex: EditorExercise;
  idx: number;
  handleUpdateExercise: (
    index: number,
    updates: Partial<ExerciseDefinition>
  ) => void;
  setReplacementTarget: (index: number) => void;
  handleRemoveExercise: (index: number) => void;
}

function SortableExerciseItem({
  ex,
  idx,
  handleUpdateExercise,
  setReplacementTarget,
  handleRemoveExercise,
}: SortableExerciseItemProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: ex._dndId as string });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 1 : 0,
    position: isDragging ? ('relative' as const) : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="bg-surface border border-surface-light rounded-2xl p-3.5 space-y-3"
    >
      <div className="flex items-start gap-2.5">
        <div
          {...attributes}
          {...listeners}
          className="flex items-center justify-center w-8 h-10 cursor-grab text-text-secondary hover:text-text-primary active:cursor-grabbing shrink-0"
        >
          <GripVertical size={18} />
        </div>

        <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 border border-surface-light bg-background relative">
          <ExerciseMedia
            exerciseNameOrId={ex.name || ex.id}
            name={ex.name}
            id={ex.id}
            fallbackMuscle={ex.targetMuscles?.[0]}
          />
        </div>

        <div className="flex-1 min-w-0">
          <input
            type="text"
            value={ex.name}
            onChange={(e) =>
              handleUpdateExercise(idx, { name: e.target.value })
            }
            className="font-bold text-text-primary text-sm bg-transparent border-b border-surface-light focus:outline-none focus:border-neon-blue w-full py-0.5"
          />
          <p className="text-[11px] text-text-secondary truncate mt-0.5">
            {ex.instructions || 'Sem observações'}
          </p>
        </div>

        <div className="flex gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setReplacementTarget(idx)}
            aria-label="Substituir exercício"
            className="w-10 h-10 bg-background border border-surface-light rounded-lg flex items-center justify-center text-text-secondary hover:text-neon-blue cursor-pointer"
          >
            <Replace size={15} />
          </button>
          <button
            type="button"
            onClick={() => handleRemoveExercise(idx)}
            aria-label="Remover exercício"
            className="w-10 h-10 bg-red-500/10 border border-red-500/20 rounded-lg flex items-center justify-center text-red-400 hover:bg-red-500 hover:text-white cursor-pointer"
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>

      {/* Main parameters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="bg-background rounded-xl p-2.5 border border-surface-light">
          <span className="text-[10px] text-text-secondary block">Séries</span>
          <input
            type="number"
            min={1}
            max={20}
            value={ex.sets ?? ''}
            onChange={(e) =>
              handleUpdateExercise(idx, {
                sets: Math.max(1, parseInt(e.target.value, 10) || 1),
              })
            }
            className="w-full bg-transparent font-mono font-bold text-sm text-text-primary focus:outline-none tabular-nums"
          />
        </div>
        <div className="bg-background rounded-xl p-2.5 border border-surface-light">
          <span className="text-[10px] text-text-secondary block">Reps</span>
          <input
            type="text"
            value={ex.reps ?? ''}
            onChange={(e) =>
              handleUpdateExercise(idx, { reps: e.target.value })
            }
            className="w-full bg-transparent font-mono font-bold text-sm text-text-primary focus:outline-none tabular-nums"
          />
        </div>
        <div className="bg-background rounded-xl p-2.5 border border-neon-blue/30">
          <span className="text-[10px] text-neon-blue block">Carga (kg)</span>
          <input
            type="number"
            step="0.5"
            min={0}
            placeholder="0"
            value={ex.weight ?? ''}
            onChange={(e) =>
              handleUpdateExercise(idx, {
                weight: parseFloat(e.target.value) || 0,
              })
            }
            className="w-full bg-transparent font-mono font-bold text-sm text-neon-blue focus:outline-none tabular-nums"
          />
        </div>
        <div className="bg-background rounded-xl p-2.5 border border-surface-light">
          <span className="text-[10px] text-text-secondary block">Descanso</span>
          <input
            type="text"
            placeholder="60s"
            value={ex.rest || (ex.restSeconds ? `${ex.restSeconds}s` : '')}
            onChange={(e) =>
              handleUpdateExercise(idx, { rest: e.target.value })
            }
            className="w-full bg-transparent font-mono font-bold text-sm text-text-primary focus:outline-none tabular-nums"
          />
        </div>
      </div>

      {/* Advanced options */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="bg-background rounded-xl p-2 border border-surface-light">
          <span className="text-[10px] text-text-secondary block">Tempo</span>
          <input
            type="text"
            placeholder="3010"
            value={ex.tempo || ''}
            onChange={(e) =>
              handleUpdateExercise(idx, { tempo: e.target.value })
            }
            className="w-full bg-transparent font-mono font-bold text-xs text-text-primary focus:outline-none tabular-nums"
          />
        </div>
        <div className="bg-background rounded-xl p-2 border border-surface-light">
          <span className="text-[10px] text-text-secondary block">RIR</span>
          <input
            type="text"
            placeholder="0-2"
            value={ex.rir || ''}
            onChange={(e) =>
              handleUpdateExercise(idx, { rir: e.target.value })
            }
            className="w-full bg-transparent font-mono font-bold text-xs text-text-primary focus:outline-none tabular-nums"
          />
        </div>
        <div className="bg-background rounded-xl p-2 border border-surface-light">
          <span className="text-[10px] text-text-secondary block">Técnica</span>
          <select
            value={ex.advancedTechnique || ''}
            onChange={(e) =>
              handleUpdateExercise(idx, { advancedTechnique: e.target.value })
            }
            className="w-full bg-transparent text-text-primary font-semibold text-xs outline-none cursor-pointer p-0 appearance-none"
          >
            <option value="" className="bg-surface text-text-primary">
              Nenhuma
            </option>
            <option value="Drop Set" className="bg-surface text-text-primary">
              Drop Set
            </option>
            <option value="Rest Pause" className="bg-surface text-text-primary">
              Rest Pause
            </option>
            <option value="Cluster Set" className="bg-surface text-text-primary">
              Cluster Set
            </option>
            <option value="Myo Reps" className="bg-surface text-text-primary">
              Myo Reps
            </option>
            <option value="FST-7" className="bg-surface text-text-primary">
              FST-7
            </option>
          </select>
        </div>
        <div className="bg-background rounded-xl p-2 border border-surface-light">
          <span className="text-[10px] text-text-secondary block">Superset</span>
          <select
            value={ex.supersetGroup || ''}
            onChange={(e) =>
              handleUpdateExercise(idx, { supersetGroup: e.target.value })
            }
            className="w-full bg-transparent text-text-primary font-semibold text-xs outline-none cursor-pointer p-0 appearance-none"
          >
            <option value="" className="bg-surface text-text-primary">
              Nenhum
            </option>
            <option value="A1" className="bg-surface text-text-primary">
              Grupo A1
            </option>
            <option value="A2" className="bg-surface text-text-primary">
              Grupo A2
            </option>
            <option value="A3" className="bg-surface text-text-primary">
              Grupo A3
            </option>
            <option value="B1" className="bg-surface text-text-primary">
              Grupo B1
            </option>
            <option value="B2" className="bg-surface text-text-primary">
              Grupo B2
            </option>
            <option value="B3" className="bg-surface text-text-primary">
              Grupo B3
            </option>
          </select>
        </div>
      </div>
    </div>
  );
}

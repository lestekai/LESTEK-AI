'use client';

import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';

import { useWorkoutStore, ExerciseDefinition, WorkoutDayPlan } from '@/lib/workoutStore';
import { useAppStore } from '@/lib/store';
import { getUserEntitlements } from '@/lib/plans';
import {
  EXERCISE_LIBRARY,
  searchExercises,
  type ExerciseDefinition as LibraryExercise,
} from '@/lib/exerciseLibrary';
import {
  ArrowLeft,
  Plus,
  Trash2,
  ChevronDown,
  Dumbbell,
  Search,
  Play,
  Zap,
  Lock,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ExerciseMedia } from '@/components/workout/ExerciseMedia';
import { Button } from '@/components/ui/button';

function normalizeNameForMatch(value: string): string {
  return (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function resolveExercise(query: string): LibraryExercise | null {
  if (!query) return null;
  const q = normalizeNameForMatch(query);

  const exact = EXERCISE_LIBRARY.find(
    (e) =>
      normalizeNameForMatch(e.name) === q ||
      normalizeNameForMatch(e.id) === q
  );
  if (exact) return exact;

  const results = searchExercises(query, 'Todos', 'Todas');
  if (results.length > 0) return results[0];

  const firstToken = q.split(' ')[0];
  if (firstToken && firstToken.length >= 4) {
    const partial = searchExercises(firstToken, 'Todos', 'Todas');
    if (partial.length > 0) return partial[0];
  }

  return null;
}

export default function FreeWorkoutPage() {
  const navigate = useNavigate();
  const { userTemplates, setFreeWorkout, addUserTemplate } = useWorkoutStore();
  const { profile, showPremiumModal } = useAppStore();
  const entitlements = getUserEntitlements(profile);
  const savedExtraCount = userTemplates?.length || 0;
  const reachedExtraLimit =
    entitlements.maxExtraWorkoutTemplates !== Infinity &&
    savedExtraCount >= entitlements.maxExtraWorkoutTemplates;

  const [workoutFocus, setWorkoutFocus] = useState('');
  const [addedExercises, setAddedExercises] = useState<ExerciseDefinition[]>([]);

  const [showSaveModal, setShowSaveModal] = useState(false);
  const [saveTitle, setSaveTitle] = useState('');
  const [saveSuccessMessage, setSaveSuccessMessage] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [isQuickTemplatesOpen, setIsQuickTemplatesOpen] = useState(true);

  const searchResults = useMemo(
    () => (searchQuery.trim() ? searchExercises(searchQuery, 'Todos', 'Todas').slice(0, 20) : []),
    [searchQuery]
  );

  const addExercise = (ex: LibraryExercise) => {
    const newEx: ExerciseDefinition = {
      id: ex.id,
      libraryId: ex.id,
      name: ex.name,
      sets: 3,
      reps: '10-12',
      restSeconds: 60,
      instructions: ex.instructions,
      targetMuscles: ex.targetMuscles,
      equipment: ex.equipment,
      difficulty: ex.difficulty,
    };
    setAddedExercises((prev) => [...prev, newEx]);
    setSearchQuery('');
  };

  const removeExercise = (index: number) => {
    setAddedExercises((prev) => prev.filter((_, i) => i !== index));
  };

  const updateExerciseParam = (
    index: number,
    field: keyof ExerciseDefinition,
    value: string | number
  ) => {
    setAddedExercises((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  const loadQuickRoutine = (type: string) => {
    const routines: Record<string, { title: string; exercises: string[] }> = {
      fullbody_1: {
        title: 'Full Body - Força & Hipertrofia',
        exercises: [
          'Agachamento Livre',
          'Supino Reto Barra',
          'Remada Curvada',
          'Desenvolvimento Halter',
          'Cadeira Extensora',
          'Rosca Direta',
          'Tríceps Pulley',
        ],
      },
      fullbody_2: {
        title: 'Full Body - Posterior & Core',
        exercises: [
          'Levantamento Terra Romeno',
          'Supino Inclinado Halter',
          'Puxada Alta',
          'Elevação Lateral',
          'Mesa Flexora',
          'Rosca Martelo',
          'Tríceps Testa',
        ],
      },
      push_1: {
        title: 'Empurrar - Peito, Ombro & Tríceps',
        exercises: [
          'Supino Reto Barra',
          'Supino Inclinado Halter',
          'Desenvolvimento Halter',
          'Elevação Lateral',
          'Tríceps Pulley',
          'Tríceps Testa',
        ],
      },
      pull_1: {
        title: 'Puxar - Costas & Bíceps',
        exercises: [
          'Puxada Alta',
          'Remada Curvada',
          'Remada Baixa',
          'Crucifixo Inverso',
          'Rosca Direta',
          'Rosca Martelo',
        ],
      },
      legs_1: {
        title: 'Pernas - Quadríceps',
        exercises: [
          'Agachamento Livre',
          'Leg Press',
          'Cadeira Extensora',
          'Stiff',
          'Panturrilha',
          'Prancha',
        ],
      },
      legs_2: {
        title: 'Pernas - Posterior & Glúteo',
        exercises: [
          'Levantamento Terra Romeno',
          'Mesa Flexora',
          'Elevação Pélvica',
          'Afundo',
          'Cadeira Abdutora',
          'Panturrilha',
        ],
      },
      upper: {
        title: 'Superiores Completo',
        exercises: [
          'Supino Inclinado Halter',
          'Remada Curvada',
          'Desenvolvimento Halter',
          'Puxada Alta',
          'Rosca Direta',
          'Tríceps Testa',
        ],
      },
      lower: {
        title: 'Inferiores Completo',
        exercises: [
          'Agachamento Livre',
          'Levantamento Terra Romeno',
          'Leg Press',
          'Mesa Flexora',
          'Panturrilha',
          'Prancha',
        ],
      },
    };

    const selected = routines[type];
    if (!selected) return;

    const newExs = selected.exercises
      .map((name) => {
        const found = resolveExercise(name);
        if (!found) return null;
        return {
          id: found.id,
          libraryId: found.id,
          name: found.name,
          sets: 3,
          reps: '10-12',
          restSeconds: 60,
          instructions: found.instructions,
          targetMuscles: found.targetMuscles,
          equipment: found.equipment,
          difficulty: found.difficulty,
        } as ExerciseDefinition;
      })
      .filter(Boolean) as ExerciseDefinition[];

    setAddedExercises(newExs);
    setWorkoutFocus(selected.title);
  };

  const handleStartWorkout = () => {
    if (addedExercises.length === 0) return;

    const freePlan: WorkoutDayPlan = {
      dayName: 'Treino Livre',
      focus: workoutFocus.trim() || 'Treino Personalizado',
      isRest: false,
      exercises: addedExercises,
      warmup: [],
      cooldown: [],
      intensity: 'Média',
    };

    setFreeWorkout(freePlan);
    navigate('/workouts/active?free=true');
  };

  const handleOpenSaveModal = () => {
    if (addedExercises.length === 0) return;
    if (reachedExtraLimit) {
      showPremiumModal(
        `O Plano Base permite salvar ${entitlements.maxExtraWorkoutTemplates} treino extra. Assine o Evolux Orbit (R$ 9/ano) para salvar treinos extras ilimitados.`
      );
      return;
    }
    setSaveTitle(workoutFocus.trim() || 'Treino Extra Personalizado');
    setShowSaveModal(true);
  };

  const handleConfirmSaveAsExtra = () => {
    if (addedExercises.length === 0) return;
    if (reachedExtraLimit) {
      showPremiumModal(
        `O Plano Base permite salvar ${entitlements.maxExtraWorkoutTemplates} treino extra. Assine o Evolux Orbit (R$ 9/ano) para salvar treinos extras ilimitados.`
      );
      return;
    }

    const finalTitle = saveTitle.trim() || 'Treino Extra Personalizado';
    const freePlan: WorkoutDayPlan = {
      dayName: 'Treino Livre',
      focus: finalTitle,
      isRest: false,
      exercises: addedExercises,
      warmup: [],
      cooldown: [],
      intensity: 'Média',
    };

    addUserTemplate({
      id: `user-extra-${Date.now()}`,
      generatedAt: new Date().toISOString(),
      programName: finalTitle,
      phaseName: finalTitle,
      planPromptDescription: `${addedExercises.length} exercícios personalizados`,
      schedule: [freePlan],
    });
    setShowSaveModal(false);
    setSaveSuccessMessage(`Treino "${finalTitle}" salvo nos Treinos Extras.`);
  };

  const quickItems = [
    { id: 'fullbody_1', label: 'Full Body Força', count: 7 },
    { id: 'fullbody_2', label: 'Full Body Core', count: 7 },
    { id: 'push_1', label: 'Empurrar (Push)', count: 6 },
    { id: 'pull_1', label: 'Puxar (Pull)', count: 6 },
    { id: 'legs_1', label: 'Pernas Quadríceps', count: 6 },
    { id: 'legs_2', label: 'Posterior & Glúteo', count: 6 },
    { id: 'upper', label: 'Superiores', count: 6 },
    { id: 'lower', label: 'Inferiores', count: 6 },
  ];

  return (
    <div className="min-h-[100dvh] bg-background pb-safe-nav overflow-x-clip text-text-primary flex flex-col">
      {/* Compact Header */}
      <header className="px-safe-4 pt-safe-4 pb-3.5 sticky top-0 bg-background/95 backdrop-blur-md z-30 border-b border-surface-light">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigate('/workouts')}
              aria-label="Voltar"
              className="w-11 h-11 flex items-center justify-center bg-surface border border-surface-light rounded-xl text-text-secondary hover:text-text-primary transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft size={18} />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg font-bold text-text-primary leading-tight truncate">
                Treino Livre
              </h1>
              <p className="text-xs text-text-secondary truncate">
                Monte sua lista ou carregue um modelo rápido
              </p>
            </div>
          </div>

          {entitlements.maxExtraWorkoutTemplates !== Infinity && (
            <span className="text-[11px] font-mono tabular-nums text-text-secondary bg-surface border border-surface-light px-2.5 py-1.5 rounded-lg shrink-0">
              Extras: {savedExtraCount}/{entitlements.maxExtraWorkoutTemplates}
            </span>
          )}
        </div>
      </header>

      <main className="flex-1 p-4 max-w-3xl mx-auto w-full space-y-5">
        {/* Nome do treino */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-text-secondary block">
            Nome do Treino
          </label>
          <input
            type="text"
            placeholder="Ex: Peito, Ombro e Tríceps"
            value={workoutFocus}
            onChange={(e) => setWorkoutFocus(e.target.value)}
            className="w-full h-11 bg-surface border border-surface-light rounded-xl px-3.5 font-semibold text-text-primary text-sm focus:border-neon-blue focus:outline-none transition-colors"
          />
        </div>

        {/* Buscar exercício */}
        <section className="space-y-2.5">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-secondary w-4 h-4" />
            <input
              type="text"
              placeholder="Buscar exercício para adicionar..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-11 bg-surface border border-surface-light rounded-xl pl-10 pr-10 text-text-primary text-sm font-medium outline-none focus:border-neon-blue transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpar busca"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-text-secondary hover:text-text-primary cursor-pointer"
              >
                <X size={15} />
              </button>
            )}
          </div>

          <AnimatePresence>
            {searchQuery.trim().length > 0 && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="divide-y divide-surface-light rounded-2xl border border-surface-light bg-surface overflow-hidden max-h-80 overflow-y-auto"
              >
                {searchResults.length > 0 ? (
                  searchResults.map((ex) => (
                    <button
                      type="button"
                      key={ex.id}
                      onClick={() => addExercise(ex)}
                      className="w-full p-3 flex justify-between items-center text-left hover:bg-surface-light/60 transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-12 h-12 rounded-lg overflow-hidden shrink-0 border border-surface-light bg-background relative">
                          <ExerciseMedia
                            exerciseNameOrId={ex.name || ex.id}
                            name={ex.name}
                            id={ex.id}
                            fallbackMuscle={ex.targetMuscles?.[0]}
                          />
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-semibold text-sm text-text-primary truncate group-hover:text-neon-blue">
                            {ex.name}
                          </h4>
                          <p className="text-xs text-text-secondary truncate">
                            {ex.targetMuscles.join(' · ')}
                          </p>
                        </div>
                      </div>
                      <div className="w-10 h-10 bg-neon-blue/10 text-neon-blue rounded-lg flex items-center justify-center shrink-0 ml-2">
                        <Plus size={16} />
                      </div>
                    </button>
                  ))
                ) : (
                  <div className="p-4 text-center text-xs text-text-secondary">
                    Nenhum exercício encontrado para &ldquo;{searchQuery.trim()}&rdquo;.
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* Modelos Rápidos */}
        {addedExercises.length === 0 && (
          <section className="bg-surface border border-surface-light rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setIsQuickTemplatesOpen(!isQuickTemplatesOpen)}
              className="w-full px-4 py-3.5 flex items-center justify-between text-left cursor-pointer"
            >
              <span className="text-xs font-bold text-neon-blue flex items-center gap-2">
                <Zap size={15} />
                <span>Modelos Rápidos</span>
              </span>
              <ChevronDown
                size={16}
                className={`text-text-secondary transition-transform ${
                  isQuickTemplatesOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            <AnimatePresence>
              {isQuickTemplatesOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden border-t border-surface-light"
                >
                  <div className="p-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {quickItems.map((q) => (
                      <button
                        type="button"
                        key={q.id}
                        onClick={() => loadQuickRoutine(q.id)}
                        className="p-3 min-h-[56px] rounded-xl bg-background border border-surface-light text-left hover:border-neon-blue/40 transition-colors cursor-pointer group"
                      >
                        <span className="block text-text-primary font-semibold text-xs group-hover:text-neon-blue truncate">
                          {q.label}
                        </span>
                        <span className="text-[11px] text-text-secondary font-mono tabular-nums">
                          {q.count} exercícios
                        </span>
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        )}

        {/* Lista Atual */}
        <section className="space-y-2.5">
          <div className="flex justify-between items-center">
            <h2 className="text-xs font-bold text-text-secondary">
              Exercícios Selecionados ({addedExercises.length})
            </h2>
            {addedExercises.length > 0 && (
              <button
                type="button"
                onClick={() => setAddedExercises([])}
                className="text-xs text-red-400 hover:underline cursor-pointer py-1 px-2"
              >
                Limpar lista
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            <AnimatePresence initial={false}>
              {addedExercises.map((ex, idx) => (
                <motion.div
                  key={`${ex.id}-${idx}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  className="bg-surface border border-surface-light rounded-2xl p-3.5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 border border-surface-light bg-background relative">
                        <ExerciseMedia
                          exerciseNameOrId={ex.name || ex.id}
                          name={ex.name}
                          id={ex.id}
                          fallbackMuscle={ex.targetMuscles?.[0]}
                        />
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-bold text-text-primary text-sm truncate">
                          {idx + 1}. {ex.name}
                        </h4>
                        <span className="text-xs text-text-secondary">
                          {(ex.targetMuscles || [])[0]}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeExercise(idx)}
                      aria-label="Remover exercício"
                      className="w-10 h-10 rounded-xl bg-red-500/10 text-red-400 flex items-center justify-center shrink-0 hover:bg-red-500/20 transition-colors cursor-pointer"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-background rounded-xl p-2.5 border border-surface-light">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-xs text-text-secondary">Séries</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          aria-label="Diminuir séries"
                          onClick={() =>
                            updateExerciseParam(
                              idx,
                              'sets',
                              Math.max(1, (ex.sets || 3) - 1)
                            )
                          }
                          className="w-10 h-10 rounded-lg bg-surface border border-surface-light text-sm font-bold cursor-pointer hover:border-neon-blue/40"
                        >
                          -
                        </button>
                        <span className="font-mono font-bold text-sm w-5 text-center text-text-primary tabular-nums">
                          {ex.sets}
                        </span>
                        <button
                          type="button"
                          aria-label="Aumentar séries"
                          onClick={() =>
                            updateExerciseParam(idx, 'sets', Math.min(20, (ex.sets || 3) + 1))
                          }
                          className="w-10 h-10 rounded-lg bg-surface border border-surface-light text-sm font-bold cursor-pointer hover:border-neon-blue/40"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between px-1">
                      <span className="text-xs text-text-secondary">Reps</span>
                      <input
                        type="text"
                        value={ex.reps}
                        onChange={(e) =>
                          updateExerciseParam(idx, 'reps', e.target.value)
                        }
                        className="w-20 h-10 bg-surface border border-surface-light rounded-lg text-center font-mono font-bold text-sm text-text-primary outline-none px-2 focus:border-neon-blue tabular-nums"
                      />
                    </div>

                    <div className="flex items-center justify-between px-1">
                      <span className="text-xs text-text-secondary">Descanso (s)</span>
                      <input
                        type="number"
                        min={15}
                        max={300}
                        step={5}
                        value={ex.restSeconds ?? 60}
                        onChange={(e) =>
                          updateExerciseParam(
                            idx,
                            'restSeconds',
                            Math.max(15, parseInt(e.target.value, 10) || 60)
                          )
                        }
                        className="w-20 h-10 bg-surface border border-surface-light rounded-lg text-center font-mono font-bold text-sm text-text-primary outline-none px-2 focus:border-neon-blue tabular-nums"
                      />
                    </div>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>

            {addedExercises.length === 0 && (
              <div className="border border-dashed border-surface-light bg-surface/40 py-10 rounded-2xl text-center text-text-secondary space-y-2">
                <Dumbbell size={26} className="mx-auto text-text-secondary/40" />
                <p className="text-xs px-6">
                  Busque exercícios acima ou escolha um modelo rápido.
                </p>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Bottom Action Bar */}
      <div className="fixed bottom-0 left-0 right-0 p-4 bg-surface/95 backdrop-blur-md border-t border-surface-light z-40">
        <div className="max-w-3xl mx-auto flex gap-2.5">
          <Button
            type="button"
            variant="secondary"
            onClick={handleOpenSaveModal}
            disabled={addedExercises.length === 0}
            className="flex-1 gap-1.5 h-11"
          >
            <span>Salvar Extra</span>
            {reachedExtraLimit && <Lock size={12} className="opacity-75" />}
          </Button>
          <Button
            type="button"
            onClick={handleStartWorkout}
            disabled={addedExercises.length === 0}
            className="flex-[2] gap-2 h-11"
          >
            <Play size={15} className="fill-current" />
            <span>Iniciar Agora</span>
          </Button>
        </div>
      </div>

      {/* Save Modal */}
      <AnimatePresence>
        {showSaveModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-background/85 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="bg-surface border border-surface-light p-5 rounded-2xl max-w-sm w-full space-y-4"
            >
              <div>
                <h3 className="text-base font-bold text-text-primary">
                  Salvar nos Treinos Extras
                </h3>
                <p className="text-xs text-text-secondary mt-1">
                  Ficará disponível no hub para reutilizar quando quiser.
                </p>
              </div>

              <div>
                <label className="text-xs font-medium text-text-secondary block mb-1.5">
                  Nome do Treino
                </label>
                <input
                  type="text"
                  value={saveTitle}
                  onChange={(e) => setSaveTitle(e.target.value)}
                  placeholder="Ex: Treino de Peito"
                  className="w-full h-11 bg-background border border-surface-light rounded-xl px-3.5 font-semibold text-text-primary text-sm focus:border-neon-blue focus:outline-none"
                />
              </div>

              <div className="flex gap-2.5 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowSaveModal(false)}
                  className="flex-1 h-11"
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  onClick={handleConfirmSaveAsExtra}
                  className="flex-1 h-11"
                >
                  Salvar
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Success Toast */}
      <AnimatePresence>
        {saveSuccessMessage && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-24 left-4 right-4 z-50 max-w-md mx-auto bg-surface border border-neon-blue/40 p-4 rounded-2xl space-y-3 shadow-xl"
          >
            <p className="text-xs font-bold text-text-primary text-center">
              {saveSuccessMessage}
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => navigate('/workouts')}
                className="flex-1 h-10"
              >
                Ver nos Treinos
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setSaveSuccessMessage(null);
                  handleStartWorkout();
                }}
                className="flex-1 h-10"
              >
                Iniciar Agora
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

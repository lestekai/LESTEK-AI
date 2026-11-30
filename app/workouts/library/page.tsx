'use client';

import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  EXERCISE_LIBRARY,
  searchExercises,
  ExerciseDefinition,
} from '@/lib/exerciseLibrary';
import { BottomNav } from '@/components/BottomNav';
import {
  Search,
  Dumbbell,
  Tag,
  AlertTriangle,
  ArrowLeft,
  Activity,
  X,
  RotateCcw,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ExerciseMedia } from '@/components/workout/ExerciseMedia';
import { getCommonErrorsForExercise } from '@/lib/errorGenerator';

const DIFFICULTIES = ['Todas', 'Iniciante', 'Intermediário', 'Avançado'] as const;

export default function LibraryPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMuscle, setSelectedMuscle] = useState<string>('Todos');
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('Todas');
  const [selectedEquipment, setSelectedEquipment] = useState<string>('Todos');
  const [selectedExercise, setSelectedExercise] =
    useState<ExerciseDefinition | null>(null);
  const [visibleCount, setVisibleCount] = useState(24);

  const navigate = useNavigate();

  const allMuscles = useMemo(
    () =>
      Array.from(
        new Set(EXERCISE_LIBRARY.flatMap((ex) => ex.targetMuscles || []).filter(Boolean))
      ).sort(),
    []
  );

  const allEquipments = useMemo(
    () =>
      Array.from(
        new Set(EXERCISE_LIBRARY.map((ex) => ex.equipment).filter(Boolean) as string[])
      ).sort(),
    []
  );

  const results = useMemo(
    () =>
      searchExercises(
        searchQuery,
        selectedMuscle,
        selectedDifficulty,
        selectedEquipment
      ),
    [searchQuery, selectedMuscle, selectedDifficulty, selectedEquipment]
  );

  const visibleResults = results.slice(0, visibleCount);
  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    selectedMuscle !== 'Todos' ||
    selectedDifficulty !== 'Todas' ||
    selectedEquipment !== 'Todos';

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedMuscle('Todos');
    setSelectedDifficulty('Todas');
    setSelectedEquipment('Todos');
    setVisibleCount(24);
  };

  return (
    <div className="min-h-[100dvh] bg-background pb-safe-nav overflow-x-clip text-text-primary font-sans">
      <header className="px-safe-4 pt-safe-4 pb-3.5 sticky top-0 bg-background/95 backdrop-blur-xl z-20 border-b border-surface-light">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label="Voltar"
              className="w-11 h-11 flex items-center justify-center bg-surface border border-surface-light rounded-xl text-text-secondary hover:text-text-primary transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft size={18} />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg font-bold text-text-primary leading-tight truncate">
                Biblioteca de Exercícios
              </h1>
              <p className="text-xs text-neon-blue font-medium font-mono tabular-nums">
                {results.length} movimentos disponíveis
              </p>
            </div>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="h-10 px-3 rounded-xl bg-surface border border-surface-light text-xs font-semibold text-text-secondary hover:text-neon-blue flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
            >
              <RotateCcw size={13} />
              <span>Limpar</span>
            </button>
          )}
        </div>
      </header>

      <main className="p-4 max-w-5xl mx-auto space-y-4">
        {/* Busca + Filtros Secundários */}
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_auto] gap-2.5">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-secondary w-4 h-4" />
            <input
              type="text"
              placeholder="Buscar exercício, músculo ou equipamento..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setVisibleCount(24);
              }}
              className="w-full h-11 bg-surface border border-surface-light rounded-xl pl-10 pr-10 text-sm text-text-primary outline-none focus:border-neon-blue transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setVisibleCount(24);
                }}
                aria-label="Limpar busca"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-text-secondary hover:text-text-primary cursor-pointer"
              >
                <X size={15} />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 md:flex gap-2">
            <select
              aria-label="Filtrar por nível"
              value={selectedDifficulty}
              onChange={(e) => {
                setSelectedDifficulty(e.target.value);
                setVisibleCount(24);
              }}
              className="h-11 px-3 bg-surface border border-surface-light rounded-xl text-xs font-semibold text-text-primary outline-none focus:border-neon-blue cursor-pointer"
            >
              {DIFFICULTIES.map((d) => (
                <option key={d} value={d} className="bg-surface text-text-primary">
                  Nível: {d}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por equipamento"
              value={selectedEquipment}
              onChange={(e) => {
                setSelectedEquipment(e.target.value);
                setVisibleCount(24);
              }}
              className="h-11 px-3 bg-surface border border-surface-light rounded-xl text-xs font-semibold text-text-primary outline-none focus:border-neon-blue cursor-pointer"
            >
              <option value="Todos" className="bg-surface text-text-primary">
                Equip.: Todos
              </option>
              {allEquipments.map((eq) => (
                <option key={eq} value={eq} className="bg-surface text-text-primary">
                  {eq}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Filtros por grupo muscular */}
        <div className="flex gap-1.5 overflow-x-auto hide-scrollbar pb-1">
          <button
            type="button"
            onClick={() => {
              setSelectedMuscle('Todos');
              setVisibleCount(24);
            }}
            className={`h-10 px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
              selectedMuscle === 'Todos'
                ? 'bg-neon-blue text-black font-bold'
                : 'bg-surface border border-surface-light text-text-secondary hover:text-text-primary'
            }`}
          >
            Todos
          </button>
          {allMuscles.map((muscle) => (
            <button
              key={muscle}
              type="button"
              onClick={() => {
                setSelectedMuscle(selectedMuscle === muscle ? 'Todos' : muscle);
                setVisibleCount(24);
              }}
              className={`h-10 px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                selectedMuscle === muscle
                  ? 'bg-neon-blue text-black font-bold'
                  : 'bg-surface border border-surface-light text-text-secondary hover:text-text-primary'
              }`}
            >
              {muscle}
            </button>
          ))}
        </div>

        {/* Grade de Exercícios */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {visibleResults.map((ex) => (
            <button
              key={ex.id}
              type="button"
              onClick={() => setSelectedExercise(ex)}
              className="bg-surface border border-surface-light p-3.5 rounded-2xl text-left hover:border-neon-blue/40 transition-colors group flex gap-3.5 items-center cursor-pointer"
            >
              <div className="w-16 h-16 shrink-0 bg-background rounded-xl overflow-hidden border border-surface-light flex items-center justify-center pointer-events-none">
                <ExerciseMedia
                  exerciseNameOrId={ex.name || ex.id}
                  name={ex.name}
                  id={ex.id}
                  fallbackMuscle={ex.targetMuscles[0] || 'Corpo Todo'}
                  priority={false}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-bold text-text-primary text-sm group-hover:text-neon-blue transition-colors truncate">
                  {ex.name}
                </h3>
                <p className="text-xs text-text-secondary mt-1 truncate">
                  <span
                    className={
                      ex.difficulty === 'Iniciante'
                        ? 'text-emerald-400'
                        : ex.difficulty === 'Intermediário'
                          ? 'text-neon-blue'
                          : 'text-red-400'
                    }
                  >
                    {ex.difficulty}
                  </span>
                  {' · '}
                  {ex.targetMuscles.slice(0, 2).join(', ')}
                </p>
                {ex.equipment && (
                  <p className="text-[11px] text-text-secondary/80 mt-0.5 truncate">
                    {ex.equipment}
                  </p>
                )}
              </div>
            </button>
          ))}

          {results.length === 0 && (
            <div className="col-span-full py-12 px-4 bg-surface border border-dashed border-surface-light rounded-2xl text-center space-y-3">
              <p className="text-text-secondary text-xs">
                Nenhum exercício encontrado para esta combinação de filtros.
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="h-10 px-4 rounded-xl bg-neon-blue text-black text-xs font-bold cursor-pointer"
                >
                  Limpar filtros
                </button>
              )}
            </div>
          )}
        </div>

        {visibleCount < results.length && (
          <div className="pt-2 flex justify-center">
            <button
              type="button"
              onClick={() => setVisibleCount((prev) => prev + 24)}
              className="h-11 px-6 bg-surface border border-surface-light hover:border-neon-blue/40 text-text-primary rounded-xl font-semibold text-xs transition-colors cursor-pointer"
            >
              Carregar mais ({results.length - visibleCount})
            </button>
          </div>
        )}
      </main>

      {/* Modal de Detalhes do Exercício */}
      <AnimatePresence>
        {selectedExercise && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="fixed inset-0 z-50 bg-background flex flex-col overflow-y-auto"
          >
            <div className="sticky top-0 bg-background/95 backdrop-blur-xl px-safe-4 pt-safe-4 pb-3.5 border-b border-surface-light z-20">
              <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedExercise(null)}
                  aria-label="Fechar detalhes"
                  className="w-11 h-11 flex items-center justify-center bg-surface border border-surface-light rounded-xl text-text-secondary hover:text-text-primary transition-colors cursor-pointer shrink-0"
                >
                  <ArrowLeft size={18} />
                </button>
                <div className="flex-1 min-w-0">
                  <h2 className="text-base font-bold text-text-primary truncate">
                    {selectedExercise.name}
                  </h2>
                  <p className="text-xs text-text-secondary flex items-center gap-1.5 truncate">
                    <Dumbbell size={12} className="text-neon-blue shrink-0" />
                    <span>{selectedExercise.equipment || 'Livre'}</span>
                    <span>·</span>
                    <span>{selectedExercise.difficulty}</span>
                  </p>
                </div>
              </div>
            </div>

            <div className="p-4 pb-safe-nav space-y-4 max-w-3xl mx-auto w-full">
              <div className="bg-surface border border-surface-light rounded-2xl overflow-hidden aspect-video">
                <ExerciseMedia
                  exerciseNameOrId={selectedExercise.name || selectedExercise.id}
                  name={selectedExercise.name}
                  id={selectedExercise.id}
                  fallbackMuscle={selectedExercise.targetMuscles[0] || 'Corpo Todo'}
                  priority={true}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {selectedExercise.description && (
                  <div className="space-y-2.5 bg-surface p-4 rounded-2xl border border-surface-light">
                    <h3 className="text-xs font-bold text-neon-blue flex items-center gap-1.5">
                      <Activity size={14} /> Foco e resumo
                    </h3>
                    <ul className="space-y-2">
                      {selectedExercise.description
                        .split('.')
                        .map((s) => s.trim())
                        .filter((s) => s.length > 5)
                        .map((desc, i) => (
                          <li
                            key={i}
                            className="flex items-start gap-2 text-xs text-text-secondary leading-relaxed"
                          >
                            <span className="text-neon-blue font-bold">·</span>
                            <span>{desc}.</span>
                          </li>
                        ))}
                    </ul>
                  </div>
                )}

                <div className="space-y-2.5 bg-surface p-4 rounded-2xl border border-surface-light">
                  <h3 className="text-xs font-bold text-neon-blue flex items-center gap-1.5">
                    <Tag size={14} /> Como executar
                  </h3>
                  <ul className="space-y-2">
                    {selectedExercise.instructions
                      .split('.')
                      .map((s) => s.trim())
                      .filter((s) => s.length > 5)
                      .map((inst, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-2 text-xs text-text-secondary leading-relaxed"
                        >
                          <span className="text-neon-blue font-bold">·</span>
                          <span>{inst}.</span>
                        </li>
                      ))}
                  </ul>
                </div>
              </div>

              <div className="space-y-2.5 bg-red-500/5 p-4 rounded-2xl border border-red-500/20">
                <h3 className="text-xs font-bold text-red-400 flex items-center gap-1.5">
                  <AlertTriangle size={14} /> Erros comuns a evitar
                </h3>
                <ul className="space-y-2">
                  {(selectedExercise.commonErrors?.length
                    ? selectedExercise.commonErrors
                    : getCommonErrorsForExercise(
                        selectedExercise.name,
                        selectedExercise.targetMuscles
                      )
                  ).map((err, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2 text-xs text-text-primary/85 leading-relaxed"
                    >
                      <span className="text-red-400 font-bold">·</span>
                      <span>{err}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <BottomNav />
    </div>
  );
}

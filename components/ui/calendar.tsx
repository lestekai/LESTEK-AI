"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Edit3,
  Plus,
  Trash2,
  CheckCircle2,
  Play,
  Search,
  Replace,
  Save,
  X,
  ArrowUp,
  ArrowDown,
  ArrowUpRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  useWorkoutStore,
  ExerciseDefinition,
  WorkoutDayPlan,
  WorkoutLog,
  ExerciseSetConfig,
  normalizeWorkoutPlan,
} from "@/lib/workoutStore";
import {
  searchExercises,
  ExerciseLibraryItem,
} from "@/lib/exerciseLibrary";
import { getProgressionStats } from "@/lib/loadProgression";
import { ExerciseMedia } from "@/components/workout/ExerciseMedia";

const dayNames = ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"];
const fullDayNames = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
];
const monthNames = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

let calendarUidCounter = 0;
function nextCalendarUid(prefix: string): string {
  calendarUidCounter += 1;
  return `${prefix}-${calendarUidCounter}`;
}

export function formatDateKey(date: Date): string {
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

interface CalendarDayProps {
  day: number | string;
  isHeader?: boolean;
  isSelected?: boolean;
  isToday?: boolean;
  hasCompletedLog?: boolean;
  hasPlannedActivity?: boolean;
  isRestDay?: boolean;
  onClick?: () => void;
}

const CalendarDay: React.FC<CalendarDayProps> = ({
  day,
  isHeader,
  isSelected,
  isToday,
  hasCompletedLog,
  hasPlannedActivity,
  onClick,
}) => {
  if (isHeader) {
    return (
      <div className="col-span-1 row-span-1 flex h-7 w-full items-center justify-center">
        <span className="font-mono text-[10px] font-semibold tracking-wider text-text-secondary">
          {day}
        </span>
      </div>
    );
  }

  let dayStyle =
    "bg-background/60 text-text-secondary hover:bg-surface-light hover:text-text-primary border border-transparent";

  if (isSelected) {
    dayStyle =
      "bg-neon-blue text-black font-bold border border-neon-blue";
  } else if (hasCompletedLog) {
    dayStyle =
      "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/45 font-semibold hover:bg-emerald-500/30";
  } else if (hasPlannedActivity) {
    dayStyle =
      "bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/45 font-medium hover:bg-amber-500/30";
  }

  if (isToday && !isSelected) {
    dayStyle += " ring-2 ring-neon-blue";
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={`col-span-1 row-span-1 relative flex h-11 w-full flex-col items-center justify-center rounded-xl transition-colors duration-150 cursor-pointer active:scale-95 ${dayStyle}`}
    >
      <span className="text-xs sm:text-sm font-mono tabular-nums leading-none">
        {day}
      </span>

      <div className="mt-1 flex items-center gap-0.5 h-1.5">
        {hasCompletedLog && (
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              isSelected ? "bg-black" : "bg-emerald-500"
            }`}
          />
        )}
        {!hasCompletedLog && hasPlannedActivity && (
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              isSelected ? "bg-black/80" : "bg-amber-500"
            }`}
          />
        )}
      </div>
    </button>
  );
};

interface CalendarProps {
  onOpenRoutineEditor?: (dayIndex: number) => void;
  className?: string;
}

export function Calendar({ onOpenRoutineEditor, className = "" }: CalendarProps) {
  const navigate = useNavigate();
  const {
    currentPlan,
    workoutHistory: rawHistory,
  } = useWorkoutStore();

  const workoutHistory = useMemo(
    () => (Array.isArray(rawHistory) ? rawHistory : []),
    [rawHistory]
  );

  const today = useMemo(() => new Date(), []);
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [selectedDate, setSelectedDate] = useState<Date>(today);
  const [isDayEditorOpen, setIsDayEditorOpen] = useState(false);
  const [saveToast, setSaveToast] = useState<string | null>(null);

  const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
  const firstDayOfWeek = firstDayOfMonth.getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleGoToToday = () => {
    const now = new Date();
    setViewMonth(now.getMonth());
    setViewYear(now.getFullYear());
    setSelectedDate(now);
  };

  const getPlanDayIndex = (date: Date): number => {
    const jsDay = date.getDay();
    return jsDay === 0 ? 6 : jsDay - 1;
  };

  const getLogForDate = useCallback(
    (date: Date): WorkoutLog | undefined => {
      const targetKey = formatDateKey(date);
      return workoutHistory.find((log) => {
        if (!log.date) return false;
        const d = new Date(log.date);
        return formatDateKey(d) === targetKey;
      });
    },
    [workoutHistory]
  );

  const getPlannedDayForDate = useCallback(
    (date: Date): WorkoutDayPlan | undefined => {
      if (!currentPlan) return undefined;
      const key = formatDateKey(date);
      if (currentPlan.dateOverrides && currentPlan.dateOverrides[key]) {
        return currentPlan.dateOverrides[key];
      }
      const schedule = currentPlan.schedule || [];
      if (schedule.length === 0) return undefined;
      const idx = getPlanDayIndex(date);
      if (schedule[idx]) return schedule[idx];
      return {
        dayName: fullDayNames[date.getDay()],
        focus: "Descanso",
        isRest: true,
        exercises: [],
        intensity: "Leve",
      };
    },
    [currentPlan]
  );

  const monthStats = useMemo(() => {
    let completedCount = 0;
    let activeScheduledDays = 0;

    for (let d = 1; d <= daysInMonth; d++) {
      const dateObj = new Date(viewYear, viewMonth, d);
      const log = getLogForDate(dateObj);
      const planned = getPlannedDayForDate(dateObj);

      if (log) {
        completedCount++;
      }
      if (planned && !planned.isRest && (planned.exercises?.length || 0) > 0) {
        activeScheduledDays++;
      }
    }

    return { completedCount, activeScheduledDays };
  }, [viewYear, viewMonth, daysInMonth, getLogForDate, getPlannedDayForDate]);

  const selectedLog = useMemo(
    () => getLogForDate(selectedDate),
    [selectedDate, getLogForDate]
  );
  const selectedPlanDay = useMemo(
    () => getPlannedDayForDate(selectedDate),
    [selectedDate, getPlannedDayForDate]
  );
  const selectedPlanIndex = getPlanDayIndex(selectedDate);

  const selectedDayExercisesPreview = useMemo(() => {
    if (selectedLog && selectedLog.exerciseLogs && selectedLog.exerciseLogs.length > 0) {
      return selectedLog.exerciseLogs.map((exLog) => {
        const validSets = (exLog.setsLog || []).filter((s) => s.setNumber !== 99);
        const maxWeight =
          validSets.length > 0
            ? Math.max(...validSets.map((s) => s.weight || 0))
            : 0;
        const repsSummary =
          validSets.length > 0
            ? validSets.map((s) => s.reps).join("/")
            : "10";
        return {
          id: exLog.exerciseId,
          name: exLog.exerciseName,
          setsCount: validSets.length || 3,
          repsDisplay: `${repsSummary}`,
          weightDisplay: `${maxWeight} kg`,
          isFromLog: true,
        };
      });
    }

    if (selectedPlanDay && !selectedPlanDay.isRest && selectedPlanDay.exercises) {
      return selectedPlanDay.exercises.map((ex) => {
        let configuredWeight = ex.weight;
        if (
          (configuredWeight === undefined || configuredWeight === null) &&
          ex.setDetails &&
          ex.setDetails.length > 0
        ) {
          configuredWeight = Math.max(...ex.setDetails.map((s) => s.weight || 0));
        }
        if (configuredWeight === undefined || configuredWeight === null) {
          const stats = getProgressionStats(ex.name, ex.reps, workoutHistory);
          configuredWeight = stats.lastWeight ?? stats.suggestedWeight ?? 0;
        }

        return {
          id: ex.id,
          name: ex.name,
          setsCount: ex.sets || 3,
          repsDisplay: `${ex.reps || "10-12"}`,
          weightDisplay: `${configuredWeight} kg`,
          isFromLog: false,
        };
      });
    }

    return [];
  }, [selectedLog, selectedPlanDay, workoutHistory]);

  const renderCalendarDays = () => {
    const days: React.ReactNode[] = [
      ...dayNames.map((day) => (
        <CalendarDay key={`header-${day}`} day={day} isHeader />
      )),
      ...Array(firstDayOfWeek)
        .fill(null)
        .map((_, i) => (
          <div
            key={`empty-start-${i}`}
            className="col-span-1 row-span-1 h-11 w-full"
          />
        )),
      ...Array(daysInMonth)
        .fill(null)
        .map((_, i) => {
          const dayNumber = i + 1;
          const dateObj = new Date(viewYear, viewMonth, dayNumber);
          const isSelected =
            formatDateKey(dateObj) === formatDateKey(selectedDate);
          const isToday = formatDateKey(dateObj) === formatDateKey(today);
          const log = getLogForDate(dateObj);
          const planned = getPlannedDayForDate(dateObj);
          const hasPlannedActivity = Boolean(
            planned && !planned.isRest && (planned.exercises?.length || 0) > 0
          );

          return (
            <CalendarDay
              key={`date-${dayNumber}`}
              day={dayNumber}
              isSelected={isSelected}
              isToday={isToday}
              hasCompletedLog={Boolean(log)}
              hasPlannedActivity={hasPlannedActivity}
              isRestDay={Boolean(planned?.isRest)}
              onClick={() => setSelectedDate(dateObj)}
            />
          );
        }),
    ];

    return days;
  };

  return (
    <>
      <BentoCard height="h-auto" className={className} showHoverGradient={false}>
        <AnimatePresence>
          {saveToast && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="mb-4 rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-emerald-400"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 size={15} />
                <span>{saveToast}</span>
              </div>
              <button
                type="button"
                onClick={() => setSaveToast(null)}
                className="text-emerald-400/70 hover:text-emerald-300 cursor-pointer"
              >
                <X size={14} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="space-y-4">
          {/* Header & Month Controls */}
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 text-xs text-text-secondary">
                <CalendarIcon size={14} className="text-neon-blue" />
                <span className="font-semibold text-text-primary font-display text-sm sm:text-base">
                  {monthNames[viewMonth]}{" "}
                  <span className="text-neon-blue font-mono tabular-nums">
                    {viewYear}
                  </span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-[11px]">
                  {monthStats.completedCount} feitos
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {(viewMonth !== today.getMonth() ||
                viewYear !== today.getFullYear() ||
                formatDateKey(selectedDate) !== formatDateKey(today)) && (
                <button
                  type="button"
                  onClick={handleGoToToday}
                  className="h-9 px-2.5 rounded-lg text-xs font-semibold bg-neon-blue/10 text-neon-blue border border-neon-blue/25 hover:bg-neon-blue/20 transition-colors cursor-pointer"
                >
                  Hoje
                </button>
              )}
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Mês anterior"
                className="h-9 w-9 rounded-lg bg-background border border-surface-light flex items-center justify-center text-text-secondary hover:text-text-primary hover:border-neon-blue/40 transition-colors cursor-pointer"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Próximo mês"
                className="h-9 w-9 rounded-lg bg-background border border-surface-light flex items-center justify-center text-text-secondary hover:text-text-primary hover:border-neon-blue/40 transition-colors cursor-pointer"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {renderCalendarDays()}
          </div>

          {/* Minimal Legend */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-secondary pt-2 border-t border-surface-light">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>Concluído</span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-amber-600 dark:text-amber-400">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                <span>Planejado</span>
              </span>
            </div>
          </div>

          {/* Selected Day Summary & Direct Editor */}
          <div className="pt-3 border-t border-surface-light space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs text-text-secondary font-mono tabular-nums">
                  <span className="font-semibold text-text-primary font-sans">
                    {fullDayNames[selectedDate.getDay()]},{" "}
                    {selectedDate.getDate().toString().padStart(2, "0")}/
                    {(selectedDate.getMonth() + 1).toString().padStart(2, "0")}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {selectedLog
                      ? "Concluído"
                      : selectedPlanDay?.isRest
                        ? "Descanso"
                        : "Planejado"}
                  </span>
                  {selectedLog && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-400 font-semibold">
                        {(selectedLog.totalVolume || 0).toLocaleString("pt-BR")} kg
                      </span>
                    </>
                  )}
                </div>
                <h3 className="text-sm sm:text-base font-bold text-text-primary mt-0.5 truncate">
                  {selectedLog
                    ? selectedLog.dayFocus
                    : selectedPlanDay?.isRest
                      ? "Recuperação Muscular"
                      : selectedPlanDay?.focus || "Treino Personalizado"}
                </h3>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {!selectedPlanDay?.isRest &&
                  (selectedPlanDay?.exercises?.length || 0) > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        navigate(
                          `/workouts/active?dayIndex=${selectedPlanIndex}&dateKey=${formatDateKey(selectedDate)}`
                        )
                      }
                      className="gap-1.5 h-9"
                    >
                      <Play size={13} className="text-neon-blue" />
                      <span>Treinar</span>
                    </Button>
                  )}
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setIsDayEditorOpen(true)}
                  className="gap-1.5 h-9"
                >
                  <Edit3 size={13} />
                  <span>Editar Dia</span>
                </Button>
                {onOpenRoutineEditor && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => onOpenRoutineEditor(selectedPlanIndex)}
                    className="gap-1.5 h-9 hidden sm:inline-flex"
                  >
                    <Dumbbell size={13} />
                    <span>Ficha</span>
                  </Button>
                )}
              </div>
            </div>

            {selectedDayExercisesPreview.length > 0 ? (
              <div className="divide-y divide-surface-light rounded-xl border border-surface-light bg-background/50 max-h-48 overflow-y-auto custom-scrollbar">
                {selectedDayExercisesPreview.map((item, idx) => (
                  <button
                    type="button"
                    key={`${item.id}-${idx}`}
                    onClick={() => setIsDayEditorOpen(true)}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-surface-light/60 transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono text-[11px] text-text-secondary w-5 tabular-nums">
                        {(idx + 1).toString().padStart(2, "0")}
                      </span>
                      <span className="text-xs font-medium text-text-primary truncate group-hover:text-neon-blue transition-colors">
                        {item.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 font-mono text-xs tabular-nums">
                      <span className="text-text-secondary">
                        {item.setsCount}×{item.repsDisplay}
                      </span>
                      <span aria-hidden="true" className="text-text-secondary/40">
                        ·
                      </span>
                      <span className="font-bold text-neon-blue">
                        {item.weightDisplay}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-surface-light p-3.5 flex items-center justify-between gap-3">
                <p className="text-xs text-text-secondary">
                  {selectedPlanDay?.isRest
                    ? "Dia configurado como descanso."
                    : "Nenhum exercício para este dia."}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsDayEditorOpen(true)}
                  className="shrink-0 gap-1"
                >
                  <Plus size={14} />
                  <span>Adicionar</span>
                </Button>
              </div>
            )}
          </div>
        </div>
      </BentoCard>

      {isDayEditorOpen && (
        <CalendarDayEditorModal
          date={selectedDate}
          onClose={() => setIsDayEditorOpen(false)}
          onSaved={(msg) => {
            setSaveToast(msg);
            setTimeout(() => setSaveToast(null), 4000);
          }}
        />
      )}
    </>
  );
}

interface CalendarDayEditorModalProps {
  date: Date;
  onClose: () => void;
  onSaved?: (message: string) => void;
}

interface EditableExerciseItem extends ExerciseDefinition {
  _uid: string;
  setDetails: ExerciseSetConfig[];
}

export function CalendarDayEditorModal({
  date,
  onClose,
  onSaved,
}: CalendarDayEditorModalProps) {
  const {
    currentPlan,
    workoutHistory: rawHistory,
    updateDayPlan,
    updateDateOverride,
    upsertWorkoutLogForDate,
    removeWorkoutLog,
    setPlan,
  } = useWorkoutStore();

  const workoutHistory = useMemo(
    () => (Array.isArray(rawHistory) ? rawHistory : []),
    [rawHistory]
  );

  const dateKey = formatDateKey(date);
  const jsDay = date.getDay();
  const planDayIndex = jsDay === 0 ? 6 : jsDay - 1;

  const existingLog = useMemo(() => {
    return workoutHistory.find((log) => {
      if (!log.date) return false;
      return formatDateKey(new Date(log.date)) === dateKey;
    });
  }, [workoutHistory, dateKey]);

  const baseDayPlan: WorkoutDayPlan = useMemo(() => {
    if (currentPlan?.dateOverrides?.[dateKey]) {
      return currentPlan.dateOverrides[dateKey];
    }
    if (currentPlan?.schedule?.[planDayIndex]) {
      return currentPlan.schedule[planDayIndex];
    }
    return {
      dayName: fullDayNames[jsDay],
      focus: existingLog?.dayFocus || "Treino Personalizado",
      isRest: false,
      warmup: [],
      exercises: [],
      cooldown: [],
      intensity: "Alta",
    };
  }, [currentPlan, dateKey, planDayIndex, jsDay, existingLog]);

  const [focus, setFocus] = useState<string>(
    existingLog?.dayFocus || baseDayPlan.focus || "Treino do Dia"
  );
  const [isRest, setIsRest] = useState<boolean>(
    existingLog ? false : Boolean(baseDayPlan.isRest)
  );
  const [durationMinutes, setDurationMinutes] = useState<number>(
    existingLog?.durationMinutes || 50
  );

  const [exercises, setExercises] = useState<EditableExerciseItem[]>(() => {
    const sourceExercises = baseDayPlan.exercises || [];

    if (existingLog?.exerciseLogs && existingLog.exerciseLogs.length > 0) {
      return existingLog.exerciseLogs.map((exLog, idx) => {
        const matchedPlanEx = sourceExercises.find(
          (pe) =>
            pe.id === exLog.exerciseId ||
            pe.name.toLowerCase().trim() ===
              exLog.exerciseName.toLowerCase().trim()
        );
        const validSets = (exLog.setsLog || []).filter(
          (s) => s.setNumber !== 99
        );
        const setsCount =
          validSets.length || matchedPlanEx?.sets || 3;
        const setDetails: ExerciseSetConfig[] = Array.from({
          length: setsCount,
        }).map((_, sIdx) => {
          const loggedSet = validSets[sIdx];
          return {
            setNumber: sIdx + 1,
            reps: String(
              loggedSet?.reps ??
                matchedPlanEx?.setDetails?.[sIdx]?.reps ??
                (parseInt(matchedPlanEx?.reps || "10", 10) || 10)
            ),
            weight:
              loggedSet?.weight ??
              matchedPlanEx?.setDetails?.[sIdx]?.weight ??
              matchedPlanEx?.weight ??
              0,
          };
        });

        const maxWeight =
          setDetails.length > 0
            ? Math.max(...setDetails.map((s) => s.weight || 0))
            : 0;

        return {
          id: exLog.exerciseId || matchedPlanEx?.id || `ex-${idx}`,
          name: exLog.exerciseName,
          sets: setsCount,
          reps:
            matchedPlanEx?.reps ||
            String(setDetails[0]?.reps || "10-12"),
          weight: maxWeight,
          setDetails,
          restSeconds: matchedPlanEx?.restSeconds || 60,
          rest: matchedPlanEx?.rest || `${matchedPlanEx?.restSeconds || 60}s`,
          instructions: matchedPlanEx?.instructions || "",
          targetMuscles: matchedPlanEx?.targetMuscles || ["Geral"],
          advancedTechnique:
            exLog.advancedTechnique || matchedPlanEx?.advancedTechnique || "",
          supersetGroup:
            exLog.supersetGroup || matchedPlanEx?.supersetGroup || "",
          _uid: `${exLog.exerciseId || idx}-${Math.random().toString(36).slice(2, 7)}`,
        };
      });
    }

    return sourceExercises.map((ex, idx) => {
      const stats = getProgressionStats(ex.name, ex.reps, workoutHistory);
      const defaultWeight =
        ex.weight ?? stats.lastWeight ?? stats.suggestedWeight ?? 0;
      const defaultReps = ex.reps || "10-12";
      const setsCount = Math.max(1, ex.sets || 3);

      const setDetails: ExerciseSetConfig[] = Array.from({
        length: setsCount,
      }).map((_, sIdx) => ({
        setNumber: sIdx + 1,
        reps:
          ex.setDetails?.[sIdx]?.reps !== undefined
            ? String(ex.setDetails[sIdx].reps)
            : defaultReps,
        weight:
          ex.setDetails?.[sIdx]?.weight !== undefined
            ? Number(ex.setDetails[sIdx].weight)
            : defaultWeight,
      }));

      return {
        ...ex,
        sets: setsCount,
        reps: defaultReps,
        weight: defaultWeight,
        setDetails,
        _uid: `${ex.id || idx}-${Math.random().toString(36).slice(2, 7)}`,
      };
    });
  });

  const [saveToWeeklyPlan, setSaveToWeeklyPlan] = useState<boolean>(
    () => formatDateKey(date) >= formatDateKey(new Date()) && !existingLog
  );
  const [markAsCompletedOnDate, setMarkAsCompletedOnDate] = useState<boolean>(
    Boolean(existingLog) || formatDateKey(date) <= formatDateKey(new Date())
  );

  const [pickerMode, setPickerMode] = useState<
    { type: "add" } | { type: "replace"; index: number } | null
  >(null);
  const [searchQuery, setSearchQuery] = useState("");
  const libraryResults = useMemo(
    () => searchExercises(searchQuery).slice(0, 60),
    [searchQuery]
  );

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const handleUpdateExerciseField = (
    idx: number,
    updates: Partial<EditableExerciseItem>
  ) => {
    setExercises((prev) => {
      const next = [...prev];
      const item = { ...next[idx], ...updates };

      if (updates.sets !== undefined) {
        const count = Math.max(1, Math.min(20, updates.sets));
        const currentDetails = item.setDetails || [];
        const fallbackWeight = item.weight ?? 0;
        const fallbackReps = item.reps || "10";
        item.sets = count;
        item.setDetails = Array.from({ length: count }).map((_, sIdx) => ({
          setNumber: sIdx + 1,
          reps: currentDetails[sIdx]?.reps ?? fallbackReps,
          weight: currentDetails[sIdx]?.weight ?? fallbackWeight,
        }));
      }

      if (updates.weight !== undefined) {
        const newW = Number(updates.weight) || 0;
        item.weight = newW;
        item.setDetails = (item.setDetails || []).map((s) => ({
          ...s,
          weight: newW,
        }));
      }

      if (updates.reps !== undefined) {
        item.reps = updates.reps;
        item.setDetails = (item.setDetails || []).map((s) => ({
          ...s,
          reps: updates.reps as string,
        }));
      }

      next[idx] = item;
      return next;
    });
  };

  const handleUpdateSingleSet = (
    exIdx: number,
    setIdx: number,
    field: "weight" | "reps",
    val: string
  ) => {
    setExercises((prev) => {
      const next = [...prev];
      const item = { ...next[exIdx] };
      const details = [...(item.setDetails || [])];
      if (!details[setIdx]) return prev;

      if (field === "weight") {
        const num = parseFloat(val);
        details[setIdx] = {
          ...details[setIdx],
          weight: isNaN(num) ? 0 : num,
        };
        item.weight = Math.max(...details.map((d) => d.weight || 0));
      } else {
        details[setIdx] = {
          ...details[setIdx],
          reps: val,
        };
      }

      item.setDetails = details;
      next[exIdx] = item;
      return next;
    });
  };

  const handleMoveExercise = (idx: number, direction: "up" | "down") => {
    setExercises((prev) => {
      const targetIdx = direction === "up" ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, moved);
      return copy;
    });
  };

  const handleRemoveExercise = (idx: number) => {
    setExercises((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSelectFromLibrary = (libItem: ExerciseLibraryItem) => {
    const stats = getProgressionStats(libItem.name, "10-12", workoutHistory);
    const initialWeight = stats.lastWeight ?? stats.suggestedWeight ?? 10;

    const newItem: EditableExerciseItem = {
      id: libItem.id,
      libraryId: libItem.id,
      name: libItem.name,
      sets: 3,
      reps: "10-12",
      weight: initialWeight,
      setDetails: [
        { setNumber: 1, reps: "10", weight: initialWeight },
        { setNumber: 2, reps: "10", weight: initialWeight },
        { setNumber: 3, reps: "10", weight: initialWeight },
      ],
      restSeconds: 60,
      rest: "60s",
      instructions: libItem.instructions,
      targetMuscles: libItem.targetMuscles,
      difficulty: libItem.difficulty,
      equipment: libItem.equipment,
      gifPlaceholder: libItem.gifPlaceholder,
      _uid: nextCalendarUid(libItem.id),
    };

    if (pickerMode?.type === "replace") {
      const targetIdx = pickerMode.index;
      setExercises((prev) => {
        const copy = [...prev];
        const old = copy[targetIdx];
        if (old) {
          newItem.sets = old.sets;
          newItem.reps = old.reps;
          newItem.setDetails = Array.from({ length: old.sets }).map(
            (_, sIdx) => ({
              setNumber: sIdx + 1,
              reps: old.setDetails?.[sIdx]?.reps || old.reps || "10",
              weight: initialWeight,
            })
          );
        }
        copy[targetIdx] = newItem;
        return copy;
      });
    } else {
      setExercises((prev) => [...prev, newItem]);
      setIsRest(false);
    }

    setPickerMode(null);
    setSearchQuery("");
  };

  const handleSaveAll = () => {
    const cleanedExercises: ExerciseDefinition[] = isRest
      ? []
      : exercises.map((ex) => {
          const { _uid, ...rest } = ex;
          return {
            ...rest,
            sets: ex.setDetails.length || ex.sets || 3,
            weight:
              ex.setDetails.length > 0
                ? Math.max(...ex.setDetails.map((s) => Number(s.weight) || 0))
                : Number(ex.weight) || 0,
            setDetails: ex.setDetails,
          };
        });

    const updatedDayPlan: WorkoutDayPlan = {
      ...baseDayPlan,
      dayName: baseDayPlan.dayName || `Dia ${planDayIndex + 1}`,
      focus: isRest ? "Descanso" : focus.trim() || "Treino Personalizado",
      isRest,
      exercises: cleanedExercises,
      intensity: baseDayPlan.intensity || "Alta",
    };

    if (!currentPlan) {
      const weekdayOrder = [
        "Segunda-feira",
        "Terça-feira",
        "Quarta-feira",
        "Quinta-feira",
        "Sexta-feira",
        "Sábado",
        "Domingo",
      ];
      const newSchedule: WorkoutDayPlan[] = Array.from({ length: 7 }).map(
        (_, i) =>
          i === planDayIndex
            ? updatedDayPlan
            : {
                dayName: weekdayOrder[i] || `Dia ${i + 1}`,
                focus: "Descanso",
                isRest: true,
                exercises: [],
                intensity: "Leve",
              }
      );
      setPlan(
        normalizeWorkoutPlan({
          id: `plan_${Date.now()}`,
          generatedAt: new Date().toISOString(),
          programName: "Plano Personalizado",
          phaseName: "Plano Personalizado",
          schedule: newSchedule,
        })
      );
    } else {
      if (saveToWeeklyPlan) {
        updateDayPlan(planDayIndex, updatedDayPlan);
      }
      updateDateOverride(dateKey, updatedDayPlan);
    }

    if (markAsCompletedOnDate && !isRest && cleanedExercises.length > 0) {
      let totalVolume = 0;
      const exerciseLogs = cleanedExercises.map((ex) => {
        const setsLog = (ex.setDetails || []).map((s, sIdx) => {
          const repsNum = parseInt(String(s.reps).replace(/\D/g, ""), 10) || 10;
          const weightNum = Number(s.weight) || 0;
          totalVolume += repsNum * weightNum;
          return {
            setNumber: sIdx + 1,
            reps: repsNum,
            weight: weightNum,
          };
        });

        return {
          exerciseId: ex.id,
          exerciseName: ex.name,
          advancedTechnique: ex.advancedTechnique || undefined,
          supersetGroup: ex.supersetGroup || undefined,
          setsLog,
        };
      });

      const logDateIso =
        existingLog?.date ||
        new Date(
          date.getFullYear(),
          date.getMonth(),
          date.getDate(),
          12,
          0,
          0
        ).toISOString();

      const updatedLog: WorkoutLog = {
        id: existingLog?.id || `log_${dateKey}_${Date.now()}`,
        date: logDateIso,
        dayFocus: updatedDayPlan.focus,
        durationMinutes: Number(durationMinutes) || 45,
        exercisesCompleted: cleanedExercises.length,
        totalVolume,
        perceivedEffort: existingLog?.perceivedEffort || 8,
        phaseIndex: currentPlan?.currentPhaseIndex || 0,
        weekIndex: currentPlan?.currentWeekIndex || 0,
        phaseName: currentPlan?.phaseName || "Treino",
        exerciseLogs,
      };

      upsertWorkoutLogForDate(dateKey, updatedLog);
    } else if (!markAsCompletedOnDate && existingLog) {
      removeWorkoutLog(existingLog.id);
    }

    onSaved?.("Treino, cargas e repetições salvos permanentemente!");
    onClose();
  };

  if (typeof window === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[120] bg-background flex flex-col font-sans text-text-primary">
      {/* Compact Sticky Header */}
      <div className="flex-shrink-0 border-b border-surface-light bg-surface px-safe-4 sm:px-6 pt-safe-4 pb-4">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs text-neon-blue font-semibold">
              <CalendarIcon size={13} />
              <span>
                {fullDayNames[jsDay]},{" "}
                {date.toLocaleDateString("pt-BR", {
                  day: "2-digit",
                  month: "long",
                  year: "numeric",
                })}
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-text-primary tracking-tight font-display truncate mt-0.5">
              Editar Dia & Cargas
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="h-11 w-11 rounded-xl bg-background border border-surface-light flex items-center justify-center text-text-secondary hover:text-text-primary transition-colors cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto custom-scrollbar">
        <div className="max-w-3xl mx-auto p-4 sm:p-6 pb-32 space-y-4">
          {pickerMode !== null ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-text-primary">
                  {pickerMode.type === "replace"
                    ? "Substituir Exercício"
                    : "Adicionar Exercício"}
                </h3>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setPickerMode(null);
                    setSearchQuery("");
                  }}
                >
                  Voltar
                </Button>
              </div>

              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-secondary w-4 h-4" />
                <input
                  type="text"
                  placeholder="Buscar por nome ou músculo..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-surface border border-surface-light rounded-xl py-3 pl-10 pr-10 text-sm text-text-primary focus:border-neon-blue focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Limpar busca"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-text-secondary hover:text-text-primary cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {libraryResults.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-surface-light bg-surface p-8 text-center space-y-2">
                  <p className="text-xs text-text-secondary">
                    Nenhum exercício encontrado para &ldquo;{searchQuery}&rdquo;.
                  </p>
                  {searchQuery && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setSearchQuery("")}
                    >
                      Limpar busca
                    </Button>
                  )}
                </div>
              ) : (
                <div className="divide-y divide-surface-light rounded-2xl border border-surface-light bg-surface overflow-hidden">
                  {libraryResults.map((lib) => (
                    <button
                      key={lib.id}
                      type="button"
                      onClick={() => handleSelectFromLibrary(lib)}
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
                            {lib.targetMuscles.join(" · ")} · {lib.equipment}
                          </p>
                        </div>
                      </div>
                      <div className="w-9 h-9 rounded-lg bg-neon-blue/10 text-neon-blue flex items-center justify-center group-hover:bg-neon-blue group-hover:text-black transition-colors shrink-0 ml-2">
                        <Plus size={16} />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Day metadata & persistence toggles */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-surface border border-surface-light rounded-2xl p-4">
                <div className="sm:col-span-2">
                  <label className="text-xs font-medium text-text-secondary block mb-1.5">
                    Foco / Nome do Treino
                  </label>
                  <input
                    type="text"
                    value={focus}
                    disabled={isRest}
                    onChange={(e) => setFocus(e.target.value)}
                    placeholder="Ex: Peito e Tríceps"
                    className="w-full bg-background border border-surface-light rounded-xl px-3.5 py-2.5 text-sm font-semibold text-text-primary focus:outline-none focus:border-neon-blue disabled:opacity-50"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-text-secondary block mb-1.5">
                    Duração (min)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={300}
                    value={durationMinutes}
                    disabled={isRest}
                    onChange={(e) =>
                      setDurationMinutes(parseInt(e.target.value, 10) || 45)
                    }
                    className="w-full bg-background border border-surface-light rounded-xl px-3.5 py-2.5 text-sm font-mono font-semibold text-text-primary focus:outline-none focus:border-neon-blue disabled:opacity-50 tabular-nums"
                  />
                </div>

                <div className="sm:col-span-3 pt-3 border-t border-surface-light grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-background border border-surface-light cursor-pointer">
                    <input
                      type="checkbox"
                      checked={saveToWeeklyPlan}
                      onChange={(e) => setSaveToWeeklyPlan(e.target.checked)}
                      className="w-4 h-4 accent-neon-blue rounded"
                    />
                    <span className="text-xs text-text-primary">
                      Fixar em {fullDayNames[jsDay]}
                    </span>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-background border border-surface-light cursor-pointer">
                    <input
                      type="checkbox"
                      checked={markAsCompletedOnDate}
                      disabled={isRest}
                      onChange={(e) =>
                        setMarkAsCompletedOnDate(e.target.checked)
                      }
                      className="w-4 h-4 accent-emerald-500 rounded"
                    />
                    <span className="text-xs text-text-primary">
                      Marcar como Concluído
                    </span>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-background border border-surface-light cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isRest}
                      onChange={(e) => {
                        setIsRest(e.target.checked);
                        if (e.target.checked) setMarkAsCompletedOnDate(false);
                      }}
                      className="w-4 h-4 accent-neon-blue rounded"
                    />
                    <span className="text-xs text-text-primary">
                      Dia de Descanso
                    </span>
                  </label>
                </div>
              </div>

              {!isRest && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-text-primary">
                      Exercícios & Séries ({exercises.length})
                    </h3>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setPickerMode({ type: "add" })}
                      className="gap-1.5"
                    >
                      <Plus size={14} />
                      <span>Adicionar</span>
                    </Button>
                  </div>

                  {exercises.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-surface-light p-8 text-center space-y-3">
                      <Dumbbell
                        size={28}
                        className="mx-auto text-text-secondary/50"
                      />
                      <p className="text-xs text-text-secondary">
                        Nenhum exercício configurado para este dia.
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setPickerMode({ type: "add" })}
                        className="gap-1.5"
                      >
                        <Plus size={14} />
                        <span>Adicionar Exercício</span>
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {exercises.map((ex, exIdx) => (
                        <div
                          key={ex._uid}
                          className="rounded-2xl bg-surface border border-surface-light p-4 space-y-3"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <div className="w-12 h-12 rounded-xl overflow-hidden bg-background border border-surface-light shrink-0">
                                <ExerciseMedia
                                  exerciseNameOrId={ex.name || ex.id}
                                  name={ex.name}
                                  id={ex.id}
                                  fallbackMuscle={ex.targetMuscles?.[0]}
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <span className="text-[11px] font-mono text-text-secondary tabular-nums">
                                  #{(exIdx + 1).toString().padStart(2, "0")}
                                  {ex.targetMuscles?.[0] ? ` · ${ex.targetMuscles[0]}` : ""}
                                </span>
                                <input
                                  type="text"
                                  value={ex.name}
                                  onChange={(e) =>
                                    handleUpdateExerciseField(exIdx, {
                                      name: e.target.value,
                                    })
                                  }
                                  className="w-full bg-transparent border-b border-surface-light focus:border-neon-blue text-sm font-bold text-text-primary focus:outline-none py-0.5"
                                />
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleMoveExercise(exIdx, "up")}
                                disabled={exIdx === 0}
                                aria-label="Mover para cima"
                                className="h-9 w-9 rounded-lg bg-background border border-surface-light flex items-center justify-center text-text-secondary hover:text-text-primary disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMoveExercise(exIdx, "down")}
                                disabled={exIdx === exercises.length - 1}
                                aria-label="Mover para baixo"
                                className="h-9 w-9 rounded-lg bg-background border border-surface-light flex items-center justify-center text-text-secondary hover:text-text-primary disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setPickerMode({ type: "replace", index: exIdx })
                                }
                                aria-label="Substituir exercício"
                                className="h-9 w-9 rounded-lg bg-background border border-surface-light flex items-center justify-center text-text-secondary hover:text-neon-blue cursor-pointer"
                              >
                                <Replace size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveExercise(exIdx)}
                                aria-label="Remover exercício"
                                className="h-9 w-9 rounded-lg bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400 hover:bg-red-500 hover:text-white cursor-pointer"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>

                          {/* Master controls */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            <div className="bg-background rounded-xl p-2.5 border border-surface-light">
                              <span className="text-[11px] text-text-secondary block mb-0.5">
                                Séries
                              </span>
                              <input
                                type="number"
                                min={1}
                                max={20}
                                value={ex.sets}
                                onChange={(e) =>
                                  handleUpdateExerciseField(exIdx, {
                                    sets: parseInt(e.target.value, 10) || 1,
                                  })
                                }
                                className="w-full bg-transparent font-mono font-bold text-sm text-text-primary focus:outline-none tabular-nums"
                              />
                            </div>
                            <div className="bg-background rounded-xl p-2.5 border border-surface-light">
                              <span className="text-[11px] text-text-secondary block mb-0.5">
                                Meta Reps
                              </span>
                              <input
                                type="text"
                                value={ex.reps}
                                onChange={(e) =>
                                  handleUpdateExerciseField(exIdx, {
                                    reps: e.target.value,
                                  })
                                }
                                placeholder="10-12"
                                className="w-full bg-transparent font-mono font-bold text-sm text-text-primary focus:outline-none tabular-nums"
                              />
                            </div>
                            <div className="bg-background rounded-xl p-2.5 border border-neon-blue/30">
                              <span className="text-[11px] text-neon-blue block mb-0.5">
                                Carga Base (kg)
                              </span>
                              <input
                                type="number"
                                step="0.5"
                                min={0}
                                value={ex.weight ?? 0}
                                onChange={(e) =>
                                  handleUpdateExerciseField(exIdx, {
                                    weight: parseFloat(e.target.value) || 0,
                                  })
                                }
                                className="w-full bg-transparent font-mono font-bold text-sm text-neon-blue focus:outline-none tabular-nums"
                              />
                            </div>
                            <div className="bg-background rounded-xl p-2.5 border border-surface-light">
                              <span className="text-[11px] text-text-secondary block mb-0.5">
                                Descanso (s)
                              </span>
                              <input
                                type="number"
                                step="5"
                                min={0}
                                value={ex.restSeconds || 60}
                                onChange={(e) => {
                                  const secs = parseInt(e.target.value, 10) || 60;
                                  handleUpdateExerciseField(exIdx, {
                                    restSeconds: secs,
                                    rest: `${secs}s`,
                                  });
                                }}
                                className="w-full bg-transparent font-mono font-bold text-sm text-text-primary focus:outline-none tabular-nums"
                              />
                            </div>
                          </div>

                          {/* Individual sets */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                            {(ex.setDetails || []).map((setItem, sIdx) => (
                              <div
                                key={sIdx}
                                className="flex items-center justify-between gap-2 rounded-xl bg-background border border-surface-light px-3 py-2"
                              >
                                <span className="font-mono text-xs text-text-secondary tabular-nums">
                                  S{sIdx + 1}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="number"
                                    step="0.5"
                                    min={0}
                                    value={setItem.weight}
                                    onChange={(e) =>
                                      handleUpdateSingleSet(
                                        exIdx,
                                        sIdx,
                                        "weight",
                                        e.target.value
                                      )
                                    }
                                    className="w-16 bg-surface border border-surface-light focus:border-neon-blue rounded-lg px-2 py-1 text-xs font-mono font-bold text-center text-neon-blue focus:outline-none tabular-nums"
                                  />
                                  <span className="text-[11px] font-mono text-text-secondary">
                                    kg ×
                                  </span>
                                  <input
                                    type="text"
                                    value={setItem.reps}
                                    onChange={(e) =>
                                      handleUpdateSingleSet(
                                        exIdx,
                                        sIdx,
                                        "reps",
                                        e.target.value
                                      )
                                    }
                                    className="w-14 bg-surface border border-surface-light focus:border-neon-blue rounded-lg px-2 py-1 text-xs font-mono font-bold text-center text-text-primary focus:outline-none tabular-nums"
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Bottom Save Bar */}
      {pickerMode === null && (
        <div className="fixed bottom-0 left-0 right-0 z-[130] border-t border-surface-light bg-surface/95 backdrop-blur-md px-safe-4 pt-3.5 pb-safe-3">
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
              onClick={handleSaveAll}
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

interface BentoCardProps {
  children: React.ReactNode;
  height?: string;
  rowSpan?: number;
  colSpan?: number;
  className?: string;
  showHoverGradient?: boolean;
  hideOverflow?: boolean;
  linkTo?: string;
}

export function BentoCard({
  children,
  height = "h-auto",
  rowSpan = 8,
  colSpan = 7,
  className = "",
  showHoverGradient = false,
  hideOverflow = true,
  linkTo,
}: BentoCardProps) {
  const cardContent = (
    <div
      className={`group relative flex flex-col rounded-2xl border border-surface-light bg-surface p-4 sm:p-5 transition-colors hover:border-neon-blue/30 ${
        hideOverflow ? "overflow-hidden" : ""
      } ${height} row-span-${rowSpan} col-span-${colSpan} ${className}`}
    >
      {linkTo && (
        <div className="absolute bottom-4 right-4 z-30 flex h-10 w-10 items-center justify-center rounded-full bg-neon-blue text-black opacity-0 transition-opacity group-hover:opacity-100">
          <ArrowUpRight className="h-4 w-4 text-black" />
        </div>
      )}
      {showHoverGradient && (
        <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-tl from-neon-blue/5 via-transparent to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
      )}
      <div className="relative z-20">{children}</div>
    </div>
  );

  if (linkTo) {
    return linkTo.startsWith("/") ? (
      <Link to={linkTo} className="block">
        {cardContent}
      </Link>
    ) : (
      <a
        href={linkTo}
        target="_blank"
        rel="noopener noreferrer"
        className="block"
      >
        {cardContent}
      </a>
    );
  }

  return cardContent;
}

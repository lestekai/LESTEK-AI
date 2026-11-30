'use client';

/* eslint-disable react-hooks/set-state-in-effect */
/* eslint-disable react-hooks/exhaustive-deps */
import { Suspense, useState, useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useWorkoutStore, ExerciseDefinition } from "@/lib/workoutStore";
import {
  getProgressionStats,
  getPersonalRecords,
} from "@/lib/loadProgression";
import { adjustExerciseForWeek } from "@/lib/progressionSystem";
import { useAppStore } from "@/lib/store";
import { getUserEntitlements } from "@/lib/plans";
import { formatDateKey } from "@/components/ui/calendar";
import {
  EXERCISE_LIBRARY,
  searchExercises,
  ExerciseLibraryItem,
} from "@/lib/exerciseLibrary";
import { getCommonErrorsForExercise } from "@/lib/errorGenerator";
import { ExerciseMedia } from "@/components/workout/ExerciseMedia";
import { motion, AnimatePresence } from "motion/react";
import {
  Play,
  CheckCircle,
  ArrowLeft,
  Clock,
  Dumbbell,
  AlertTriangle,
  Plus,
  X,
  Search,
  Settings,
  Zap,
  Activity,
  ChevronDown,
  Trophy,
  Star,
  Lock,
} from "lucide-react";
import confetti from "canvas-confetti";

import { useAdvancedTechniqueEngine } from "@/hooks/useAdvancedTechniqueEngine";
import { TechniqueController } from "@/components/workout/techniques/TechniqueController";
import { Button } from "@/components/ui/button";

const generateId = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : Math.random().toString(36).substring(2, 15);

function ActiveWorkoutContent() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const parsedDay = parseInt(searchParams.get("dayIndex") || "0", 10);
  const dayIndex = Number.isFinite(parsedDay) && parsedDay >= 0 ? parsedDay : 0;
  const isFree = searchParams.get("free") === "true";
  const rawDateKey = searchParams.get("dateKey");
  const effectiveDateKey =
    rawDateKey && /^\d{4}-\d{2}-\d{2}$/.test(rawDateKey)
      ? rawDateKey
      : formatDateKey(new Date());

  const {
    currentPlan,
    completeWorkout,
    updateDayPlan,
    updateDateOverride,
    settings,
    updateSettings,
    activeFreeWorkout,
    updateFreeWorkout,
    workoutHistory: rawWorkoutHistory,
    selectedProgressionWeek,
    questionnaire,
    activeWorkoutSession,
    setActiveWorkoutSession,
    updateActiveWorkoutSession,
    userTemplates,
    addUserTemplate,
  } = useWorkoutStore();

  const workoutHistory = Array.isArray(rawWorkoutHistory) ? rawWorkoutHistory : [];
  const userTemplatesList = Array.isArray(userTemplates) ? userTemplates : [];
  const { addXp, profile, showPremiumModal } = useAppStore();
  const entitlements = getUserEntitlements(profile);
  const isExtraLimitReached =
    userTemplatesList.length >= entitlements.maxExtraWorkoutTemplates;

  const isMatchingSession = Boolean(
    activeWorkoutSession &&
      Boolean(activeWorkoutSession.isFree) === isFree &&
      (isFree ||
        (activeWorkoutSession.dayIndex === dayIndex &&
          (!activeWorkoutSession.dateKey ||
            activeWorkoutSession.dateKey === effectiveDateKey)))
  );

  const [activeExerciseIndex, setActiveExerciseIndex] = useState(
    isMatchingSession ? activeWorkoutSession?.activeExerciseIndex || 0 : 0
  );
  const [completedSetsMap, setCompletedSetsMap] = useState<
    Record<number, number[]>
  >(isMatchingSession ? activeWorkoutSession?.completedSetsMap || {} : {});
  const [completedSets, setCompletedSets] = useState<number[]>(
    isMatchingSession
      ? activeWorkoutSession?.completedSetsMap?.[
          activeWorkoutSession?.activeExerciseIndex || 0
        ] || []
      : []
  );
  const [setLogs, setSetLogs] = useState<
    Record<string, { reps: string; weight: string }>
  >(isMatchingSession ? activeWorkoutSession?.setLogs || {} : {});

  const [seedingFeedback, setSeedingFeedback] = useState<string | null>(null);
  const [prCelebration, setPrCelebration] = useState<{
    type: string;
    val: number;
    name: string;
  } | null>(null);

  const techniqueEngine = useAdvancedTechniqueEngine();
  const hasFinishedRef = useRef(false);
  const [lastEarnedXp, setLastEarnedXp] = useState<number>(0);

  useEffect(() => {
    if (isMatchingSession && activeWorkoutSession?.techniqueState) {
      techniqueEngine.restoreState(activeWorkoutSession.techniqueState);
    }
  }, []);

  const isDateOverrideDay = Boolean(
    !isFree && currentPlan?.dateOverrides?.[effectiveDateKey]
  );

  const todayPlan = isFree
    ? activeFreeWorkout
    : currentPlan?.dateOverrides?.[effectiveDateKey] ||
      currentPlan?.schedule?.[dayIndex];

  const daysPerWeek = questionnaire?.daysPerWeek || 4;
  const planWeek =
    currentPlan?.currentWeekIndex !== undefined
      ? currentPlan.currentWeekIndex + 1
      : null;
  const autoWeek = (Math.floor(workoutHistory.length / daysPerWeek) % 4) + 1;
  const currentWeek =
    selectedProgressionWeek > 0
      ? selectedProgressionWeek
      : planWeek ?? autoWeek;

  const rawExercises = todayPlan?.exercises || [];
  const exercises = rawExercises.map((ex) => {
    if (isFree || (ex.setDetails && ex.setDetails.length > 0)) {
      return ex;
    }
    return adjustExerciseForWeek(ex, currentWeek, questionnaire?.mainGoal);
  });
  const currentExercise = exercises[activeExerciseIndex];

  const getExerciseGroup = (ex: ExerciseDefinition | undefined) => {
    if (!ex || !ex.supersetGroup) return null;
    const groupStr = ex.supersetGroup.trim().toUpperCase();
    if (groupStr.length < 2) return null;
    const prefix = groupStr[0];
    const pos = parseInt(groupStr.slice(1), 10) || 1;
    return { prefix, pos };
  };

  const progressionStats = currentExercise
    ? getProgressionStats(
        currentExercise.name,
        currentExercise.reps,
        workoutHistory
      )
    : null;

  useEffect(() => {
    if (!currentExercise) return;
    techniqueEngine.resetTechnique();

    if (
      currentExercise.advancedTechnique &&
      currentExercise.advancedTechnique !== "Nenhuma"
    ) {
      techniqueEngine.initializeTechnique(
        { type: currentExercise.advancedTechnique as any, config: {} },
        progressionStats?.suggestedWeight || 0,
        currentExercise.reps && Number(currentExercise.reps)
          ? Number(currentExercise.reps)
          : 10
      );
    }
  }, [activeExerciseIndex, currentExercise?.advancedTechnique]);

  const persistDayExercises = (updatedExercises: ExerciseDefinition[]) => {
    if (!todayPlan) return;
    if (isFree) {
      updateFreeWorkout({ ...todayPlan, exercises: updatedExercises });
    } else if (isDateOverrideDay) {
      updateDateOverride(effectiveDateKey, {
        ...todayPlan,
        exercises: updatedExercises,
      });
    } else {
      updateDayPlan(dayIndex, {
        ...todayPlan,
        exercises: updatedExercises,
      });
    }
  };

  const applyAdvancedTechnique = (tech: string) => {
    if (!todayPlan) return;
    const updatedExercises = [...exercises];

    if (tech === "superset") {
      const isSupersetActive = updatedExercises[0]?.supersetGroup === "A1";
      if (isSupersetActive) {
        if (updatedExercises[0])
          updatedExercises[0] = { ...updatedExercises[0], supersetGroup: "" };
        if (updatedExercises[1])
          updatedExercises[1] = { ...updatedExercises[1], supersetGroup: "" };
        if (updatedExercises[2])
          updatedExercises[2] = { ...updatedExercises[2], supersetGroup: "" };
        setSeedingFeedback("Superset A1-A2 desativado.");
      } else {
        if (updatedExercises[0]) {
          updatedExercises[0] = {
            ...updatedExercises[0],
            supersetGroup: "A1",
            advancedTechnique: "",
          };
        }
        if (updatedExercises[1]) {
          updatedExercises[1] = {
            ...updatedExercises[1],
            supersetGroup: "A2",
            advancedTechnique: "",
          };
        }
        setSeedingFeedback("Superset A1-A2 configurado.");
      }
    } else if (updatedExercises[activeExerciseIndex]) {
      const currentTech = updatedExercises[activeExerciseIndex].advancedTechnique;
      const isTurningOff = currentTech === tech;

      if (isTurningOff) {
        updatedExercises[activeExerciseIndex] = {
          ...updatedExercises[activeExerciseIndex],
          advancedTechnique: "",
          sets: 3,
          restSeconds: 60,
        };
        setSeedingFeedback(`Técnica '${tech}' removida.`);
      } else {
        updatedExercises[activeExerciseIndex] = {
          ...updatedExercises[activeExerciseIndex],
          advancedTechnique: tech,
          sets:
            tech === "FST-7"
              ? 7
              : updatedExercises[activeExerciseIndex].sets || 3,
          restSeconds:
            tech === "Rest Pause" || tech === "Myo Reps"
              ? 15
              : tech === "FST-7"
                ? 30
                : 60,
        };
        setSeedingFeedback(`Técnica '${tech}' aplicada.`);
      }
    }

    persistDayExercises(updatedExercises);
    setTimeout(() => setSeedingFeedback(null), 3000);
  };

  // Timers
  const [restTimer, setRestTimer] = useState(0);
  const [isResting, setIsResting] = useState(false);
  const [prepTimer, setPrepTimer] = useState(
    settings?.preparationTimeSeconds || 15
  );
  const [isPreparing, setIsPreparing] = useState(false);
  const [execTimer, setExecTimer] = useState(
    settings?.estimatedSetTimeSeconds || 45
  );
  const [isExecutingAuto, setIsExecutingAuto] = useState(false);

  const [workoutFinished, setWorkoutFinished] = useState(false);
  const [workoutSeconds, setWorkoutSeconds] = useState(0);

  // Modals
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [fullscreenExercise, setFullscreenExercise] =
    useState<ExerciseDefinition | null>(null);
  const [addSearchQuery, setAddSearchQuery] = useState("");
  const [showOverview, setShowOverview] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showConsole, setShowConsole] = useState(false);

  // Save finished workout to extras modal (replaces window.prompt/alert)
  const [showSaveExtraModal, setShowSaveExtraModal] = useState(false);
  const [extraNameInput, setExtraNameInput] = useState("");
  const [extraSavedToast, setExtraSavedToast] = useState<string | null>(null);

  const [floatingXps, setFloatingXps] = useState<
    { id: number; xp: number; x: number; y: number }[]
  >([]);
  const xpIdCounter = useRef(0);

  const addResults = searchExercises(addSearchQuery).slice(0, 50);

  useEffect(() => {
    if (workoutFinished) {
      setActiveWorkoutSession(null);
      return;
    }
    updateActiveWorkoutSession({
      dayIndex,
      dateKey: effectiveDateKey,
      isFree,
      activeExerciseIndex,
      completedSetsMap,
      setLogs,
      techniqueState: techniqueEngine.state,
      restTimer,
      isResting,
    });
  }, [
    dayIndex,
    effectiveDateKey,
    isFree,
    activeExerciseIndex,
    completedSetsMap,
    setLogs,
    techniqueEngine.state,
    workoutFinished,
    restTimer,
    isResting,
  ]);

  const playSound = (type: "prep" | "exec" | "rest") => {
    if (!settings?.soundEnabled) return;
    try {
      const AudioContext =
        window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (type === "prep") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(440, ctx.currentTime);
        gain.gain.setValueAtTime(0.5, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
      } else if (type === "exec") {
        osc.type = "square";
        osc.frequency.setValueAtTime(600, ctx.currentTime);
        gain.gain.setValueAtTime(0.5, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 1);
      } else {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(300, ctx.currentTime);
        gain.gain.setValueAtTime(0.5, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.8);
      }

      osc.start();
      osc.stop(ctx.currentTime + 1);
    } catch {
      // ignore audio lock
    }
  };

  const triggerVibration = (type: "prep" | "exec" | "rest") => {
    if (!settings?.vibrationEnabled || !navigator.vibrate) return;
    if (type === "prep") navigator.vibrate([100]);
    if (type === "exec") navigator.vibrate([200, 100, 200]);
    if (type === "rest") navigator.vibrate([300]);
  };

  function startExec() {
    setIsPreparing(false);
    if (settings?.autoAdvanceEnabled) {
      setExecTimer(settings.estimatedSetTimeSeconds);
      setIsExecutingAuto(true);
      playSound("exec");
      triggerVibration("exec");
    }
  }

  function startPrep() {
    if (settings?.preparationEnabled) {
      setPrepTimer(settings.preparationTimeSeconds);
      setIsPreparing(true);
      playSound("prep");
      triggerVibration("prep");
    } else {
      startExec();
    }
  }

  const spawnXp = (xpAmount: number) => {
    const id = xpIdCounter.current++;
    const xOffset = ((id % 5) - 2) * 9;
    const yOffset = (((id + 2) % 5) - 2) * 8;
    const x = window.innerWidth / 2 + xOffset;
    const y = window.innerHeight / 2 + yOffset;

    setFloatingXps((prev) => [...prev, { id, x, y, xp: xpAmount }]);
    setTimeout(() => {
      setFloatingXps((prev) => prev.filter((fx) => fx.id !== id));
    }, 1200);
  };

  const finishWorkout = () => {
    if (hasFinishedRef.current) return;
    hasFinishedRef.current = true;

    confetti({
      particleCount: 90,
      spread: 70,
      origin: { y: 0.6 },
      colors: ["#00d2ff", "#10b981", "#ffffff"],
    });
    setWorkoutFinished(true);

    let tVol = 0;
    Object.values(setLogs).forEach((log) => {
      const reps = parseInt(log.reps) || 0;
      const weight = parseFloat(log.weight) || 0;
      tVol += reps * weight;
    });

    const exerciseLogs = exercises
      .map((ex, exIdx) => {
        const setsLog: { setNumber: number; reps: number; weight: number }[] =
          [];
        for (let i = 0; i < ex.sets; i++) {
          const setNumber = i + 1;
          const logKey = `${exIdx}-${setNumber}`;
          const log = setLogs[logKey];
          if (log) {
            setsLog.push({
              setNumber,
              reps: parseInt(log.reps) || 0,
              weight: parseFloat(log.weight) || 0,
            });
          }
        }

        Object.keys(setLogs).forEach((key) => {
          if (key.startsWith(`${exIdx}-drop-`)) {
            const log = setLogs[key];
            if (log) {
              setsLog.push({
                setNumber: 99,
                reps: parseInt(log.reps) || 0,
                weight: parseFloat(log.weight) || 0,
              });
            }
          }
        });

        return {
          exerciseId: ex.id,
          exerciseName: ex.name,
          advancedTechnique: ex.advancedTechnique || undefined,
          supersetGroup: ex.supersetGroup || undefined,
          setsLog,
        };
      })
      .filter((el) => el.setsLog.length > 0);

    if (!isFree && todayPlan) {
      const updatedPlanExercises = (todayPlan.exercises || []).map((ex) => {
        const loggedEx = exerciseLogs.find(
          (el) => el.exerciseId === ex.id || el.exerciseName === ex.name
        );
        if (!loggedEx || loggedEx.setsLog.length === 0) return ex;
        const regularSets = loggedEx.setsLog.filter((s) => s.setNumber !== 99);
        if (regularSets.length === 0) return ex;
        const maxW = Math.max(...regularSets.map((s) => s.weight || 0));
        return {
          ...ex,
          weight: maxW,
          setDetails: regularSets.map((s, idx) => ({
            setNumber: idx + 1,
            reps: String(s.reps),
            weight: s.weight,
          })),
        };
      });
      persistDayExercises(updatedPlanExercises);
    }

    completeWorkout({
      id: generateId(),
      date: new Date().toISOString(),
      dayFocus: todayPlan?.focus || "Treino",
      durationMinutes: Math.floor(workoutSeconds / 60) || 1,
      exercisesCompleted: exercises.length,
      totalVolume: tVol,
      perceivedEffort: 8,
      phaseIndex: currentPlan?.currentPhaseIndex || 0,
      weekIndex: currentPlan?.currentWeekIndex || 0,
      phaseName:
        currentPlan?.phases?.[currentPlan.currentPhaseIndex || 0]?.name ||
        currentPlan?.phaseName ||
        "Treino",
      exerciseLogs,
    });
    const baseXp = 200 + Math.floor(workoutSeconds / 60) * 10;
    const earnedXp = Math.floor(baseXp * entitlements.xpMultiplier);
    setLastEarnedXp(earnedXp);
    addXp(earnedXp);
  };

  function handleCompleteSet(setNumber: number) {
    if (!currentExercise) return;
    if (!completedSets.includes(setNumber)) {
      const logKey = `${activeExerciseIndex}-${setNumber}`;
      const currentLog = setLogs[logKey] || { reps: "", weight: "" };

      let repsVal = currentLog.reps;
      let weightVal = currentLog.weight;

      if (!repsVal) {
        const configuredReps =
          currentExercise.setDetails?.[setNumber - 1]?.reps ||
          currentExercise.reps;
        const parsed = String(configuredReps || "10").split("-")[0] || "10";
        repsVal = parsed.replace(/\D/g, "") || "10";
      }

      if (!weightVal) {
        const configuredWeight =
          currentExercise.setDetails?.[setNumber - 1]?.weight ??
          currentExercise.weight;
        if (configuredWeight !== undefined && configuredWeight !== null) {
          weightVal = String(configuredWeight);
        } else {
          const stats = getProgressionStats(
            currentExercise.name,
            currentExercise.reps,
            workoutHistory
          );
          weightVal =
            stats.suggestedWeight > 0 ? String(stats.suggestedWeight) : "0";
        }
      }

      setSetLogs((prev) => ({
        ...prev,
        [logKey]: {
          reps: repsVal,
          weight: weightVal,
        },
      }));

      const previousMaxValues = getPersonalRecords(
        currentExercise.name,
        workoutHistory
      );
      const weightNum = parseFloat(weightVal) || 0;
      const repsNum = parseInt(repsVal) || 0;

      let gotPr = false;
      let prType = "";
      let prVal = 0;

      if (
        previousMaxValues.maxWeight > 0 &&
        weightNum > previousMaxValues.maxWeight
      ) {
        gotPr = true;
        prType = "Carga Máxima";
        prVal = weightNum;
      } else if (
        previousMaxValues.maxReps > 0 &&
        repsNum > previousMaxValues.maxReps
      ) {
        gotPr = true;
        prType = "Repetições";
        prVal = repsNum;
      }

      if (gotPr) {
        setPrCelebration({
          type: prType,
          val: prVal,
          name: currentExercise.name,
        });
        confetti({
          particleCount: 70,
          spread: 75,
          origin: { y: 0.6 },
          colors: ["#00d2ff", "#10b981", "#ffffff"],
        });
        setTimeout(() => {
          setPrCelebration(null);
        }, 3500);
      }

      const nextCompleted = [...completedSets, setNumber];
      setCompletedSets(nextCompleted);

      const newCompletedMap = {
        ...completedSetsMap,
        [activeExerciseIndex]: nextCompleted,
      };
      setCompletedSetsMap(newCompletedMap);
      setIsExecutingAuto(false);

      const isAdvanced =
        currentExercise.advancedTechnique &&
        currentExercise.advancedTechnique !== "Nenhuma";
      spawnXp(isAdvanced ? 25 : 10);

      const currentGroup = getExerciseGroup(currentExercise);
      if (currentGroup) {
        const groupPrefix = currentGroup.prefix;
        const groupItems = exercises
          .map((ex, idx) => ({ ex, idx, g: getExerciseGroup(ex) }))
          .filter((item) => item.g && item.g.prefix === groupPrefix)
          .sort((a, b) => (a.g?.pos || 0) - (b.g?.pos || 0));

        const currentSortedIndex = groupItems.findIndex(
          (item) => item.idx === activeExerciseIndex
        );

        if (currentSortedIndex < groupItems.length - 1) {
          const nextGroupItem = groupItems[currentSortedIndex + 1];
          setTimeout(() => {
            setActiveExerciseIndex(nextGroupItem.idx);
            setCompletedSets(newCompletedMap[nextGroupItem.idx] || []);
            if (settings?.restTimeEnabled) {
              setRestTimer(5);
              setIsResting(true);
              playSound("prep");
            } else {
              startPrep();
            }
          }, 600);
          return;
        }

        const maxSetsInGroup = Math.max(
          ...groupItems.map((item) => item.ex.sets)
        );
        if (setNumber < maxSetsInGroup) {
          const firstGroupItem = groupItems[0];
          setTimeout(() => {
            setActiveExerciseIndex(firstGroupItem.idx);
            setCompletedSets(newCompletedMap[firstGroupItem.idx] || []);
            if (settings?.restTimeEnabled) {
              const sharedRest =
                currentExercise.restSeconds ||
                firstGroupItem.ex.restSeconds ||
                60;
              setRestTimer(sharedRest);
              setIsResting(true);
              playSound("rest");
              triggerVibration("rest");
            } else {
              startPrep();
            }
          }, 600);
          return;
        }

        const lastGroupIdx = Math.max(...groupItems.map((item) => item.idx));
        const nextExIdx = lastGroupIdx + 1;

        if (nextExIdx < exercises.length) {
          setTimeout(() => {
            setActiveExerciseIndex(nextExIdx);
            setCompletedSets(newCompletedMap[nextExIdx] || []);
            if (settings?.restTimeEnabled) {
              setRestTimer((exercises[nextExIdx].restSeconds || 60) + 15);
              setIsResting(true);
              playSound("rest");
              triggerVibration("rest");
            } else {
              startPrep();
            }
          }, 600);
        } else {
          setTimeout(() => finishWorkout(), 600);
        }
        return;
      }

      if (setNumber < currentExercise.sets) {
        if (settings?.restTimeEnabled) {
          setRestTimer(currentExercise.restSeconds || 60);
          setIsResting(true);
          playSound("rest");
          triggerVibration("rest");
        } else {
          startPrep();
        }
      } else {
        confetti({
          particleCount: 40,
          spread: 55,
          origin: { y: 0.8 },
          colors: ["#00d2ff", "#ffffff"],
        });
        spawnXp(50);

        if (activeExerciseIndex < exercises.length - 1) {
          setTimeout(() => {
            const nextIdx = activeExerciseIndex + 1;
            setActiveExerciseIndex(nextIdx);
            setCompletedSets(newCompletedMap[nextIdx] || []);
            if (settings?.restTimeEnabled) {
              setRestTimer((exercises[nextIdx].restSeconds || 60) + 20);
              setIsResting(true);
              playSound("rest");
              triggerVibration("rest");
            } else {
              startPrep();
            }
          }, 600);
        } else {
          setTimeout(() => finishWorkout(), 600);
        }
      }
    }
  }

  // Global Workout Timer
  useEffect(() => {
    if (workoutFinished) return;
    const interval = setInterval(() => setWorkoutSeconds((s) => s + 1), 1000);
    return () => clearInterval(interval);
  }, [workoutFinished]);

  useEffect(() => {
    const isPlanMissing = isFree
      ? !activeFreeWorkout
      : !currentPlan || !todayPlan;
    if (isPlanMissing || exercises.length === 0 || !currentExercise) {
      navigate("/workouts");
    }
  }, [
    isFree,
    activeFreeWorkout,
    currentPlan,
    todayPlan,
    exercises.length,
    currentExercise,
    navigate,
  ]);

  // Phase Timers logic
  useEffect(() => {
    let interval: NodeJS.Timeout;

    if (isResting && restTimer > 0) {
      interval = setInterval(() => setRestTimer((t) => t - 1), 1000);
    } else if (isResting && restTimer === 0) {
      setIsResting(false);
      startPrep();
    } else if (isPreparing && prepTimer > 0) {
      interval = setInterval(() => setPrepTimer((t) => t - 1), 1000);
    } else if (isPreparing && prepTimer === 0) {
      setIsPreparing(false);
      startExec();
    } else if (isExecutingAuto && execTimer > 0) {
      interval = setInterval(() => setExecTimer((t) => t - 1), 1000);
    } else if (isExecutingAuto && execTimer === 0) {
      setIsExecutingAuto(false);
      const nextSetId = completedSets.length + 1;
      handleCompleteSet(nextSetId);
    }

    return () => clearInterval(interval);
  }, [
    isResting,
    restTimer,
    isPreparing,
    prepTimer,
    isExecutingAuto,
    execTimer,
    completedSets.length,
  ]);

  const isPlanMissing = isFree
    ? !activeFreeWorkout
    : !currentPlan || !todayPlan;
  if (isPlanMissing || exercises.length === 0 || !currentExercise) {
    return (
      <div className="min-h-[100dvh] bg-background flex flex-col items-center justify-center p-4 text-center">
        <Dumbbell size={40} className="text-text-secondary/40 mb-3" />
        <h1 className="text-lg font-bold text-text-primary mb-1">
          Treino não encontrado
        </h1>
        <p className="text-text-secondary text-xs mb-4">
          Não foi possível carregar os exercícios de hoje.
        </p>
        <Button onClick={() => navigate("/workouts")}>Voltar aos Treinos</Button>
      </div>
    );
  }

  if (workoutFinished) {
    const totalVolumeDone = Object.values(setLogs).reduce(
      (acc, l) => acc + (parseInt(l.reps) || 0) * (parseFloat(l.weight) || 0),
      0
    );

    return (
      <div className="min-h-[100dvh] bg-background p-5 flex flex-col items-center justify-center text-center">
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="w-16 h-16 bg-emerald-500/15 border border-emerald-500/30 rounded-full flex items-center justify-center mb-4 text-emerald-400"
        >
          <CheckCircle size={32} />
        </motion.div>

        <h1 className="text-2xl font-bold text-text-primary tracking-tight">
          Treino Concluído
        </h1>
        <p className="text-xs text-text-secondary mt-1 mb-6 max-w-xs">
          Sessão registrada no histórico e evolução atualizada.
        </p>

        <div className="w-full max-w-sm bg-surface border border-surface-light rounded-2xl p-4 grid grid-cols-3 divide-x divide-surface-light mb-6">
          <div className="px-2">
            <span className="text-[11px] text-text-secondary block">Tempo</span>
            <span className="font-mono font-bold text-lg text-text-primary tabular-nums">
              {Math.max(1, Math.floor(workoutSeconds / 60))}m
            </span>
          </div>
          <div className="px-2">
            <span className="text-[11px] text-text-secondary block">
              Exercícios
            </span>
            <span className="font-mono font-bold text-lg text-text-primary tabular-nums">
              {exercises.length}
            </span>
          </div>
          <div className="px-2">
            <span className="text-[11px] text-text-secondary block">
              Volume
            </span>
            <span className="font-mono font-bold text-lg text-neon-blue tabular-nums">
              {totalVolumeDone.toLocaleString("pt-BR")}kg
            </span>
          </div>
        </div>

        {lastEarnedXp > 0 && (
          <div className="w-full max-w-sm mb-4 px-3.5 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-mono font-bold flex items-center justify-center gap-2">
            <span>+{lastEarnedXp} XP ganhos</span>
            {entitlements.xpMultiplier > 1 && (
              <span className="text-[11px] font-sans text-neon-blue">
                (Bônus {Math.round((entitlements.xpMultiplier - 1) * 100)}%)
              </span>
            )}
          </div>
        )}

        {extraSavedToast && (
          <div className="w-full max-w-sm mb-3 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold">
            {extraSavedToast}
          </div>
        )}

        <div className="w-full max-w-sm space-y-2.5">
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              if (isExtraLimitReached) {
                showPremiumModal(
                  "O plano Base permite salvar até 1 treino extra. Faça upgrade para Orbit, Nova ou Infinite para salvar treinos extras ilimitados!"
                );
                return;
              }
              setExtraNameInput(todayPlan?.focus || "Treino Realizado");
              setShowSaveExtraModal(true);
            }}
            className="w-full gap-2"
          >
            {isExtraLimitReached ? (
              <Lock size={14} className="text-amber-400" />
            ) : (
              <Star size={15} className="text-neon-blue" />
            )}
            <span>Salvar nos Treinos Extras</span>
          </Button>

          <Button
            type="button"
            onClick={() => navigate("/workouts")}
            className="w-full"
          >
            Voltar aos Treinos
          </Button>
        </div>

        {/* Save Extra Modal */}
        <AnimatePresence>
          {showSaveExtraModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-background/85 backdrop-blur-sm flex items-center justify-center p-4 text-left"
            >
              <div className="bg-surface border border-surface-light rounded-2xl p-5 w-full max-w-sm space-y-4">
                <h3 className="text-base font-bold text-text-primary">
                  Salvar nos Treinos Extras
                </h3>
                <input
                  type="text"
                  value={extraNameInput}
                  onChange={(e) => setExtraNameInput(e.target.value)}
                  placeholder="Nome do treino"
                  className="w-full bg-background border border-surface-light rounded-xl px-3.5 py-2.5 text-sm text-text-primary focus:border-neon-blue focus:outline-none"
                />
                <div className="flex gap-2.5">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setShowSaveExtraModal(false)}
                    className="flex-1"
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      if (
                        userTemplatesList.length >=
                        entitlements.maxExtraWorkoutTemplates
                      ) {
                        setShowSaveExtraModal(false);
                        showPremiumModal(
                          "O plano Base permite salvar até 1 treino extra. Faça upgrade para Orbit, Nova ou Infinite para salvar treinos extras ilimitados!"
                        );
                        return;
                      }
                      const title =
                        extraNameInput.trim() ||
                        todayPlan?.focus ||
                        "Treino Realizado";
                      addUserTemplate({
                        id: `user-extra-${Date.now()}`,
                        generatedAt: new Date().toISOString(),
                        programName: title,
                        phaseName: title,
                        planPromptDescription: `${exercises.length} exercícios concluídos`,
                        schedule: [
                          {
                            dayName: "Treino A",
                            focus: title,
                            isRest: false,
                            exercises,
                            warmup: [],
                            cooldown: [],
                            intensity: "Média",
                          },
                        ],
                      });
                      setShowSaveExtraModal(false);
                      setExtraSavedToast(
                        `"${title}" salvo nos Treinos Extras.`
                      );
                    }}
                    className="flex-1"
                  >
                    Salvar
                  </Button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  const formatedWorkoutTimer = () => {
    const m = Math.floor(workoutSeconds / 60);
    const s = workoutSeconds % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  const handleAddExercise = (exItem: ExerciseLibraryItem) => {
    if (!todayPlan) return;
    const newEx: ExerciseDefinition = {
      id: exItem.id,
      libraryId: exItem.id,
      name: exItem.name,
      sets: 3,
      reps: "10-12",
      restSeconds: 60,
      rest: "60s",
      instructions: exItem.instructions,
      targetMuscles: exItem.targetMuscles,
      difficulty: exItem.difficulty,
      equipment: exItem.equipment,
    };

    const updatedExercises = [...(todayPlan.exercises || []), newEx];
    persistDayExercises(updatedExercises);

    setShowAddMenu(false);
    setAddSearchQuery("");
  };

  const totalSetsPlanned = exercises.reduce((acc, ex) => acc + (ex.sets || 0), 0);
  const totalSetsDone = Object.values(completedSetsMap).reduce(
    (acc, arr) => acc + arr.length,
    0
  );
  const sessionProgressPct =
    totalSetsPlanned > 0
      ? Math.min(100, Math.round((totalSetsDone / totalSetsPlanned) * 100))
      : 0;

  return (
    <div className="min-h-[100dvh] pb-safe bg-background relative flex flex-col text-sm">
      {/* FLOATING XP */}
      <AnimatePresence>
        {floatingXps.map((fx) => (
          <motion.div
            key={fx.id}
            initial={{ opacity: 1, y: fx.y, x: fx.x, scale: 0.7 }}
            animate={{ opacity: 0, y: fx.y - 60, scale: 1.05 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.9 }}
            className="fixed z-50 font-mono font-bold text-xs pointer-events-none text-neon-blue"
          >
            +{fx.xp} XP
          </motion.div>
        ))}
      </AnimatePresence>

      {/* PR CELEBRATION */}
      <AnimatePresence>
        {prCelebration && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-safe-header left-4 right-4 z-[100] max-w-sm mx-auto bg-surface border border-neon-blue/50 rounded-2xl p-3.5 flex items-center gap-3 shadow-xl"
          >
            <div className="w-10 h-10 bg-neon-blue/15 text-neon-blue rounded-xl flex items-center justify-center shrink-0">
              <Trophy size={18} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-neon-blue">
                Novo Recorde · {prCelebration.type}
              </p>
              <p className="text-xs text-text-primary truncate">
                {prCelebration.name} —{" "}
                <strong className="font-mono tabular-nums">
                  {prCelebration.val}{" "}
                  {prCelebration.type === "Repetições" ? "reps" : "kg"}
                </strong>
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* COMPACT HEADER */}
      <header className="sticky top-0 z-40 pt-safe bg-background/95 backdrop-blur-md border-b border-surface-light">
        <div className="h-1 w-full bg-surface">
          <div
            style={{ width: `${sessionProgressPct}%` }}
            className="h-full bg-neon-blue transition-all duration-300"
          />
        </div>

        <div className="max-w-xl mx-auto px-safe-4 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setShowCancelModal(true)}
              aria-label="Sair do treino"
              className="w-10 h-10 rounded-xl flex items-center justify-center bg-surface border border-surface-light text-text-secondary hover:text-text-primary transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft size={16} />
            </button>
            <div className="min-w-0">
              <h1 className="font-bold text-xs sm:text-sm text-text-primary truncate">
                {todayPlan?.focus || todayPlan?.dayName || "Treino Livre"}
              </h1>
              <span className="font-mono tabular-nums flex items-center gap-1.5 text-[11px] text-text-secondary">
                <Clock size={11} className="text-neon-blue" />
                {formatedWorkoutTimer()} · {totalSetsDone}/{totalSetsPlanned} séries
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowOverview(true)}
              className="h-10 px-2.5 rounded-xl bg-surface border border-surface-light text-xs font-mono font-bold text-text-primary hover:border-neon-blue/40 transition-colors cursor-pointer tabular-nums"
            >
              {activeExerciseIndex + 1}/{exercises.length}
            </button>
            <button
              type="button"
              onClick={() => setShowSettingsModal(true)}
              aria-label="Ajustes"
              className="w-10 h-10 flex items-center justify-center text-text-secondary hover:text-text-primary bg-surface border border-surface-light rounded-xl transition-colors cursor-pointer"
            >
              <Settings size={15} />
            </button>
            <button
              type="button"
              onClick={finishWorkout}
              className="h-10 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs transition-colors cursor-pointer"
            >
              Concluir
            </button>
          </div>
        </div>
      </header>

      {/* FEEDBACK TOAST */}
      {seedingFeedback && (
        <div className="max-w-xl mx-auto px-3 pt-2 w-full">
          <div className="rounded-xl bg-neon-blue/10 border border-neon-blue/30 px-3 py-2 text-xs text-neon-blue font-medium">
            {seedingFeedback}
          </div>
        </div>
      )}

      {/* MAIN COMPACT ACCORDION */}
      <main className="flex-1 max-w-xl mx-auto w-full px-3 sm:px-4 py-3 pb-36 space-y-2.5">
        {exercises.map((exItem, index) => {
          const isExpanded = activeExerciseIndex === index;
          const exCompletedSets = completedSetsMap[index] || [];
          const isAllSetsDone = exCompletedSets.length >= exItem.sets;
          const activeSetNumber =
            Array.from({ length: exItem.sets })
              .map((_, i) => i + 1)
              .find((n) => !exCompletedSets.includes(n)) ?? exItem.sets + 1;

          return (
            <div
              key={`${exItem.id}-${index}`}
              className={`bg-surface border rounded-2xl overflow-hidden transition-colors ${
                isExpanded
                  ? "border-neon-blue/40"
                  : "border-surface-light"
              }`}
            >
              {/* Accordion Header */}
              <div className="flex items-center gap-3 p-3 hover:bg-surface-light/40 transition-colors">
                <button
                  type="button"
                  onClick={() => setFullscreenExercise(exItem)}
                  aria-label={`Ver execução de ${exItem.name}`}
                  className="w-11 h-11 rounded-xl shrink-0 relative overflow-hidden bg-background border border-surface-light group flex items-center justify-center cursor-pointer"
                >
                  <ExerciseMedia
                    exerciseNameOrId={
                      exItem.name || exItem.libraryId || exItem.id
                    }
                    name={exItem.name}
                    id={exItem.libraryId || exItem.id}
                    fallbackMuscle={
                      exItem.targetMuscles?.[0] ||
                      exItem.target ||
                      "Corpo Todo"
                    }
                    priority={isExpanded}
                  />
                  <div className="absolute inset-0 bg-black/45 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <Play size={14} className="text-white" />
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveExerciseIndex(index);
                    setCompletedSets(completedSetsMap[index] || []);
                  }}
                  className="flex-1 min-w-0 flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <div className="flex-1 min-w-0">
                    <h3
                      className={`text-sm font-bold truncate ${
                        isExpanded
                          ? "text-neon-blue"
                          : isAllSetsDone
                            ? "text-emerald-400"
                            : "text-text-primary"
                      }`}
                    >
                      {exItem.name}
                    </h3>
                    <p className="text-[11px] text-text-secondary font-mono tabular-nums mt-0.5 truncate">
                      {exCompletedSets.length}/{exItem.sets} séries · {exItem.reps} reps
                      {exItem.supersetGroup ? ` · ${exItem.supersetGroup}` : ""}
                      {exItem.advancedTechnique &&
                      exItem.advancedTechnique !== "Nenhuma"
                        ? ` · ${exItem.advancedTechnique}`
                        : ""}
                    </p>
                  </div>

                  <div className="shrink-0 flex items-center justify-center w-8 text-text-secondary">
                    {isAllSetsDone && !isExpanded ? (
                      <CheckCircle size={16} className="text-emerald-400" />
                    ) : (
                      <ChevronDown
                        size={16}
                        className={`transition-transform duration-200 ${
                          isExpanded ? "rotate-180 text-neon-blue" : ""
                        }`}
                      />
                    )}
                  </div>
                </button>
              </div>

              {/* Expanded Set List focusing on Active Set */}
              <AnimatePresence>
                {isExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="border-t border-surface-light bg-background/40"
                  >
                    <div className="p-3 space-y-2.5">
                      <div className="flex items-center justify-between text-xs text-text-secondary px-1">
                        <span className="font-mono tabular-nums">
                          Meta: {exItem.reps} reps · Descanso {exItem.restSeconds || 60}s
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setFullscreenExercise(exItem);
                          }}
                          className="text-neon-blue font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <Play size={11} />
                          <span>Ver execução</span>
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        {Array.from({ length: exItem.sets }).map((_, i) => {
                          const setNumber = i + 1;
                          const isCompleted = exCompletedSets.includes(setNumber);
                          const isCurrent =
                            !isCompleted && setNumber === activeSetNumber;

                          const logKey = `${index}-${setNumber}`;
                          const log = setLogs[logKey] || {
                            reps: "",
                            weight: "",
                          };

                          const pStats = getProgressionStats(
                            exItem.name,
                            exItem.reps,
                            workoutHistory
                          );
                          const configuredSet = exItem.setDetails?.[i];

                          const targetWeight =
                            configuredSet?.weight !== undefined
                              ? configuredSet.weight
                              : exItem.weight !== undefined
                                ? exItem.weight
                                : pStats?.suggestedWeight
                                  ? pStats.suggestedWeight
                                  : "";
                          const targetReps: string | number =
                            configuredSet?.reps !== undefined
                              ? configuredSet.reps
                              : parseInt(exItem.reps) || exItem.reps || "";

                          return (
                            <div
                              key={i}
                              className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 transition-colors ${
                                isCompleted
                                  ? "bg-emerald-500/10 border-emerald-500/25"
                                  : isCurrent
                                    ? "bg-surface border-neon-blue"
                                    : "bg-background/60 border-surface-light opacity-65"
                              }`}
                            >
                              <div className="w-7 text-center font-mono text-xs font-bold tabular-nums text-text-secondary shrink-0">
                                S{setNumber}
                              </div>

                              <div className="w-16 text-[11px] font-mono tabular-nums text-text-secondary leading-tight shrink-0">
                                <div>{targetWeight ? `${targetWeight}kg` : "—"}</div>
                                <div>{targetReps}r</div>
                              </div>

                              <div className="flex-1 flex items-center gap-1.5 min-w-0">
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  placeholder={
                                    targetWeight ? String(targetWeight) : "kg"
                                  }
                                  value={log.weight ?? ""}
                                  onChange={(e) => {
                                    setSetLogs((prev) => ({
                                      ...prev,
                                      [logKey]: {
                                        ...prev[logKey],
                                        weight: e.target.value,
                                      },
                                    }));
                                  }}
                                  className="w-full min-w-0 h-10 bg-background border border-surface-light rounded-lg px-2 text-xs font-mono font-bold text-center text-neon-blue outline-none focus:border-neon-blue tabular-nums"
                                />
                                <span className="text-text-secondary text-[11px] font-mono">
                                  ×
                                </span>
                                <input
                                  type="number"
                                  inputMode="numeric"
                                  placeholder={String(targetReps || "reps")}
                                  value={log.reps ?? ""}
                                  onChange={(e) => {
                                    setSetLogs((prev) => ({
                                      ...prev,
                                      [logKey]: {
                                        ...prev[logKey],
                                        reps: e.target.value,
                                      },
                                    }));
                                  }}
                                  className="w-full min-w-0 h-10 bg-background border border-surface-light rounded-lg px-2 text-xs font-mono font-bold text-center text-text-primary outline-none focus:border-neon-blue tabular-nums"
                                />
                              </div>

                              <button
                                type="button"
                                aria-label={`Concluir série ${setNumber}`}
                                onClick={() => {
                                  if (isCompleted) {
                                    const newSets = completedSets.filter(
                                      (s) => s !== setNumber
                                    );
                                    setCompletedSets(newSets);
                                    setCompletedSetsMap((prev) => ({
                                      ...prev,
                                      [activeExerciseIndex]: newSets,
                                    }));
                                  } else {
                                    handleCompleteSet(setNumber);
                                  }
                                }}
                                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                                  isCompleted
                                    ? "bg-emerald-500 text-black"
                                    : isCurrent
                                      ? "bg-neon-blue text-black"
                                      : "bg-surface border border-surface-light text-text-secondary hover:text-text-primary"
                                }`}
                              >
                                <CheckCircle size={18} />
                              </button>
                            </div>
                          );
                        })}
                      </div>

                      {techniqueEngine.state.isActive && (
                        <div className="pt-2">
                          <TechniqueController
                            state={techniqueEngine.state}
                            onAdvance={techniqueEngine.advanceStage}
                            onComplete={techniqueEngine.resetTechnique}
                          />
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}

        <div className="pt-2">
          <button
            type="button"
            onClick={() => setShowAddMenu(true)}
            className="w-full h-11 flex items-center justify-center gap-2 text-xs font-semibold text-text-secondary hover:text-neon-blue bg-surface rounded-2xl border border-dashed border-surface-light hover:border-neon-blue/40 transition-colors cursor-pointer"
          >
            <Plus size={15} />
            <span>Adicionar Exercício</span>
          </button>
        </div>
      </main>

      {/* CLEAN SINGLE BOTTOM TIMER BAR */}
      <AnimatePresence>
        {(isResting || isPreparing || isExecutingAuto) && (
          <motion.div
            initial={{ y: "100%", opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: "100%", opacity: 0 }}
            className="fixed bottom-0 left-0 right-0 bg-surface/95 backdrop-blur-md border-t border-surface-light z-50"
          >
            <div className="max-w-xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                    isExecutingAuto
                      ? "bg-red-500/15 text-red-400"
                      : "bg-neon-blue/15 text-neon-blue"
                  }`}
                >
                  {isExecutingAuto ? (
                    <Zap size={18} />
                  ) : isPreparing ? (
                    <AlertTriangle size={18} />
                  ) : (
                    <Clock size={18} />
                  )}
                </div>
                <div>
                  <span className="text-[11px] text-text-secondary block">
                    {isResting
                      ? "Descanso"
                      : isPreparing
                        ? "Preparar próxima série"
                        : "Execução automática"}
                  </span>
                  <span
                    className={`font-mono font-bold text-xl tabular-nums leading-none ${
                      isExecutingAuto ? "text-red-400" : "text-neon-blue"
                    }`}
                  >
                    {formatTime(
                      isResting
                        ? restTimer
                        : isPreparing
                          ? prepTimer
                          : execTimer
                    )}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {isResting && (
                  <>
                    <button
                      type="button"
                      onClick={() => setRestTimer((t) => Math.max(0, t - 15))}
                      className="h-10 px-3 rounded-xl bg-background border border-surface-light text-text-primary text-xs font-mono font-bold cursor-pointer"
                    >
                      -15s
                    </button>
                    <button
                      type="button"
                      onClick={() => setRestTimer((t) => t + 15)}
                      className="h-10 px-3 rounded-xl bg-background border border-surface-light text-text-primary text-xs font-mono font-bold cursor-pointer"
                    >
                      +15s
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsResting(false);
                        startPrep();
                      }}
                      className="h-10 px-4 rounded-xl bg-neon-blue text-black text-xs font-bold cursor-pointer"
                    >
                      Pular
                    </button>
                  </>
                )}
                {isPreparing && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsPreparing(false);
                      startExec();
                    }}
                    className="h-10 px-4 rounded-xl bg-neon-blue text-black text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play size={12} />
                    <span>Iniciar</span>
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* OVERVIEW MODAL */}
      <AnimatePresence>
        {showOverview && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-background/85 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              className="bg-surface border border-surface-light w-full max-w-md rounded-t-2xl sm:rounded-2xl p-4 max-h-[85vh] overflow-hidden flex flex-col"
            >
              <div className="flex justify-between items-center mb-3">
                <h2 className="text-text-primary font-bold text-sm flex items-center gap-2">
                  <Activity size={15} className="text-neon-blue" />
                  <span>Exercícios do Dia</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setShowOverview(false)}
                  className="w-9 h-9 rounded-xl bg-background border border-surface-light flex items-center justify-center text-text-secondary hover:text-text-primary cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                {exercises.map((ex, idx) => {
                  const isCur = idx === activeExerciseIndex;
                  const doneCount = (completedSetsMap[idx] || []).length;
                  const isDone = doneCount >= ex.sets;
                  return (
                    <button
                      type="button"
                      key={idx}
                      onClick={() => {
                        setActiveExerciseIndex(idx);
                        setCompletedSets(completedSetsMap[idx] || []);
                        setShowOverview(false);
                      }}
                      className={`w-full p-2.5 rounded-xl border flex items-center gap-3 text-left cursor-pointer transition-colors ${
                        isDone
                          ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                          : isCur
                            ? "bg-neon-blue/10 border-neon-blue text-text-primary"
                            : "bg-background border-surface-light text-text-secondary hover:text-text-primary"
                      }`}
                    >
                      <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 border border-surface-light bg-background">
                        <ExerciseMedia
                          exerciseNameOrId={ex.name || ex.id}
                          name={ex.name}
                          id={ex.id}
                          fallbackMuscle={ex.targetMuscles?.[0]}
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="font-semibold text-xs truncate">
                          {ex.name}
                        </h4>
                        <p className="text-[11px] font-mono tabular-nums opacity-80">
                          {doneCount}/{ex.sets} séries
                        </p>
                      </div>
                      {isDone && <CheckCircle size={15} />}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* CANCEL MODAL */}
      <AnimatePresence>
        {showCancelModal && (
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
              className="bg-surface border border-surface-light rounded-2xl p-5 max-w-xs w-full text-center space-y-4"
            >
              <AlertTriangle size={28} className="text-red-400 mx-auto" />
              <div>
                <h2 className="text-text-primary font-bold text-base">
                  Sair do Treino?
                </h2>
                <p className="text-text-secondary text-xs mt-1">
                  O progresso não concluído desta sessão será descartado.
                </p>
              </div>
              <div className="flex gap-2.5">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowCancelModal(false)}
                  className="flex-1"
                >
                  Continuar
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => {
                    setActiveWorkoutSession(null);
                    navigate("/workouts");
                  }}
                  className="flex-1"
                >
                  Sair
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* SETTINGS MODAL */}
      <AnimatePresence>
        {showSettingsModal && (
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
              className="bg-surface border border-surface-light rounded-2xl p-4 max-w-sm w-full space-y-4"
            >
              <div className="flex justify-between items-center">
                <h2 className="text-text-primary font-bold text-sm flex items-center gap-2">
                  <Settings size={15} className="text-neon-blue" />
                  <span>Ajustes da Sessão</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setShowSettingsModal(false)}
                  className="w-8 h-8 rounded-lg bg-background border border-surface-light flex items-center justify-center text-text-secondary hover:text-text-primary cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-text-primary">
                    Sons de Alerta
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateSettings({ soundEnabled: !settings?.soundEnabled })
                    }
                    className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${
                      settings?.soundEnabled ? "bg-neon-blue" : "bg-surface-light"
                    }`}
                  >
                    <div
                      className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${
                        settings?.soundEnabled ? "left-6" : "left-1"
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-text-primary">
                    Vibração Tátil
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateSettings({
                        vibrationEnabled: !settings?.vibrationEnabled,
                      })
                    }
                    className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${
                      settings?.vibrationEnabled
                        ? "bg-neon-blue"
                        : "bg-surface-light"
                    }`}
                  >
                    <div
                      className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${
                        settings?.vibrationEnabled ? "left-6" : "left-1"
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-text-primary">
                    Descanso Automático
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateSettings({
                        restTimeEnabled: !settings?.restTimeEnabled,
                      })
                    }
                    className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${
                      settings?.restTimeEnabled
                        ? "bg-neon-blue"
                        : "bg-surface-light"
                    }`}
                  >
                    <div
                      className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${
                        settings?.restTimeEnabled ? "left-6" : "left-1"
                      }`}
                    />
                  </button>
                </div>

                <div className="pt-2 border-t border-surface-light">
                  <button
                    type="button"
                    onClick={() => {
                      setShowSettingsModal(false);
                      setShowConsole(true);
                    }}
                    className="w-full h-10 bg-background border border-surface-light text-text-secondary hover:text-text-primary rounded-xl text-xs font-semibold cursor-pointer transition-colors"
                  >
                    Técnicas Avançadas
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* TECHNIQUES MODAL */}
      <AnimatePresence>
        {showConsole && (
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
              className="bg-surface border border-surface-light rounded-2xl p-4 max-w-sm w-full space-y-4"
            >
              <div className="flex justify-between items-center">
                <h2 className="text-text-primary font-bold text-sm">
                  Técnicas Avançadas
                </h2>
                <button
                  type="button"
                  onClick={() => setShowConsole(false)}
                  aria-label="Fechar"
                  className="w-8 h-8 rounded-lg bg-background border border-surface-light flex items-center justify-center text-text-secondary hover:text-text-primary cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>
              <div className="space-y-2">
                <label className="text-xs text-text-secondary font-medium block">
                  Aplicar técnica no exercício atual (toque novamente para remover)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { key: "superset", label: "Superset A1-A2" },
                    { key: "Drop Set", label: "Drop Set" },
                    { key: "Rest Pause", label: "Rest Pause" },
                    { key: "Cluster Set", label: "Cluster Set" },
                    { key: "Myo Reps", label: "Myo Reps" },
                    { key: "FST-7", label: "FST-7" },
                  ].map((item) => {
                    const isActive =
                      item.key === "superset"
                        ? exercises[0]?.supersetGroup === "A1"
                        : currentExercise?.advancedTechnique === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => applyAdvancedTechnique(item.key)}
                        className={`h-10 rounded-xl text-xs font-semibold cursor-pointer border transition-colors ${
                          isActive
                            ? "bg-neon-blue/15 border-neon-blue text-neon-blue"
                            : "bg-background border-surface-light hover:border-neon-blue/40 text-text-primary"
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ADD EXERCISE MODAL */}
      <AnimatePresence>
        {showAddMenu && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-background flex flex-col"
          >
            <div className="flex justify-between items-center p-4 border-b border-surface-light bg-surface">
              <h2 className="text-text-primary font-bold text-sm">
                Adicionar Exercício
              </h2>
              <button
                type="button"
                onClick={() => setShowAddMenu(false)}
                aria-label="Fechar"
                className="w-10 h-10 text-text-secondary hover:text-text-primary bg-background border border-surface-light rounded-xl flex items-center justify-center cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-3 bg-surface border-b border-surface-light">
              <div className="relative max-w-xl mx-auto">
                <Search
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-secondary"
                  size={15}
                />
                <input
                  type="text"
                  placeholder="Buscar exercício..."
                  value={addSearchQuery}
                  onChange={(e) => setAddSearchQuery(e.target.value)}
                  className="w-full bg-background border border-surface-light text-text-primary rounded-xl py-2.5 pl-10 pr-10 text-sm focus:outline-none focus:border-neon-blue"
                  autoFocus
                />
                {addSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setAddSearchQuery("")}
                    aria-label="Limpar busca"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-text-secondary hover:text-text-primary cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-3 max-w-xl mx-auto w-full">
              {addResults.length > 0 ? (
                <div className="divide-y divide-surface-light rounded-2xl border border-surface-light bg-surface overflow-hidden">
                  {addResults.map((ex) => (
                    <button
                      type="button"
                      key={ex.id}
                      onClick={() => handleAddExercise(ex)}
                      className="w-full p-3 flex items-center gap-3 text-left hover:bg-surface-light transition-colors group cursor-pointer"
                    >
                      <div className="w-11 h-11 rounded-lg bg-background overflow-hidden shrink-0 border border-surface-light relative">
                        <ExerciseMedia
                          exerciseNameOrId={ex.name || ex.id}
                          name={ex.name}
                          id={ex.id}
                          fallbackMuscle={ex.targetMuscles?.[0]}
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="font-semibold text-xs text-text-primary truncate group-hover:text-neon-blue transition-colors">
                          {ex.name}
                        </h4>
                        <p className="text-[11px] text-text-secondary truncate">
                          {ex.targetMuscles.join(" · ")}
                        </p>
                      </div>
                      <Plus
                        size={16}
                        className="text-text-secondary group-hover:text-neon-blue shrink-0"
                      />
                    </button>
                  ))}
                </div>
              ) : (
                <div className="py-12 text-center text-xs text-text-secondary">
                  Nenhum exercício encontrado
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* FULLSCREEN MEDIA MODAL */}
      <AnimatePresence>
        {fullscreenExercise &&
          (() => {
            const fsLibraryMatch = EXERCISE_LIBRARY.find(
              (ex) =>
                ex.id === fullscreenExercise.libraryId ||
                ex.name.toLowerCase() === fullscreenExercise.name.toLowerCase()
            );
            const inst =
              fullscreenExercise.instructions || fsLibraryMatch?.instructions;
            const errs =
              fullscreenExercise.commonErrors &&
              fullscreenExercise.commonErrors.length > 0
                ? fullscreenExercise.commonErrors
                : fsLibraryMatch?.commonErrors &&
                    fsLibraryMatch.commonErrors.length > 0
                  ? fsLibraryMatch.commonErrors
                  : getCommonErrorsForExercise(
                      fullscreenExercise.name,
                      fullscreenExercise.targetMuscles || []
                    );

            return (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[100] bg-background flex flex-col"
              >
                <div className="px-safe-4 pt-safe-4 pb-3.5 flex justify-between items-center bg-surface sticky top-0 z-10 border-b border-surface-light">
                  <h3 className="text-text-primary font-bold text-sm truncate pr-3">
                    {fullscreenExercise.name}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setFullscreenExercise(null)}
                    className="w-10 h-10 rounded-xl bg-background border border-surface-light flex items-center justify-center text-text-primary hover:border-neon-blue/40 transition-colors cursor-pointer shrink-0"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="flex-1 w-full flex flex-col p-4 overflow-y-auto space-y-4 pb-[calc(5rem+var(--safe-bottom))] max-w-2xl mx-auto">
                  <div className="w-full aspect-video relative rounded-2xl overflow-hidden border border-surface-light bg-surface shrink-0">
                    <ExerciseMedia
                      exerciseNameOrId={
                        fullscreenExercise.name ||
                        fullscreenExercise.libraryId ||
                        fullscreenExercise.id
                      }
                      name={fullscreenExercise.name}
                      id={fullscreenExercise.libraryId || fullscreenExercise.id}
                      fallbackMuscle={
                        fullscreenExercise.targetMuscles?.[0] ||
                        fullscreenExercise.target ||
                        "Corpo Todo"
                      }
                      priority={true}
                    />
                  </div>

                  {inst && (
                    <div className="bg-surface border border-surface-light p-4 rounded-2xl space-y-1.5">
                      <h4 className="font-bold text-neon-blue text-xs">
                        Execução
                      </h4>
                      <p className="text-xs text-text-secondary leading-relaxed whitespace-pre-wrap">
                        {inst}
                      </p>
                    </div>
                  )}
                  {errs && errs.length > 0 && (
                    <div className="bg-red-500/5 border border-red-500/20 p-4 rounded-2xl space-y-2">
                      <h4 className="font-bold text-red-400 text-xs">
                        Erros Comuns
                      </h4>
                      <ul className="list-disc pl-4 space-y-1 text-xs text-text-secondary">
                        {errs.map((errText: string, i: number) => (
                          <li key={i}>{errText}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })()}
      </AnimatePresence>
    </div>
  );
}

export default function ActiveWorkoutPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[100dvh] bg-background flex items-center justify-center text-text-primary font-mono text-sm">
          Carregando treino...
        </div>
      }
    >
      <ActiveWorkoutContent />
    </Suspense>
  );
}

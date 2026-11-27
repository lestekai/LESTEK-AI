import { useState, useEffect, useCallback } from "react";
import { TechniqueState } from "@/lib/techniques/types";

interface Props {
  state: TechniqueState;
  onAdvance: (payload: { reps: number; weight: number }) => void;
  onComplete: () => void;
}

export function TechniqueController({ state, onAdvance, onComplete }: Props) {
  const [reps, setReps] = useState<string>(() => String(state.currentRepTarget || ""));
  const [weight, setWeight] = useState<string>(() => String(state.currentWeightSuggested || ""));
  const [internalTimeLeft, setInternalTimeLeft] = useState<number>(0);

  const [prevRepTarget, setPrevRepTarget] = useState<number | undefined>(state.currentRepTarget);
  const [prevWeightSuggested, setPrevWeightSuggested] = useState<number | undefined>(state.currentWeightSuggested);
  const [prevRestTimerSeconds, setPrevRestTimerSeconds] = useState<number | undefined>(state.restTimerSeconds);

  if (state.currentRepTarget !== prevRepTarget) {
    setPrevRepTarget(state.currentRepTarget);
    setReps(String(state.currentRepTarget || ""));
  }
  if (state.currentWeightSuggested !== prevWeightSuggested) {
    setPrevWeightSuggested(state.currentWeightSuggested);
    setWeight(String(state.currentWeightSuggested || ""));
  }
  if (state.restTimerSeconds !== prevRestTimerSeconds) {
    setPrevRestTimerSeconds(state.restTimerSeconds);
    setInternalTimeLeft(state.restTimerSeconds || 0);
  }

  const handleAdvance = useCallback(() => {
    onAdvance({
      reps: Number(reps) || state.currentRepTarget || 0,
      weight: Number(weight) || state.currentWeightSuggested || 0,
    });
  }, [onAdvance, reps, weight, state.currentRepTarget, state.currentWeightSuggested]);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (internalTimeLeft > 0) {
      interval = setInterval(() => {
        setInternalTimeLeft((t) => {
          if (t <= 1) {
            handleAdvance();
            return 0;
          }
          return t - 1;
        });
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [internalTimeLeft, handleAdvance]);

  if (!state.isActive || !state.type) return null;

  return (
    <div className="bg-background border border-neon-blue/30 rounded-xl p-3.5 space-y-3">
      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-1.5">
          <span className="font-bold text-neon-blue">
            {state.type.replace("_", " ")}
          </span>
          <span aria-hidden="true" className="text-text-secondary">·</span>
          <span className="text-text-secondary capitalize">
            {state.stage.replace(/_/g, " ")}
          </span>
        </div>
        <span className="font-mono tabular-nums text-emerald-400 font-semibold">
          {state.completedStages}/{state.totalStages}
        </span>
      </div>

      {state.stage !== "completed" && internalTimeLeft > 0 ? (
        <div className="flex items-center justify-between py-2.5 px-3 bg-surface rounded-xl border border-surface-light">
          <div>
            <span className="text-[11px] text-text-secondary block">Descanso da técnica</span>
            <span className="text-2xl font-mono font-bold text-neon-blue tabular-nums">
              {internalTimeLeft}s
            </span>
          </div>
          <button
            type="button"
            onClick={handleAdvance}
            className="h-9 px-3.5 rounded-lg bg-neon-blue text-black text-xs font-bold cursor-pointer"
          >
            Pular
          </button>
        </div>
      ) : state.stage !== "completed" && internalTimeLeft === 0 ? (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[11px] text-text-secondary mb-1 block">
                Reps feitas
              </label>
              <input
                type="number"
                value={reps}
                onChange={(e) => setReps(e.target.value)}
                placeholder="Reps"
                className="w-full bg-surface border border-surface-light rounded-xl py-2.5 text-center text-text-primary text-sm font-mono font-bold focus:border-neon-blue outline-none tabular-nums"
              />
            </div>
            <div>
              <label className="text-[11px] text-text-secondary mb-1 block">
                Carga (kg)
              </label>
              <input
                type="number"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                placeholder="kg"
                className="w-full bg-surface border border-surface-light rounded-xl py-2.5 text-center text-neon-blue text-sm font-mono font-bold focus:border-neon-blue outline-none tabular-nums"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={handleAdvance}
            className="w-full h-11 bg-neon-blue hover:brightness-110 text-black rounded-xl font-bold text-xs cursor-pointer transition-all"
          >
            Avançar Etapa
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={onComplete}
          className="w-full h-11 bg-emerald-500 hover:bg-emerald-400 text-black rounded-xl font-bold text-xs cursor-pointer transition-all"
        >
          Finalizar Técnica
        </button>
      )}
    </div>
  );
}

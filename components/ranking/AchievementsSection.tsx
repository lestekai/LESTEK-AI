'use client';

import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Dumbbell,
  Flame,
  Gift,
  Lock,
  Sparkles,
  Target,
  Timer,
  Trophy,
  Wallet,
} from 'lucide-react';
import {
  ACHIEVEMENTS,
  AchievementCategory,
  AchievementDef,
  COSMETICS,
  CosmeticItem,
  EvoluxEvalContext,
  Rarity,
} from '@/lib/evolux';

interface AchievementsSectionProps {
  evalCtx: EvoluxEvalContext;
  onInspectCosmetic: (item: CosmeticItem) => void;
}

const CATEGORY_TABS: { id: 'todas' | AchievementCategory; label: string }[] = [
  { id: 'todas', label: 'Todas' },
  { id: 'disciplina', label: 'Disciplina' },
  { id: 'tarefas', label: 'Tarefas' },
  { id: 'foco', label: 'Modo Foco' },
  { id: 'treinos', label: 'Treinos' },
  { id: 'financas', label: 'Finanças' },
  { id: 'cosmos', label: 'Cosmos' },
];

const CATEGORY_LABELS: Record<AchievementCategory, string> = {
  disciplina: 'Disciplina',
  tarefas: 'Tarefas',
  foco: 'Modo Foco',
  treinos: 'Treinos',
  financas: 'Finanças',
  cosmos: 'Cosmos',
};

const RARITY_LABELS: Record<Rarity, string> = {
  common: 'Comum',
  rare: 'Rara',
  epic: 'Épica',
  legendary: 'Lendária',
};

function getCategoryIcon(cat: AchievementCategory) {
  switch (cat) {
    case 'disciplina':
      return <Flame size={13} />;
    case 'tarefas':
      return <Target size={13} />;
    case 'foco':
      return <Timer size={13} />;
    case 'treinos':
      return <Dumbbell size={13} />;
    case 'financas':
      return <Wallet size={13} />;
    case 'cosmos':
      return <Sparkles size={13} />;
  }
}

export function AchievementsSection({ evalCtx, onInspectCosmetic }: AchievementsSectionProps) {
  const [statusFilter, setStatusFilter] = useState<'todas' | 'conquistadas' | 'em_progresso'>('todas');
  const [categoryFilter, setCategoryFilter] = useState<'todas' | AchievementCategory>('todas');

  const evaluatedAchievements = useMemo(() => {
    return ACHIEVEMENTS.map((ach) => {
      const unlocked =
        evalCtx.unlockedAchievements.includes(ach.id) || ach.requirement(evalCtx);
      const prog = ach.progress ? ach.progress(evalCtx) : null;
      const pct = unlocked
        ? 100
        : prog && prog.target > 0
          ? Math.min(99, Math.round((prog.current / prog.target) * 100))
          : 0;
      const rewardCosmetic = ach.rewardCosmeticId
        ? COSMETICS.find((c) => c.id === ach.rewardCosmeticId) || null
        : null;

      return {
        ach,
        unlocked,
        prog,
        pct,
        rewardCosmetic,
      };
    });
  }, [evalCtx]);

  const unlockedCount = useMemo(
    () => evaluatedAchievements.filter((item) => item.unlocked).length,
    [evaluatedAchievements]
  );

  const filtered = useMemo(() => {
    return evaluatedAchievements.filter(({ ach, unlocked }) => {
      if (categoryFilter !== 'todas' && ach.category !== categoryFilter) return false;
      if (statusFilter === 'conquistadas' && !unlocked) return false;
      if (statusFilter === 'em_progresso' && unlocked) return false;
      return true;
    });
  }, [evaluatedAchievements, categoryFilter, statusFilter]);

  return (
    <section id="conquistas" className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Trophy size={18} className="text-amber-400 shrink-0" />
          <div>
            <h2 className="text-base font-bold text-text-primary uppercase tracking-wider">
              Conquistas Evolux
            </h2>
            <p className="text-xs text-text-secondary">
              Metas verificadas com progresso real e recompensas exclusivas para seu avatar.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-auto">
          <span className="text-xs font-mono tabular-nums text-text-secondary">
            {unlockedCount}/{ACHIEVEMENTS.length} conquistadas
          </span>

          <div className="flex bg-surface border border-surface-light rounded-xl p-1">
            {(
              [
                { id: 'todas', label: 'Todas' },
                { id: 'conquistadas', label: 'Conquistadas' },
                { id: 'em_progresso', label: 'Em andamento' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[34px] ${
                  statusFilter === opt.id
                    ? 'bg-surface-light text-text-primary'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex gap-2 overflow-x-auto sm:flex-wrap pb-1 hide-scrollbar">
        {CATEGORY_TABS.map((tab) => {
          const isActive = categoryFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategoryFilter(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors border min-h-[40px] ${
                isActive
                  ? 'bg-text-primary text-background border-text-primary'
                  : 'bg-surface border-surface-light text-text-secondary hover:text-text-primary'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-surface/50 border border-surface-light rounded-2xl p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-text-primary">Nenhuma conquista neste filtro</p>
          <p className="text-xs text-text-secondary">
            Altere a categoria ou o status acima para visualizar suas metas e recompensas.
          </p>
          <button
            type="button"
            onClick={() => {
              setStatusFilter('todas');
              setCategoryFilter('todas');
            }}
            className="px-4 py-2 rounded-xl bg-surface border border-surface-light hover:border-neon-blue/40 text-xs font-semibold text-text-primary min-h-[40px]"
          >
            Mostrar todas
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map(({ ach, unlocked, prog, pct, rewardCosmetic }: {
            ach: AchievementDef;
            unlocked: boolean;
            prog: { current: number; target: number; unit: string } | null;
            pct: number;
            rewardCosmetic: CosmeticItem | null;
          }) => {
            const isLegendary = ach.rarity === 'legendary';
            const isEpic = ach.rarity === 'epic';
            const isRare = ach.rarity === 'rare';

            const accentColorClass = isLegendary
              ? 'text-amber-400'
              : isEpic
                ? 'text-purple-400'
                : isRare
                  ? 'text-neon-blue'
                  : 'text-text-secondary';

            const borderClass = unlocked
              ? isLegendary
                ? 'border-amber-500/45 bg-surface'
                : isEpic
                  ? 'border-purple-500/40 bg-surface'
                  : isRare
                    ? 'border-neon-blue/35 bg-surface'
                    : 'border-emerald-500/35 bg-surface'
              : 'border-surface-light bg-surface/65';

            return (
              <div
                key={ach.id}
                className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 transition-colors ${borderClass}`}
              >
                <div className="flex items-start gap-3.5">
                  <div
                    className={`w-12 h-12 rounded-xl border flex items-center justify-center shrink-0 ${
                      unlocked
                        ? `bg-background ${accentColorClass} border-current/30`
                        : 'bg-background/60 border-surface-light text-text-secondary'
                    }`}
                  >
                    {unlocked ? <Trophy size={20} /> : <Lock size={18} />}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
                      <div className="flex items-center gap-1.5 min-w-0 truncate">
                        <span className={`font-bold uppercase tracking-wider ${accentColorClass}`}>
                          {RARITY_LABELS[ach.rarity]}
                        </span>
                        <span aria-hidden="true" className="text-text-secondary">
                          ·
                        </span>
                        <span className="text-text-secondary inline-flex items-center gap-1">
                          {getCategoryIcon(ach.category)}
                          {CATEGORY_LABELS[ach.category]}
                        </span>
                      </div>

                      {unlocked ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 shrink-0">
                          <CheckCircle2 size={13} /> Conquistada
                        </span>
                      ) : (
                        <span className="text-[11px] font-mono tabular-nums text-text-secondary shrink-0">
                          {pct}%
                        </span>
                      )}
                    </div>

                    <h3 className="text-sm font-bold text-text-primary">{ach.name}</h3>
                    <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                      {ach.description}
                    </p>
                  </div>
                </div>

                {/* Progress Bar (locked) or Motivational Earned Phrase (unlocked) */}
                <div className="pt-3 border-t border-surface-light space-y-2.5">
                  {unlocked ? (
                    <p className="text-xs text-text-primary/90 italic leading-relaxed">
                      &ldquo;{ach.earnedPhrase}&rdquo;
                    </p>
                  ) : (
                    prog && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] text-text-secondary font-mono tabular-nums">
                          <span>Progresso</span>
                          <span>
                            {prog.current.toLocaleString('pt-BR')} / {prog.target.toLocaleString('pt-BR')} {prog.unit}
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-background rounded-full overflow-hidden">
                          <div
                            className="h-full bg-neon-blue rounded-full transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    )
                  )}

                  {rewardCosmetic && (
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-text-secondary inline-flex items-center gap-1.5 truncate">
                        <Gift size={13} className="text-purple-400 shrink-0" />
                        <span>
                          Recompensa:{' '}
                          <strong className="text-text-primary font-semibold">
                            {rewardCosmetic.name}
                          </strong>
                        </span>
                      </span>

                      <button
                        type="button"
                        onClick={() => onInspectCosmetic(rewardCosmetic)}
                        className="text-[11px] font-semibold text-neon-blue hover:underline whitespace-nowrap shrink-0 py-1 px-2 min-h-[32px]"
                      >
                        Ver item
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

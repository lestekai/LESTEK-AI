'use client';

import { CheckCircle2, KeyRound, Lock, Sparkles, Trophy, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ACHIEVEMENTS,
  CosmeticItem,
  CosmeticType,
  EvoluxEvalContext,
  getCosmeticProgress,
  isCosmeticUnlocked,
} from '@/lib/evolux';

interface RewardDetailModalProps {
  cosmetic: CosmeticItem | null;
  evalCtx: EvoluxEvalContext;
  isEquipped: boolean;
  onClose: () => void;
  onToggleEquip: (item: CosmeticItem) => void;
  renderIcon: (slot: CosmeticType, color?: string, size?: number) => React.ReactNode;
  slotLabel: string;
  rarityLabel: string;
}

export function RewardDetailModal({
  cosmetic,
  evalCtx,
  isEquipped,
  onClose,
  onToggleEquip,
  renderIcon,
  slotLabel,
  rarityLabel,
}: RewardDetailModalProps) {
  if (!cosmetic) return null;

  const unlocked = isCosmeticUnlocked(cosmetic, evalCtx);
  const prog = getCosmeticProgress(cosmetic, evalCtx);
  const linkedAchievement = cosmetic.achievementId
    ? ACHIEVEMENTS.find((a) => a.id === cosmetic.achievementId)
    : ACHIEVEMENTS.find((a) => a.rewardCosmeticId === cosmetic.id);

  const isLegendary = cosmetic.rarity === 'legendary';
  const isEpic = cosmetic.rarity === 'epic';
  const isRare = cosmetic.rarity === 'rare';
  const accentHex = isLegendary
    ? '#f59e0b'
    : isEpic
      ? '#a855f7'
      : isRare
        ? '#00f0ff'
        : '#94a3b8';

  const pct = unlocked
    ? 100
    : prog && prog.target > 0
      ? Math.min(99, Math.round((prog.current / prog.target) * 100))
      : 0;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-background/90 z-[120] flex items-center justify-center p-4 backdrop-blur-md"
        onClick={onClose}
      >
        <motion.div
          initial={{ scale: 0.95, y: 12 }}
          animate={{ scale: 1, y: 0 }}
          exit={{ scale: 0.95, y: 12 }}
          onClick={(e) => e.stopPropagation()}
          className="bg-surface border border-surface-light w-full max-w-md rounded-3xl p-6 shadow-2xl relative space-y-5"
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes do item"
            className="absolute top-4 right-4 min-w-[40px] min-h-[40px] flex items-center justify-center bg-background border border-surface-light text-text-primary rounded-full hover:bg-surface-light transition-colors"
          >
            <X size={18} />
          </button>

          <div className="flex items-start gap-4 pr-10">
            <div
              className={`w-16 h-16 rounded-2xl shrink-0 flex items-center justify-center bg-background border ${
                !unlocked ? 'grayscale opacity-75' : ''
              }`}
              style={{ borderColor: `${accentHex}66` }}
            >
              {renderIcon(cosmetic.type, cosmetic.color || accentHex, 28)}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider mb-1">
                <span style={{ color: accentHex }}>{rarityLabel}</span>
                <span aria-hidden="true" className="text-text-secondary">
                  ·
                </span>
                <span className="text-text-secondary">{slotLabel}</span>
              </div>
              <h3 className="text-lg font-display font-bold text-text-primary leading-tight">
                {cosmetic.name}
              </h3>
              <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                {cosmetic.description}
              </p>
            </div>
          </div>

          {/* Motivational Earned Story OR Progress */}
          {unlocked ? (
            <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                <CheckCircle2 size={14} /> Conquista Realizada
              </div>
              <p className="text-xs text-text-primary leading-relaxed italic">
                &ldquo;{cosmetic.earnedPhrase}&rdquo;
              </p>
            </div>
          ) : (
            <div className="bg-background/70 border border-surface-light rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-text-primary inline-flex items-center gap-1.5">
                  <Lock size={13} className="text-text-secondary" /> Como desbloquear
                </span>
                <span className="font-mono tabular-nums text-text-secondary">{pct}%</span>
              </div>

              {prog && (
                <>
                  <div className="h-2 w-full bg-surface rounded-full overflow-hidden">
                    <div
                      className="h-full bg-neon-blue rounded-full transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="text-[11px] font-mono tabular-nums text-text-secondary">
                    Atual: {prog.current.toLocaleString('pt-BR')} / {prog.target.toLocaleString('pt-BR')}{' '}
                    {prog.unit}
                  </p>
                </>
              )}

              <p className="text-[11px] text-text-secondary flex items-center gap-1.5 pt-1">
                <Sparkles size={12} className="text-purple-400 shrink-0" />
                <span>Ao conquistar: {cosmetic.earnedPhrase}</span>
              </p>
            </div>
          )}

          {/* Exact Requirements List */}
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-text-secondary flex items-center gap-1.5">
              <KeyRound size={12} className="text-neon-blue" /> Requisitos Oficiais
            </p>
            <ul className="space-y-1.5">
              {cosmetic.requirements.map((req, idx) => (
                <li
                  key={idx}
                  className="text-xs text-text-primary flex items-center gap-2 bg-background/60 border border-surface-light rounded-xl px-3 py-2"
                >
                  {unlocked ? (
                    <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
                  ) : (
                    <Lock size={13} className="text-text-secondary shrink-0" />
                  )}
                  <span>{req}</span>
                </li>
              ))}
            </ul>
            {linkedAchievement && (
              <p className="text-[11px] text-text-secondary flex items-center gap-1.5 pt-1">
                <Trophy size={12} className="text-amber-400 shrink-0" />
                <span>
                  Conquista vinculada:{' '}
                  <strong className="text-text-primary">{linkedAchievement.name}</strong> —{' '}
                  {linkedAchievement.description}
                </span>
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-background border border-surface-light text-xs font-semibold text-text-secondary hover:text-text-primary min-h-[42px]"
            >
              Fechar
            </button>
            {unlocked && (
              <button
                type="button"
                onClick={() => {
                  onToggleEquip(cosmetic);
                  onClose();
                }}
                className={`px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider min-h-[42px] ${
                  isEquipped
                    ? 'bg-background border border-surface-light text-text-primary hover:bg-surface-light'
                    : 'bg-neon-blue text-black hover:bg-neon-blue/90'
                }`}
              >
                {isEquipped ? 'Desequipar' : 'Equipar no Avatar'}
              </button>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

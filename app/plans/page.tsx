'use client';

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { useAppStore } from '@/lib/store';
import { useSystemStore } from '@/lib/systemStore';
import { FeatureDisabledState } from '@/components/FeatureDisabledState';
import {
  EVOLUX_PLANS,
  COMPARISON_ROWS,
  PlanId,
  getEffectivePlanId,
  isAdminAccount,
} from '@/lib/plans';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Star,
  Zap,
  Infinity as InfinityIcon,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  X,
  Crown,
} from 'lucide-react';

const PLAN_STYLE: Record<
  PlanId,
  {
    icon: typeof Check;
    accentText: string;
    accentBorder: string;
    accentBg: string;
    ctaClass: string;
  }
> = {
  base: {
    icon: Check,
    accentText: 'text-text-secondary',
    accentBorder: 'border-surface-light',
    accentBg: 'bg-surface',
    ctaClass: 'bg-surface-light text-text-primary hover:bg-text-primary/10',
  },
  orbit: {
    icon: Star,
    accentText: 'text-neon-blue',
    accentBorder: 'border-neon-blue/40',
    accentBg: 'bg-surface',
    ctaClass:
      'bg-neon-blue text-black shadow-[0_0_16px_rgba(0,240,255,0.3)] hover:bg-neon-blue/90',
  },
  nova: {
    icon: Zap,
    accentText: 'text-neon-purple',
    accentBorder: 'border-neon-purple/70 box-glow-purple',
    accentBg: 'bg-neon-purple/10',
    ctaClass:
      'bg-neon-purple text-text-primary box-glow-purple hover:bg-neon-purple/90',
  },
  infinite: {
    icon: InfinityIcon,
    accentText: 'text-neon-pink',
    accentBorder: 'border-neon-pink/70',
    accentBg: 'bg-neon-pink/10',
    ctaClass:
      'bg-neon-pink text-text-primary shadow-[0_0_16px_rgba(255,0,127,0.35)] hover:bg-neon-pink/90',
  },
};

export default function PlansPage() {
  const navigate = useNavigate();
  const { profile, updateProfile } = useAppStore();
  const { features, loaded: systemLoaded } = useSystemStore();
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  if (systemLoaded && !features.store) {
    return (
      <div className="min-h-[100dvh] bg-background">
        <header className="px-safe-6 pt-safe-5 pb-4 flex items-center">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="p-2 -ml-2 text-text-secondary hover:text-text-primary cursor-pointer"
          >
            <ArrowLeft size={24} />
          </button>
          <h1 className="text-xl font-bold ml-2">Planos</h1>
        </header>
        <FeatureDisabledState
          title="Loja e Planos Pausados"
          description="As assinaturas e loja de planos estão temporariamente desativadas pelo administrador."
        />
      </div>
    );
  }

  const effectivePlan = getEffectivePlanId(profile);
  const isAdmin = isAdminAccount(profile);

  const handleSelectPlan = async (planId: PlanId) => {
    if (!profile) {
      navigate('/login');
      return;
    }
    if (planId === 'base') {
      setSaving(true);
      setFeedback(null);
      try {
        updateProfile({ plan: 'base', plan_expires_at: '' });

        const { db } = await import('@/lib/firebase');
        const { doc, getDoc, updateDoc } = await import('firebase/firestore');
        const docSnap = await getDoc(doc(db, 'profiles', profile.id!));
        const currentCosmetics = docSnap.exists()
          ? docSnap.data()?.equipped_cosmetics || {}
          : profile.equippedCosmetics || {};

        await updateDoc(doc(db, 'profiles', profile.id!), {
          equipped_cosmetics: {
            ...currentCosmetics,
            plan: 'base',
            plan_request: '',
            plan_request_date: '',
            plan_expires_at: '',
          },
        });

        setFeedback({
          type: 'success',
          message: 'Plano atualizado para Base (Gratuito) com sucesso!',
        });
        setTimeout(() => navigate('/dashboard'), 700);
      } catch (err: any) {
        setFeedback({
          type: 'error',
          message:
            'Erro ao atualizar plano: ' + (err?.message || 'falha inesperada'),
        });
      } finally {
        setSaving(false);
      }
    } else {
      navigate(`/checkout?plan=${planId}`);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-background overflow-y-auto pb-safe-6">
      <header className="px-safe-4 sm:px-6 pt-safe-4 pb-3.5 sticky top-0 bg-background/90 backdrop-blur-md z-20 border-b border-surface-light">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label="Voltar"
              className="w-10 h-10 rounded-xl bg-surface border border-surface-light flex items-center justify-center text-text-secondary hover:text-text-primary transition-colors shrink-0 cursor-pointer"
            >
              <ArrowLeft size={18} />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-display font-bold text-text-primary truncate">
                Planos Anuais Evolux
              </h1>
              <p className="text-xs text-text-secondary truncate">
                Mesmo preço, agora válido por 365 dias sem mensalidade
              </p>
            </div>
          </div>

          {profile && (
            <div className="hidden sm:flex items-center gap-2 text-xs font-mono tabular-nums text-text-secondary bg-surface border border-surface-light px-3 py-1.5 rounded-xl shrink-0">
              {isAdmin && <Crown size={13} className="text-neon-pink" />}
              <span>Plano ativo:</span>
              <strong className={PLAN_STYLE[effectivePlan].accentText}>
                {effectivePlan.toUpperCase()}
              </strong>
              {profile.plan_expires_at && !isAdmin && profile.plan !== 'base' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    até{' '}
                    {new Date(
                      `${profile.plan_expires_at}T12:00:00`
                    ).toLocaleDateString('pt-BR')}
                  </span>
                </>
              )}
            </div>
          )}
        </div>
      </header>

      <main className="px-4 sm:px-6 pt-6 max-w-6xl mx-auto space-y-10">
        {/* Value Proposition Banner */}
        <section className="max-w-3xl space-y-2">
          <p className="text-xs font-semibold text-neon-blue">
            Pagamento único anual via PIX · Zero renovação surpresa
          </p>
          <h2
            className="text-2xl sm:text-3xl font-display font-bold text-text-primary leading-tight"
            style={{ textWrap: 'balance' }}
          >
            Evolua o ano inteiro a partir de R$ 0,75 por mês.
          </h2>
          <p className="text-sm text-text-secondary leading-relaxed">
            Todos os recursos liberados em cada nível são aplicados diretamente
            na sua conta — do Kanban e Time-Blocking até Coach IA 24h, Finanças
            por Voz, Multiplicador de XP e Cosméticos Fundador.
          </p>
        </section>

        {feedback && (
          <div
            className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
              feedback.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-red-500/10 border-red-500/30 text-red-300'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 size={16} />
            ) : (
              <AlertTriangle size={16} />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* 4 Plan Cards Grid */}
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 items-stretch">
          {EVOLUX_PLANS.map((plan, index) => {
            const style = PLAN_STYLE[plan.id];
            const Icon = style.icon;
            const isCurrent = profile?.plan === plan.id && !isAdmin;

            return (
              <motion.div
                key={plan.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.06 }}
                className={`relative p-6 rounded-2xl border ${style.accentBorder} ${style.accentBg} flex flex-col justify-between overflow-hidden`}
              >
                {plan.badge && (
                  <div
                    className={`absolute top-0 right-0 text-[10px] font-bold px-3 py-1 rounded-bl-xl uppercase tracking-wider ${
                      plan.popular
                        ? 'bg-neon-purple text-text-primary'
                        : 'bg-neon-pink text-text-primary'
                    }`}
                  >
                    {plan.badge}
                  </div>
                )}

                <div className="space-y-5">
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl bg-background border border-surface-light flex items-center justify-center shrink-0 ${style.accentText}`}
                    >
                      <Icon size={20} />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-text-primary leading-tight">
                        {plan.name}
                      </h3>
                      <p className="text-xs text-text-secondary mt-0.5">
                        {plan.audience}
                      </p>
                    </div>
                  </div>

                  <div className="pb-4 border-b border-surface-light/80 space-y-1">
                    <div className="flex items-baseline gap-1.5">
                      <span
                        className={`text-3xl font-bold font-mono tabular-nums ${style.accentText}`}
                      >
                        {plan.priceDisplay}
                      </span>
                      <span className="text-xs text-text-secondary font-medium">
                        {plan.cadence}
                      </span>
                    </div>
                    <p className="text-[11px] text-text-secondary font-mono tabular-nums">
                      {plan.monthlyEquivalent}
                    </p>
                  </div>

                  <ul className="space-y-2.5">
                    {plan.features.map((feature, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-2.5 text-xs text-text-secondary leading-snug"
                      >
                        <Check
                          size={14}
                          className={`mt-0.5 shrink-0 ${style.accentText}`}
                        />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => handleSelectPlan(plan.id)}
                  disabled={saving || isCurrent}
                  className={`mt-6 w-full min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer ${
                    isCurrent
                      ? 'bg-background border border-surface-light text-text-secondary cursor-default'
                      : style.ctaClass
                  }`}
                >
                  <span>{isCurrent ? 'Plano Atual' : plan.cta}</span>
                  {!isCurrent && <ArrowRight size={14} />}
                </button>
              </motion.div>
            );
          })}
        </section>

        {/* Concrete Comparison Table */}
        <section className="bg-surface border border-surface-light rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-surface-light flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-text-primary">
              Comparativo real de recursos e limites
            </h3>
            <span className="text-xs text-text-secondary">
              Aplicados automaticamente em cada módulo
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[640px]">
              <thead>
                <tr className="border-b border-surface-light text-xs text-text-secondary">
                  <th className="py-3 px-5 font-semibold">Recurso</th>
                  <th className="py-3 px-4 font-semibold">Base</th>
                  <th className="py-3 px-4 font-semibold text-neon-blue">
                    Orbit
                  </th>
                  <th className="py-3 px-4 font-semibold text-neon-purple">
                    Nova
                  </th>
                  <th className="py-3 px-5 font-semibold text-neon-pink">
                    Infinite
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-light/60 text-xs">
                {COMPARISON_ROWS.map((row) => (
                  <tr
                    key={row.label}
                    className="hover:bg-background/40 transition-colors"
                  >
                    <td className="py-3.5 px-5 font-medium text-text-primary">
                      {row.label}
                    </td>
                    <td className="py-3.5 px-4 text-text-secondary font-mono tabular-nums">
                      {row.base === '—' ? (
                        <X
                          size={14}
                          className="text-text-secondary/40"
                          aria-label="Não incluído"
                        />
                      ) : (
                        row.base
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-text-secondary font-mono tabular-nums">
                      {row.orbit}
                    </td>
                    <td className="py-3.5 px-4 text-text-primary font-semibold font-mono tabular-nums">
                      {row.nova}
                    </td>
                    <td className="py-3.5 px-5 text-neon-pink font-semibold font-mono tabular-nums">
                      {row.infinite}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="flex items-center justify-center gap-2 text-xs text-text-secondary text-center">
          <ShieldCheck size={15} className="text-emerald-400 shrink-0" />
          <span>
            Pagamento anual único via PIX com liberação por 365 dias na sua
            conta.
          </span>
        </div>
      </main>
    </div>
  );
}

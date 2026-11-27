'use client';

import {
  Check,
  Star,
  Zap,
  Infinity as InfinityIcon,
  ShieldCheck,
  ArrowRight,
  X,
} from 'lucide-react';
import {
  EVOLUX_PLANS as CORE_PLANS,
  COMPARISON_ROWS,
  PlanId,
} from '@/lib/plans';

export type { PlanId };

const UI_STYLES: Record<
  PlanId,
  {
    accentBorder: string;
    accentBg: string;
    accentText: string;
    ctaStyle: string;
    icon: typeof Check;
  }
> = {
  base: {
    accentBorder: 'border-surface-light',
    accentBg: 'bg-surface',
    accentText: 'text-text-secondary',
    ctaStyle: 'bg-surface-light text-text-primary hover:bg-text-primary/10',
    icon: Check,
  },
  orbit: {
    accentBorder: 'border-neon-blue/40',
    accentBg: 'bg-surface',
    accentText: 'text-neon-blue',
    ctaStyle: 'bg-neon-blue text-black hover:bg-neon-blue/90',
    icon: Star,
  },
  nova: {
    accentBorder: 'border-neon-purple/70 box-glow-purple',
    accentBg: 'bg-neon-purple/10',
    accentText: 'text-neon-purple',
    ctaStyle:
      'bg-neon-purple text-text-primary hover:bg-neon-purple/90 box-glow-purple',
    icon: Zap,
  },
  infinite: {
    accentBorder: 'border-neon-pink/60',
    accentBg: 'bg-neon-pink/5',
    accentText: 'text-neon-pink',
    ctaStyle: 'bg-neon-pink text-text-primary hover:bg-neon-pink/90',
    icon: InfinityIcon,
  },
};

export const EVOLUX_PLANS = CORE_PLANS.map((plan) => ({
  ...plan,
  price: plan.priceDisplay,
  ...UI_STYLES[plan.id],
}));

export function SubscriptionSection({
  currentUserPlan,
  onSelectPlan,
}: {
  currentUserPlan?: string;
  onSelectPlan: (planId: PlanId) => void;
}) {
  return (
    <section id="planos" className="space-y-10 sm:space-y-12 scroll-mt-20">
      {/* Section Header */}
      <div className="max-w-2xl space-y-2.5 sm:space-y-3">
        <div className="text-xs sm:text-sm font-semibold text-neon-purple">
          Planos anuais pelo mesmo valor
        </div>
        <h2
          className="font-display font-bold text-2xl sm:text-4xl text-text-primary leading-tight"
          style={{ textWrap: 'balance' }}
        >
          O ano inteiro de evolução a partir de R$ 0,75 por mês.
        </h2>
        <p className="text-sm sm:text-base text-text-secondary leading-relaxed">
          Todos os planos pagos têm cobrança anual única pelo mesmo valor anterior — sem mensalidade recorrente no cartão e com liberação imediata via PIX por 365 dias.
        </p>
      </div>

      {/* 4 Plan Cards Grid */}
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5 items-stretch">
        {EVOLUX_PLANS.map((plan) => {
          const Icon = plan.icon;
          const isCurrent = currentUserPlan === plan.id;

          return (
            <div
              key={plan.id}
              className={`rounded-2xl border p-5 sm:p-6 flex flex-col justify-between transition-colors ${plan.accentBorder} ${plan.accentBg}`}
            >
              <div className="space-y-4 sm:space-y-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl bg-background border border-surface-light flex items-center justify-center shrink-0 ${plan.accentText}`}
                    >
                      <Icon size={18} />
                    </div>
                    <div>
                      <h3 className="text-base sm:text-lg font-bold text-text-primary leading-tight">
                        {plan.name}
                      </h3>
                      <p className="text-xs sm:text-[13px] text-text-secondary">
                        {plan.audience}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="pt-1 border-b border-surface-light/80 pb-4 space-y-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="flex items-baseline gap-1.5">
                      <span
                        className={`text-3xl sm:text-4xl font-bold font-mono tabular-nums ${plan.accentText}`}
                      >
                        {plan.price}
                      </span>
                      <span className="text-xs sm:text-sm text-text-secondary">
                        {plan.cadence}
                      </span>
                    </div>
                    {plan.badge && (
                      <span
                        className={`text-xs font-bold shrink-0 ${
                          plan.popular ? 'text-neon-purple' : 'text-neon-pink'
                        }`}
                      >
                        {plan.badge}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-text-secondary font-mono tabular-nums">
                    {plan.monthlyEquivalent}
                  </p>
                </div>

                <ul className="space-y-2.5 sm:space-y-3">
                  {plan.features.map((feat) => (
                    <li
                      key={feat}
                      className="flex items-start gap-2.5 text-sm text-text-secondary leading-snug"
                    >
                      <Check
                        size={16}
                        className={`shrink-0 mt-0.5 ${plan.accentText}`}
                      />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => onSelectPlan(plan.id)}
                className={`mt-6 w-full min-h-[48px] px-4 py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${plan.ctaStyle}`}
              >
                <span>{isCurrent ? 'Seu Plano Atual' : plan.cta}</span>
                <ArrowRight size={15} />
              </button>
            </div>
          );
        })}
      </div>

      {/* Concrete Comparison Table */}
      <div className="bg-surface border border-surface-light rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-surface-light flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm sm:text-base font-bold text-text-primary">
            Comparativo direto de recursos reais
          </h3>
          <span className="text-xs text-text-secondary">
            <span className="md:hidden">Deslize para comparar · </span>
            Limites exatos aplicados em cada conta
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[640px]">
            <thead>
              <tr className="border-b border-surface-light text-xs sm:text-[13px] text-text-secondary">
                <th className="sticky left-0 z-10 bg-surface py-3.5 pl-4 pr-3 sm:px-6 font-semibold min-w-[180px] border-r border-surface-light/60 md:border-r-0">
                  Recurso
                </th>
                <th className="py-3.5 px-4 font-semibold">Base</th>
                <th className="py-3.5 px-4 font-semibold text-neon-blue">
                  Orbit
                </th>
                <th className="py-3.5 px-4 font-semibold text-neon-purple">
                  Nova
                </th>
                <th className="py-3.5 px-4 sm:px-6 font-semibold text-neon-pink">
                  Infinite
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-light/60 text-xs sm:text-[13px]">
              {COMPARISON_ROWS.map((row) => (
                <tr
                  key={row.label}
                  className="hover:bg-background/40 transition-colors"
                >
                  <td className="sticky left-0 z-10 bg-surface py-3.5 pl-4 pr-3 sm:px-6 font-medium text-text-primary border-r border-surface-light/60 md:border-r-0">
                    {row.label}
                  </td>
                  <td className="py-3.5 px-4 text-text-secondary font-mono tabular-nums whitespace-nowrap">
                    {row.base === '—' ? (
                      <X
                        size={15}
                        className="text-text-secondary/40"
                        aria-label="Não incluído"
                      />
                    ) : (
                      row.base
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-text-secondary font-mono tabular-nums whitespace-nowrap">
                    {row.orbit}
                  </td>
                  <td className="py-3.5 px-4 text-text-primary font-semibold font-mono tabular-nums whitespace-nowrap">
                    {row.nova}
                  </td>
                  <td className="py-3.5 px-4 sm:px-6 text-neon-pink font-semibold font-mono tabular-nums whitespace-nowrap">
                    {row.infinite}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Frictionless Trust Row */}
      <div className="grid sm:grid-cols-3 gap-5 sm:gap-6 pt-2">
        <div className="space-y-1.5">
          <div className="text-sm sm:text-base font-bold text-text-primary flex items-center gap-2">
            <ShieldCheck size={17} className="text-emerald-400 shrink-0" />
            <span>Ativação anual via PIX</span>
          </div>
          <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
            Sem renovação automática nem cobrança surpresa no cartão. Você paga uma única vez por 365 dias completos.
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="text-sm sm:text-base font-bold text-text-primary">
            Sem fidelidade
          </div>
          <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
            Comece gratuitamente no Base e faça upgrade para Orbit, Nova ou Infinite quando quiser manter todo o seu histórico.
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="text-sm sm:text-base font-bold text-text-primary">
            Tudo em uma única conta
          </div>
          <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
            Treinos com progressão, missões Kanban, finanças por voz e Coach IA sincronizados em tempo real no celular e desktop.
          </p>
        </div>
      </div>
    </section>
  );
}

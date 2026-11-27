'use client';

import { getLocalDateStr } from './store';

export type PlanId = 'base' | 'orbit' | 'nova' | 'infinite';

export interface PlanEntitlements {
  maxDailyTasks: number;
  historyDaysLimit: number;
  aiDailyLimit: number;
  canUseKanban: boolean;
  canUseTimeBlocking: boolean;
  canUseFocusMode: boolean;
  canUseLongTermGoals: boolean;
  canExtractTasksAI: boolean;
  canUseCoachSpecialistModes: boolean;
  canUseCoachFinanceMode: boolean;
  maxFinanceCards: number;
  maxFinanceRecurring: number;
  canUseFinancePlanning: boolean;
  canUseFinanceImportExport: boolean;
  canUseFinanceAI: boolean;
  maxExtraWorkoutTemplates: number;
  canUseWorkoutProgression: boolean;
  canInspectGlobalProfiles: boolean;
  xpMultiplier: number;
  hasFounderBadge: boolean;
  hasExclusiveCosmetics: boolean;
}

export interface PlanDefinition {
  id: PlanId;
  name: string;
  shortName: string;
  tierLabel: string;
  audience: string;
  annualPrice: number;
  priceDisplay: string;
  cadence: string;
  monthlyEquivalent: string;
  badge?: string;
  popular?: boolean;
  cta: string;
  features: string[];
  entitlements: PlanEntitlements;
}

export const EVOLUX_PLANS: PlanDefinition[] = [
  {
    id: 'base',
    name: 'Evolux Base',
    shortName: 'Base',
    tierLabel: 'Gratuito',
    audience: 'Para começar sua rotina sem custo',
    annualPrice: 0,
    priceDisplay: 'Grátis',
    cadence: 'para sempre',
    monthlyEquivalent: 'Sem cartão de crédito',
    cta: 'Selecionar Plano Base',
    features: [
      'Até 5 missões diárias em Lista & Calendário',
      '3 interações diárias com IA (Coach Geral & Treino)',
      'Histórico dos últimos 30 dias (Tarefas e Finanças)',
      'Finanças essenciais: até 1 cartão e 2 contas fixas',
      'Ficha de treino principal + 1 treino extra salvo',
    ],
    entitlements: {
      maxDailyTasks: 5,
      historyDaysLimit: 30,
      aiDailyLimit: 3,
      canUseKanban: false,
      canUseTimeBlocking: false,
      canUseFocusMode: false,
      canUseLongTermGoals: false,
      canExtractTasksAI: false,
      canUseCoachSpecialistModes: false,
      canUseCoachFinanceMode: false,
      maxFinanceCards: 1,
      maxFinanceRecurring: 2,
      canUseFinancePlanning: false,
      canUseFinanceImportExport: false,
      canUseFinanceAI: false,
      maxExtraWorkoutTemplates: 1,
      canUseWorkoutProgression: false,
      canInspectGlobalProfiles: false,
      xpMultiplier: 1,
      hasFounderBadge: false,
      hasExclusiveCosmetics: false,
    },
  },
  {
    id: 'orbit',
    name: 'Evolux Orbit',
    shortName: 'Orbit',
    tierLabel: 'Anual · Essencial Pro',
    audience: 'Produtividade total pelo ano inteiro',
    annualPrice: 9,
    priceDisplay: 'R$ 9',
    cadence: '/ano',
    monthlyEquivalent: 'Equivale a R$ 0,75/mês (pagamento anual único)',
    cta: 'Assinar Orbit Anual',
    features: [
      'Tarefas diárias, Metas de Longo Prazo e histórico ilimitados',
      'Quadro Kanban, Agenda Time-Blocking (.ICS) e Modo Foco Pomodoro',
      '20 interações diárias na IA + Coach modos Rotina & Treino',
      'Extração automática de tarefas de textos/WhatsApp via IA',
      'Finanças completas: cartões e fixas ilimitados, Envelopes, Caixinhas e OFX/CSV',
      'Progressão semanal de fases no treino + inspeção no Ranking Global',
    ],
    entitlements: {
      maxDailyTasks: Infinity,
      historyDaysLimit: Infinity,
      aiDailyLimit: 20,
      canUseKanban: true,
      canUseTimeBlocking: true,
      canUseFocusMode: true,
      canUseLongTermGoals: true,
      canExtractTasksAI: true,
      canUseCoachSpecialistModes: true,
      canUseCoachFinanceMode: false,
      maxFinanceCards: Infinity,
      maxFinanceRecurring: Infinity,
      canUseFinancePlanning: true,
      canUseFinanceImportExport: true,
      canUseFinanceAI: false,
      maxExtraWorkoutTemplates: Infinity,
      canUseWorkoutProgression: true,
      canInspectGlobalProfiles: true,
      xpMultiplier: 1,
      hasFounderBadge: false,
      hasExclusiveCosmetics: false,
    },
  },
  {
    id: 'nova',
    name: 'Evolux Nova',
    shortName: 'Nova',
    tierLabel: 'Anual · IA Ilimitada',
    audience: 'Automação financeira, IA 24h e bônus de XP',
    annualPrice: 29,
    priceDisplay: 'R$ 29',
    cadence: '/ano',
    monthlyEquivalent: 'Equivale a R$ 2,42/mês (pagamento anual único)',
    badge: 'Mais Escolhido',
    popular: true,
    cta: 'Assinar Nova Anual',
    features: [
      'Tudo do plano Orbit sem limites de uso ou histórico',
      'Coach IA e Gerador de Treinos 100% ilimitados 24h',
      'Finanças por Voz IA e leitura de Cupom Fiscal por foto',
      'Diagnóstico Financeiro IA + Modo Especialista Finanças no Coach',
      'Bônus real de +15% XP em todas as missões e metas concluídas',
    ],
    entitlements: {
      maxDailyTasks: Infinity,
      historyDaysLimit: Infinity,
      aiDailyLimit: Infinity,
      canUseKanban: true,
      canUseTimeBlocking: true,
      canUseFocusMode: true,
      canUseLongTermGoals: true,
      canExtractTasksAI: true,
      canUseCoachSpecialistModes: true,
      canUseCoachFinanceMode: true,
      maxFinanceCards: Infinity,
      maxFinanceRecurring: Infinity,
      canUseFinancePlanning: true,
      canUseFinanceImportExport: true,
      canUseFinanceAI: true,
      maxExtraWorkoutTemplates: Infinity,
      canUseWorkoutProgression: true,
      canInspectGlobalProfiles: true,
      xpMultiplier: 1.15,
      hasFounderBadge: false,
      hasExclusiveCosmetics: false,
    },
  },
  {
    id: 'infinite',
    name: 'Evolux Infinite',
    shortName: 'Infinite',
    tierLabel: 'Anual · Edição Fundador',
    audience: 'Aceleração máxima de XP e status exclusivo',
    annualPrice: 49,
    priceDisplay: 'R$ 49',
    cadence: '/ano',
    monthlyEquivalent: 'Equivale a R$ 4,08/mês (pagamento anual único)',
    badge: 'Edição Fundador',
    cta: 'Tornar-se Fundador Infinite',
    features: [
      'Tudo do plano Nova com IA ilimitada e Finanças IA completas',
      'Bônus máximo de +25% XP em todas as missões e metas concluídas',
      'Selo Fundador exclusivo e nome em destaque Neon Pink no Ranking',
      'Aura Lendária "Núcleo Violeta" e "Coroa do Fundador" liberadas na hora',
      'Conquista lendária Legado Infinite ativa no seu perfil',
    ],
    entitlements: {
      maxDailyTasks: Infinity,
      historyDaysLimit: Infinity,
      aiDailyLimit: Infinity,
      canUseKanban: true,
      canUseTimeBlocking: true,
      canUseFocusMode: true,
      canUseLongTermGoals: true,
      canExtractTasksAI: true,
      canUseCoachSpecialistModes: true,
      canUseCoachFinanceMode: true,
      maxFinanceCards: Infinity,
      maxFinanceRecurring: Infinity,
      canUseFinancePlanning: true,
      canUseFinanceImportExport: true,
      canUseFinanceAI: true,
      maxExtraWorkoutTemplates: Infinity,
      canUseWorkoutProgression: true,
      canInspectGlobalProfiles: true,
      xpMultiplier: 1.25,
      hasFounderBadge: true,
      hasExclusiveCosmetics: true,
    },
  },
];

export const PLAN_MAP: Record<PlanId, PlanDefinition> = {
  base: EVOLUX_PLANS[0],
  orbit: EVOLUX_PLANS[1],
  nova: EVOLUX_PLANS[2],
  infinite: EVOLUX_PLANS[3],
};

export const COMPARISON_ROWS: {
  label: string;
  base: string;
  orbit: string;
  nova: string;
  infinite: string;
}[] = [
  {
    label: 'Investimento anual',
    base: 'Grátis',
    orbit: 'R$ 9/ano',
    nova: 'R$ 29/ano',
    infinite: 'R$ 49/ano',
  },
  {
    label: 'Missões diárias & Histórico',
    base: '5/dia · 30d',
    orbit: 'Ilimitado',
    nova: 'Ilimitado',
    infinite: 'Ilimitado',
  },
  {
    label: 'Kanban, Time-Blocking & Modo Foco',
    base: '—',
    orbit: 'Incluído',
    nova: 'Incluído',
    infinite: 'Incluído',
  },
  {
    label: 'Análises & Coach IA por dia',
    base: '3/dia (Geral)',
    orbit: '20/dia + Modos',
    nova: 'Ilimitada 24h',
    infinite: 'Ilimitada 24h',
  },
  {
    label: 'Finanças: Cartões, Caixinhas & OFX/CSV',
    base: '1 cartão · 2 fixas',
    orbit: 'Completo',
    nova: 'Completo',
    infinite: 'Completo',
  },
  {
    label: 'Finanças por Voz, Cupom Foto & Diagnóstico IA',
    base: '—',
    orbit: '—',
    nova: 'Incluído',
    infinite: 'Incluído',
  },
  {
    label: 'Progressão de Treino & Templates Extras',
    base: '1 template extra',
    orbit: 'Completo',
    nova: 'Completo',
    infinite: 'Completo',
  },
  {
    label: 'Multiplicador de XP em Missões',
    base: '1,0x',
    orbit: '1,0x',
    nova: '+15% XP',
    infinite: '+25% XP',
  },
  {
    label: 'Selo Fundador & Cosméticos Lendários',
    base: '—',
    orbit: '—',
    nova: '—',
    infinite: 'Incluído',
  },
];

export function isAdminAccount(profile?: { role?: string; email?: string } | null): boolean {
  if (!profile) return false;
  return profile.role === 'admin' || profile.email === 'lestek.sup@gmail.com';
}

export function getEffectivePlanId(profile?: { plan?: string; role?: string; email?: string } | null): PlanId {
  if (isAdminAccount(profile)) return 'infinite';
  const raw = (profile?.plan || 'base') as PlanId;
  return PLAN_MAP[raw] ? raw : 'base';
}

export function getPlanDefinition(planId?: string | null): PlanDefinition {
  if (planId && PLAN_MAP[planId as PlanId]) {
    return PLAN_MAP[planId as PlanId];
  }
  return PLAN_MAP.base;
}

export function getUserEntitlements(profile?: { plan?: string; role?: string; email?: string } | null): PlanEntitlements {
  return getPlanDefinition(getEffectivePlanId(profile)).entitlements;
}

function getAIStorageKey(userId?: string): string {
  const todayStr = getLocalDateStr(new Date());
  return `evolux_ai_uses_${userId || 'guest'}_${todayStr}`;
}

export function getAIUsageToday(profile?: { id?: string; email?: string } | null): number {
  if (typeof window === 'undefined') return 0;
  try {
    const uid = profile?.id || profile?.email || 'guest';
    const key = getAIStorageKey(uid);
    const val = parseInt(localStorage.getItem(key) || '0', 10);
    return Number.isFinite(val) && val > 0 ? val : 0;
  } catch {
    return 0;
  }
}

export function hasAIQuotaAvailable(
  profile?: { id?: string; email?: string; plan?: string; role?: string } | null
): { allowed: boolean; used: number; limit: number } {
  const entitlements = getUserEntitlements(profile);
  const limit = entitlements.aiDailyLimit;
  const used = getAIUsageToday(profile);

  if (limit === Infinity) {
    return { allowed: true, used, limit };
  }

  return { allowed: used < limit, used, limit };
}

export function consumeAIQuota(
  profile?: { id?: string; email?: string; plan?: string; role?: string } | null
): { allowed: boolean; used: number; limit: number } {
  const entitlements = getUserEntitlements(profile);
  const limit = entitlements.aiDailyLimit;
  const used = getAIUsageToday(profile);

  if (limit === Infinity) {
    return { allowed: true, used, limit };
  }

  if (used >= limit) {
    return { allowed: false, used, limit };
  }

  const nextUsed = used + 1;
  if (typeof window !== 'undefined') {
    try {
      const uid = profile?.id || profile?.email || 'guest';
      localStorage.setItem(getAIStorageKey(uid), String(nextUsed));
    } catch {
      // Ignore storage quota issues
    }
  }
  return { allowed: true, used: nextUsed, limit };
}

export function refundAIQuota(
  profile?: { id?: string; email?: string; plan?: string; role?: string } | null
): void {
  const entitlements = getUserEntitlements(profile);
  if (entitlements.aiDailyLimit === Infinity) return;
  const used = getAIUsageToday(profile);
  if (used <= 0) return;

  if (typeof window !== 'undefined') {
    try {
      const uid = profile?.id || profile?.email || 'guest';
      localStorage.setItem(getAIStorageKey(uid), String(Math.max(0, used - 1)));
    } catch {
      // Ignore storage quota issues
    }
  }
}

export function isDateWithinHistoryLimit(
  dateStr: string,
  entitlements: PlanEntitlements
): boolean {
  if (entitlements.historyDaysLimit === Infinity) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return true;

  const target = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(target.getTime())) return true;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const cutoff = new Date(today);
  cutoff.setDate(cutoff.getDate() - entitlements.historyDaysLimit);

  return target >= cutoff;
}

export function isMonthWithinHistoryLimit(
  monthKey: string,
  entitlements: PlanEntitlements
): boolean {
  if (entitlements.historyDaysLimit === Infinity) return true;
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return true;

  const [year, month] = monthKey.split('-').map(Number);
  const today = new Date();
  const cutoff = new Date(today.getFullYear(), today.getMonth(), today.getDate() - entitlements.historyDaysLimit);
  const cutoffMonth = new Date(cutoff.getFullYear(), cutoff.getMonth(), 1);
  const targetMonth = new Date(year, (month || 1) - 1, 1);

  return targetMonth >= cutoffMonth;
}

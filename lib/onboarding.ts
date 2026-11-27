import type { PlanId } from './plans';
import type { Task, TaskCategory } from './store';
import type { WorkoutQuestionnaire } from './workoutStore';

export type PreferredShift = 'morning' | 'afternoon' | 'night';

export interface OnboardingProfile {
  goals: string[];
  levels: Record<string, number>;
  sleep: string;
  exercise: string;
  freetime: string;
  preferredShift: PreferredShift;
  difficulties: string[];
  aiTone: string;
  mainGoal: string;
  completedAt: string;
}

export interface NotificationPreferences {
  enabled: boolean;
  browserPermissionGranted: boolean;
  morningEnabled: boolean;
  morningTime: string;
  focusOrWorkoutEnabled: boolean;
  focusOrWorkoutTime: string;
  sleepEnabled: boolean;
  sleepTime: string;
  lastTriggeredMap?: Record<string, string>;
}

export interface LocalNotificationItem {
  id: string;
  title: string;
  message: string;
  category: 'welcome' | 'reminder' | 'system';
  created_at: string;
  read: boolean;
}

export interface OnboardingDiagnostic {
  overallAverage: number;
  statusLabel: 'Crítico' | 'Em construção' | 'Sólido';
  topBottlenecks: { pillar: string; score: number }[];
  strongestPillar: { pillar: string; score: number };
  recommendedPlan: PlanId;
  recommendationReason: string;
  recommendationHighlight: string;
}

export const INITIAL_ONBOARDING_LEVELS: Record<string, number> = {
  Disciplina: 5,
  'Energia diária': 5,
  Sono: 5,
  Alimentação: 5,
  Foco: 5,
  Organização: 5,
  'Exercício físico': 5,
  Consistência: 5,
};

export const GOAL_PILLAR_OPTIONS = [
  'Disciplina',
  'Saúde',
  'Academia / físico',
  'Foco',
  'Estudos',
  'Produtividade',
  'Organização',
  'Dinheiro',
  'Sono',
  'Hábito de leitura',
  'Social',
  'Desenvolvimento pessoal',
  'Controle emocional',
  'Consistência',
] as const;

export const OBSTACLE_OPTIONS = [
  'Procrastinação',
  'Redes sociais',
  'Falta de energia',
  'Falta de disciplina',
  'Ansiedade',
  'Organização',
  'Desorganização financeira',
  'Sono ruim',
  'Falta de constância',
  'Tempo curto',
] as const;

export const SHIFT_OPTIONS: {
  id: PreferredShift;
  label: string;
  desc: string;
}[] = [
  { id: 'morning', label: 'Manhã (06h – 12h)', desc: 'Missões prioritárias logo ao acordar' },
  { id: 'afternoon', label: 'Tarde (12h – 18h)', desc: 'Blocos de foco e treino no período da tarde' },
  { id: 'night', label: 'Noite (18h – 22h)', desc: 'Execução principal após trabalho ou aula' },
];

export const AI_TONE_OPTIONS = [
  {
    id: 'Motivadora',
    desc: 'Inspiradora, focada em vitórias diárias e constância positiva.',
    sample: 'Você já deu o primeiro passo hoje. Vamos fechar esse bloco de 25 minutos agora e proteger sua ofensiva!',
  },
  {
    id: 'Rígida / disciplina máxima',
    desc: 'Direta ao ponto, cobra execução sem rodeios nem desculpas.',
    sample: 'Faltam 2 missões no seu dia. Menos tela agora, comece pela tarefa de prioridade máxima pelos próximos 20 minutos.',
  },
  {
    id: 'Estratégica',
    desc: 'Analítica, foca em otimização de tempo, energia e ROI das ações.',
    sample: 'Seu pilar mais baixo hoje é Foco. Recomendo mover sua tarefa principal para seu horário de pico e cortar distrações.',
  },
  {
    id: 'Equilibrada',
    desc: 'Combina clareza prática com cobrança saudável e realista.',
    sample: 'Hoje temos 3 missões essenciais que cabem no seu tempo livre. Comece pela menor para ganhar tração.',
  },
  {
    id: 'Amigável',
    desc: 'Parceira de jornada, paciente e acolhedora nos dias difíceis.',
    sample: 'Tudo bem se o dia estiver corrido. Vamos escolher apenas uma pequena ação de 10 minutos para manter você em movimento.',
  },
] as const;

export function getDefaultNotificationTimes(shift: PreferredShift): {
  morningTime: string;
  focusOrWorkoutTime: string;
  sleepTime: string;
} {
  switch (shift) {
    case 'afternoon':
      return {
        morningTime: '08:30',
        focusOrWorkoutTime: '15:00',
        sleepTime: '22:30',
      };
    case 'night':
      return {
        morningTime: '09:00',
        focusOrWorkoutTime: '19:30',
        sleepTime: '23:00',
      };
    case 'morning':
    default:
      return {
        morningTime: '07:30',
        focusOrWorkoutTime: '09:30',
        sleepTime: '22:00',
      };
  }
}

export function getDefaultNotificationPreferences(
  shift: PreferredShift = 'morning',
  browserPermissionGranted = false
): NotificationPreferences {
  const defaults = getDefaultNotificationTimes(shift);
  return {
    enabled: true,
    browserPermissionGranted,
    morningEnabled: true,
    morningTime: defaults.morningTime,
    focusOrWorkoutEnabled: true,
    focusOrWorkoutTime: defaults.focusOrWorkoutTime,
    sleepEnabled: true,
    sleepTime: defaults.sleepTime,
    lastTriggeredMap: {},
  };
}

export function getLevelBandLabel(value: number): 'Crítico' | 'Em construção' | 'Sólido' {
  if (value <= 4) return 'Crítico';
  if (value <= 7) return 'Em construção';
  return 'Sólido';
}

export function buildQuickGoalSuggestions(goals: string[]): string[] {
  const suggestions: string[] = [];

  if (goals.includes('Academia / físico') || goals.includes('Saúde')) {
    suggestions.push('Treinar 4x por semana sem falhar e melhorar minha energia diária');
  }
  if (goals.includes('Dinheiro')) {
    suggestions.push('Organizar todos os gastos no app e montar minha primeira reserva financeira');
  }
  if (goals.includes('Foco') || goals.includes('Estudos') || goals.includes('Produtividade')) {
    suggestions.push('Cumprir 1 hora de foco profundo por dia e zerar a procrastinação');
  }
  if (goals.includes('Sono')) {
    suggestions.push('Dormir 7h+ por noite com rotina noturna consistente');
  }
  if (goals.includes('Disciplina') || goals.includes('Consistência')) {
    suggestions.push('Manter 30 dias seguidos de ofensiva cumprindo minhas missões essenciais');
  }

  if (suggestions.length < 3) {
    const fallbacks = [
      'Construir uma rotina diária consistente e cumprir minhas prioridades sem atrasos',
      'Equilibrar saúde física, foco no trabalho/estudos e clareza financeira',
    ];
    for (const item of fallbacks) {
      if (!suggestions.includes(item) && suggestions.length < 3) {
        suggestions.push(item);
      }
    }
  }

  return suggestions.slice(0, 3);
}

export function computeOnboardingDiagnostic(
  profile: Omit<OnboardingProfile, 'completedAt'> | OnboardingProfile,
  pendingPlanIntent?: PlanId | null
): OnboardingDiagnostic {
  const entries = Object.entries(profile.levels || INITIAL_ONBOARDING_LEVELS).map(
    ([pillar, score]) => ({
      pillar,
      score: Number(score) || 5,
    })
  );

  const total = entries.reduce((sum, item) => sum + item.score, 0);
  const overallAverage = entries.length > 0 ? Number((total / entries.length).toFixed(1)) : 5;
  const sortedAsc = [...entries].sort((a, b) => a.score - b.score);
  const topBottlenecks = sortedAsc.slice(0, 2);
  const strongestPillar = sortedAsc[sortedAsc.length - 1] || { pillar: 'Disciplina', score: 5 };
  const statusLabel = getLevelBandLabel(overallAverage);

  const wantsFinance =
    profile.goals.includes('Dinheiro') ||
    profile.difficulties.includes('Desorganização financeira');
  const wantsFocusSystem =
    profile.goals.includes('Foco') ||
    profile.goals.includes('Estudos') ||
    profile.goals.includes('Produtividade') ||
    profile.goals.includes('Organização') ||
    profile.difficulties.includes('Procrastinação') ||
    profile.difficulties.includes('Redes sociais') ||
    profile.difficulties.includes('Organização');
  const wantsWorkout =
    profile.goals.includes('Academia / físico') || profile.goals.includes('Saúde');

  let recommendedPlan: PlanId = 'nova';
  let recommendationHighlight = 'Aceleração completa com Coach IA 24h';
  let recommendationReason =
    'O plano Nova desbloqueia Coach IA ilimitado no tom que você escolheu, Time-Blocking, Modo Foco e +15% de XP para acelerar sua meta de 90 dias.';

  if (pendingPlanIntent && pendingPlanIntent !== 'base') {
    recommendedPlan = pendingPlanIntent;
    if (pendingPlanIntent === 'orbit') {
      recommendationHighlight = 'Sua escolha prévia · Produtividade completa';
      recommendationReason =
        'O Orbit remove o limite de 5 tarefas/dia e libera Kanban, Time-Blocking e Modo Foco para organizar sua rotina sem travas.';
    } else if (pendingPlanIntent === 'infinite') {
      recommendationHighlight = 'Sua escolha prévia · Edição Fundador';
      recommendationReason =
        'O Infinite entrega todo o poder de IA ilimitada com bônus máximo de +25% XP e cosméticos lendários de Fundador.';
    } else {
      recommendationHighlight = 'Sua escolha prévia · Mais escolhido';
    }
  } else if (wantsFinance) {
    recommendedPlan = 'nova';
    recommendationHighlight = 'Ideal para seu foco em Dinheiro & Rotina';
    recommendationReason =
      'Como você priorizou finanças, o Nova libera lançamento por Voz IA, leitura de Cupom Fiscal por foto e Coach Financeiro ilimitado — além de tarefas e treinos completos.';
  } else if (wantsFocusSystem) {
    recommendedPlan = 'nova';
    recommendationHighlight = 'Feito para vencer Procrastinação & Foco';
    recommendationReason =
      'Combina Kanban, Time-Blocking e Modo Foco Pomodoro com Coach IA 24h ilimitado para destravar seus blocos diários com +15% XP.';
  } else if (wantsWorkout) {
    recommendedPlan = 'nova';
    recommendationHighlight = 'Melhor custo-benefício para Treino & Consistência';
    recommendationReason =
      'Inclui geração ilimitada de treinos IA, progressão semanal por fases e acompanhamento diário ilimitado do Coach no tom escolhido.';
  }

  return {
    overallAverage,
    statusLabel,
    topBottlenecks,
    strongestPillar,
    recommendedPlan,
    recommendationReason,
    recommendationHighlight,
  };
}

function resolveFocusDuration(freetime: string): number {
  switch (freetime) {
    case '15 min':
      return 15;
    case '30 min':
      return 25;
    case '1h':
      return 45;
    case '2h+':
      return 60;
    default:
      return 30;
  }
}

export function generatePersonalizedTasks(
  profile: Omit<OnboardingProfile, 'completedAt'> | OnboardingProfile,
  prefs: NotificationPreferences,
  todayStr: string
): Task[] {
  const focusDuration = resolveFocusDuration(profile.freetime);
  const baseStamp = Date.now();
  const candidates: Task[] = [];

  const pushTask = (
    suffix: string,
    title: string,
    category: TaskCategory,
    scheduledTime: string,
    durationMinutes: number,
    priority: 'low' | 'medium' | 'high',
    xpReward: number
  ) => {
    candidates.push({
      id: `${baseStamp}-${suffix}`,
      title,
      completed: false,
      date: todayStr,
      baseDate: todayStr,
      category,
      xpReward,
      isRecurring: true,
      recurrenceType: 'daily',
      scheduledTime,
      durationMinutes,
      priority,
      status: 'todo',
      focusMinutesSpent: 0,
    });
  };

  if (
    profile.difficulties.includes('Procrastinação') ||
    profile.difficulties.includes('Redes sociais')
  ) {
    pushTask(
      'dopamine',
      'Jejum de dopamina (30 min sem redes ao acordar)',
      'routine',
      prefs.morningTime,
      30,
      'high',
      20
    );
  } else {
    pushTask(
      'hydration',
      'Hidratação matinal e revisão das prioridades',
      'routine',
      prefs.morningTime,
      10,
      'medium',
      15
    );
  }

  if (
    profile.goals.includes('Academia / físico') ||
    profile.goals.includes('Saúde') ||
    profile.exercise !== 'Nunca'
  ) {
    pushTask(
      'workout',
      'Protocolo físico do dia (Treino ou cardio)',
      'workout',
      prefs.focusOrWorkoutTime,
      Math.max(25, focusDuration),
      'high',
      25
    );
  }

  if (
    profile.goals.includes('Foco') ||
    profile.goals.includes('Estudos') ||
    profile.goals.includes('Produtividade') ||
    profile.goals.includes('Organização')
  ) {
    const focusTime =
      profile.preferredShift === 'morning'
        ? '10:30'
        : profile.preferredShift === 'afternoon'
          ? '14:00'
          : '20:30';
    pushTask(
      'focus',
      `Bloco de foco profundo (${focusDuration} min sem distrações)`,
      'routine',
      focusTime,
      focusDuration,
      'high',
      25
    );
  }

  if (
    profile.goals.includes('Dinheiro') ||
    profile.difficulties.includes('Desorganização financeira')
  ) {
    pushTask(
      'finance',
      'Registrar gastos do dia e conferir saldo livre',
      'finance',
      '19:00',
      10,
      'medium',
      20
    );
  }

  if (
    profile.goals.includes('Sono') ||
    profile.sleep === 'Menos de 5h' ||
    profile.sleep === '5-6h' ||
    profile.difficulties.includes('Sono ruim')
  ) {
    pushTask(
      'sleep',
      'Desacelerar telas antes de dormir (Higiene do sono)',
      'routine',
      prefs.sleepTime,
      30,
      'high',
      20
    );
  } else if (profile.goals.includes('Hábito de leitura')) {
    pushTask(
      'reading',
      'Leitura focada (10 a 15 páginas)',
      'routine',
      prefs.sleepTime,
      20,
      'medium',
      15
    );
  }

  // Ensure at least 3 high-signal missions if user selected few pillars
  if (candidates.length < 3) {
    pushTask(
      'checkin',
      'Check-in de evolução diária no Evolux',
      'goal',
      prefs.focusOrWorkoutTime,
      10,
      'medium',
      15
    );
  }

  // Cap at 4 starter missions so Base plan users (max 5 daily tasks) keep room to add custom tasks
  return candidates.slice(0, 4);
}

export function deriveWorkoutSeed(
  profile: Omit<OnboardingProfile, 'completedAt'> | OnboardingProfile,
  userName?: string
): Partial<WorkoutQuestionnaire> {
  let experienceLevel = 'Iniciante';
  let daysPerWeek = 3;

  switch (profile.exercise) {
    case 'Nunca':
      experienceLevel = 'Iniciante';
      daysPerWeek = 2;
      break;
    case '1-2x semana':
      experienceLevel = 'Iniciante';
      daysPerWeek = 2;
      break;
    case '3-4x semana':
      experienceLevel = 'Intermediário';
      daysPerWeek = 4;
      break;
    case '5x+':
      experienceLevel = 'Avançado';
      daysPerWeek = 5;
      break;
  }

  let minutesPerSession = 45;
  switch (profile.freetime) {
    case '15 min':
      minutesPerSession = 25;
      break;
    case '30 min':
      minutesPerSession = 35;
      break;
    case '1h':
      minutesPerSession = 55;
      break;
    case '2h+':
      minutesPerSession = 75;
      break;
  }

  let mainGoal = 'Condicionamento e saúde';
  if (profile.goals.includes('Academia / físico')) {
    mainGoal = 'Hipertrofia e definição muscular';
  } else if (profile.goals.includes('Saúde') || profile.goals.includes('Disciplina')) {
    mainGoal = 'Saúde, energia e constância física';
  }

  return {
    name: userName || undefined,
    mainGoal,
    experienceLevel,
    daysPerWeek,
    minutesPerSession,
    sleepQuality: profile.sleep || undefined,
    energyLevel:
      profile.levels['Energia diária'] !== undefined
        ? `${profile.levels['Energia diária']}/10`
        : undefined,
    stressLevel: profile.difficulties.includes('Ansiedade') ? 'Alto' : undefined,
    motivationWhy: profile.mainGoal || undefined,
    motivationStruggle:
      profile.difficulties.length > 0 ? profile.difficulties.join(', ') : undefined,
  };
}

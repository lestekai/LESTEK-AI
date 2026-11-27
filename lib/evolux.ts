// Types
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export type CosmeticType = 'aura' | 'coroa' | 'olhos' | 'armadura' | 'satelite' | 'particula' | 'arma';
export type AchievementCategory = 'disciplina' | 'tarefas' | 'foco' | 'treinos' | 'financas' | 'cosmos';

export interface EvoluxProgress {
  current: number;
  target: number;
  unit: string;
}

export interface EvoluxEvalContext {
  streak: number;
  xp: number;
  level: number;
  score: number;
  totalTasksCompleted: number;
  planetsUnlocked: number;
  focusMinutes: number;
  subTasksCompleted: number;
  transactionsCount: number;
  financeBoxesCount: number;
  workoutsCount: number;
  plan: string;
  unlockedAchievements: string[];
  unlockedCosmetics: string[];
}

export interface CosmeticItem {
  id: string;
  name: string;
  type: CosmeticType;
  rarity: Rarity;
  description: string;
  color?: string;
  unlockCondition: string;
  requirements: string[];
  earnedPhrase: string;
  achievementId?: string;
}

export interface AchievementDef {
  id: string;
  name: string;
  category: AchievementCategory;
  description: string;
  earnedPhrase: string;
  rarity: Rarity;
  requirement: (ctxOrProfile: any) => boolean;
  progress?: (ctx: EvoluxEvalContext) => EvoluxProgress;
  rewardCosmeticId?: string;
}

export interface PlanetMissionDef {
  id: string;
  level: number;
  name: string;
  streakReq: number;
  color: string;
  size: number;
  atmosphere: string;
  phrase: string;
  earnedPhrase: string;
}

export function calculateAvatarLevel(xp: number) {
  return Math.max(1, Math.floor(Math.sqrt(Math.max(0, xp) / 50)) + 1);
}

// IA Defined weights for balanced ranking
export const calculateEvoluxScore = (streak: number = 0, xp: number = 0, tasksCompleted: number = 0) => {
  const streakScore = (streak || 0) * 50;
  const xpScore = xp || 0;
  const taskScore = (tasksCompleted || 0) * 10;
  return streakScore + xpScore + taskScore;
};

export function buildEvoluxContext(params: {
  profile: any;
  tasks?: any[];
  transactions?: any[];
  financeBoxes?: any[];
  workoutHistory?: any[];
}): EvoluxEvalContext {
  const p = params.profile || {};
  const tasks = params.tasks || [];
  const transactions = params.transactions || [];
  const financeBoxes = params.financeBoxes || [];
  const workoutHistory = params.workoutHistory || [];

  const streak = Number(p.streak || 0);
  const xp = Number(p.xp || 0);
  const totalTasksCompleted = Number(p.totalTasksCompleted ?? p.total_tasks_completed ?? 0);
  const level = Math.max(1, Number(p.avatarLevel || p.avatar_level || calculateAvatarLevel(xp)));

  const focusMinutes = tasks.reduce((acc, t) => acc + Number(t?.focusMinutesSpent || 0), 0);
  const subTasksCompleted = tasks.reduce(
    (acc, t) => acc + (Array.isArray(t?.subTasks) ? t.subTasks.filter((s: any) => s?.completed).length : 0),
    0
  );

  return {
    streak,
    xp,
    level,
    score: calculateEvoluxScore(streak, xp, totalTasksCompleted),
    totalTasksCompleted,
    planetsUnlocked: calculatePlanets(streak),
    focusMinutes,
    subTasksCompleted,
    transactionsCount: transactions.length,
    financeBoxesCount: financeBoxes.length,
    workoutsCount: workoutHistory.length,
    plan: p.role === 'admin' || p.email === 'lestek.sup@gmail.com' ? 'infinite' : String(p.plan || 'base'),
    unlockedAchievements: Array.isArray(p.unlockedAchievements) ? p.unlockedAchievements : [],
    unlockedCosmetics: Array.isArray(p.unlockedCosmetics) ? p.unlockedCosmetics : [],
  };
}

function normalizeEvalCtx(input: any): EvoluxEvalContext {
  if (input && typeof input.score === 'number' && typeof input.workoutsCount === 'number') {
    return input as EvoluxEvalContext;
  }
  return buildEvoluxContext({
    profile: input || {},
    tasks: [],
    transactions: Array.isArray(input?.financeLogs) ? input.financeLogs : [],
    workoutHistory: Array.isArray(input?.workoutLogs) ? input.workoutLogs : [],
  });
}

// ---------------------------
// 1. COSMETICS (REWARDS)
// ---------------------------
export const COSMETICS: CosmeticItem[] = [
  // Auras
  {
    id: 'aura_base',
    name: 'Aura Primária',
    type: 'aura',
    rarity: 'common',
    description: 'Energia inicial que marca o despertar da sua disciplina diária.',
    color: 'rgba(0,240,255,0.2)',
    unlockCondition: 'Padrão (disponível desde o Nível 1)',
    requirements: ['Nível 1'],
    earnedPhrase: 'Você deu o primeiro passo no Evolux e acendeu o núcleo inicial da sua jornada.',
  },
  {
    id: 'aura_green',
    name: 'Aura da Constância',
    type: 'aura',
    rarity: 'rare',
    description: 'Campo estável forjado pela repetição diária sem falhas.',
    color: 'rgba(0,255,150,0.4)',
    unlockCondition: 'Conquista: Base Estável',
    requirements: ['14 dias de streak'],
    earnedPhrase: 'Você sustentou 14 dias consecutivos de presença e transformou esforço em constância real.',
    achievementId: 'ach_const_aura',
  },
  {
    id: 'aura_purple',
    name: 'Névoa Viciante',
    type: 'aura',
    rarity: 'rare',
    description: 'Energia densa de quem transformou disciplina em ritual inegociável.',
    color: 'rgba(150,0,255,0.4)',
    unlockCondition: 'Conquista: O Ritual',
    requirements: ['30 dias de streak'],
    earnedPhrase: 'Você completou um mês inteiro sem quebrar o ritmo, tornando a disciplina parte da sua identidade.',
    achievementId: 'ach_ritual',
  },
  {
    id: 'aura_emerald_focus',
    name: 'Aura Fluxo Zen',
    type: 'aura',
    rarity: 'rare',
    description: 'Aura serena e precisa para sessões de concentração profunda.',
    color: 'rgba(16,185,129,0.5)',
    unlockCondition: 'Conquista: Foco Inquebrável',
    requirements: ['120 min acumulados em Modo Foco'],
    earnedPhrase: 'Você silenciou distrações por 2 horas acumuladas em Modo Foco e assumiu controle da própria atenção.',
    achievementId: 'ach_focus_initiate',
  },
  {
    id: 'aura_orange',
    name: 'Aura Solar',
    type: 'aura',
    rarity: 'epic',
    description: 'Chama estelar alimentada por treinos reais e superação física.',
    color: 'rgba(255,150,0,0.5)',
    unlockCondition: 'Conquista: Atleta Cibernético',
    requirements: ['25 treinos concluídos'],
    earnedPhrase: 'Você completou 25 sessões de treino e forjou energia solar através da constância física.',
    achievementId: 'ach_athlete',
  },
  {
    id: 'aura_red_black',
    name: 'Matéria Escura',
    type: 'aura',
    rarity: 'legendary',
    description: 'Campo gravitacional extremo que aniquila qualquer desculpa.',
    color: 'rgba(255,0,50,0.6)',
    unlockCondition: 'Conquista: Invencível',
    requirements: ['100 dias de streak'],
    earnedPhrase: 'Você atravessou 100 dias sem recuar — sua consistência agora supera qualquer obstáculo.',
    achievementId: 'ach_invincible',
  },
  {
    id: 'aura_infinite',
    name: 'Núcleo Violeta',
    type: 'aura',
    rarity: 'legendary',
    description: 'Assinatura energética reservada aos membros fundadores Infinite.',
    color: 'rgba(157,0,255,0.8)',
    unlockCondition: 'Conquista: Legado Infinite',
    requirements: ['Plano Evolux Infinite ativo'],
    earnedPhrase: 'Você escolheu o nível máximo de compromisso ao integrar a elite fundadora do Evolux Infinite.',
    achievementId: 'ach_infinite',
  },
  {
    id: 'aura_prime',
    name: 'Núcleo Prime',
    type: 'aura',
    rarity: 'legendary',
    description: 'Luminosidade pura de quem alcançou a singularidade da rotina.',
    color: 'rgba(255,255,255,0.9)',
    unlockCondition: 'Conquista: Singularidade',
    requirements: ['180 dias de streak', '30.000 Poder Evolux'],
    earnedPhrase: 'Você atingiu 180 dias de foco contínuo e 30.000 de Poder Evolux, alcançando a maestria plena.',
    achievementId: 'ach_singularity',
  },

  // Armaduras
  {
    id: 'tex_carbon',
    name: 'Chassi de Aço',
    type: 'armadura',
    rarity: 'common',
    description: 'Estrutura base resistente para suportar os primeiros desafios.',
    unlockCondition: 'Padrão (disponível desde o Nível 1)',
    requirements: ['Nível 1'],
    earnedPhrase: 'Você vestiu sua primeira blindagem e entrou em campo pronto para construir sua rotina.',
  },
  {
    id: 'tex_crystal',
    name: 'Núcleo Exposto',
    type: 'armadura',
    rarity: 'rare',
    description: 'Armadura reativa que brilha com a primeira sequência de vitórias.',
    unlockCondition: 'Conquista: Fênix',
    requirements: ['15 tarefas concluídas', '3 dias de streak'],
    earnedPhrase: 'Você já concluiu 15 missões com ritmo sólido e revelou a energia real da sua execução.',
    achievementId: 'ach_fenix',
  },
  {
    id: 'tex_titanium',
    name: 'Exoesqueleto de Titânio',
    type: 'armadura',
    rarity: 'rare',
    description: 'Reforços térmicos moldados para resistir à pressão contínua.',
    unlockCondition: 'Conquista: Metálico',
    requirements: ['30 dias de streak (Planeta Pyros)', '50 tarefas concluídas'],
    earnedPhrase: 'Você resistiu ao calor de Pyros por 30 dias com 50 missões vencidas, blindando mente e rotina.',
    achievementId: 'ach_titanium',
  },
  {
    id: 'tex_obsidian',
    name: 'Peitoral Nebula',
    type: 'armadura',
    rarity: 'epic',
    description: 'Forjado sob alto volume de entregas diárias sem hesitação.',
    unlockCondition: 'Conquista: Máquina de Execução',
    requirements: ['100 tarefas concluídas'],
    earnedPhrase: 'Você liquidou 100 tarefas e provou na prática que ação consistente vence a procrastinação.',
    achievementId: 'ach_machine',
  },
  {
    id: 'tex_suprema',
    name: 'Armadura Suprema',
    type: 'armadura',
    rarity: 'legendary',
    description: 'Blindagem máxima reservada aos estrategistas mais resilientes.',
    unlockCondition: 'Conquista: Guardião Supremo',
    requirements: ['Nível 15', '90 dias de streak', '25.000 Poder Evolux'],
    earnedPhrase: 'Você alcançou o Nível 15 e 90 dias de consistência inabalável, forjando a armadura definitiva.',
    achievementId: 'ach_supreme_armor',
  },

  // Partículas
  {
    id: 'part_none',
    name: 'Limpo',
    type: 'particula',
    rarity: 'common',
    description: 'Campo visual limpo sem partículas orbitais.',
    unlockCondition: 'Padrão (disponível desde o Nível 1)',
    requirements: ['Nível 1'],
    earnedPhrase: 'Visual minimalista liberado desde o primeiro dia para começar com clareza total.',
  },
  {
    id: 'part_shooting_stars',
    name: 'Estrelas Cadentes',
    type: 'particula',
    rarity: 'rare',
    description: 'Pequenos meteoros orbitando quem superou a primeira semana.',
    color: '#00ffd5',
    unlockCondition: 'Conquista: Meteoritos',
    requirements: ['7 dias de streak (Planeta Aetheria)'],
    earnedPhrase: 'Você entrou na órbita de Aetheria com 7 dias seguidos e acelerou sua velocidade de progresso.',
    achievementId: 'ach_shooting_stars',
  },
  {
    id: 'part_stardust',
    name: 'Poeira Cósmica',
    type: 'particula',
    rarity: 'rare',
    description: 'Fragmentos dourados que refletem disciplina financeira ativa.',
    color: '#34d399',
    unlockCondition: 'Conquista: Magnata',
    requirements: ['20 lançamentos financeiros'],
    earnedPhrase: 'Você assumiu o controle do seu dinheiro com 20 lançamentos registrados e clareza no fluxo.',
    achievementId: 'ach_mogul',
  },
  {
    id: 'part_glitch',
    name: 'Falha Na Matrix',
    type: 'particula',
    rarity: 'epic',
    description: 'Seu ritmo de execução rompe o padrão comum da simulação.',
    color: '#9d00ff',
    unlockCondition: 'Conquista: Centurião',
    requirements: ['300 tarefas concluídas'],
    earnedPhrase: 'Você superou 300 missões concluídas em um ritmo tão consistente que redefiniu seu próprio teto.',
    achievementId: 'ach_centurion',
  },
  {
    id: 'part_quantum',
    name: 'Partícula Quântica',
    type: 'particula',
    rarity: 'legendary',
    description: 'Ressonância quântica nascida de horas de atenção ininterrupta.',
    color: '#00f0ff',
    unlockCondition: 'Conquista: Salto Quântico',
    requirements: ['Nível 8', '300 min em Modo Foco'],
    earnedPhrase: 'Você somou 5 horas em Modo Foco ao Nível 8 e desbloqueou a energia quântica da alta performance.',
    achievementId: 'ach_quantum_leap',
  },

  // Olhos
  {
    id: 'eye_blue',
    name: 'Scan Óptico',
    type: 'olhos',
    rarity: 'common',
    description: 'Visor calibrado para enxergar prioridades do dia.',
    color: '#00f0ff',
    unlockCondition: 'Padrão (disponível desde o Nível 1)',
    requirements: ['Nível 1'],
    earnedPhrase: 'Seu visor inicial foi calibrado para enxergar prioridades e agir todos os dias.',
  },
  {
    id: 'eye_emerald',
    name: 'Visão Analítica',
    type: 'olhos',
    rarity: 'rare',
    description: 'Leitura cirúrgica de reservas, caixinhas e fluxo financeiro.',
    color: '#34d399',
    unlockCondition: 'Conquista: Guardião da Reserva',
    requirements: ['1 Caixinha financeira criada', '10 lançamentos financeiros'],
    earnedPhrase: 'Você organizou objetivos reais em caixinhas e estruturou sua visão financeira com clareza.',
    achievementId: 'ach_vault_builder',
  },
  {
    id: 'eye_red',
    name: 'Modo Combate',
    type: 'olhos',
    rarity: 'rare',
    description: 'Olhar direto e implacável direcionado às suas metas.',
    color: '#ff2222',
    unlockCondition: 'Conquista: Modo Ameaça',
    requirements: ['10.000 Poder Evolux'],
    earnedPhrase: 'Você acumulou 10.000 de Poder Evolux unindo ofensiva, XP e entregas reais.',
    achievementId: 'ach_combat_eye',
  },
  {
    id: 'eye_purple',
    name: 'Olhos Nebula',
    type: 'olhos',
    rarity: 'epic',
    description: 'Percepção estratégica refinada após centenas de entregas.',
    color: '#9d00ff',
    unlockCondition: 'Conquista: Arquivista Cósmico',
    requirements: ['200 tarefas concluídas'],
    earnedPhrase: 'Você completou 200 missões e desenvolveu uma visão estratégica que antecipa resultados.',
    achievementId: 'ach_archivist',
  },
  {
    id: 'eye_gold',
    name: 'Olhos Plasma',
    type: 'olhos',
    rarity: 'legendary',
    description: 'O olhar definitivo de quem completou um ciclo anual inteiro.',
    color: '#fbbf24',
    unlockCondition: 'Conquista: A Morte do Ego',
    requirements: ['365 dias de streak (Planeta Infinitus)'],
    earnedPhrase: 'Você completou 365 dias de evolução contínua e alcançou o olhar lendário de quem nunca parou.',
    achievementId: 'ach_ego_death',
  },

  // Coroas
  {
    id: 'halo_plasma',
    name: 'Coroa de Gelo',
    type: 'coroa',
    rarity: 'epic',
    description: 'Coroa gravitacional forjada em clareza mental e sangue-frio.',
    color: '#00f0ff',
    unlockCondition: 'Conquista: Divindade em Ascensão',
    requirements: ['Nível 5', '14 dias de streak (Planeta Kyber)'],
    earnedPhrase: 'Você alcançou o Nível 5 com 14 dias seguidos de disciplina, conquistando sua primeira coroa.',
    achievementId: 'ach_ascension',
  },
  {
    id: 'halo_chaos',
    name: 'Coroa do Caos',
    type: 'coroa',
    rarity: 'epic',
    description: 'Símbolo de quem manteve o foco mesmo sob tempestades.',
    color: '#ff4500',
    unlockCondition: 'Conquista: Domínio do Caos',
    requirements: ['60 dias de streak (Planeta Lumina)'],
    earnedPhrase: 'Você manteve o controle por 60 dias consecutivos mesmo nos dias mais desafiadores.',
    achievementId: 'ach_chaos',
  },
  {
    id: 'halo_void',
    name: 'Coroa Ônix',
    type: 'coroa',
    rarity: 'legendary',
    description: 'Absorve a inércia e amplifica sua energia acumulada.',
    color: '#9d00ff',
    unlockCondition: 'Conquista: Supernova',
    requirements: ['50.000 XP acumulados'],
    earnedPhrase: 'Você acumulou 50.000 XP em ações reais e brilhou como uma supernova de execução.',
    achievementId: 'ach_supernova',
  },
  {
    id: 'halo_angelic',
    name: 'Auréola de Ouro Branco',
    type: 'coroa',
    rarity: 'legendary',
    description: 'Soberania financeira construída registro após registro.',
    color: '#ffffff',
    unlockCondition: 'Conquista: Barão Digital',
    requirements: ['100 lançamentos financeiros'],
    earnedPhrase: 'Você registrou 100 movimentações financeiras e transformou consciência em patrimônio.',
    achievementId: 'ach_billionaire',
  },
  {
    id: 'crown_infinite',
    name: 'Coroa do Fundador',
    type: 'coroa',
    rarity: 'legendary',
    description: 'Coroa lendária reservada aos membros fundadores do Evolux Infinite.',
    color: '#ff007f',
    unlockCondition: 'Conquista: Legado Infinite',
    requirements: ['Plano Evolux Infinite ativo'],
    earnedPhrase: 'Você assumiu o nível fundador do Evolux e recebeu a coroa exclusiva da elite Infinite.',
    achievementId: 'ach_infinite',
  },

  // Armas
  {
    id: 'weapon_scythe',
    name: 'Foice Glacial',
    type: 'arma',
    rarity: 'rare',
    description: 'Lâmina de precisão talhada para cortar a inércia dos primeiros dias.',
    color: '#00aaff',
    unlockCondition: 'Conquista: Ameaça Fria',
    requirements: ['3 dias de streak (Planeta Glacius)', '10 tarefas concluídas'],
    earnedPhrase: 'Você conquistou Glacius com 10 missões vencidas e cortou a procrastinação logo na largada.',
    achievementId: 'ach_scythe',
  },
  {
    id: 'weapon_aegis',
    name: 'Égide Financeira',
    type: 'arma',
    rarity: 'epic',
    description: 'Armamento protetor de quem constrói reservas sólidas.',
    color: '#10b981',
    unlockCondition: 'Conquista: Arquiteto de Reservas',
    requirements: ['3 Caixinhas financeiras', '40 lançamentos financeiros'],
    earnedPhrase: 'Você estruturou 3 caixinhas financeiras com 40 registros e blindou seu futuro contra imprevistos.',
    achievementId: 'ach_wealth_architect',
  },
  {
    id: 'weapon_trident',
    name: 'Foice Estelar',
    type: 'arma',
    rarity: 'epic',
    description: 'Arma de alto impacto temperada por dezenas de treinos.',
    color: '#ffb700',
    unlockCondition: 'Conquista: Senhor das Fibras',
    requirements: ['75 treinos concluídos'],
    earnedPhrase: 'Você superou 75 treinos completos e provou que seu corpo acompanha a força da sua mente.',
    achievementId: 'ach_workout_master',
  },
  {
    id: 'weapon_blade',
    name: 'Lâmina Cósmica',
    type: 'arma',
    rarity: 'legendary',
    description: 'Forjada no ápice de quem transformou mil tarefas em vitórias.',
    color: '#00f0ff',
    unlockCondition: 'Conquista: Devorador de Hábitos',
    requirements: ['1.000 tarefas concluídas'],
    earnedPhrase: 'Você venceu impressionantes 1.000 missões e forjou a lâmina lendária da execução implacável.',
    achievementId: 'ach_devourer',
  },

  // Satélites
  {
    id: 'sat_drone',
    name: 'Drone Disciplina',
    type: 'satelite',
    rarity: 'rare',
    description: 'Vigia autônomo que acompanha sua evolução diária.',
    color: '#00f0ff',
    unlockCondition: 'Conquista: Vigilante da Rotina',
    requirements: ['Nível 3', '20 tarefas concluídas'],
    earnedPhrase: 'Você alcançou o Nível 3 com 20 missões entregues e colocou seu primeiro drone de rotina em órbita.',
    achievementId: 'ach_drone_sentinel',
  },
  {
    id: 'sat_chronos',
    name: 'Sonda Cronos',
    type: 'satelite',
    rarity: 'epic',
    description: 'Sincronizador temporal calibrado por foco profundo e subtarefas.',
    color: '#38bdf8',
    unlockCondition: 'Conquista: Senhor do Tempo',
    requirements: ['240 min em Modo Foco', '15 subtarefas concluídas'],
    earnedPhrase: 'Você quebrou grandes metas em 15 micropassos e investiu 4 horas em foco profundo com precisão.',
    achievementId: 'ach_chronos_master',
  },
  {
    id: 'sat_orbital',
    name: 'Satélite Orbital',
    type: 'satelite',
    rarity: 'epic',
    description: 'Estação tática de comando em órbita permanente.',
    color: '#a855f7',
    unlockCondition: 'Conquista: Domínio Orbital',
    requirements: ['Nível 10', '30 dias de streak (Planeta Pyros)'],
    earnedPhrase: 'Você atingiu o Nível 10 junto ao marco de 30 dias em Pyros e assumiu o controle orbital completo.',
    achievementId: 'ach_orbital_command',
  },
];

// ---------------------------
// 2. ACHIEVEMENTS (VERIFIABLE PROGRESSION)
// ---------------------------
export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'ach_init',
    name: 'Protocolo Iniciado',
    category: 'cosmos',
    description: 'Crie seu perfil no Evolux e inicie sua jornada de evolução.',
    earnedPhrase: 'Você aceitou o desafio e iniciou oficialmente sua transformação no Evolux.',
    rarity: 'common',
    requirement: () => true,
    progress: () => ({ current: 1, target: 1, unit: 'perfil ativo' }),
  },
  {
    id: 'ach_first_mission',
    name: 'Primeiro Passo',
    category: 'tarefas',
    description: 'Conclua sua primeira tarefa no painel de missões.',
    earnedPhrase: 'Você saiu da teoria para a ação logo na primeira missão cumprida.',
    rarity: 'common',
    requirement: (input) => normalizeEvalCtx(input).totalTasksCompleted >= 1,
    progress: (ctx) => ({ current: Math.min(1, ctx.totalTasksCompleted), target: 1, unit: 'tarefa' }),
  },
  {
    id: 'ach_scythe',
    name: 'Ameaça Fria',
    category: 'disciplina',
    description: 'Alcance 3 dias de streak (Planeta Glacius) e conclua 10 tarefas.',
    earnedPhrase: 'Você conquistou Glacius com 10 missões vencidas e quebrou a inércia dos primeiros dias.',
    rarity: 'rare',
    requirement: (input) => {
      const ctx = normalizeEvalCtx(input);
      return ctx.streak >= 3 && ctx.totalTasksCompleted >= 10;
    },
    progress: (ctx) => ({
      current: Math.min(10, ctx.totalTasksCompleted) + Math.min(3, ctx.streak),
      target: 13,
      unit: 'pontos combinados (3d + 10 missões)',
    }),
    rewardCosmeticId: 'weapon_scythe',
  },
  {
    id: 'ach_shooting_stars',
    name: 'Meteoritos',
    category: 'cosmos',
    description: 'Mantenha 7 dias consecutivos de streak para alcançar o planeta Aetheria.',
    earnedPhrase: 'Você fechou uma semana inteira sem falhar e atingiu a órbita de Aetheria.',
    rarity: 'rare',
    requirement: (input) => normalizeEvalCtx(input).streak >= 7,
    progress: (ctx) => ({ current: Math.min(7, ctx.streak), target: 7, unit: 'dias de streak' }),
    rewardCosmeticId: 'part_shooting_stars',
  },
  {
    id: 'ach_fenix',
    name: 'Fênix',
    category: 'tarefas',
    description: 'Conclua 15 tarefas totais mantendo ao menos 3 dias de streak.',
    earnedPhrase: 'Você entregou 15 missões com consistência viva e acendeu o brilho da sua armadura.',
    rarity: 'rare',
    requirement: (input) => {
      const ctx = normalizeEvalCtx(input);
      return ctx.totalTasksCompleted >= 15 && ctx.streak >= 3;
    },
    progress: (ctx) => ({
      current: Math.min(15, ctx.totalTasksCompleted),
      target: 15,
      unit: 'tarefas (req. 3d streak)',
    }),
    rewardCosmeticId: 'tex_crystal',
  },
  {
    id: 'ach_drone_sentinel',
    name: 'Vigilante da Rotina',
    category: 'tarefas',
    description: 'Alcance o Nível 3 de perfil e conclua 20 tarefas no total.',
    earnedPhrase: 'Você atingiu o Nível 3 com 20 missões concluídas e colocou seu drone de vigilância em ação.',
    rarity: 'rare',
    requirement: (input) => {
      const ctx = normalizeEvalCtx(input);
      return ctx.level >= 3 && ctx.totalTasksCompleted >= 20;
    },
    progress: (ctx) => ({ current: Math.min(20, ctx.totalTasksCompleted), target: 20, unit: 'tarefas (req. Nvl 3)' }),
    rewardCosmeticId: 'sat_drone',
  },
  {
    id: 'ach_const_aura',
    name: 'Base Estável',
    category: 'disciplina',
    description: 'Alcance 14 dias consecutivos de streak (Planeta Kyber).',
    earnedPhrase: 'Duas semanas inteiras sem falhar provaram que sua base é mais forte que o cansaço.',
    rarity: 'rare',
    requirement: (input) => normalizeEvalCtx(input).streak >= 14,
    progress: (ctx) => ({ current: Math.min(14, ctx.streak), target: 14, unit: 'dias de streak' }),
    rewardCosmeticId: 'aura_green',
  },
  {
    id: 'ach_focus_initiate',
    name: 'Foco Inquebrável',
    category: 'foco',
    description: 'Acumule 120 minutos em sessões do Modo Foco na página de Tarefas.',
    earnedPhrase: 'Você dedicou 2 horas de atenção pura sem distrações e dominou o seu tempo.',
    rarity: 'rare',
    requirement: (input) => normalizeEvalCtx(input).focusMinutes >= 120,
    progress: (ctx) => ({ current: Math.min(120, ctx.focusMinutes), target: 120, unit: 'min em Modo Foco' }),
    rewardCosmeticId: 'aura_emerald_focus',
  },
  {
    id: 'ach_vault_builder',
    name: 'Guardião da Reserva',
    category: 'financas',
    description: 'Crie pelo menos 1 Caixinha financeira e registre 10 lançamentos em Finanças.',
    earnedPhrase: 'Você parou de apenas gastar e começou a separar patrimônio para seus sonhos.',
    rarity: 'rare',
    requirement: (input) => {
      const ctx = normalizeEvalCtx(input);
      return ctx.financeBoxesCount >= 1 && ctx.transactionsCount >= 10;
    },
    progress: (ctx) => ({ current: Math.min(10, ctx.transactionsCount), target: 10, unit: 'lançamentos (req. 1 caixinha)' }),
    rewardCosmeticId: 'eye_emerald',
  },
  {
    id: 'ach_mogul',
    name: 'Magnata',
    category: 'financas',
    description: 'Registre 20 lançamentos financeiros para dominar seu fluxo de caixa.',
    earnedPhrase: 'Você assumiu o controle total do seu fluxo financeiro com 20 movimentações registradas.',
    rarity: 'rare',
    requirement: (input) => normalizeEvalCtx(input).transactionsCount >= 20,
    progress: (ctx) => ({ current: Math.min(20, ctx.transactionsCount), target: 20, unit: 'lançamentos' }),
    rewardCosmeticId: 'part_stardust',
  },
  {
    id: 'ach_combat_eye',
    name: 'Modo Ameaça',
    category: 'cosmos',
    description: 'Alcance 10.000 pontos de Poder Evolux.',
    earnedPhrase: 'Você superou os 10.000 de Poder Evolux e entrou na faixa dos executores consistentes.',
    rarity: 'rare',
    requirement: (input) => normalizeEvalCtx(input).score >= 10000,
    progress: (ctx) => ({ current: Math.min(10000, ctx.score), target: 10000, unit: 'Poder Evolux' }),
    rewardCosmeticId: 'eye_red',
  },
  {
    id: 'ach_ritual',
    name: 'O Ritual',
    category: 'disciplina',
    description: 'Mantenha sua rotina por 30 dias seguidos sem quebrar o streak.',
    earnedPhrase: 'Trinta dias ininterruptos provam que sua disciplina deixou de depender de motivação.',
    rarity: 'rare',
    requirement: (input) => normalizeEvalCtx(input).streak >= 30,
    progress: (ctx) => ({ current: Math.min(30, ctx.streak), target: 30, unit: 'dias de streak' }),
    rewardCosmeticId: 'aura_purple',
  },
  {
    id: 'ach_titanium',
    name: 'Metálico',
    category: 'disciplina',
    description: 'Conquiste o planeta Pyros (30 dias de streak) com 50 tarefas concluídas.',
    earnedPhrase: 'Você atravessou o fogo de Pyros com 50 entregas reais e temperou seu caráter.',
    rarity: 'rare',
    requirement: (input) => {
      const ctx = normalizeEvalCtx(input);
      return ctx.streak >= 30 && ctx.totalTasksCompleted >= 50;
    },
    progress: (ctx) => ({ current: Math.min(50, ctx.totalTasksCompleted), target: 50, unit: 'tarefas (req. 30d streak)' }),
    rewardCosmeticId: 'tex_titanium',
  },
  {
    id: 'ach_ascension',
    name: 'Divindade em Ascensão',
    category: 'cosmos',
    description: 'Alcance o Nível 5 de perfil e mantenha 14 dias de streak.',
    earnedPhrase: 'Seu XP acumulado e sua ofensiva de 14 dias elevaram você ao Nível 5 com glória.',
    rarity: 'epic',
    requirement: (input) => {
      const ctx = normalizeEvalCtx(input);
      return ctx.level >= 5 && ctx.streak >= 14;
    },
    progress: (ctx) => ({ current: Math.min(5, ctx.level), target: 5, unit: 'nível (req. 14d streak)' }),
    rewardCosmeticId: 'halo_plasma',
  },
  {
    id: 'ach_athlete',
    name: 'Atleta Cibernético',
    category: 'treinos',
    description: 'Conclua 25 sessões completas de treino registradas no aplicativo.',
    earnedPhrase: 'Você superou 25 treinos reais e transformou suor em energia vital para sua mente.',
    rarity: 'epic',
    requirement: (input) => normalizeEvalCtx(input).workoutsCount >= 25,
    progress: (ctx) => ({ current: Math.min(25, ctx.workoutsCount), target: 25, unit: 'treinos' }),
    rewardCosmeticId: 'aura_orange',
  },
  {
    id: 'ach_wealth_architect',
    name: 'Arquiteto de Reservas',
    category: 'financas',
    description: 'Mantenha 3 Caixinhas financeiras ativas e 40 lançamentos registrados.',
    earnedPhrase: 'Você dividiu metas em 3 reservas e provou disciplina financeira de longo prazo.',
    rarity: 'epic',
    requirement: (input) => {
      const ctx = normalizeEvalCtx(input);
      return ctx.financeBoxesCount >= 3 && ctx.transactionsCount >= 40;
    },
    progress: (ctx) => ({ current: Math.min(40, ctx.transactionsCount), target: 40, unit: 'lançamentos (req. 3 caixinhas)' }),
    rewardCosmeticId: 'weapon_aegis',
  },
  {
    id: 'ach_machine',
    name: 'Máquina de Execução',
    category: 'tarefas',
    description: 'Conclua 100 tarefas totais e elimine a procrastinação.',
    earnedPhrase: 'Cem missões liquidadas mostram que você entrega resultados mesmo nos dias difíceis.',
    rarity: 'epic',
    requirement: (input) => normalizeEvalCtx(input).totalTasksCompleted >= 100,
    progress: (ctx) => ({ current: Math.min(100, ctx.totalTasksCompleted), target: 100, unit: 'tarefas' }),
    rewardCosmeticId: 'tex_obsidian',
  },
  {
    id: 'ach_chronos_master',
    name: 'Senhor do Tempo',
    category: 'foco',
    description: 'Registre 240 minutos em Modo Foco e conclua 15 subtarefas.',
    earnedPhrase: 'Você dividiu grandes projetos em micropassos e investiu 4 horas de concentração máxima.',
    rarity: 'epic',
    requirement: (input) => {
      const ctx = normalizeEvalCtx(input);
      return ctx.focusMinutes >= 240 && ctx.subTasksCompleted >= 15;
    },
    progress: (ctx) => ({ current: Math.min(240, ctx.focusMinutes), target: 240, unit: 'min foco (req. 15 subtarefas)' }),
    rewardCosmeticId: 'sat_chronos',
  },
  {
    id: 'ach_orbital_command',
    name: 'Domínio Orbital',
    category: 'cosmos',
    description: 'Alcance o Nível 10 de perfil e 30 dias de streak (Planeta Pyros).',
    earnedPhrase: 'Nível 10 e 30 dias seguidos consolidaram sua estação de comando em órbita permanente.',
    rarity: 'epic',
    requirement: (input) => {
      const ctx = normalizeEvalCtx(input);
      return ctx.level >= 10 && ctx.streak >= 30;
    },
    progress: (ctx) => ({ current: Math.min(10, ctx.level), target: 10, unit: 'nível (req. 30d streak)' }),
    rewardCosmeticId: 'sat_orbital',
  },
  {
    id: 'ach_archivist',
    name: 'Arquivista Cósmico',
    category: 'tarefas',
    description: 'Complete 200 tarefas no total com precisão consistente.',
    earnedPhrase: 'Duzentas vitórias registradas provam que a consistência é sua maior vantagem competitiva.',
    rarity: 'epic',
    requirement: (input) => normalizeEvalCtx(input).totalTasksCompleted >= 200,
    progress: (ctx) => ({ current: Math.min(200, ctx.totalTasksCompleted), target: 200, unit: 'tarefas' }),
    rewardCosmeticId: 'eye_purple',
  },
  {
    id: 'ach_workout_master',
    name: 'Senhor das Fibras',
    category: 'treinos',
    description: 'Complete 75 sessões de treino registradas no aplicativo.',
    earnedPhrase: 'Setenta e cinco treinos concluídos moldaram resiliência física e mental acima da média.',
    rarity: 'epic',
    requirement: (input) => normalizeEvalCtx(input).workoutsCount >= 75,
    progress: (ctx) => ({ current: Math.min(75, ctx.workoutsCount), target: 75, unit: 'treinos' }),
    rewardCosmeticId: 'weapon_trident',
  },
  {
    id: 'ach_chaos',
    name: 'Domínio do Caos',
    category: 'disciplina',
    description: 'Mantenha 60 dias consecutivos de streak para conquistar o planeta Lumina.',
    earnedPhrase: 'Sessenta dias firmes mesmo sob pressão tornaram você imune ao desânimo passageiro.',
    rarity: 'epic',
    requirement: (input) => normalizeEvalCtx(input).streak >= 60,
    progress: (ctx) => ({ current: Math.min(60, ctx.streak), target: 60, unit: 'dias de streak' }),
    rewardCosmeticId: 'halo_chaos',
  },
  {
    id: 'ach_centurion',
    name: 'Centurião',
    category: 'tarefas',
    description: 'Complete 300 tarefas totais e lidere o próprio tempo.',
    earnedPhrase: 'Trezentas entregas reais colocam você entre os executores mais implacáveis da plataforma.',
    rarity: 'epic',
    requirement: (input) => normalizeEvalCtx(input).totalTasksCompleted >= 300,
    progress: (ctx) => ({ current: Math.min(300, ctx.totalTasksCompleted), target: 300, unit: 'tarefas' }),
    rewardCosmeticId: 'part_glitch',
  },
  {
    id: 'ach_quantum_leap',
    name: 'Salto Quântico',
    category: 'foco',
    description: 'Alcance o Nível 8 de perfil e acumule 300 minutos em Modo Foco.',
    earnedPhrase: 'Você combinou evolução de nível com 5 horas de foco profundo e deu um salto quântico.',
    rarity: 'legendary',
    requirement: (input) => {
      const ctx = normalizeEvalCtx(input);
      return ctx.level >= 8 && ctx.focusMinutes >= 300;
    },
    progress: (ctx) => ({ current: Math.min(300, ctx.focusMinutes), target: 300, unit: 'min foco (req. Nvl 8)' }),
    rewardCosmeticId: 'part_quantum',
  },
  {
    id: 'ach_billionaire',
    name: 'Barão Digital',
    category: 'financas',
    description: 'Registre 100 lançamentos financeiros para domínio absoluto do patrimônio.',
    earnedPhrase: 'Cem lançamentos conscientes mostram maestria total sobre cada real que entra e sai.',
    rarity: 'legendary',
    requirement: (input) => normalizeEvalCtx(input).transactionsCount >= 100,
    progress: (ctx) => ({ current: Math.min(100, ctx.transactionsCount), target: 100, unit: 'lançamentos' }),
    rewardCosmeticId: 'halo_angelic',
  },
  {
    id: 'ach_supreme_armor',
    name: 'Guardião Supremo',
    category: 'cosmos',
    description: 'Alcance Nível 15, 90 dias de streak (Nexus Prime) e 25.000 Poder Evolux.',
    earnedPhrase: 'Você uniu nível alto, 3 meses de ofensiva e poder de elite para conquistar a Armadura Suprema.',
    rarity: 'legendary',
    requirement: (input) => {
      const ctx = normalizeEvalCtx(input);
      return ctx.level >= 15 && ctx.streak >= 90 && ctx.score >= 25000;
    },
    progress: (ctx) => ({ current: Math.min(25000, ctx.score), target: 25000, unit: 'Poder (req. Nvl 15 e 90d)' }),
    rewardCosmeticId: 'tex_suprema',
  },
  {
    id: 'ach_supernova',
    name: 'Supernova',
    category: 'cosmos',
    description: 'Acumule 50.000 pontos de XP por meio de execução constante.',
    earnedPhrase: 'Cinquenta mil pontos de experiência representam milhares de decisões corretas tomadas por você.',
    rarity: 'legendary',
    requirement: (input) => normalizeEvalCtx(input).xp >= 50000,
    progress: (ctx) => ({ current: Math.min(50000, ctx.xp), target: 50000, unit: 'XP' }),
    rewardCosmeticId: 'halo_void',
  },
  {
    id: 'ach_invincible',
    name: 'Invencível',
    category: 'disciplina',
    description: 'Mantenha 100 dias consecutivos de streak sem ceder à preguiça.',
    earnedPhrase: 'Cem dias consecutivos provam ao mundo e a você mesmo que sua palavra tem peso absoluto.',
    rarity: 'legendary',
    requirement: (input) => normalizeEvalCtx(input).streak >= 100,
    progress: (ctx) => ({ current: Math.min(100, ctx.streak), target: 100, unit: 'dias de streak' }),
    rewardCosmeticId: 'aura_red_black',
  },
  {
    id: 'ach_singularity',
    name: 'Singularidade',
    category: 'disciplina',
    description: 'Conquiste Oblivion (180 dias de streak) com 30.000 de Poder Evolux.',
    earnedPhrase: 'Meio ano de consistência diária e 30.000 de poder colocam você na singularidade do Evolux.',
    rarity: 'legendary',
    requirement: (input) => {
      const ctx = normalizeEvalCtx(input);
      return ctx.streak >= 180 && ctx.score >= 30000;
    },
    progress: (ctx) => ({ current: Math.min(180, ctx.streak), target: 180, unit: 'dias (req. 30k Poder)' }),
    rewardCosmeticId: 'aura_prime',
  },
  {
    id: 'ach_devourer',
    name: 'Devorador de Hábitos',
    category: 'tarefas',
    description: 'Conclua 1.000 tarefas no total e domine sua vida prática.',
    earnedPhrase: 'Mil missões concluídas transformaram disciplina em superpoder cotidiano.',
    rarity: 'legendary',
    requirement: (input) => normalizeEvalCtx(input).totalTasksCompleted >= 1000,
    progress: (ctx) => ({ current: Math.min(1000, ctx.totalTasksCompleted), target: 1000, unit: 'tarefas' }),
    rewardCosmeticId: 'weapon_blade',
  },
  {
    id: 'ach_ego_death',
    name: 'A Morte do Ego',
    category: 'disciplina',
    description: 'Complete 365 dias seguidos de evolução contínua (Planeta Infinitus).',
    earnedPhrase: 'Um ano inteiro sem desistir: você superou todas as versões antigas de si mesmo.',
    rarity: 'legendary',
    requirement: (input) => normalizeEvalCtx(input).streak >= 365,
    progress: (ctx) => ({ current: Math.min(365, ctx.streak), target: 365, unit: 'dias de streak' }),
    rewardCosmeticId: 'eye_gold',
  },
  {
    id: 'ach_infinite',
    name: 'Legado Infinite',
    category: 'cosmos',
    description: 'Membro fundador com plano Evolux Infinite ativo — libera Núcleo Violeta e Coroa do Fundador.',
    earnedPhrase: 'Você investiu no plano máximo do ecossistema e desbloqueou a assinatura visual Infinite.',
    rarity: 'legendary',
    requirement: (input) => normalizeEvalCtx(input).plan === 'infinite',
    progress: (ctx) => ({ current: ctx.plan === 'infinite' ? 1 : 0, target: 1, unit: 'plano Infinite' }),
    rewardCosmeticId: 'aura_infinite',
  },
];

// Helpers to evaluate unlocks and progress uniformly across Ranking & Avatar
export function isCosmeticUnlocked(cosmetic: CosmeticItem, ctxOrProfile: any): boolean {
  const ctx = normalizeEvalCtx(ctxOrProfile);
  if (cosmetic.unlockCondition.toLowerCase().startsWith('padrão')) return true;
  if (ctx.unlockedCosmetics.includes(cosmetic.id)) return true;
  const linkedAch = cosmetic.achievementId
    ? ACHIEVEMENTS.find((a) => a.id === cosmetic.achievementId)
    : ACHIEVEMENTS.find((a) => a.rewardCosmeticId === cosmetic.id);
  if (linkedAch && (ctx.unlockedAchievements.includes(linkedAch.id) || linkedAch.requirement(ctx))) {
    return true;
  }
  return false;
}

export function getCosmeticProgress(cosmetic: CosmeticItem, ctx: EvoluxEvalContext): EvoluxProgress | null {
  if (cosmetic.unlockCondition.toLowerCase().startsWith('padrão')) {
    return { current: 1, target: 1, unit: 'desbloqueado' };
  }
  const linkedAch = cosmetic.achievementId
    ? ACHIEVEMENTS.find((a) => a.id === cosmetic.achievementId)
    : ACHIEVEMENTS.find((a) => a.rewardCosmeticId === cosmetic.id);
  if (linkedAch?.progress) {
    return linkedAch.progress(ctx);
  }
  return null;
}

// ---------------------------
// 3. PLANET MISSIONS (MAIN PROGRESSION)
// ---------------------------
export const PLANET_MISSIONS: PlanetMissionDef[] = [
  {
    id: 'pl_1',
    level: 1,
    name: 'Glacius',
    streakReq: 3,
    color: '#00ccff',
    size: 5,
    atmosphere: 'Gelo azul e vento cortante.',
    phrase: 'A disciplina cristaliza a mente.',
    earnedPhrase: 'Você manteve 3 dias seguidos de foco e provou que sabe vencer a resistência inicial.',
  },
  {
    id: 'pl_2',
    level: 2,
    name: 'Aetheria',
    streakReq: 7,
    color: '#00ffd5',
    size: 7,
    atmosphere: 'Energia primária em fluxo contínuo.',
    phrase: 'Sua base está sólida como rocha viva.',
    earnedPhrase: 'Você fechou sua primeira semana completa de disciplina e ganhou velocidade orbital.',
  },
  {
    id: 'pl_3',
    level: 3,
    name: 'Kyber',
    streakReq: 14,
    color: '#0033ff',
    size: 9,
    atmosphere: 'Rede azul tecnológica de alta precisão.',
    phrase: 'Sua mente virou uma máquina de execução.',
    earnedPhrase: 'Com 14 dias seguidos, você estabilizou seus hábitos e superou a fase de abandono.',
  },
  {
    id: 'pl_4',
    level: 4,
    name: 'Zephyr',
    streakReq: 21,
    color: '#805ad5',
    size: 10,
    atmosphere: 'Tempestades iônicas radiantes.',
    phrase: 'Ventos de mudança absolutos.',
    earnedPhrase: 'Você completou 21 dias seguidos e consolidou novos padrões no seu comportamento diário.',
  },
  {
    id: 'pl_5',
    level: 5,
    name: 'Pyros',
    streakReq: 30,
    color: '#ff4500',
    size: 12,
    atmosphere: 'Lava vulcânica e calor extremo.',
    phrase: 'A pressão que queima as desculpas.',
    earnedPhrase: 'Um mês inteiro de constância provou que você executa mesmo sob pressão intensa.',
  },
  {
    id: 'pl_6',
    level: 6,
    name: 'Centauri',
    streakReq: 45,
    color: '#e53e3e',
    size: 14,
    atmosphere: 'Chuva de plasma constante.',
    phrase: 'Temperando o aço pelo conflito.',
    earnedPhrase: 'Aos 45 dias de ofensiva, sua rotina resistiu à monotonia e ganhou força real.',
  },
  {
    id: 'pl_7',
    level: 7,
    name: 'Lumina',
    streakReq: 60,
    color: '#ffcc00',
    size: 16,
    atmosphere: 'Energia dourada radiante.',
    phrase: 'Sua luz cega a procrastinação.',
    earnedPhrase: 'Dois meses consecutivos de presença transformaram você em referência de constância.',
  },
  {
    id: 'pl_8',
    level: 8,
    name: 'Nexus Prime',
    streakReq: 90,
    color: '#bb00ff',
    size: 18,
    atmosphere: 'Mar gravitacional de néon púrpura.',
    phrase: 'Controle absoluto do espaço e tempo.',
    earnedPhrase: 'Noventa dias seguidos de disciplina forjaram um trimestre inteiro de evolução real.',
  },
  {
    id: 'pl_9',
    level: 9,
    name: 'Astralis',
    streakReq: 120,
    color: '#00f0ff',
    size: 21,
    atmosphere: 'Malha digital e dados luminosos.',
    phrase: 'Seu legado está gravado nas estrelas.',
    earnedPhrase: 'Quatro meses sem quebrar o ritmo consolidaram uma mentalidade inabalável.',
  },
  {
    id: 'pl_10',
    level: 10,
    name: 'Oblivion',
    streakReq: 180,
    color: '#ff0055',
    size: 25,
    atmosphere: 'Gravidade extrema em colapso atômico.',
    phrase: 'Onde o antigo você foi superado.',
    earnedPhrase: 'Meio ano de streak contínuo deixou para trás qualquer versão acomodada do passado.',
  },
  {
    id: 'pl_11',
    level: 11,
    name: 'Infinitus',
    streakReq: 365,
    color: '#ffffff',
    size: 30,
    atmosphere: 'A própria estrela singular.',
    phrase: 'A morte do ego e o renascimento supremo.',
    earnedPhrase: 'Um ano inteiro de evolução diária consagrou sua jornada no ápice absoluto do Evolux.',
  },
];

export const getUnlockedPlanets = (streak: number) => {
  return PLANET_MISSIONS.filter((p) => streak >= p.streakReq);
};

export const calculatePlanets = (streak: number) => {
  return getUnlockedPlanets(streak).length;
};

// ---------------------------
// 4. RANK TIERS
// ---------------------------
export function getRankTier(level: number) {
  if (level === 0) return { name: 'Base', color: 'text-text-secondary', frame: 'frame-bronze' };
  if (level < 3) return { name: 'Desperto', color: 'text-neon-blue', frame: 'frame-bronze' };
  if (level < 6) return { name: 'Constante', color: 'text-emerald-400', frame: 'frame-silver' };
  if (level < 10) return { name: 'Focus', color: 'text-purple-400', frame: 'frame-gold' };
  if (level < 15) return { name: 'Artífice', color: 'text-neon-pink', frame: 'frame-diamond' };
  if (level < 25) return { name: 'Executor', color: 'text-orange-500', frame: 'frame-diamond' };
  if (level < 40) return { name: 'Dominante', color: 'text-red-500', frame: 'frame-cosmic' };
  return { name: 'Transcendente', color: 'text-amber-500', frame: 'frame-transcendent' };
}

export function getPlanetTextureStyle(planetName: string): any {
  if (planetName === 'Glacius' || planetName === 'Oblivion') {
    return {
      background:
        'radial-gradient(circle at 30% 30%, #fff 0%, transparent 50%), repeating-linear-gradient(45deg, transparent, transparent 4px, rgba(255,255,255,0.2) 4px, rgba(255,255,255,0.2) 5px)',
    };
  } else if (planetName === 'Pyros' || planetName === 'Centauri') {
    return {
      background:
        'radial-gradient(circle at 70% 70%, #000 0%, transparent 60%), radial-gradient(circle at 30% 30%, #ffeb3b 0%, transparent 40%)',
    };
  } else if (planetName === 'Kyber' || planetName === 'Astralis') {
    return {
      background:
        'radial-gradient(circle at 50% 50%, transparent 40%, rgba(0, 255, 255, 0.4) 100%), linear-gradient(0deg, rgba(0,255,255,0.1) 50%, transparent 50%)',
      backgroundSize: '100% 4px',
    };
  } else if (planetName === 'Lumina' || planetName === 'Infinitus') {
    return { background: 'radial-gradient(circle at 50% 50%, #fff 10%, transparent 60%)' };
  } else {
    return {
      background:
        'radial-gradient(circle at 30% 30%, rgba(255,255,255,0.4) 0%, transparent 60%), radial-gradient(circle at 80% 80%, rgba(0,0,0,0.6) 0%, transparent 60%)',
    };
  }
}

export function getRankFrameStyle(frame: string) {
  switch (frame) {
    case 'frame-bronze':
      return { borderColor: '#cd7f32', boxShadow: '0 0 5px rgba(205,127,50,0.5)', background: 'linear-gradient(45deg, #cd7f32 0%, #8b4513 100%)' };
    case 'frame-silver':
      return { borderColor: '#c0c0c0', boxShadow: '0 0 10px rgba(192,192,192,0.8)', background: 'linear-gradient(45deg, #c0c0c0 0%, #708090 100%)' };
    case 'frame-gold':
      return { borderColor: '#ffd700', boxShadow: '0 0 15px rgba(255,215,0,0.8)', background: 'linear-gradient(45deg, #ffd700 0%, #daa520 100%)' };
    case 'frame-diamond':
      return { borderColor: '#00ffff', boxShadow: '0 0 20px rgba(0,255,255,0.8)', background: 'linear-gradient(45deg, #00ffff 0%, #00bfff 100%)' };
    case 'frame-cosmic':
      return { borderColor: '#9d00ff', boxShadow: '0 0 25px rgba(157,0,255,1)', background: 'linear-gradient(45deg, #9d00ff 0%, #ff0055 100%)' };
    case 'frame-transcendent':
      return { borderColor: '#ffffff', boxShadow: '0 0 30px rgba(255,255,255,1), 0 0 10px #ffb700 inset', background: 'linear-gradient(45deg, #ffffff 0%, #ffb700 100%)' };
    default:
      return { borderColor: '#333' };
  }
}

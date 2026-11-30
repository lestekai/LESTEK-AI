import type { UserProfile } from './store';

export type TutorialTabId = 'inicio' | 'treino' | 'financas' | 'ranking' | 'tarefas';

export interface TutorialStep {
  id: string;
  tab: TutorialTabId;
  tabLabel: string;
  route: '/dashboard' | '/workouts' | '/finance' | '/ranking' | '/tasks';
  selectors: string[];
  title: string;
  description: string;
  highlights: string[];
}

export function shouldShowNotificationPrompt({
  pathname,
  profile,
  isInstallModalBlocking,
  notificationPromptResolved,
}: {
  pathname: string;
  profile: UserProfile | null;
  isInstallModalBlocking: boolean;
  notificationPromptResolved: boolean;
}): boolean {
  if (typeof window === 'undefined') return false;
  if (pathname !== '/dashboard') return false;
  if (!profile?.id || profile.isOnboarded === false) return false;
  if (profile.status && profile.status !== 'active') return false;
  if (profile.hasSeenTutorial) return false;
  if (isInstallModalBlocking) return false;
  if (notificationPromptResolved) return false;
  if (!('Notification' in window)) return false;

  return Notification.permission === 'default';
}

export const FIRST_LOGIN_TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'dashboard-header',
    tab: 'inicio',
    tabLabel: 'Início',
    route: '/dashboard',
    selectors: ['[data-tour="dashboard-header-actions"]', '[data-tour="header-actions"]'],
    title: 'Central de Avisos e Perfil',
    description:
      'No sino você acompanha lembretes pessoais e comunicados da administração em abas separadas. No menu do perfil ficam tema claro ou escuro, ajuste de zoom para celular e detalhes da conta.',
    highlights: ['Avisos Usuário · Admin', 'Tema Claro / Escuro', 'Zoom da Tela'],
  },
  {
    id: 'dashboard-kpis',
    tab: 'inicio',
    tabLabel: 'Início',
    route: '/dashboard',
    selectors: ['[data-tour="dashboard-kpis"]'],
    title: 'Resumo Tático do Dia',
    description:
      'Veja seus 4 números principais logo ao abrir o app: missões concluídas, ofensiva em dias, treino programado e saldo livre — com botão de olho para ocultar valores em público.',
    highlights: ['Missões e Streak', 'Treino Hoje', 'Privacidade Financeira'],
  },
  {
    id: 'dashboard-missions',
    tab: 'inicio',
    tabLabel: 'Início',
    route: '/dashboard',
    selectors: ['[data-tour="dashboard-missions"]'],
    title: 'Missões de Hoje e XP',
    description:
      'Digite tarefas com horário e tag (ex.: "Ler às 20h #mental"), filtre entre pendentes ou todas e conclua cada item para ganhar XP e alimentar seu progresso.',
    highlights: ['Entrada Natural', 'Filtros Rápidos', 'Recompensa em XP'],
  },
  {
    id: 'dashboard-ai-coach',
    tab: 'inicio',
    tabLabel: 'Início',
    route: '/dashboard',
    selectors: ['[data-tour="dashboard-ai-coach"]'],
    title: 'Orientação Evolux IA',
    description:
      'Receba um resumo diário inteligente baseado nas suas metas e abra o Coach IA para conversar por texto ou áudio sobre rotina, treinos e finanças.',
    highlights: ['Coach IA Especialista', 'Texto ou Áudio', 'Contexto Real'],
  },
  {
    id: 'dashboard-right-col',
    tab: 'inicio',
    tabLabel: 'Início',
    route: '/dashboard',
    selectors: ['[data-tour="dashboard-right-col"]'],
    title: 'Domínio Espacial e Comunicação',
    description:
      'Acompanhe quantos dias faltam para conquistar o próximo planeta da sua jornada e envie feedbacks, sugestões ou pedidos de suporte pelo Centro de Comunicação.',
    highlights: ['Progresso Planetário', 'Feedbacks e Suporte'],
  },
  {
    id: 'workouts-calendar',
    tab: 'treino',
    tabLabel: 'Treino',
    route: '/workouts',
    selectors: ['[data-tour="workouts-calendar"]'],
    title: 'Calendário de Consistência',
    description:
      'Visualize seu mês de treinos com bolinhas verdes para dias concluídos e âmbar para dias planejados. Toque em qualquer data para revisar ou editar a ficha daquele dia.',
    highlights: ['Concluído vs Planejado', 'Resumo Diário', 'Edição por Dia'],
  },
  {
    id: 'workouts-main-flow',
    tab: 'treino',
    tabLabel: 'Treino',
    route: '/workouts',
    selectors: ['[data-tour="workouts-today-card"]', '[data-tour="workouts-wizard"]'],
    title: 'Gerador IA e Ficha do Dia',
    description:
      'Gere sua divisão personalizada por IA ou navegue pelos dias da semana, ajuste exercícios, acompanhe o ciclo por fases e toque em Iniciar Treino para cronometrar séries e descansos.',
    highlights: ['Questionário IA', 'Séries Guiadas', 'Ciclo e Fases'],
  },
  {
    id: 'workouts-extras-management',
    tab: 'treino',
    tabLabel: 'Treino',
    route: '/workouts',
    selectors: ['[data-tour="workouts-extras"]', '[data-tour="workouts-management"]'],
    title: 'Treinos Extras, Biblioteca e Histórico',
    description:
      'Monte treinos avulsos rápidos, reutilize modelos salvos e explore a biblioteca de exercícios, histórico completo e evolução semanal de cargas.',
    highlights: ['Treinos Avulsos', 'Biblioteca e Histórico', 'Progressão'],
  },
  {
    id: 'finance-hero',
    tab: 'financas',
    tabLabel: 'Finanças',
    route: '/finance',
    selectors: ['[data-tour="finance-hero"]', '[data-tour="finance-utilities"]'],
    title: 'Saldo Livre e Controles do Mês',
    description:
      'Alterne o mês, oculte valores quando quiser e acompanhe o Saldo Livre para Gastar — que já desconta fixas pendentes, fatura de cartões e reservas em caixinhas.',
    highlights: ['Saldo Real Líquido', 'Modo Privacidade', 'Exportação CSV'],
  },
  {
    id: 'finance-smart-ai',
    tab: 'financas',
    tabLabel: 'Finanças',
    route: '/finance',
    selectors: ['[data-tour="finance-smart-entry"]', '[data-tour="finance-ai-insight"]'],
    title: 'Lançamento Inteligente e Análise IA',
    description:
      'Registre gastos e receitas manualmente, por voz ou foto de cupom, filtre suas movimentações do mês e gere um diagnóstico automático com recomendações práticas.',
    highlights: ['Lançamento Rápido', 'Busca e Categorias', 'Diagnóstico IA'],
  },
  {
    id: 'finance-tabs',
    tab: 'financas',
    tabLabel: 'Finanças',
    route: '/finance',
    selectors: ['[data-tour="finance-tabs"]'],
    title: 'Cartões, Caixinhas e Importação',
    description:
      'Use essas abas para gerenciar cartões de crédito e contas fixas, definir tetos em Envelopes, guardar reservas nas Caixinhas e importar extratos OFX ou CSV.',
    highlights: ['Cartões e Fixas', 'Envelopes e Caixinhas', 'OFX / CSV'],
  },
  {
    id: 'ranking-switch',
    tab: 'ranking',
    tabLabel: 'Ranking',
    route: '/ranking',
    selectors: ['[data-tour="ranking-switch"]', '[data-tour="ranking-hero"]'],
    title: 'Meu Império e Supremacia Global',
    description:
      'Alterne entre seu painel pessoal e a classificação global em Supremacia, personalize seu avatar completo e acompanhe seu Poder Evolux calculado por streak, XP e missões.',
    highlights: ['Poder Evolux', 'Ranking Global', 'Avatar Completo'],
  },
  {
    id: 'ranking-progression',
    tab: 'ranking',
    tabLabel: 'Ranking',
    route: '/ranking',
    selectors: ['[data-tour="ranking-solar"]', '[data-tour="ranking-loadout"]'],
    title: 'Sistema Solar e Arsenal Cosmético',
    description:
      'Desbloqueie 11 planetas mantendo sua sequência diária, equipe auras, coroas e armaduras no Armazém Evolux e conquiste medalhas exclusivas por consistência.',
    highlights: ['11 Planetas', '7 Slots de Equipamento', 'Conquistas'],
  },
  {
    id: 'tasks-calendar-actions',
    tab: 'tarefas',
    tabLabel: 'Tarefas',
    route: '/tasks',
    selectors: ['[data-tour="tasks-calendar"]', '[data-tour="tasks-actions"]'],
    title: 'Calendário Completo e Ações Rápidas',
    description:
      'Veja no calendário mensal dias concluídos e planejados, acompanhe a sincronização na nuvem, abra os atalhos em Comandos ou use Estou Travado para destravar em segundos.',
    highlights: ['Calendário Mensal', 'Paleta de Comandos', 'Estou Travado'],
  },
  {
    id: 'tasks-capture-views',
    tab: 'tarefas',
    tabLabel: 'Tarefas',
    route: '/tasks',
    selectors: ['[data-tour="tasks-views"]', '[data-tour="tasks-capture"]'],
    title: 'Captura Inteligente, Kanban, Agenda e Foco',
    description:
      'Crie tarefas com recorrência, prioridade e subtarefas e alterne entre Lista, Kanban por colunas ou Agenda por horário com cronômetro de Modo Foco integrado.',
    highlights: ['Lista · Kanban · Agenda', 'Time-Blocking', 'Modo Foco'],
  },
  {
    id: 'bottom-nav-wrapup',
    tab: 'inicio',
    tabLabel: 'Conclusão',
    route: '/dashboard',
    selectors: ['[data-tour="bottom-nav"]'],
    title: 'Tudo Integrado na Barra Inferior',
    description:
      'Cada uma das 5 abas alimenta sua evolução diária no Evolux. Você já está pronto para organizar suas missões, treinos, finanças e metas no seu ritmo.',
    highlights: ['Início · Treino', 'Finanças · Ranking', 'Tarefas'],
  },
];

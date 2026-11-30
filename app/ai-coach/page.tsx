'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Dumbbell,
  Loader2,
  Lock,
  Mic,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Target,
  User,
  Wallet,
} from 'lucide-react';
import { TaskCategory, useAppStore, getLocalDateStr } from '@/lib/store';
import { consumeAIQuota, getAIUsageToday, getUserEntitlements } from '@/lib/plans';
import { useSystemStore } from '@/lib/systemStore';
import { useWorkoutStore } from '@/lib/workoutStore';
import { FeatureDisabledState } from '@/components/FeatureDisabledState';
import { Header } from '@/components/Header';
import { generateAI } from '@/src/services/geminiService';
import {
  calculateAvatarLevel,
  calculateEvoluxScore,
  getRankTier,
  getUnlockedPlanets,
} from '@/lib/evolux';
import { doesTaskApplyOnDate, isTaskOverdue } from '@/lib/taskUtils';
import { calculateFinanceSnapshot, formatBRL, getMonthKey } from '@/lib/financeUtils';

type CoachMode = 'all' | 'routine' | 'workout' | 'finance';

interface SuggestedAction {
  id: string;
  title: string;
  category: TaskCategory;
  scheduledTime?: string;
}

interface Message {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  timestamp: string;
  suggestedActions?: SuggestedAction[];
  isError?: boolean;
}

function createId(suffix: string = ''): string {
  return `${Date.now()}_${suffix || Math.random().toString(36).slice(2, 9)}`;
}

function parseCoachActions(rawText: string): {
  cleanText: string;
  actions: SuggestedAction[];
} {
  const actions: SuggestedAction[] = [];
  const validCats: TaskCategory[] = ['routine', 'workout', 'finance', 'goal', 'custom'];

  const cleanText = rawText
    .replace(/\[TAREFA:\s*([^\]]+)\]/gi, (_, inner: string) => {
      const parts = inner.split('|').map((s) => s.trim());
      const title = parts[0];
      if (!title) return '';
      const rawCat = (parts[1] || 'routine').toLowerCase() as TaskCategory;
      const category: TaskCategory = validCats.includes(rawCat) ? rawCat : 'routine';
      const timeCandidate = parts[2] && /^\d{1,2}:\d{2}$/.test(parts[2]) ? parts[2].padStart(5, '0') : undefined;
      actions.push({
        id: createId('act'),
        title: title.slice(0, 90),
        category,
        scheduledTime: timeCandidate,
      });
      return '';
    })
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { cleanText, actions };
}

export default function AICoachPage() {
  const {
    profile,
    tasks,
    addTask,
    showPremiumModal,
    transactions,
    financeRecurring,
    paidRecurringMonths,
    financeBoxes,
    financePrivacyMode,
    goals,
  } = useAppStore();
  const { features, loaded: systemLoaded } = useSystemStore();
  const { currentPlan, workoutHistory } = useWorkoutStore();
  const navigate = useNavigate();

  const [{ todayStr, currentMonthKey, todayIndex }] = useState(() => {
    const d = new Date();
    return {
      todayStr: getLocalDateStr(d),
      currentMonthKey: getMonthKey(d),
      todayIndex: d.getDay() === 0 ? 6 : d.getDay() - 1,
    };
  });

  const [coachMode, setCoachMode] = useState<CoachMode>('all');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [addedActionIds, setAddedActionIds] = useState<Record<string, boolean>>({});
  const [lastFailedText, setLastFailedText] = useState<string | null>(null);

  const entitlements = getUserEntitlements(profile);
  const [aiUsesToday, setAiUsesToday] = useState<number>(() => getAIUsageToday(profile));

  const storageKey = `evolux_coach_chat_${profile?.id || profile?.email || 'guest'}`;

  const todaysTasks = useMemo(
    () => tasks.filter((t) => doesTaskApplyOnDate(t, todayStr)),
    [tasks, todayStr]
  );
  const pendingTodayTasks = useMemo(
    () => todaysTasks.filter((t) => !t.completed),
    [todaysTasks]
  );
  const completedTodayCount = todaysTasks.length - pendingTodayTasks.length;
  const overdueTasks = useMemo(
    () => tasks.filter((t) => isTaskOverdue(t, todayStr)),
    [tasks, todayStr]
  );
  const inboxCount = useMemo(
    () => tasks.filter((t) => !t.completed && t.date === 'inbox').length,
    [tasks]
  );

  const schedule = currentPlan?.schedule || [];
  const todaysWorkout = currentPlan?.dateOverrides?.[todayStr] || schedule[todayIndex];
  const todayWorkoutDone = useMemo(() => {
    return (workoutHistory || []).some((log) => {
      if (!log?.date) return false;
      if (log.date.slice(0, 10) === todayStr) return true;
      const parsed = new Date(log.date);
      return !Number.isNaN(parsed.getTime()) && getLocalDateStr(parsed) === todayStr;
    });
  }, [workoutHistory, todayStr]);

  const financeSnapshot = useMemo(
    () =>
      calculateFinanceSnapshot({
        transactions,
        recurring: financeRecurring,
        paidRecurringMonths,
        boxes: financeBoxes,
        selectedMonthKey: currentMonthKey,
      }),
    [transactions, financeRecurring, paidRecurringMonths, financeBoxes, currentMonthKey]
  );

  const pendingBills = useMemo(() => {
    const paidIds = paidRecurringMonths[currentMonthKey] || [];
    return financeRecurring.filter((b) => b.type === 'expense' && !paidIds.includes(b.id));
  }, [financeRecurring, paidRecurringMonths, currentMonthKey]);

  const firstName = (profile?.name || 'Operador').trim().split(/\s+/)[0];

  const buildWelcomeMessage = (): Message => {
    const goalSnippet = profile?.onboardingProfile?.mainGoal
      ? ` Sua meta de 90 dias ativa: **"${profile.onboardingProfile.mainGoal}"**.`
      : '';
    return {
      id: 'welcome',
      sender: 'ai',
      text: `Olá, **${firstName}**. Estou conectado aos seus dados reais de hoje: **${pendingTodayTasks.length}** missões pendentes, ofensiva de **${profile?.streak || 0} dias**${
        todaysWorkout
          ? todayWorkoutDone
            ? ' e treino de hoje concluído'
            : todaysWorkout.isRest
              ? ' e dia de descanso programado'
              : ` e treino **${todaysWorkout.focus}** aguardando`
          : ''
      }.${goalSnippet}\n\nQual gargalo vamos resolver agora?`,
      timestamp: new Date().toISOString(),
    };
  };

  const [messages, setMessages] = useState<Message[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(storageKey);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch {
        // Ignore parse error
      }
    }
    return [buildWelcomeMessage()];
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(messages.slice(-30)));
    } catch {
      // Ignore quota issues
    }
  }, [messages, storageKey]);

  const recognitionRef = useRef<any>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const sendMessageRef = useRef<(text?: string) => void>(() => {});

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  useEffect(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.lang = 'pt-BR';
    recognition.interimResults = false;

    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      setIsListening(false);
      if (transcript.trim()) {
        sendMessageRef.current(transcript);
      }
    };

    recognition.onerror = (event: any) => {
      setIsListening(false);
      if (event.error === 'not-allowed') {
        setMicError('Permissão de microfone negada. Ative-a nas configurações do navegador para usar voz.');
      }
    };

    recognition.onend = () => setIsListening(false);
    recognitionRef.current = recognition;
  }, []);

  const toggleListen = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    } else {
      try {
        recognitionRef.current?.start();
        setIsListening(true);
      } catch {
        setMicError('Microfone indisponível neste navegador.');
      }
    }
  };

  const buildLiveSystemInstruction = () => {
    const level = Math.max(1, profile?.avatarLevel || calculateAvatarLevel(profile?.xp || 0));
    const rank = getRankTier(level);
    const score = calculateEvoluxScore(
      profile?.streak || 0,
      profile?.xp || 0,
      profile?.totalTasksCompleted || 0
    );
    const unlockedPlanets = getUnlockedPlanets(profile?.streak || 0);
    const currentPlanet =
      unlockedPlanets.length > 0 ? unlockedPlanets[unlockedPlanets.length - 1].name : 'Órbita Inicial';

    const pendingList =
      pendingTodayTasks
        .slice(0, 8)
        .map(
          (t) =>
            `- "${t.title}" (cat: ${t.category || 'routine'}, prioridade: ${t.priority || 'medium'}${
              t.scheduledTime ? `, horário: ${t.scheduledTime}` : ''
            })`
        )
        .join('\n') || 'Nenhuma pendência para hoje.';

    const workoutSummary = !currentPlan || !todaysWorkout
      ? 'Usuário ainda não criou ficha de treino.'
      : todaysWorkout.isRest
        ? `Dia de descanso (${todaysWorkout.dayName}).`
        : `${todaysWorkout.focus} (${todaysWorkout.dayName}) · ${
            todayWorkoutDone ? 'JÁ CONCLUÍDO HOJE' : 'PENDENTE HOJE'
          } · Intensidade: ${todaysWorkout.intensity || 'Alta'} · Exercícios: ${
            (todaysWorkout.exercises || [])
              .slice(0, 6)
              .map((ex) => `${ex.name} (${ex.sets}x${ex.reps})`)
              .join(', ') || 'nenhum'
          }`;

    const recentTxs = transactions
      .slice(0, 6)
      .map(
        (tx) =>
          `${tx.type === 'income' ? '+' : '-'}R$ ${tx.amount.toFixed(2)} (${tx.description} · ${
            tx.category || 'Outros'
          })`
      )
      .join('; ');

    const activeGoals = goals
      .filter((g) => !g.completed)
      .slice(0, 4)
      .map((g) => g.title)
      .join(', ');

    const modeDirectives: Record<CoachMode, string> = {
      all: 'Atue de forma integrada conectando produtividade, treino físico, saúde e finanças.',
      routine: 'Foque com prioridade máxima em execução de tarefas, gestão de tempo, foco e eliminação de procrastinação.',
      workout: 'Foque como preparador físico e nutricionista esportivo prático: séries, descanso, progressão de carga, cardio e alimentação.',
      finance: 'Foque como estrategista financeiro pessoal: fluxo de caixa, corte de desperdícios, saldo livre e reserva.',
    };

    const ob = profile?.onboardingProfile;
    const activeTone = profile?.ai_personality || ob?.aiTone || 'Equilibrada';
    const toneRules: Record<string, string> = {
      Motivadora: 'Adote um tom inspirador, celebre avanços reais e puxe o usuário para a ação com energia.',
      'Rígida / disciplina máxima': 'Seja direto, firme e sem desculpas; foque estritamente em execução e disciplina imediata.',
      Estratégica: 'Seja analítico, priorize alavancas de maior retorno e ajuste blocos de tempo/energia.',
      Equilibrada: 'Equilibre empatia prática com cobrança realista e passos simples.',
      Amigável: 'Seja acolhedor, paciente nos dias difíceis e sugira micro-passos fáceis de começar.',
    };
    const lowestPillars = ob?.levels
      ? Object.entries(ob.levels)
          .sort((a, b) => a[1] - b[1])
          .slice(0, 3)
          .map(([k, v]) => `${k} (${v}/10)`)
          .join(', ')
      : '';
    const onboardingBlock = ob
      ? `\nPERFIL INICIAL DO USUÁRIO (QUESTIONÁRIO):
- Áreas prioritárias: ${ob.goals?.join(', ') || 'não informado'}
- Gargalos declarados: ${ob.difficulties?.join(', ') || 'não informado'}
- Pilares mais baixos na autoavaliação: ${lowestPillars || 'não informado'}
- Rotina: Sono ${ob.sleep || '-'} | Exercícios ${ob.exercise || '-'} | Tempo livre/dia ${ob.freetime || '-'} | Turno preferido ${ob.preferredShift || '-'}
- Meta principal de 90 dias: ${ob.mainGoal || 'não informada'}`
      : '';

    return `Você é o Coach Evolux — mentor de alta eficiência em rotina, treinos, nutrição prática e finanças pessoais.
Responda SEMPRE em português (pt-BR), de forma direta, objetiva, prática e motivadora, sem enrolação ou clichês vazios.

TOM DE COMUNICAÇÃO CONFIGURADO (${activeTone}): ${toneRules[activeTone] || toneRules.Equilibrada}

REGRAS DE RESPOSTA EFICIENTE:
1. Vá direto ao ponto usando os DADOS REAIS do usuário abaixo (cite nomes de tarefas, treino ou valores reais quando relevante).
2. Use Markdown limpo: tópicos curtos, **negrito** para ações-chave e passos numerados quando montar um plano.
3. Termine com 1 próximo passo imediato que leve menos de 5 minutos para começar.
4. Sempre que você recomendar criar uma ou mais novas tarefas concretas para hoje, adicione no final da mensagem (em linhas separadas) até 3 tags neste formato exato para o usuário adicionar com 1 clique:
   [TAREFA: Título curto da ação | categoria | HH:MM opcional]
   Onde categoria deve ser uma de: routine, workout, finance, goal, custom.

DIRETRIZ DO MODO ATUAL: ${modeDirectives[coachMode]}${onboardingBlock}

DADOS REAIS DO USUÁRIO (${todayStr}, agora ${new Date().toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    })}):
- Operador: ${profile?.name || 'Operador'} | Nível ${level} (${rank.name}) | ${score} pts | Ofensiva: ${
      profile?.streak || 0
    } dias | Planeta: ${currentPlanet}
- Missões hoje: ${completedTodayCount}/${todaysTasks.length} concluídas | Atrasadas: ${
      overdueTasks.length
    } | Inbox: ${inboxCount}
- Tarefas pendentes hoje:
${pendingList}
- Treino hoje: ${workoutSummary} (Total de treinos concluídos no histórico: ${workoutHistory.length})
- Finanças (${currentMonthKey}): Saldo em conta R$ ${financeSnapshot.currentBalance.toFixed(
      2
    )} | Saldo Livre Real R$ ${financeSnapshot.freeToSpend.toFixed(
      2
    )} | Receitas mês R$ ${financeSnapshot.monthIncome.toFixed(
      2
    )} | Despesas mês R$ ${financeSnapshot.monthExpense.toFixed(2)} | Contas fixas pendentes: ${
      pendingBills.length
    } (R$ ${financeSnapshot.pendingRecurringExpense.toFixed(2)}) | Caixinhas: R$ ${financeSnapshot.totalInBoxes.toFixed(2)}
- Movimentações recentes: ${recentTxs || 'nenhuma'}
- Metas ativas: ${activeGoals || 'nenhuma cadastrada'}`;
  };

  const handleSendMessage = async (textToSend?: string) => {
    const rawText = (textToSend ?? input).trim();
    if (!rawText || loading) return;

    const quota = consumeAIQuota(profile);
    if (!quota.allowed) {
      showPremiumModal(
        `Você atingiu o limite de ${quota.limit} interações diárias com IA no seu plano atual. Evolua para o Orbit (20/dia) ou Nova (ilimitado).`
      );
      return;
    }
    setAiUsesToday(quota.used);

    const userMessage: Message = {
      id: createId('user'),
      sender: 'user',
      text: rawText,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMessage];
    setMessages(nextHistory);
    if (!textToSend) setInput('');
    setLoading(true);
    setLastFailedText(null);

    try {
      const recentTurnContext = nextHistory
        .slice(-8)
        .filter((m) => !m.isError)
        .map((m) => `${m.sender === 'user' ? 'Usuário' : 'Coach Evolux'}: ${m.text}`)
        .join('\n\n');

      const finalPrompt = `${recentTurnContext}\n\nResponda à última mensagem do Usuário como Coach Evolux:`;

      const response = await generateAI({
        prompt: finalPrompt,
        systemInstruction: buildLiveSystemInstruction(),
        model: 'gemini-4-hydrogen',
      });

      const { cleanText, actions } = parseCoachActions(
        response.text || 'Não foi possível gerar resposta agora.'
      );

      const aiMessage: Message = {
        id: createId('ai'),
        sender: 'ai',
        text: cleanText || response.text || 'Resposta processada.',
        timestamp: new Date().toISOString(),
        suggestedActions: actions.length > 0 ? actions : undefined,
      };

      setMessages((prev) => [...prev, aiMessage]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro inesperado';
      setLastFailedText(rawText);
      setMessages((prev) => [
        ...prev,
        {
          id: createId('err'),
          sender: 'ai',
          text: `Não consegui conectar ao Coach agora (${msg}). Verifique sua conexão ou tente reenviar.`,
          timestamp: new Date().toISOString(),
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    sendMessageRef.current = handleSendMessage;
  });

  const handleAddSuggestedTask = (action: SuggestedAction) => {
    if (addedActionIds[action.id]) return;
    if (
      entitlements.maxDailyTasks !== Infinity &&
      todaysTasks.length >= entitlements.maxDailyTasks
    ) {
      showPremiumModal(
        `O Plano Base é limitado a ${entitlements.maxDailyTasks} tarefas por dia. Assine o Orbit (R$ 9/ano) para missões ilimitadas.`
      );
      return;
    }

    addTask({
      title: action.title,
      date: todayStr,
      category: action.category,
      scheduledTime: action.scheduledTime,
      durationMinutes: action.scheduledTime ? 30 : undefined,
      priority: 'medium',
      xpReward: action.category === 'workout' ? 30 : action.category === 'finance' ? 20 : 15,
    });
    setAddedActionIds((prev) => ({ ...prev, [action.id]: true }));
  };

  const handleCopy = (id: string, text: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    }
  };

  const handleClearChat = () => {
    const fresh = [buildWelcomeMessage()];
    setMessages(fresh);
    setLastFailedText(null);
  };

  const dynamicChips = useMemo(() => {
    if (coachMode === 'workout') {
      return [
        {
          label: todaysWorkout && !todaysWorkout.isRest ? 'Otimizar treino de hoje' : 'HIIT rápido 15 min',
          prompt:
            todaysWorkout && !todaysWorkout.isRest
              ? `Como otimizar meu treino de hoje (${todaysWorkout.focus})?`
              : 'Sugerir treino HIIT de 15 min sem equipamentos',
        },
        {
          label: 'Pós-treino proteico',
          prompt: 'Monte uma refeição pós-treino rápida e proteica',
        },
        {
          label: 'Progredir carga',
          prompt: 'Como progredir carga nos meus exercícios sem perder técnica?',
        },
      ];
    }
    if (coachMode === 'finance') {
      return [
        {
          label: 'Analisar Saldo Livre',
          prompt: 'Analise meu Saldo Livre e aponte onde posso economizar este mês',
        },
        {
          label: 'Organizar contas e reservas',
          prompt: 'Monte uma regra prática para organizar minhas contas e reservas',
        },
        {
          label: 'Posso parcelar algo agora?',
          prompt: 'Com base no meu fluxo atual, posso assumir um novo gasto parcelado agora?',
        },
      ];
    }
    if (coachMode === 'routine') {
      return [
        {
          label:
            pendingTodayTasks.length > 0
              ? `Priorizar missões (${pendingTodayTasks.length})`
              : 'Planejar amanhã',
          prompt:
            pendingTodayTasks.length > 0
              ? `Organize por ordem de prioridade minhas ${pendingTodayTasks.length} missões de hoje`
              : 'Como estruturar minha rotina de amanhã em blocos de foco?',
        },
        {
          label: overdueTasks.length > 0 ? `Resolver atrasadas (${overdueTasks.length})` : 'Foco em 5 min',
          prompt:
            overdueTasks.length > 0
              ? `Tenho ${overdueTasks.length} atrasada(s). O que devo descartar ou reagendar?`
              : 'Plano anti-procrastinação para começar agora em 5 minutos',
        },
        {
          label: 'Quebrar meta grande',
          prompt: 'Ajude a quebrar uma meta grande em tarefas diárias práticas',
        },
      ];
    }
    return [
      {
        label: 'Diagnóstico do dia',
        prompt: 'Faça um diagnóstico rápido do meu dia (tarefas, treino e finanças)',
      },
      {
        label:
          pendingTodayTasks.length > 0
            ? `Qual priorizar agora? (${pendingTodayTasks.length})`
            : 'Metas de impacto',
        prompt:
          pendingTodayTasks.length > 0
            ? `Qual das ${pendingTodayTasks.length} missões pendentes devo atacar primeiro agora?`
            : 'Sugerir próximas metas de alto impacto para hoje',
      },
      {
        label: 'Foco 20 min',
        prompt: 'Monte um plano de ação de 20 minutos para retomar o foco agora',
      },
      {
        label: 'Resumo financeiro',
        prompt: 'Resumo e próximo passo prático do meu fluxo financeiro deste mês',
      },
    ];
  }, [coachMode, pendingTodayTasks.length, overdueTasks.length, todaysWorkout]);

  const [showQuickChips, setShowQuickChips] = useState(true);

  if (systemLoaded && !features.ai_coach) {
    return (
      <div className="min-h-[100dvh] bg-background pb-safe-nav">
        <Header title="Coach Evolux" subtitle="Inteligência Integrada" />
        <FeatureDisabledState
          title="Coach IA Temporariamente Desativado"
          description="Este módulo foi desativado nas configurações globais pelo administrador."
        />
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-full bg-background flex flex-col overflow-hidden pb-[calc(5.75rem+var(--safe-bottom))]">
      {/* Top Header (fixed height in flex column, never drifts) */}
      <header className="shrink-0 z-20 bg-surface/95 backdrop-blur-md border-b border-surface-light">
        <div className="max-w-3xl mx-auto px-safe-4 sm:px-6 pt-safe-3 sm:pt-safe-4 pb-2.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                aria-label="Voltar para Início"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-background border border-surface-light text-text-secondary hover:text-text-primary flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <ArrowLeft size={18} />
              </button>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-bold font-display text-text-primary flex items-center gap-1.5 truncate">
                  <Cpu size={17} className="text-neon-blue shrink-0" />
                  <span>Coach Evolux</span>
                </h1>
                <p className="text-[11px] sm:text-xs text-text-secondary truncate">
                  Missões, treino e finanças conectados
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClearChat}
              title="Reiniciar conversa"
              className="min-h-[34px] px-2.5 sm:px-3 py-1 rounded-xl bg-background border border-surface-light hover:border-neon-blue/40 text-xs font-semibold text-text-secondary hover:text-text-primary inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
            >
              <RotateCcw size={13} />
              <span className="hidden sm:inline">Nova conversa</span>
            </button>
          </div>

          {/* Live Context Telemetry Strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar text-[11px] font-mono tabular-nums">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-background border border-surface-light text-text-secondary shrink-0">
              <Target size={11} className="text-purple-400" />
              <strong className="text-text-primary">{completedTodayCount}/{todaysTasks.length}</strong>
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-background border border-surface-light text-text-secondary shrink-0">
              <Dumbbell size={11} className="text-amber-400" />
              <strong className="text-text-primary max-w-[110px] truncate">
                {todayWorkoutDone ? 'Concluído' : todaysWorkout ? todaysWorkout.focus : 'Sem ficha'}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-background border border-surface-light text-text-secondary shrink-0">
              <Wallet size={11} className="text-emerald-400" />
              <strong className={financeSnapshot.freeToSpend < 0 ? 'text-rose-400' : 'text-emerald-400'}>
                {formatBRL(financeSnapshot.freeToSpend, financePrivacyMode)}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-background border border-surface-light text-text-secondary shrink-0">
              <Sparkles size={11} className="text-neon-blue" />
              <strong className="text-text-primary">
                {entitlements.aiDailyLimit === Infinity
                  ? 'IA Ilimitada'
                  : `IA ${aiUsesToday}/${entitlements.aiDailyLimit}`}
              </strong>
            </span>
          </div>

          {/* Specialist Mode Selector */}
          <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar">
            {(
              [
                { id: 'all', label: 'Visão 360°', locked: false, reason: '' },
                {
                  id: 'routine',
                  label: 'Rotina & Foco',
                  locked: !entitlements.canUseCoachSpecialistModes,
                  reason: 'Os modos especialistas Rotina & Treino estão disponíveis a partir do Evolux Orbit (R$ 9/ano).',
                },
                {
                  id: 'workout',
                  label: 'Treino & Saúde',
                  locked: !entitlements.canUseCoachSpecialistModes,
                  reason: 'Os modos especialistas Rotina & Treino estão disponíveis a partir do Evolux Orbit (R$ 9/ano).',
                },
                {
                  id: 'finance',
                  label: 'Finanças',
                  locked: !entitlements.canUseCoachFinanceMode,
                  reason: 'O modo especialista em Finanças no Coach é exclusivo do plano Evolux Nova (R$ 29/ano) ou Infinite.',
                },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => {
                  if (mode.locked) {
                    showPremiumModal(mode.reason);
                    return;
                  }
                  setCoachMode(mode.id);
                }}
                className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1 transition-colors cursor-pointer ${
                  coachMode === mode.id
                    ? 'bg-neon-blue text-black'
                    : mode.locked
                      ? 'bg-background border border-surface-light text-text-secondary/70 hover:text-text-primary'
                      : 'bg-background border border-surface-light text-text-secondary hover:text-text-primary'
                }`}
              >
                <span>{mode.label}</span>
                {mode.locked && <Lock size={11} className="shrink-0 opacity-75" />}
              </button>
            ))}
          </div>
        </div>
      </header>

      {micError && (
        <div className="shrink-0 max-w-3xl w-full mx-auto px-3.5 sm:px-6 pt-2">
          <div className="px-3.5 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center justify-between">
            <span>{micError}</span>
            <button type="button" onClick={() => setMicError(null)} className="ml-3 font-bold cursor-pointer">
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Scrollable Messages Feed */}
      <main className="flex-1 min-h-0 w-full overflow-y-auto overscroll-contain">
        <div className="max-w-3xl mx-auto px-3.5 sm:px-6 py-4 space-y-4">
          <AnimatePresence initial={false}>
            {messages.map((m) => {
              const isAI = m.sender === 'ai';
              return (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex gap-2.5 sm:gap-3 ${isAI ? 'justify-start' : 'justify-end'}`}
                >
                  {isAI && (
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl shrink-0 flex items-center justify-center border bg-neon-blue/10 border-neon-blue/25 text-neon-blue mt-0.5">
                      <Bot size={15} />
                    </div>
                  )}

                  <div className={`max-w-[86%] sm:max-w-[82%] space-y-2 ${isAI ? '' : 'items-end flex flex-col'}`}>
                    <div
                      className={`px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-2xl border text-sm leading-relaxed ${
                        m.isError
                          ? 'bg-rose-500/10 border-rose-500/30 text-rose-200 rounded-tl-sm'
                          : isAI
                            ? 'bg-surface border-surface-light text-text-primary rounded-tl-sm'
                            : 'bg-purple-600/20 border-purple-500/35 text-text-primary rounded-tr-sm'
                      }`}
                    >
                      {isAI ? (
                        <div className="prose prose-invert prose-sm max-w-none space-y-2 [&_p]:leading-relaxed [&_p]:my-1 [&_ul]:my-1.5 [&_ul]:pl-4 [&_ul]:list-disc [&_ol]:my-1.5 [&_ol]:pl-4 [&_ol]:list-decimal [&_li]:my-0.5 [&_strong]:text-neon-blue [&_strong]:font-semibold">
                          <ReactMarkdown>{m.text}</ReactMarkdown>
                        </div>
                      ) : (
                        <p className="whitespace-pre-wrap break-words">{m.text}</p>
                      )}

                      <div className="mt-2 pt-1.5 border-t border-text-primary/5 flex items-center justify-between gap-3 text-[10px] font-mono text-text-secondary">
                        <span>
                          {new Date(m.timestamp).toLocaleTimeString('pt-BR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {isAI && !m.isError && (
                          <button
                            type="button"
                            onClick={() => handleCopy(m.id, m.text)}
                            className="inline-flex items-center gap-1 hover:text-text-primary transition-colors cursor-pointer"
                          >
                            {copiedId === m.id ? (
                              <>
                                <Check size={11} className="text-emerald-400" />
                                <span className="text-emerald-400">Copiado</span>
                              </>
                            ) : (
                              <>
                                <Copy size={11} />
                                <span>Copiar</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* One-click Task Suggestions parsed from Coach response */}
                    {isAI && m.suggestedActions && m.suggestedActions.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {m.suggestedActions.map((act) => {
                          const isAdded = Boolean(addedActionIds[act.id]);
                          return (
                            <button
                              key={act.id}
                              type="button"
                              disabled={isAdded}
                              onClick={() => handleAddSuggestedTask(act)}
                              className={`min-h-[34px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                                isAdded
                                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
                                  : 'bg-surface border-purple-500/35 hover:border-purple-400 text-text-primary hover:bg-purple-600/15'
                              }`}
                            >
                              {isAdded ? (
                                <CheckCircle2 size={13} className="text-emerald-400 shrink-0" />
                              ) : (
                                <Plus size={13} className="text-purple-400 shrink-0" />
                              )}
                              <span>
                                {isAdded
                                  ? `Adicionada: ${act.title}`
                                  : `Criar tarefa: ${act.title}${act.scheduledTime ? ` (${act.scheduledTime})` : ''}`}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Retry Button if error */}
                    {m.isError && lastFailedText && (
                      <button
                        type="button"
                        onClick={() => handleSendMessage(lastFailedText)}
                        className="text-xs font-semibold text-neon-blue hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw size={12} />
                        <span>Tentar enviar novamente</span>
                      </button>
                    )}
                  </div>

                  {!isAI && (
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl shrink-0 flex items-center justify-center border bg-purple-600/15 border-purple-500/30 text-purple-400 mt-0.5">
                      <User size={15} />
                    </div>
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>

          {loading && (
            <div className="flex gap-2.5 justify-start">
              <div className="w-8 h-8 rounded-xl shrink-0 flex items-center justify-center border bg-neon-blue/10 border-neon-blue/25 text-neon-blue">
                <Bot size={16} />
              </div>
              <div className="px-4 py-3 rounded-2xl rounded-tl-sm bg-surface border border-surface-light flex items-center gap-2.5">
                <Loader2 size={15} className="animate-spin text-neon-blue" />
                <span className="text-xs text-text-secondary font-medium">
                  Analisando seu contexto e montando plano...
                </span>
              </div>
            </div>
          )}

          <div ref={chatEndRef} />
        </div>
      </main>

      {/* Fixed-Height Bottom Bar: Always visible on mobile & desktop, stays above soft keyboard */}
      <footer className="shrink-0 z-20 bg-surface/95 backdrop-blur-md border-t border-surface-light pb-[env(safe-area-inset-bottom,0px)]">
        <div className="max-w-3xl w-full mx-auto px-3.5 sm:px-6 py-2.5 space-y-2">
          {/* Concise Wrappable Quick Prompts Strip */}
          {!loading && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setShowQuickChips((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-text-secondary hover:text-neon-blue transition-colors cursor-pointer"
                >
                  <Sparkles size={12} className="text-neon-blue" />
                  <span>{showQuickChips ? 'Mensagens rápidas (ocultar)' : 'Mostrar mensagens rápidas'}</span>
                </button>
              </div>

              {showQuickChips && (
                <div className="flex flex-wrap gap-1.5">
                  {dynamicChips.map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => handleSendMessage(chip.prompt)}
                      className="min-h-[30px] px-2.5 py-1 rounded-lg bg-background border border-surface-light hover:border-neon-blue/40 text-xs font-medium text-text-primary transition-colors cursor-pointer"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Input Row */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="flex items-end gap-2"
          >
            <button
              type="button"
              onClick={toggleListen}
              title="Ditar mensagem por voz"
              aria-label="Ditar mensagem por voz"
              className={`h-11 w-11 rounded-xl border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                isListening
                  ? 'bg-rose-500/20 border-rose-500 text-rose-400 animate-pulse'
                  : 'bg-background border-surface-light text-text-secondary hover:text-text-primary'
              }`}
            >
              <Mic size={18} />
            </button>

            <div className="flex-1 min-w-0">
              <textarea
                rows={1}
                enterKeyHint="send"
                placeholder={
                  isListening
                    ? 'Escutando áudio...'
                    : 'Digite sua pergunta para o Coach...'
                }
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage();
                  }
                }}
                disabled={loading}
                className="w-full min-h-[44px] max-h-28 resize-none bg-background border border-surface-light rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-neon-blue transition-colors disabled:opacity-65 block"
              />
            </div>

            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Enviar mensagem"
              className="h-11 w-11 rounded-xl bg-neon-blue text-black hover:bg-neon-blue/90 disabled:pointer-events-none disabled:opacity-35 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <Send size={17} />
            </button>
          </form>
        </div>
      </footer>
    </div>
  );
}

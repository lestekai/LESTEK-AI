'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Activity,
  ArrowRight,
  BrainCircuit,
  CalendarDays,
  CheckCircle2,
  Circle,
  Cpu,
  Dumbbell,
  Flame,
  Globe,
  Mic,
  Play,
  Send,
  Shield,
  TrendingDown,
  TrendingUp,
  Trophy,
  Wallet,
  Zap,
} from 'lucide-react';
import { getPlanetTextureStyle } from '@/lib/evolux';

type ShowcaseTab = 'dashboard' | 'workouts' | 'finance' | 'coach';

const TABS: {
  id: ShowcaseTab;
  label: string;
  shortLabel: string;
  headline: string;
  description: string;
  outcome: string;
  planTag: string;
}[] = [
  {
    id: 'dashboard',
    label: 'Painel Diário',
    shortLabel: 'Painel',
    headline: 'Visão clara do seu dia, nível e ofensiva em uma tela',
    description:
      'Acompanhe missões concluídas, sequência de dias ativos, treino do dia e evolução de nível sem abrir cinco aplicativos diferentes.',
    outcome: 'Execução diária centralizada com ganho real de XP e metas visíveis',
    planTag: 'Base gratuito · Kanban, Time-Blocking e Foco no Orbit (R$ 9/ano)',
  },
  {
    id: 'workouts',
    label: 'Treinos & Ficha',
    shortLabel: 'Treinos',
    headline: 'Calendário de treinos, cargas e descanso integrados',
    description:
      'Visualize a semana inteira, alterne dias da ficha, acompanhe séries e cargas de cada exercício e execute o protocolo com cronômetro integrado.',
    outcome: 'Progressão semanal estruturada por fase sem planilhas soltas',
    planTag: 'Ficha principal no Base · Progressão por fases no Orbit (R$ 9/ano)',
  },
  {
    id: 'finance',
    label: 'Finanças por Voz IA',
    shortLabel: 'Finanças',
    headline: 'Registre gastos falando em 3 segundos e receba análise da IA',
    description:
      'Fale "Gastei 48 reais no mercado" ou fotografe cupons fiscais para classificar entradas e saídas automaticamente e receber diagnóstico do seu saldo.',
    outcome: 'Controle do fluxo mensal sem digitação manual repetitiva',
    planTag: 'Lançamento por Voz, Cupom Foto e Diagnóstico no plano Nova (R$ 29/ano)',
  },
  {
    id: 'coach',
    label: 'Coach IA & Planetas',
    shortLabel: 'Coach & Hub',
    headline: 'Mentor 24h e conquista de planetas por constância real',
    description:
      'Converse com o Coach IA nos modos Rotina, Treino e Finanças enquanto desbloqueia planetas como Glacius, Kyber e Zephyr mantendo sua sequência ativa.',
    outcome: 'Disciplina sustentada por acompanhamento contínuo e ranking',
    planTag: 'IA 100% ilimitada e +15% XP no plano Nova (R$ 29/ano)',
  },
];

export function RealAppShowcase({
  onSelectPlan,
}: {
  onSelectPlan: (planId: 'base' | 'orbit' | 'nova' | 'infinite') => void;
}) {
  const [activeTab, setActiveTab] = useState<ShowcaseTab>('dashboard');
  const currentMeta = TABS.find((t) => t.id === activeTab) || TABS[0];

  return (
    <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-center">
      {/* Left: Screen Selector & Mechanism -> Outcome Narrative */}
      <div className="lg:col-span-5 space-y-5 sm:space-y-6">
        <div className="space-y-2.5 sm:space-y-3">
          <div className="text-xs sm:text-sm font-semibold text-neon-blue tracking-wide">
            Telas reais do aplicativo
          </div>
          <h2
            className="font-display font-bold text-2xl sm:text-3xl lg:text-[34px] text-text-primary leading-tight"
            style={{ textWrap: 'balance' }}
          >
            {currentMeta.headline}
          </h2>
          <p className="text-sm sm:text-base text-text-secondary leading-relaxed">
            {currentMeta.description}
          </p>
        </div>

        {/* Desktop Interactive Module Switcher (hidden on mobile to avoid duplicating phone tabs) */}
        <div className="hidden lg:block space-y-2">
          {TABS.map((tab, index) => {
            const isActive = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`w-full text-left p-4 rounded-xl border transition-colors flex items-start justify-between gap-4 cursor-pointer ${
                  isActive
                    ? 'bg-surface border-neon-blue/60 box-glow-blue'
                    : 'bg-surface/40 border-surface-light hover:border-text-primary/20'
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 text-sm font-bold text-text-primary">
                    <span className="font-mono text-xs text-neon-blue tabular-nums">
                      0{index + 1}.
                    </span>
                    <span className="truncate">{tab.label}</span>
                  </div>
                  <p className="text-xs text-text-secondary leading-relaxed">
                    {tab.outcome}
                  </p>
                </div>
                <ArrowRight
                  size={16}
                  className={`shrink-0 mt-1 transition-transform ${
                    isActive ? 'text-neon-blue translate-x-0.5' : 'text-text-secondary/50'
                  }`}
                />
              </button>
            );
          })}
        </div>

        <div className="pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-surface-light">
          <span className="text-xs sm:text-sm text-text-secondary leading-snug">
            {currentMeta.planTag}
          </span>
          <button
            type="button"
            onClick={() => onSelectPlan('nova')}
            className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 sm:px-0 py-2 sm:py-0 rounded-xl sm:rounded-none bg-surface sm:bg-transparent border border-neon-blue/40 sm:border-0 inline-flex items-center justify-center sm:justify-start gap-1.5 text-sm sm:text-xs font-bold text-neon-blue hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Desbloquear tudo no Nova</span>
            <ArrowRight size={14} />
          </button>
        </div>
      </div>

      {/* Right: Authentic Live Phone Screen Capture */}
      <div className="lg:col-span-7 flex flex-col items-center">
        {/* Quick Mobile/Desktop Screen Tabs Above Frame */}
        <div className="w-full max-w-[410px] grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1.5 bg-surface border border-surface-light rounded-xl mb-4">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[42px] sm:min-h-[38px] px-2.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap truncate cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-neon-blue text-black'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              {tab.shortLabel}
            </button>
          ))}
        </div>

        {/* Realistic Device Frame Rendering Actual Evolux UI */}
        <div className="relative w-full max-w-[410px]">
          <div
            aria-hidden="true"
            className="absolute -inset-6 bg-[radial-gradient(circle_at_center,rgba(0,210,255,0.16),rgba(58,0,255,0.08)_45%,transparent_75%)] blur-2xl pointer-events-none"
          />

          <div className="relative rounded-[2rem] sm:rounded-[2.25rem] border border-text-primary/15 bg-[#02040a] p-2 sm:p-2.5 shadow-[0_24px_80px_rgba(0,0,0,0.75)]">
            <div className="rounded-[1.6rem] sm:rounded-[1.75rem] bg-background border border-surface-light overflow-hidden flex flex-col h-[500px] sm:h-[570px]">
              {/* Top Phone Notch & Browser Bar Mirror */}
              <div className="px-4 sm:px-5 pt-3 pb-2 bg-surface flex items-center justify-between text-[11px] font-mono tabular-nums text-text-secondary border-b border-surface-light/60 shrink-0">
                <span>09:41</span>
                <span className="text-text-primary/80 font-sans font-semibold tracking-tight">
                  evolux.app/{activeTab === 'coach' ? 'ranking' : activeTab}
                </span>
                <span>5G</span>
              </div>

              {/* Screen Viewport Body */}
              <div className="flex-1 overflow-y-auto hide-scrollbar p-3.5 sm:p-4">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeTab}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease: 'easeOut' }}
                    className="space-y-4"
                  >
                    {activeTab === 'dashboard' && <DashboardScreenPrint />}
                    {activeTab === 'workouts' && <WorkoutsScreenPrint />}
                    {activeTab === 'finance' && <FinanceScreenPrint />}
                    {activeTab === 'coach' && <CoachHubScreenPrint />}
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Real Evolux BottomNav Mirror */}
              <div className="h-14 bg-surface/95 border-t border-surface-light px-3 grid grid-cols-5 items-center shrink-0">
                {[
                  { id: 'dashboard', label: 'Início', icon: Activity },
                  { id: 'workouts', label: 'Treinos', icon: Dumbbell },
                  { id: 'finance', label: 'Finanças', icon: Wallet },
                  { id: 'coach', label: 'Coach', icon: Cpu },
                ].map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id as ShowcaseTab)}
                      className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                        active ? 'text-neon-blue' : 'text-text-secondary'
                      }`}
                    >
                      <Icon size={15} />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setActiveTab('coach')}
                  className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-text-secondary cursor-pointer"
                >
                  <Trophy size={15} />
                  <span>Ranking</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function DashboardScreenPrint() {
  return (
    <div className="space-y-4">
      {/* Real Header from app/dashboard/page.tsx */}
      <div className="p-4 rounded-2xl bg-surface border border-surface-light space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-xl bg-background border border-text-primary/10 flex flex-col items-center justify-center">
              <span className="text-[9px] text-text-secondary font-bold">LVL</span>
              <span className="text-lg font-black text-text-primary font-mono tabular-nums leading-none">
                14
              </span>
            </div>
            <div>
              <div className="text-[10px] text-text-secondary">Operador Atual</div>
              <div className="text-sm font-bold text-text-primary">Rafael Mendes</div>
              <div className="flex items-center gap-2 text-[10px] font-semibold mt-0.5">
                <span className="text-neon-pink">Artífice</span>
                <span aria-hidden="true" className="text-text-secondary">·</span>
                <span className="text-neon-blue font-mono tabular-nums">12.840 PTS</span>
              </div>
            </div>
          </div>
          <span className="text-[10px] font-bold text-neon-purple font-mono">PLANO NOVA</span>
        </div>

        <div>
          <div className="flex justify-between items-center text-[10px] mb-1.5">
            <span className="text-text-secondary font-semibold">Progressão de Nível</span>
            <span className="font-mono tabular-nums text-text-secondary">8.420 / 9.800 XP</span>
          </div>
          <div className="h-1.5 bg-background rounded-full overflow-hidden border border-text-primary/5">
            <div className="h-full w-[82%] bg-neon-blue box-glow-blue" />
          </div>
        </div>
      </div>

      {/* Real IA Insight Card */}
      <div className="p-3.5 rounded-2xl bg-background border border-neon-blue/30 flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-neon-blue/10 border border-neon-blue/30 flex items-center justify-center shrink-0">
          <Cpu size={17} className="text-neon-blue" />
        </div>
        <div className="space-y-1 min-w-0">
          <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-neon-blue">
            <span className="flex items-center gap-1">
              <Zap size={10} /> IA Evolux Online
            </span>
            <span className="text-text-secondary font-mono">Agora</span>
          </div>
          <p className="text-[11px] text-text-primary leading-relaxed">
            Ofensiva de 21 dias confirmada. Falta apenas 1 missão hoje para consolidar o planeta Zephyr.
          </p>
        </div>
      </div>

      {/* Real Métricas do Dia */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-surface p-3.5 rounded-2xl border border-surface-light">
          <CheckCircle2 size={15} className="text-neon-purple mb-1.5" />
          <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
            4 <span className="text-xs text-text-secondary">/ 5</span>
          </div>
          <div className="text-[10px] text-text-secondary mt-0.5">Missões Hoje</div>
        </div>
        <div className="bg-surface p-3.5 rounded-2xl border border-surface-light">
          <Flame size={15} className="text-amber-500 mb-1.5" />
          <div className="text-xl font-bold font-mono tabular-nums text-text-primary">21</div>
          <div className="text-[10px] text-text-secondary mt-0.5">Dias de Foco</div>
        </div>
      </div>

      {/* Real Missões Pendentes + Treino de Hoje */}
      <div className="bg-surface p-4 rounded-2xl border border-surface-light space-y-2.5">
        <div className="flex items-center justify-between text-xs font-bold">
          <span className="text-text-primary">Missões do Dia</span>
          <span className="font-mono tabular-nums text-neon-purple">80%</span>
        </div>
        <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-background border border-surface-light">
          <CheckCircle2 size={15} className="text-emerald-400 shrink-0" />
          <span className="text-xs text-text-secondary line-through">
            Hidratação Diária (2L+)
          </span>
        </div>
        <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-background border border-surface-light">
          <Circle size={15} className="text-neon-blue shrink-0" />
          <span className="text-xs font-semibold text-text-primary">
            Protocolo Físico · Peito & Tríceps
          </span>
        </div>
      </div>

      {/* Real Domínio Espacial */}
      <div className="bg-surface p-4 rounded-2xl border border-surface-light flex items-center gap-4">
        <div className="relative w-14 h-14 shrink-0">
          <div
            className="w-full h-full rounded-full overflow-hidden"
            style={{
              backgroundColor: '#805ad5',
              boxShadow:
                'inset -5px -5px 10px rgba(0,0,0,0.8), inset 2px 2px 6px rgba(255,255,255,0.4), 0 0 18px rgba(128,90,213,0.65)',
            }}
          >
            <div className="w-full h-full opacity-50" style={getPlanetTextureStyle('Zephyr')} />
          </div>
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[10px] font-semibold text-neon-blue">Planeta Atual</div>
          <div className="text-base font-bold text-text-primary">Zephyr</div>
          <div className="flex justify-between text-[10px] text-text-secondary mt-1">
            <span>Próx: Pyros</span>
            <span className="font-mono tabular-nums text-text-primary">9 dias</span>
          </div>
          <div className="h-1 bg-background rounded-full overflow-hidden mt-1">
            <div className="h-full w-[70%] bg-neon-blue" />
          </div>
        </div>
      </div>
    </div>
  );
}

function WorkoutsScreenPrint() {
  const days = [
    { label: 'Seg', num: '23', done: true },
    { label: 'Ter', num: '24', active: true },
    { label: 'Qua', num: '25', done: false },
    { label: 'Qui', num: '26', done: false },
    { label: 'Sex', num: '27', done: false },
  ];

  const exercises = [
    { name: 'Supino Inclinado Halter', sets: '4 x 8-10', load: '32 kg' },
    { name: 'Supino Reto Máquina', sets: '3 x 10-12', load: '70 kg' },
    { name: 'Crucifixo Polia Média', sets: '3 x 12-15', load: '15 kg' },
    { name: 'Tríceps Corda Polia', sets: '4 x 12', load: '30 kg' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold text-text-primary">Treinos</h3>
          <p className="text-[11px] text-text-secondary">Consistência diária e evolução</p>
        </div>
        <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums text-neon-blue">
          <CalendarDays size={14} />
          <span>Sem. 2/4</span>
        </div>
      </div>

      {/* Week Calendar Strip */}
      <div className="grid grid-cols-5 gap-2">
        {days.map((d) => (
          <div
            key={d.label}
            className={`p-2 rounded-xl border text-center ${
              d.active
                ? 'bg-neon-blue/15 border-neon-blue text-text-primary'
                : d.done
                  ? 'bg-surface border-emerald-500/40 text-text-primary'
                  : 'bg-surface border-surface-light text-text-secondary'
            }`}
          >
            <div className="text-[10px]">{d.label}</div>
            <div className="text-sm font-bold font-mono tabular-nums">{d.num}</div>
          </div>
        ))}
      </div>

      {/* Active Day Card */}
      <div className="bg-surface border border-surface-light rounded-2xl p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold text-amber-400">
              Terça · Fase Hipertrofia
            </div>
            <h4 className="text-base font-bold text-text-primary mt-0.5">
              Peito, Ombro Anterior e Tríceps
            </h4>
            <p className="text-[11px] text-text-secondary mt-0.5 font-mono tabular-nums">
              4 exercícios · ~45 min · Intensidade Alta
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 shrink-0">
            <Dumbbell size={18} />
          </div>
        </div>

        <div className="space-y-2 pt-1">
          {exercises.map((ex, idx) => (
            <div
              key={ex.name}
              className="flex items-center justify-between p-2.5 rounded-xl bg-background border border-surface-light"
            >
              <div className="min-w-0 pr-2">
                <div className="text-xs font-semibold text-text-primary truncate">
                  {idx + 1}. {ex.name}
                </div>
                <div className="text-[10px] text-text-secondary font-mono tabular-nums">
                  {ex.sets} · 90s descanso
                </div>
              </div>
              <span className="text-xs font-bold font-mono tabular-nums text-neon-blue shrink-0">
                {ex.load}
              </span>
            </div>
          ))}
        </div>

        <div className="w-full py-2.5 rounded-xl bg-neon-blue text-black font-bold text-xs flex items-center justify-center gap-2">
          <Play size={14} />
          <span>Iniciar Sessão Guiada</span>
        </div>
      </div>
    </div>
  );
}

function FinanceScreenPrint() {
  const transactions = [
    { desc: 'Salário / Consultoria', date: 'Hoje', amount: '+ R$ 6.400,00', type: 'income' },
    { desc: 'Mercado mensal (voz IA)', date: 'Hoje', amount: '- R$ 482,50', type: 'expense' },
    { desc: 'Academia & Suplementos', date: 'Ontem', amount: '- R$ 249,00', type: 'expense' },
    { desc: 'Reserva Investimentos', date: 'Ontem', amount: '- R$ 850,00', type: 'expense' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold text-text-primary">Finanças IA</h3>
          <p className="text-[11px] text-text-secondary">Controle inteligente de fluxo</p>
        </div>
        <Wallet size={18} className="text-emerald-400" />
      </div>

      {/* Balance Card */}
      <div className="bg-surface border border-surface-light rounded-2xl p-4 space-y-3">
        <div className="text-[11px] text-text-secondary">Saldo disponível do mês</div>
        <div className="text-2xl font-bold font-mono tabular-nums text-text-primary">
          R$ 4.818,50
        </div>
        <div className="grid grid-cols-2 gap-3 pt-2 border-t border-surface-light text-xs">
          <div className="flex items-center gap-2 text-emerald-400 font-mono tabular-nums">
            <TrendingUp size={14} />
            <span>+ R$ 6.400,00</span>
          </div>
          <div className="flex items-center gap-2 text-red-400 font-mono tabular-nums">
            <TrendingDown size={14} />
            <span>- R$ 1.581,50</span>
          </div>
        </div>
      </div>

      {/* Voice AI Bar */}
      <div className="p-3.5 rounded-2xl bg-neon-purple/10 border border-neon-purple/40 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-neon-purple text-text-primary flex items-center justify-center shrink-0">
            <Mic size={16} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-text-primary">Lançar por Voz IA</div>
            <div className="text-[11px] text-text-secondary truncate">
              &ldquo;Gastei 48 reais no almoço&rdquo;
            </div>
          </div>
        </div>
        <span className="text-[10px] font-bold text-neon-purple shrink-0">NOVA</span>
      </div>

      {/* AI Insight */}
      <div className="p-3.5 rounded-2xl bg-background border border-neon-blue/25 space-y-1.5">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-neon-blue">
          <BrainCircuit size={14} />
          <span>Insight Financeiro IA</span>
        </div>
        <p className="text-[11px] text-text-secondary leading-relaxed">
          Seus custos fixos estão 12% abaixo da média do mês passado. Mantendo o ritmo, você fecha o mês com R$ 1.150 livres para investir.
        </p>
      </div>

      {/* Recent Transactions */}
      <div className="space-y-2">
        {transactions.map((tx) => (
          <div
            key={tx.desc}
            className="flex items-center justify-between p-2.5 rounded-xl bg-surface border border-surface-light text-xs"
          >
            <div className="min-w-0 pr-2">
              <div className="font-semibold text-text-primary truncate">{tx.desc}</div>
              <div className="text-[10px] text-text-secondary">{tx.date}</div>
            </div>
            <span
              className={`font-mono tabular-nums font-bold shrink-0 ${
                tx.type === 'income' ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {tx.amount}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function CoachHubScreenPrint() {
  const ranking = [
    { pos: 1, name: 'Lucas Ferreira', lvl: 19, pts: '24.600', planet: 'Pyros' },
    { pos: 2, name: 'Rafael Mendes (Você)', lvl: 14, pts: '12.840', planet: 'Zephyr', me: true },
    { pos: 3, name: 'Camila Duarte', lvl: 12, pts: '10.120', planet: 'Kyber' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold text-text-primary">Coach IA & Hub Global</h3>
          <p className="text-[11px] text-text-secondary">Mentor diário e evolução no ranking</p>
        </div>
        <Globe size={18} className="text-neon-blue" />
      </div>

      {/* Coach Conversation */}
      <div className="bg-surface border border-surface-light rounded-2xl p-3.5 space-y-2.5">
        <div className="text-[11px] font-bold text-neon-blue flex items-center gap-1.5">
          <Cpu size={13} />
          <span>Inteligência Evolux</span>
        </div>
        <div className="p-2.5 rounded-xl bg-background border border-surface-light text-[11px] text-text-secondary leading-relaxed">
          Hoje é dia de carga alta no supino. Dormiu menos de 7h? Posso ajustar o volume para 3 séries e manter a progressão sem fadiga.
        </div>
        <div className="p-2.5 rounded-xl bg-neon-blue/10 border border-neon-blue/30 text-[11px] text-text-primary ml-6">
          Ajusta meu treino para 40 minutos hoje e atualiza minha meta de água.
        </div>
        <div className="flex items-center gap-2 pt-1">
          <div className="flex-1 h-8 rounded-lg bg-background border border-surface-light px-3 flex items-center text-[11px] text-text-secondary">
            Pergunte ao Coach IA...
          </div>
          <div className="w-8 h-8 rounded-lg bg-neon-blue text-black flex items-center justify-center shrink-0">
            <Send size={13} />
          </div>
        </div>
      </div>

      {/* Ranking & Planet Progress */}
      <div className="bg-surface border border-surface-light rounded-2xl p-3.5 space-y-2.5">
        <div className="flex items-center justify-between text-xs font-bold">
          <span className="text-text-primary flex items-center gap-1.5">
            <Trophy size={14} className="text-amber-400" />
            Ranking Global
          </span>
          <span className="text-[10px] text-text-secondary">Top 3</span>
        </div>

        <div className="space-y-2">
          {ranking.map((u) => (
            <div
              key={u.pos}
              className={`flex items-center justify-between p-2.5 rounded-xl border text-xs ${
                u.me
                  ? 'bg-neon-blue/10 border-neon-blue/40'
                  : 'bg-background border-surface-light'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="font-mono tabular-nums font-bold text-text-secondary w-4">
                  #{u.pos}
                </span>
                <div className="min-w-0">
                  <div className="font-semibold text-text-primary truncate">{u.name}</div>
                  <div className="text-[10px] text-text-secondary">
                    Nível {u.lvl} · {u.planet}
                  </div>
                </div>
              </div>
              <span className="font-mono tabular-nums font-bold text-neon-blue shrink-0">
                {u.pts}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="p-3 rounded-xl bg-background border border-surface-light flex items-center gap-2.5 text-[11px] text-text-secondary">
        <Shield size={14} className="text-emerald-400 shrink-0" />
        <span>Cosméticos, molduras e selos desbloqueados apenas por consistência real.</span>
      </div>
    </div>
  );
}

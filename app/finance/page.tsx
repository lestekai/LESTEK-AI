'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BrainCircuit,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  Download,
  Eye,
  EyeOff,
  Lock,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { getUserEntitlements, isMonthWithinHistoryLimit } from '@/lib/plans';
import { generateAI } from '@/src/services/geminiService';
import { Header } from '@/components/Header';
import { BottomNav } from '@/components/BottomNav';
import {
  ALL_FINANCE_CATEGORIES,
  PAYMENT_METHOD_LABELS,
  calculateFinanceSnapshot,
  exportTransactionsToCSV,
  formatBRL,
  formatMonthLabel,
  getMonthKey,
} from '@/lib/financeUtils';
import { FinanceSmartEntry } from '@/components/finance/FinanceSmartEntry';
import { FinanceCardsAndRecurring } from '@/components/finance/FinanceCardsAndRecurring';
import {
  FinanceImportExportSection,
  FinancePlanningSection,
} from '@/components/finance/FinancePlanningAndImport';

type FinanceTab = 'overview' | 'cards' | 'planning' | 'import';

export default function FinancePage() {
  const {
    profile,
    showPremiumModal,
    transactions,
    financeCards,
    financeRecurring,
    paidRecurringMonths,
    financeBoxes,
    financePrivacyMode,
    toggleFinancePrivacyMode,
    removeTransaction,
  } = useAppStore();

  const [activeTab, setActiveTab] = useState<FinanceTab>('overview');
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(() => getMonthKey());
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const [insight, setInsight] = useState('');
  const [loadingInsight, setLoadingInsight] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const entitlements = getUserEntitlements(profile);
  const canUseFinanceAI = entitlements.canUseFinanceAI;

  const snapshot = useMemo(
    () =>
      calculateFinanceSnapshot({
        transactions,
        recurring: financeRecurring,
        paidRecurringMonths,
        boxes: financeBoxes,
        selectedMonthKey,
      }),
    [transactions, financeRecurring, paidRecurringMonths, financeBoxes, selectedMonthKey]
  );

  const shiftMonth = (delta: number) => {
    const [y, m] = selectedMonthKey.split('-').map(Number);
    const next = new Date(y, (m || 1) - 1 + delta, 1);
    const nextKey = getMonthKey(next);
    if (delta < 0 && !isMonthWithinHistoryLimit(nextKey, entitlements)) {
      showPremiumModal(
        `O Plano Base mantém histórico financeiro de ${entitlements.historyDaysLimit} dias. Assine o Evolux Orbit (R$ 9/ano) para consultar meses anteriores.`
      );
      return;
    }
    setSelectedMonthKey(nextKey);
  };

  const filteredMonthTransactions = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return snapshot.monthTransactions
      .filter((tx) => {
        if (categoryFilter !== 'all' && (tx.category || 'Outros') !== categoryFilter) {
          return false;
        }
        if (term) {
          return (
            tx.description.toLowerCase().includes(term) ||
            (tx.category || '').toLowerCase().includes(term)
          );
        }
        return true;
      })
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }, [snapshot.monthTransactions, searchTerm, categoryFilter]);

  const generateInsight = async () => {
    if (!canUseFinanceAI) {
      showPremiumModal(
        'Análise e Insights Financeiros IA são exclusivos do plano Evolux Nova (R$ 29/ano) ou Infinite.'
      );
      return;
    }
    if (transactions.length === 0) return;

    setLoadingInsight(true);
    try {
      const txData = snapshot.monthTransactions
        .slice(0, 15)
        .map((t) => `${t.type === 'income' ? '+' : '-'}${t.amount} (${t.description} · ${t.category || 'Outros'})`)
        .join(', ');

      const data = await generateAI({
        prompt: `Analise as finanças do mês ${selectedMonthKey}: Saldo atual R$ ${snapshot.currentBalance.toFixed(
          2
        )}, Saldo livre real R$ ${snapshot.freeToSpend.toFixed(
          2
        )}, Guardado em caixinhas R$ ${snapshot.totalInBoxes.toFixed(
          2
        )}, Contas pendentes R$ ${snapshot.pendingRecurringExpense.toFixed(
          2
        )}. Lançamentos: ${txData || 'sem lançamentos no mês'}. Dê 2 frases objetivas e práticas em português para melhorar o fluxo financeiro.`,
        model: 'gemini-4-hydrogen',
      });

      setInsight(data.text || 'Insight não disponível no momento.');
    } catch {
      setInsight('Erro ao gerar análise financeira. Tente novamente.');
    } finally {
      setLoadingInsight(false);
    }
  };

  const cardNameMap = useMemo(
    () => new Map(financeCards.map((c) => [c.id, c.name])),
    [financeCards]
  );

  return (
    <div className="min-h-[100dvh] bg-background pb-safe-nav overflow-x-clip">
      <Header title="Finanças IA" subtitle="Controle de fluxo, cartões e metas" />

      <main className="px-4 sm:px-6 pt-4 space-y-6 max-w-5xl mx-auto">
        {/* Top Utility Strip: Month Nav + Sync + Privacy + Quick Export */}
        <div data-tour="finance-utilities" className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-surface border border-surface-light rounded-xl p-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Mês anterior"
              className="w-9 h-9 rounded-lg flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-background transition-colors cursor-pointer"
            >
              <ChevronLeft size={16} />
            </button>
            <div className="px-3 flex items-center gap-1.5 text-xs font-bold text-text-primary capitalize font-mono tabular-nums">
              <Calendar size={14} className="text-neon-blue" />
              <span>{formatMonthLabel(selectedMonthKey)}</span>
            </div>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Próximo mês"
              className="w-9 h-9 rounded-lg flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-background transition-colors cursor-pointer"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`text-xs font-medium flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-surface border border-surface-light ${
                isOnline ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {isOnline ? <Cloud size={14} /> : <CloudOff size={14} />}
              <span className="hidden sm:inline">{isOnline ? 'Nuvem ativa' : 'Modo Offline'}</span>
            </span>

            <button
              type="button"
              onClick={toggleFinancePrivacyMode}
              aria-label={financePrivacyMode ? 'Mostrar valores' : 'Ocultar valores'}
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-surface border border-surface-light text-xs font-semibold text-text-secondary hover:text-text-primary flex items-center gap-1.5 cursor-pointer"
            >
              {financePrivacyMode ? <EyeOff size={14} /> : <Eye size={14} />}
              <span className="hidden sm:inline">
                {financePrivacyMode ? 'Mostrar' : 'Ocultar'}
              </span>
            </button>

            <button
              type="button"
              disabled={entitlements.canUseFinanceImportExport && transactions.length === 0}
              onClick={() => {
                if (!entitlements.canUseFinanceImportExport) {
                  showPremiumModal(
                    'A exportação CSV e importação de extratos OFX/CSV estão disponíveis a partir do Evolux Orbit (R$ 9/ano).'
                  );
                  return;
                }
                exportTransactionsToCSV(transactions, financeCards);
              }}
              aria-label="Exportar CSV"
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-surface border border-surface-light text-xs font-semibold text-text-secondary hover:text-text-primary disabled:opacity-45 flex items-center gap-1.5 cursor-pointer"
            >
              <Download size={14} className="text-emerald-400" />
              <span className="hidden sm:inline">Exportar</span>
              {!entitlements.canUseFinanceImportExport && (
                <Lock size={11} className="text-text-secondary shrink-0" />
              )}
            </button>
          </div>
        </div>

        {/* Hero KPI Row: Saldo Livre + Saldo Atual + Receitas + Despesas */}
        <section data-tour="finance-hero" className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Saldo Livre para Gastar (Primary Hero Card) */}
          <div className="sm:col-span-2 bg-surface border border-neon-blue/35 p-5 rounded-2xl relative overflow-hidden flex flex-col justify-between gap-3 box-glow-blue">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-neon-blue">
                  Saldo Livre para Gastar
                </p>
                <h2
                  className={`text-3xl font-display font-bold font-mono tabular-nums mt-1 ${
                    snapshot.freeToSpend >= 0 ? 'text-text-primary' : 'text-red-400'
                  }`}
                >
                  {formatBRL(snapshot.freeToSpend, financePrivacyMode)}
                </h2>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-text-secondary">Saldo em conta</p>
                <p className="text-sm font-bold font-mono tabular-nums text-text-primary">
                  {formatBRL(snapshot.currentBalance, financePrivacyMode)}
                </p>
              </div>
            </div>

            <div className="pt-2.5 border-t border-surface-light flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-text-secondary font-mono tabular-nums">
              <span>
                Fixas pendentes: -{formatBRL(snapshot.pendingRecurringExpense, financePrivacyMode)}
              </span>
              <span>
                Crédito mês: -{formatBRL(snapshot.unpaidCreditThisMonth, financePrivacyMode)}
              </span>
              <span>
                Caixinhas: -{formatBRL(snapshot.totalInBoxes, financePrivacyMode)}
              </span>
            </div>
          </div>

          <div className="bg-surface border border-surface-light p-5 rounded-2xl flex flex-col justify-between">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                <TrendingUp size={14} className="text-emerald-400" />
              </div>
              <span className="text-xs font-semibold text-text-secondary">Receitas no mês</span>
            </div>
            <p className="text-2xl font-bold font-mono tabular-nums text-emerald-400 mt-3">
              {formatBRL(snapshot.monthIncome, financePrivacyMode)}
            </p>
          </div>

          <div className="bg-surface border border-surface-light p-5 rounded-2xl flex flex-col justify-between">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-neon-pink/10 flex items-center justify-center">
                <TrendingDown size={14} className="text-neon-pink" />
              </div>
              <span className="text-xs font-semibold text-text-secondary">Despesas no mês</span>
            </div>
            <p className="text-2xl font-bold font-mono tabular-nums text-neon-pink mt-3">
              {formatBRL(snapshot.monthExpense, financePrivacyMode)}
            </p>
          </div>
        </section>

        {/* Segmented Workspace Navigation */}
        <div data-tour="finance-tabs" className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-surface border border-surface-light rounded-xl">
          {(
            [
              { id: 'overview', label: 'Visão Geral', locked: false, reason: '' },
              { id: 'cards', label: 'Cartões & Fixas', locked: false, reason: '' },
              {
                id: 'planning',
                label: 'Envelopes & Caixinhas',
                locked: !entitlements.canUseFinancePlanning,
                reason:
                  'Envelopes de orçamento e Caixinhas de reserva estão disponíveis a partir do Evolux Orbit (R$ 9/ano).',
              },
              {
                id: 'import',
                label: 'Importar / Exportar',
                locked: !entitlements.canUseFinanceImportExport,
                reason:
                  'A importação inteligente OFX/CSV e exportação completa estão disponíveis a partir do Evolux Orbit (R$ 9/ano).',
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                if (tab.locked) {
                  showPremiumModal(tab.reason);
                  return;
                }
                setActiveTab(tab.id);
              }}
              className={`min-h-[40px] px-3 rounded-lg text-xs font-bold transition-colors whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-neon-blue text-black'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              <span className="truncate">{tab.label}</span>
              {tab.locked && <Lock size={11} className="shrink-0 opacity-75" />}
            </button>
          ))}
        </div>

        {/* TAB 1: Overview (Fast Smart Entry + AI Coach + Transactions) */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div data-tour="finance-smart-entry">
              <FinanceSmartEntry cards={financeCards} />
            </div>

            {/* AI Coach Insight Card */}
            <section data-tour="finance-ai-insight" className="bg-surface p-5 rounded-2xl border border-surface-light space-y-3">
              <div className="flex flex-wrap justify-between items-center gap-3">
                <h3 className="font-bold flex items-center gap-2 text-sm text-text-primary">
                  <BrainCircuit size={17} className="text-neon-purple" />
                  <span>Análise Financeira IA</span>
                </h3>
                <button
                  type="button"
                  onClick={generateInsight}
                  disabled={loadingInsight || transactions.length === 0}
                  className="min-h-[36px] text-xs font-bold bg-background border border-surface-light text-text-primary px-3.5 py-1.5 rounded-lg hover:border-neon-purple/50 transition-colors disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                >
                  <span>{loadingInsight ? 'Analisando...' : 'Gerar diagnóstico'}</span>
                  {!canUseFinanceAI && <Lock size={12} className="text-text-secondary" />}
                </button>
              </div>
              <p className="text-sm text-text-secondary leading-relaxed">
                {insight ||
                  (transactions.length === 0
                    ? 'Registre suas primeiras movimentações para receber diagnósticos práticos de fluxo e orçamento.'
                    : 'Clique em "Gerar diagnóstico" para analisar gastos do mês, contas pendentes e margem de reserva.')}
              </p>
            </section>

            {/* Transactions History with Search & Category Filter */}
            <section className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-baseline gap-2">
                  <h3 className="font-bold text-text-primary">
                    Movimentações ({formatMonthLabel(selectedMonthKey)})
                  </h3>
                  <span className="text-xs font-mono tabular-nums text-text-secondary">
                    {filteredMonthTransactions.length} registro(s)
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1 sm:w-52">
                    <Search
                      size={14}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary pointer-events-none"
                    />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Buscar..."
                      className="w-full h-9 bg-surface border border-surface-light rounded-lg pl-8 pr-3 text-xs text-text-primary focus:outline-none focus:border-neon-blue"
                    />
                  </div>
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    aria-label="Filtrar por categoria"
                    className="h-9 bg-surface border border-surface-light rounded-lg px-2.5 text-xs text-text-primary focus:outline-none focus:border-neon-blue"
                  >
                    <option value="all">Todas categorias</option>
                    {ALL_FINANCE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {filteredMonthTransactions.length === 0 ? (
                <div className="py-10 text-center border border-surface-light border-dashed rounded-2xl bg-surface/40">
                  <Activity size={24} className="mx-auto text-text-secondary/50 mb-2" />
                  <p className="text-sm text-text-secondary">
                    Nenhum lançamento encontrado para este mês ou filtro.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredMonthTransactions.map((tx) => {
                    const methodLabel = tx.paymentMethod
                      ? PAYMENT_METHOD_LABELS[tx.paymentMethod]
                      : 'PIX';
                    const cardLabel = tx.cardId ? cardNameMap.get(tx.cardId) : '';
                    return (
                      <div
                        key={tx.id}
                        className="flex justify-between items-center p-3.5 sm:p-4 bg-surface rounded-2xl border border-surface-light gap-3"
                      >
                        <div className="flex gap-3.5 items-center min-w-0">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                              tx.type === 'income' ? 'bg-emerald-500/10' : 'bg-neon-pink/10'
                            }`}
                          >
                            {tx.type === 'income' ? (
                              <TrendingUp size={16} className="text-emerald-400" />
                            ) : (
                              <TrendingDown size={16} className="text-neon-pink" />
                            )}
                          </div>

                          <div className="min-w-0">
                            <p className="font-bold text-text-primary text-sm truncate">
                              {tx.description}
                            </p>
                            <div className="text-xs text-text-secondary mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono tabular-nums">
                              <span>{tx.date.split('-').reverse().join('/')}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-sans">{tx.category || 'Outros'}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-sans">
                                {methodLabel}
                                {cardLabel ? ` (${cardLabel})` : ''}
                              </span>
                              {tx.isPaid === false && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-sans text-amber-400">Fatura aberta</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span
                            className={`font-mono tabular-nums font-bold text-sm ${
                              tx.type === 'income' ? 'text-emerald-400' : 'text-neon-pink'
                            }`}
                          >
                            {tx.type === 'income' ? '+' : '-'}
                            {formatBRL(tx.amount, financePrivacyMode)}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeTransaction(tx.id)}
                            aria-label={`Excluir ${tx.description}`}
                            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-text-secondary hover:text-red-400 hover:bg-background transition-colors cursor-pointer"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: Credit Cards & Recurring Bills */}
        {activeTab === 'cards' && (
          <FinanceCardsAndRecurring
            selectedMonthKey={selectedMonthKey}
            privacyMode={financePrivacyMode}
          />
        )}

        {/* TAB 3: Budgets (Envelopes) & Virtual Savings Boxes (Caixinhas) */}
        {activeTab === 'planning' && (
          <FinancePlanningSection
            selectedMonthKey={selectedMonthKey}
            privacyMode={financePrivacyMode}
          />
        )}

        {/* TAB 4: OFX / CSV Smart Import & Free Export */}
        {activeTab === 'import' && (
          <FinanceImportExportSection privacyMode={financePrivacyMode} />
        )}
      </main>

      <BottomNav />
    </div>
  );
}

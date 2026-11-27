'use client';

import { useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Lock,
  Plus,
  Repeat,
  Trash2,
} from 'lucide-react';
import { PaymentMethod, useAppStore } from '@/lib/store';
import { getUserEntitlements } from '@/lib/plans';
import {
  EXPENSE_CATEGORIES,
  PAYMENT_METHOD_LABELS,
  calculateFutureProjection,
  formatBRL,
  getMonthKey,
} from '@/lib/financeUtils';

const CARD_COLORS = [
  { id: '#8b5cf6', label: 'Roxo' },
  { id: '#00d2ff', label: 'Ciano' },
  { id: '#f59e0b', label: 'Ouro' },
  { id: '#10b981', label: 'Esmeralda' },
];

export function FinanceCardsAndRecurring({
  selectedMonthKey,
  privacyMode,
}: {
  selectedMonthKey: string;
  privacyMode: boolean;
}) {
  const {
    profile,
    showPremiumModal,
    transactions,
    financeCards,
    financeRecurring,
    paidRecurringMonths,
    addFinanceCard,
    removeFinanceCard,
    markCardMonthPaid,
    addFinanceRecurring,
    removeFinanceRecurring,
    confirmRecurringForMonth,
  } = useAppStore();

  const entitlements = getUserEntitlements(profile);
  const reachedCardLimit =
    entitlements.maxFinanceCards !== Infinity &&
    financeCards.length >= entitlements.maxFinanceCards;
  const reachedRecurringLimit =
    entitlements.maxFinanceRecurring !== Infinity &&
    financeRecurring.length >= entitlements.maxFinanceRecurring;

  // Add card form
  const [showCardForm, setShowCardForm] = useState(false);
  const [cardName, setCardName] = useState('');
  const [cardLimit, setCardLimit] = useState('');
  const [closingDay, setClosingDay] = useState('5');
  const [dueDay, setDueDay] = useState('12');
  const [cardColor, setCardColor] = useState(CARD_COLORS[0].id);

  // Add recurring form
  const [showRecForm, setShowRecForm] = useState(false);
  const [recTitle, setRecTitle] = useState('');
  const [recAmount, setRecAmount] = useState('');
  const [recCategory, setRecCategory] = useState<string>('Moradia');
  const [recDueDay, setRecDueDay] = useState('10');
  const [recMethod, setRecMethod] = useState<PaymentMethod>('pix');

  const currentMonth = getMonthKey();
  const paidIdsThisMonth = paidRecurringMonths[currentMonth] || [];
  const projection = calculateFutureProjection(transactions, financeRecurring, 6);
  const maxProj = Math.max(1, ...projection.map((p) => p.total));

  const handleAddCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (reachedCardLimit) {
      showPremiumModal(
        `O Plano Base permite ${entitlements.maxFinanceCards} cartão de crédito. Assine o Evolux Orbit (R$ 9/ano) para cartões ilimitados.`
      );
      return;
    }
    const numLimit = parseFloat(cardLimit.replace(/\./g, '').replace(',', '.')) || 0;
    if (!cardName.trim() || numLimit <= 0) return;

    addFinanceCard({
      name: cardName.trim(),
      limit: numLimit,
      closingDay: Math.min(28, Math.max(1, parseInt(closingDay, 10) || 5)),
      dueDay: Math.min(28, Math.max(1, parseInt(dueDay, 10) || 12)),
      color: cardColor,
    });
    setCardName('');
    setCardLimit('');
    setShowCardForm(false);
  };

  const handleAddRecurring = (e: React.FormEvent) => {
    e.preventDefault();
    if (reachedRecurringLimit) {
      showPremiumModal(
        `O Plano Base permite até ${entitlements.maxFinanceRecurring} contas fixas. Assine o Evolux Orbit (R$ 9/ano) para contas ilimitadas.`
      );
      return;
    }
    const numAmt = parseFloat(recAmount.replace(/\./g, '').replace(',', '.')) || 0;
    if (!recTitle.trim() || numAmt <= 0) return;

    addFinanceRecurring({
      title: recTitle.trim(),
      amount: numAmt,
      type: 'expense',
      category: recCategory,
      dueDay: Math.min(28, Math.max(1, parseInt(recDueDay, 10) || 10)),
      paymentMethod: recMethod,
    });
    setRecTitle('');
    setRecAmount('');
    setShowRecForm(false);
  };

  return (
    <div className="space-y-6">
      {/* 1. Credit Cards & Real Limit */}
      <section className="bg-surface border border-surface-light rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-text-primary flex items-center gap-2">
              <CreditCard size={16} className="text-neon-blue" />
              Cartões de Crédito e Limite Real
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Acompanha compras à vista e todas as parcelas futuras comprometidas no limite.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!showCardForm && reachedCardLimit) {
                showPremiumModal(
                  `O Plano Base permite ${entitlements.maxFinanceCards} cartão de crédito. Assine o Evolux Orbit (R$ 9/ano) para cartões ilimitados.`
                );
                return;
              }
              setShowCardForm((p) => !p);
            }}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-background border border-surface-light hover:border-neon-blue/50 text-xs font-semibold text-text-primary flex items-center gap-1.5 cursor-pointer"
          >
            <Plus size={14} className="text-neon-blue" />
            <span>Novo cartão</span>
            {reachedCardLimit && <Lock size={11} className="text-text-secondary" />}
          </button>
        </div>

        {showCardForm && (
          <form
            onSubmit={handleAddCard}
            className="p-4 rounded-xl bg-background border border-surface-light space-y-3"
          >
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] text-text-secondary block mb-1">Nome do cartão</label>
                <input
                  type="text"
                  placeholder="Ex: Nubank, Itaú Platinum"
                  value={cardName}
                  onChange={(e) => setCardName(e.target.value)}
                  className="w-full h-10 bg-surface border border-surface-light rounded-lg px-3 text-xs text-text-primary"
                  required
                />
              </div>
              <div>
                <label className="text-[11px] text-text-secondary block mb-1">Limite total (R$)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="3000"
                  value={cardLimit}
                  onChange={(e) => setCardLimit(e.target.value)}
                  className="w-full h-10 bg-surface border border-surface-light rounded-lg px-3 text-xs font-mono text-text-primary"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] text-text-secondary block mb-1">Dia fechamento</label>
                <input
                  type="number"
                  min={1}
                  max={28}
                  value={closingDay}
                  onChange={(e) => setClosingDay(e.target.value)}
                  className="w-full h-10 bg-surface border border-surface-light rounded-lg px-3 text-xs font-mono text-text-primary"
                />
              </div>
              <div>
                <label className="text-[11px] text-text-secondary block mb-1">Dia vencimento</label>
                <input
                  type="number"
                  min={1}
                  max={28}
                  value={dueDay}
                  onChange={(e) => setDueDay(e.target.value)}
                  className="w-full h-10 bg-surface border border-surface-light rounded-lg px-3 text-xs font-mono text-text-primary"
                />
              </div>
              <div>
                <label className="text-[11px] text-text-secondary block mb-1">Cor</label>
                <select
                  value={cardColor}
                  onChange={(e) => setCardColor(e.target.value)}
                  className="w-full h-10 bg-surface border border-surface-light rounded-lg px-2 text-xs text-text-primary"
                >
                  {CARD_COLORS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCardForm(false)}
                className="px-3 py-2 text-xs text-text-secondary hover:text-text-primary cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-neon-blue text-black font-bold text-xs cursor-pointer"
              >
                Salvar cartão
              </button>
            </div>
          </form>
        )}

        {financeCards.length === 0 ? (
          <div className="p-6 rounded-xl bg-background border border-surface-light border-dashed text-center text-xs text-text-secondary">
            Nenhum cartão cadastrado. Adicione seu cartão para calcular limite real e faturas mensais.
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-4">
            {financeCards.map((card) => {
              const unpaidCommitted = transactions
                .filter(
                  (tx) =>
                    tx.cardId === card.id &&
                    tx.type === 'expense' &&
                    tx.isPaid === false
                )
                .reduce((acc, tx) => acc + tx.amount, 0);

              const monthInvoice = transactions
                .filter(
                  (tx) =>
                    tx.cardId === card.id &&
                    tx.type === 'expense' &&
                    tx.date.startsWith(selectedMonthKey) &&
                    tx.isPaid === false
                )
                .reduce((acc, tx) => acc + tx.amount, 0);

              const available = Math.max(0, card.limit - unpaidCommitted);
              const usedPct = card.limit > 0 ? Math.min(100, (unpaidCommitted / card.limit) * 100) : 0;

              return (
                <div
                  key={card.id}
                  className="p-4 rounded-xl bg-background border border-surface-light space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: card.color }}
                        />
                        <h3 className="text-sm font-bold text-text-primary">{card.name}</h3>
                      </div>
                      <p className="text-[11px] text-text-secondary font-mono tabular-nums mt-0.5">
                        Fecha dia {card.closingDay} · Vence dia {card.dueDay}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFinanceCard(card.id)}
                      aria-label={`Remover cartão ${card.name}`}
                      className="p-1.5 text-text-secondary hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <div className="text-[11px] text-text-secondary">Fatura ({selectedMonthKey})</div>
                      <div className="font-mono tabular-nums font-bold text-neon-pink">
                        {formatBRL(monthInvoice, privacyMode)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-text-secondary">Limite disponível</div>
                      <div className="font-mono tabular-nums font-bold text-emerald-400">
                        {formatBRL(available, privacyMode)}
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] text-text-secondary font-mono tabular-nums mb-1">
                      <span>Comprometido: {formatBRL(unpaidCommitted, privacyMode)}</span>
                      <span>{Math.round(usedPct)}% de {formatBRL(card.limit, privacyMode)}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-surface overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          usedPct >= 85 ? 'bg-red-500' : usedPct >= 60 ? 'bg-amber-400' : 'bg-neon-blue'
                        }`}
                        style={{ width: `${usedPct}%` }}
                      />
                    </div>
                  </div>

                  {monthInvoice > 0 && (
                    <button
                      type="button"
                      onClick={() => markCardMonthPaid(card.id, selectedMonthKey)}
                      className="w-full min-h-[38px] rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold hover:bg-emerald-500/25 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 size={14} />
                      <span>Confirmar pagamento da fatura</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. 6-Month Future Installments & Committed Budget Projection */}
      <section className="bg-surface border border-surface-light rounded-2xl p-5 space-y-4">
        <div>
          <h2 className="text-sm font-bold text-text-primary flex items-center gap-2">
            <CalendarClock size={16} className="text-neon-purple" />
            Projeção de Faturas e Compromissos (Próximos 6 Meses)
          </h2>
          <p className="text-xs text-text-secondary mt-0.5">
            Soma automática de parcelas futuras no crédito e contas fixas recorrentes já previstas.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 pt-2">
          {projection.map((item) => {
            const heightPct = Math.max(8, Math.round((item.total / maxProj) * 100));
            return (
              <div
                key={item.monthKey}
                className="p-3 rounded-xl bg-background border border-surface-light flex flex-col justify-between gap-2"
              >
                <div className="text-[11px] font-semibold text-text-secondary capitalize">
                  {item.label}
                </div>
                <div className="h-16 flex items-end">
                  <div
                    className="w-full rounded-md bg-gradient-neon transition-all"
                    style={{ height: item.total > 0 ? `${heightPct}%` : '4px', opacity: item.total > 0 ? 1 : 0.25 }}
                  />
                </div>
                <div>
                  <div className="text-xs font-bold font-mono tabular-nums text-text-primary">
                    {formatBRL(item.total, privacyMode)}
                  </div>
                  {item.installments > 0 && (
                    <div className="text-[10px] text-neon-blue font-mono tabular-nums">
                      Parc: {formatBRL(item.installments, privacyMode)}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Recurring Bills & Subscriptions */}
      <section className="bg-surface border border-surface-light rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-text-primary flex items-center gap-2">
              <Repeat size={16} className="text-amber-400" />
              Contas Fixas e Assinaturas Mensais
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Contas pendentes do mês atual são descontadas automaticamente do seu Saldo Livre.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!showRecForm && reachedRecurringLimit) {
                showPremiumModal(
                  `O Plano Base permite até ${entitlements.maxFinanceRecurring} contas fixas. Assine o Evolux Orbit (R$ 9/ano) para contas ilimitadas.`
                );
                return;
              }
              setShowRecForm((p) => !p);
            }}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-background border border-surface-light hover:border-amber-400/50 text-xs font-semibold text-text-primary flex items-center gap-1.5 cursor-pointer"
          >
            <Plus size={14} className="text-amber-400" />
            <span>Nova conta fixa</span>
            {reachedRecurringLimit && <Lock size={11} className="text-text-secondary" />}
          </button>
        </div>

        {showRecForm && (
          <form
            onSubmit={handleAddRecurring}
            className="p-4 rounded-xl bg-background border border-surface-light space-y-3"
          >
            <div className="grid sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="text-[11px] text-text-secondary block mb-1">Nome da conta / assinatura</label>
                <input
                  type="text"
                  placeholder="Ex: Aluguel, Internet, Academia, Streaming"
                  value={recTitle}
                  onChange={(e) => setRecTitle(e.target.value)}
                  className="w-full h-10 bg-surface border border-surface-light rounded-lg px-3 text-xs text-text-primary"
                  required
                />
              </div>
              <div>
                <label className="text-[11px] text-text-secondary block mb-1">Valor mensal (R$)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="120,00"
                  value={recAmount}
                  onChange={(e) => setRecAmount(e.target.value)}
                  className="w-full h-10 bg-surface border border-surface-light rounded-lg px-3 text-xs font-mono text-text-primary"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] text-text-secondary block mb-1">Categoria</label>
                <select
                  value={recCategory}
                  onChange={(e) => setRecCategory(e.target.value)}
                  className="w-full h-10 bg-surface border border-surface-light rounded-lg px-2 text-xs text-text-primary"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] text-text-secondary block mb-1">Dia vencimento</label>
                <input
                  type="number"
                  min={1}
                  max={28}
                  value={recDueDay}
                  onChange={(e) => setRecDueDay(e.target.value)}
                  className="w-full h-10 bg-surface border border-surface-light rounded-lg px-3 text-xs font-mono text-text-primary"
                />
              </div>
              <div>
                <label className="text-[11px] text-text-secondary block mb-1">Forma</label>
                <select
                  value={recMethod}
                  onChange={(e) => setRecMethod(e.target.value as PaymentMethod)}
                  className="w-full h-10 bg-surface border border-surface-light rounded-lg px-2 text-xs text-text-primary"
                >
                  {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => (
                    <option key={m} value={m}>
                      {PAYMENT_METHOD_LABELS[m]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRecForm(false)}
                className="px-3 py-2 text-xs text-text-secondary hover:text-text-primary cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-amber-400 text-black font-bold text-xs cursor-pointer"
              >
                Salvar conta fixa
              </button>
            </div>
          </form>
        )}

        {financeRecurring.length === 0 ? (
          <div className="p-6 rounded-xl bg-background border border-surface-light border-dashed text-center text-xs text-text-secondary">
            Nenhuma conta recorrente cadastrada. Cadastre aluguel, internet e assinaturas para prever seu saldo livre.
          </div>
        ) : (
          <div className="space-y-2">
            {financeRecurring.map((bill) => {
              const isPaidThisMonth = paidIdsThisMonth.includes(bill.id);
              return (
                <div
                  key={bill.id}
                  className="p-3.5 rounded-xl bg-background border border-surface-light flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-text-primary truncate">{bill.title}</div>
                    <div className="text-[11px] text-text-secondary font-mono tabular-nums">
                      Dia {bill.dueDay} · {bill.category} · {PAYMENT_METHOD_LABELS[bill.paymentMethod]}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-sm font-bold font-mono tabular-nums text-neon-pink">
                      {formatBRL(bill.amount, privacyMode)}
                    </span>

                    {isPaidThisMonth ? (
                      <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 size={14} /> Pago este mês
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => confirmRecurringForMonth(bill, currentMonth)}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-neon-blue text-black text-xs font-bold hover:bg-neon-blue/90 transition-colors cursor-pointer"
                      >
                        Confirmar pago
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => removeFinanceRecurring(bill.id)}
                      aria-label={`Remover ${bill.title}`}
                      className="p-1.5 text-text-secondary hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

'use client';

import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FolderKanban,
  PiggyBank,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { Transaction, useAppStore } from '@/lib/store';
import {
  EXPENSE_CATEGORIES,
  ParsedImportRow,
  buildImportCandidates,
  exportTransactionsToCSV,
  formatBRL,
  parseCSV,
  parseOFX,
} from '@/lib/financeUtils';

export function FinancePlanningSection({
  selectedMonthKey,
  privacyMode,
}: {
  selectedMonthKey: string;
  privacyMode: boolean;
}) {
  const {
    transactions,
    financeBudgets,
    financeBoxes,
    upsertFinanceBudget,
    removeFinanceBudget,
    addFinanceBox,
    updateFinanceBoxAmount,
    removeFinanceBox,
  } = useAppStore();

  // Budget Envelope form
  const [showBudgetForm, setShowBudgetForm] = useState(false);
  const [budgetCat, setBudgetCat] = useState<string>('Alimentação');
  const [budgetLimit, setBudgetLimit] = useState('');

  // Savings Box ("Caixinha") form
  const [showBoxForm, setShowBoxForm] = useState(false);
  const [boxName, setBoxName] = useState('');
  const [boxTarget, setBoxTarget] = useState('');
  const [boxInitial, setBoxInitial] = useState('');
  const [boxDeltaInputs, setBoxDeltaInputs] = useState<Record<string, string>>({});

  const monthExpenses = transactions.filter(
    (tx) => tx.type === 'expense' && tx.date.startsWith(selectedMonthKey)
  );

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const limitNum = parseFloat(budgetLimit.replace(/\./g, '').replace(',', '.')) || 0;
    if (!budgetCat || limitNum <= 0) return;
    upsertFinanceBudget(budgetCat, limitNum);
    setBudgetLimit('');
    setShowBudgetForm(false);
  };

  const handleCreateBox = (e: React.FormEvent) => {
    e.preventDefault();
    const targetNum = parseFloat(boxTarget.replace(/\./g, '').replace(',', '.')) || 0;
    const initNum = parseFloat(boxInitial.replace(/\./g, '').replace(',', '.')) || 0;
    if (!boxName.trim() || targetNum <= 0) return;
    addFinanceBox({
      name: boxName.trim(),
      targetAmount: targetNum,
      savedAmount: Math.max(0, initNum),
    });
    setBoxName('');
    setBoxTarget('');
    setBoxInitial('');
    setShowBoxForm(false);
  };

  const handleBoxMove = (boxId: string, sign: 1 | -1) => {
    const raw = boxDeltaInputs[boxId] || '50';
    const val = parseFloat(raw.replace(/\./g, '').replace(',', '.')) || 0;
    if (val <= 0) return;
    updateFinanceBoxAmount(boxId, sign * val);
    setBoxDeltaInputs((prev) => ({ ...prev, [boxId]: '' }));
  };

  return (
    <div className="space-y-6">
      {/* 1. Category Budgets (Envelopes) */}
      <section className="bg-surface border border-surface-light rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-text-primary flex items-center gap-2">
              <FolderKanban size={16} className="text-neon-blue" />
              Orçamento por Categorias (Envelopes)
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Defina tetos mensais por área e receba alerta visual ao se aproximar do limite.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowBudgetForm((p) => !p)}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-background border border-surface-light hover:border-neon-blue/50 text-xs font-semibold text-text-primary flex items-center gap-1.5 cursor-pointer"
          >
            <Plus size={14} className="text-neon-blue" />
            <span>Definir teto</span>
          </button>
        </div>

        {showBudgetForm && (
          <form
            onSubmit={handleSaveBudget}
            className="p-4 rounded-xl bg-background border border-surface-light grid sm:grid-cols-3 gap-3 items-end"
          >
            <div>
              <label className="text-[11px] text-text-secondary block mb-1">Categoria</label>
              <select
                value={budgetCat}
                onChange={(e) => setBudgetCat(e.target.value)}
                className="w-full h-10 bg-surface border border-surface-light rounded-lg px-3 text-xs text-text-primary"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] text-text-secondary block mb-1">Teto mensal (R$)</label>
              <input
                type="text"
                inputMode="decimal"
                placeholder="800,00"
                value={budgetLimit}
                onChange={(e) => setBudgetLimit(e.target.value)}
                className="w-full h-10 bg-surface border border-surface-light rounded-lg px-3 text-xs font-mono text-text-primary"
                required
              />
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 h-10 rounded-lg bg-neon-blue text-black font-bold text-xs cursor-pointer"
              >
                Salvar teto
              </button>
              <button
                type="button"
                onClick={() => setShowBudgetForm(false)}
                className="px-3 h-10 text-xs text-text-secondary hover:text-text-primary cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </form>
        )}

        {financeBudgets.length === 0 ? (
          <div className="p-6 rounded-xl bg-background border border-surface-light border-dashed text-center text-xs text-text-secondary">
            Nenhum envelope configurado. Crie tetos para Alimentação, Lazer ou Transporte para controlar excessos.
          </div>
        ) : (
          <div className="space-y-3">
            {financeBudgets.map((b) => {
              const spent = monthExpenses
                .filter((tx) => (tx.category || 'Outros') === b.category)
                .reduce((acc, tx) => acc + tx.amount, 0);
              const pct = b.limit > 0 ? Math.round((spent / b.limit) * 100) : 0;
              const isOver = pct >= 100;
              const isWarn = pct >= 80 && !isOver;

              return (
                <div
                  key={b.category}
                  className="p-4 rounded-xl bg-background border border-surface-light space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-text-primary">{b.category}</span>
                      {isOver && (
                        <span className="text-[11px] font-semibold text-red-400 flex items-center gap-1">
                          <AlertTriangle size={12} /> Limite excedido ({pct}%)
                        </span>
                      )}
                      {isWarn && (
                        <span className="text-[11px] font-semibold text-amber-400 flex items-center gap-1">
                          <AlertTriangle size={12} /> Atenção ({pct}%)
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-mono tabular-nums text-text-secondary">
                        <strong className="text-text-primary">
                          {formatBRL(spent, privacyMode)}
                        </strong>{' '}
                        / {formatBRL(b.limit, privacyMode)}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeFinanceBudget(b.category)}
                        aria-label={`Remover teto ${b.category}`}
                        className="p-1 text-text-secondary hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                  <div className="h-2 rounded-full bg-surface overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        isOver ? 'bg-red-500' : isWarn ? 'bg-amber-400' : 'bg-emerald-400'
                      }`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. Virtual Savings Boxes ("Caixinhas") */}
      <section className="bg-surface border border-surface-light rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-text-primary flex items-center gap-2">
              <PiggyBank size={16} className="text-emerald-400" />
              Metas e Caixinhas Virtuais
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Separe reservas (Emergência, Viagem) do Saldo Livre mesmo mantendo tudo na mesma conta.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowBoxForm((p) => !p)}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-background border border-surface-light hover:border-emerald-400/50 text-xs font-semibold text-text-primary flex items-center gap-1.5 cursor-pointer"
          >
            <Plus size={14} className="text-emerald-400" />
            <span>Nova caixinha</span>
          </button>
        </div>

        {showBoxForm && (
          <form
            onSubmit={handleCreateBox}
            className="p-4 rounded-xl bg-background border border-surface-light space-y-3"
          >
            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] text-text-secondary block mb-1">Nome da caixinha</label>
                <input
                  type="text"
                  placeholder="Ex: Reserva de Emergência"
                  value={boxName}
                  onChange={(e) => setBoxName(e.target.value)}
                  className="w-full h-10 bg-surface border border-surface-light rounded-lg px-3 text-xs text-text-primary"
                  required
                />
              </div>
              <div>
                <label className="text-[11px] text-text-secondary block mb-1">Meta (R$)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="5000"
                  value={boxTarget}
                  onChange={(e) => setBoxTarget(e.target.value)}
                  className="w-full h-10 bg-surface border border-surface-light rounded-lg px-3 text-xs font-mono text-text-primary"
                  required
                />
              </div>
              <div>
                <label className="text-[11px] text-text-secondary block mb-1">Guardado hoje (R$)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="0"
                  value={boxInitial}
                  onChange={(e) => setBoxInitial(e.target.value)}
                  className="w-full h-10 bg-surface border border-surface-light rounded-lg px-3 text-xs font-mono text-text-primary"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBoxForm(false)}
                className="px-3 py-2 text-xs text-text-secondary hover:text-text-primary cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-emerald-500 text-black font-bold text-xs cursor-pointer"
              >
                Criar caixinha
              </button>
            </div>
          </form>
        )}

        {financeBoxes.length === 0 ? (
          <div className="p-6 rounded-xl bg-background border border-surface-light border-dashed text-center text-xs text-text-secondary">
            Nenhuma caixinha criada ainda. Separe sua reserva para não gastar por impulso.
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-4">
            {financeBoxes.map((box) => {
              const pct =
                box.targetAmount > 0
                  ? Math.min(100, Math.round((box.savedAmount / box.targetAmount) * 100))
                  : 0;
              return (
                <div
                  key={box.id}
                  className="p-4 rounded-xl bg-background border border-surface-light space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-text-primary">{box.name}</h3>
                      <p className="text-xs font-mono tabular-nums text-emerald-400 font-bold mt-0.5">
                        {formatBRL(box.savedAmount, privacyMode)}{' '}
                        <span className="text-text-secondary font-normal">
                          de {formatBRL(box.targetAmount, privacyMode)} ({pct}%)
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFinanceBox(box.id)}
                      aria-label={`Remover caixinha ${box.name}`}
                      className="p-1 text-text-secondary hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  <div className="h-2 rounded-full bg-surface overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="R$ 50"
                      value={boxDeltaInputs[box.id] || ''}
                      onChange={(e) =>
                        setBoxDeltaInputs((prev) => ({ ...prev, [box.id]: e.target.value }))
                      }
                      className="w-24 h-9 bg-surface border border-surface-light rounded-lg px-2.5 text-xs font-mono text-text-primary"
                    />
                    <button
                      type="button"
                      onClick={() => handleBoxMove(box.id, 1)}
                      className="flex-1 h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold hover:bg-emerald-500/25 cursor-pointer"
                    >
                      + Guardar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBoxMove(box.id, -1)}
                      className="h-9 px-3 rounded-lg bg-surface border border-surface-light text-text-secondary hover:text-text-primary text-xs font-semibold cursor-pointer"
                    >
                      Resgatar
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

export function FinanceImportExportSection({ privacyMode }: { privacyMode: boolean }) {
  const { transactions, financeCards, addTransactionsBatch } = useAppStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [candidates, setCandidates] = useState<ParsedImportRow[]>([]);
  const [importFeedback, setImportFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportFeedback(null);

    try {
      const content = await file.text();
      const lowerName = file.name.toLowerCase();
      let parsed = [];

      if (lowerName.endsWith('.ofx') || content.includes('<OFX>') || content.includes('<STMTTRN>')) {
        parsed = parseOFX(content);
      } else {
        parsed = parseCSV(content);
      }

      if (parsed.length === 0) {
        setImportFeedback({
          type: 'error',
          text: 'Nenhuma transação reconhecida no arquivo. Envie um extrato .OFX ou .CSV padrão bancário.',
        });
        setCandidates([]);
        return;
      }

      const withDupCheck = buildImportCandidates(parsed, transactions);
      setCandidates(withDupCheck);
    } catch {
      setImportFeedback({
        type: 'error',
        text: 'Erro ao ler o arquivo. Verifique se o formato é OFX ou CSV válido.',
      });
    }
  };

  const toggleRow = (tempId: string) => {
    setCandidates((prev) =>
      prev.map((row) => (row.tempId === tempId ? { ...row, selected: !row.selected } : row))
    );
  };

  const confirmImport = () => {
    const selectedRows = candidates.filter((c) => c.selected);
    if (selectedRows.length === 0) return;

    const newTxs: Transaction[] = selectedRows.map((row) => ({
      id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      type: row.type,
      amount: row.amount,
      description: row.description,
      date: row.date,
      category: row.category,
      paymentMethod: 'debit',
      isPaid: true,
      externalRef: row.externalRef,
      source: 'import',
    }));

    addTransactionsBatch(newTxs);
    setImportFeedback({
      type: 'success',
      text: `${newTxs.length} lançamento(s) importado(s) com sucesso.`,
    });
    setCandidates([]);
  };

  const duplicatesCount = candidates.filter((c) => c.isDuplicate).length;
  const selectedCount = candidates.filter((c) => c.selected).length;

  return (
    <div className="space-y-6">
      {/* Smart Statement Importer */}
      <section className="bg-surface border border-surface-light rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-text-primary flex items-center gap-2">
              <FileSpreadsheet size={16} className="text-neon-blue" />
              Importação Inteligente de Extrato (OFX / CSV)
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Carregue o extrato do seu banco (Nubank, Inter, Itaú, C6). Lançamentos duplicados são detectados e desmarcados automaticamente.
            </p>
          </div>
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".ofx,.csv,.txt"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-neon-blue text-black font-bold text-xs flex items-center gap-2 hover:bg-neon-blue/90 transition-colors cursor-pointer"
            >
              <Upload size={15} />
              <span>Selecionar OFX ou CSV</span>
            </button>
          </div>
        </div>

        {importFeedback && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
              importFeedback.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-red-500/10 border-red-500/30 text-red-300'
            }`}
          >
            {importFeedback.type === 'success' ? (
              <CheckCircle2 size={15} className="shrink-0" />
            ) : (
              <AlertTriangle size={15} className="shrink-0" />
            )}
            <span>{importFeedback.text}</span>
          </div>
        )}

        {candidates.length > 0 && (
          <div className="space-y-3 pt-2 border-t border-surface-light">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-text-secondary">
                <strong className="text-text-primary">{candidates.length}</strong> transações lidas ·{' '}
                <strong className="text-amber-400">{duplicatesCount}</strong> possíveis duplicatas bloqueadas
              </span>
              <button
                type="button"
                onClick={confirmImport}
                disabled={selectedCount === 0}
                className="px-4 py-2 rounded-lg bg-emerald-500 text-black font-bold text-xs disabled:opacity-45 cursor-pointer"
              >
                Importar {selectedCount} selecionada(s)
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
              {candidates.map((row) => (
                <label
                  key={row.tempId}
                  className={`flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer text-xs ${
                    row.isDuplicate
                      ? 'bg-amber-500/5 border-amber-500/30'
                      : 'bg-background border-surface-light'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <input
                      type="checkbox"
                      checked={row.selected}
                      onChange={() => toggleRow(row.tempId)}
                      className="w-4 h-4 accent-neon-blue shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-text-primary truncate">{row.description}</div>
                      <div className="text-[11px] text-text-secondary font-mono tabular-nums">
                        {row.date.split('-').reverse().join('/')} · {row.category}
                        {row.isDuplicate && ' · Duplicata detectada'}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`font-mono tabular-nums font-bold shrink-0 ${
                      row.type === 'income' ? 'text-emerald-400' : 'text-neon-pink'
                    }`}
                  >
                    {row.type === 'income' ? '+' : '-'} {formatBRL(row.amount, privacyMode)}
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Free Data Export */}
      <section className="bg-surface border border-surface-light rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-lg">
          <h2 className="text-sm font-bold text-text-primary flex items-center gap-2">
            <Download size={16} className="text-emerald-400" />
            Exportação Livre em Planilha (CSV / Excel)
          </h2>
          <p className="text-xs text-text-secondary leading-relaxed">
            Seus dados financeiros pertencem a você. Baixe todo o histórico ({transactions.length}{' '}
            lançamentos) em formato compatível com Excel e Google Planilhas a qualquer momento.
          </p>
        </div>

        <button
          type="button"
          disabled={transactions.length === 0}
          onClick={() => exportTransactionsToCSV(transactions, financeCards)}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-background border border-surface-light hover:border-emerald-400/60 text-xs font-bold text-text-primary flex items-center gap-2 disabled:opacity-45 cursor-pointer"
        >
          <Download size={15} className="text-emerald-400" />
          <span>Baixar Planilha (.CSV)</span>
        </button>
      </section>
    </div>
  );
}

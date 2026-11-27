import { CreditCardItem, PaymentMethod, RecurringBill, SavingsBox, Transaction } from './store';

export const EXPENSE_CATEGORIES = [
  'Alimentação',
  'Moradia',
  'Transporte',
  'Saúde & Treino',
  'Lazer',
  'Assinaturas',
  'Educação',
  'Compras',
  'Outros',
] as const;

export const INCOME_CATEGORIES = [
  'Salário',
  'Renda Extra',
  'Investimentos',
  'Reembolso',
  'Outros',
] as const;

export const ALL_FINANCE_CATEGORIES = Array.from(
  new Set([...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES])
);

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  pix: 'PIX',
  debit: 'Débito',
  credit: 'Crédito',
  cash: 'Dinheiro',
};

export function formatBRL(value: number, privacyMode = false): string {
  if (privacyMode) return 'R$ •••••';
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function getMonthKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getTodayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const date = new Date(y, m - 1, 1);
  return date.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }).replace('.', '');
}

export function addMonthsToDateStr(dateStr: string, monthsToAdd: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const baseYear = y || new Date().getFullYear();
  const baseMonth = (m || 1) - 1;
  const baseDay = d || 1;
  const target = new Date(baseYear, baseMonth + monthsToAdd, 1);
  const lastDayOfTarget = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  const clampedDay = Math.min(baseDay, lastDayOfTarget);
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export function inferCategoryFromText(text: string, type: 'income' | 'expense'): string {
  const lower = text.toLowerCase();
  if (type === 'income') {
    if (/(sal[aá]rio|pagamento|holerite|folha)/.test(lower)) return 'Salário';
    if (/(dividendo|rendimento|cdb|tesouro|juros)/.test(lower)) return 'Investimentos';
    if (/(reembolso|estorno|devolu)/.test(lower)) return 'Reembolso';
    if (/(freela|venda|comiss[aã]o|pix recebido)/.test(lower)) return 'Renda Extra';
    return 'Outros';
  }
  if (/(almo[çc]o|janta|caf[eé]|mercado|supermercado|ifood|padaria|restaurante|lanche|a[çc]a[ií])/.test(lower)) return 'Alimentação';
  if (/(uber|99|gasolina|combust[ií]vel|estacionamento|metr[oô]|[oô]nibus|ped[aá]gio|passagem)/.test(lower)) return 'Transporte';
  if (/(aluguel|condom[ií]nio|energia|luz|[aá]gua|internet|g[aá]s|iptu|casa)/.test(lower)) return 'Moradia';
  if (/(academia|treino|suplemento|whey|creatina|farm[aá]cia|m[eé]dico|exame|consulta)/.test(lower)) return 'Saúde & Treino';
  if (/(netflix|spotify|prime|disney|youtube|icloud|assinatura|mensalidade)/.test(lower)) return 'Assinaturas';
  if (/(cinema|show|bar|viagem|hotel|jogo|steam|lazer)/.test(lower)) return 'Lazer';
  if (/(curso|livro|faculdade|escola|mentoria)/.test(lower)) return 'Educação';
  if (/(amazon|mercado livre|roupa|t[eê]nis|loja|shopping|celular|eletr[oô]nico)/.test(lower)) return 'Compras';
  return 'Outros';
}

export function parseNaturalFinanceInput(rawInput: string): {
  type: 'income' | 'expense';
  amount: number;
  description: string;
  category: string;
  paymentMethod: PaymentMethod;
  installments: number;
} | null {
  const text = rawInput.trim();
  if (!text) return null;
  const lower = text.toLowerCase();

  // Extract installment count like "10x" or "em 6 vezes"
  const instMatch = lower.match(/(?:em\s+)?(\d{1,2})\s*(?:x|vezes|parcelas?)/i);
  const installments = instMatch ? Math.min(36, Math.max(1, parseInt(instMatch[1], 10))) : 1;

  // Remove installment expression before extracting monetary amount so "10x" isn't picked as R$ 10
  const textWithoutInst = text.replace(/(?:em\s+)?\d{1,2}\s*(?:x|vezes|parcelas?)/gi, ' ');

  // Match Brazilian or standard numbers like R$ 1.250,50 / 45,90 / 1500
  const amountMatches = textWithoutInst.match(/(?:r\$\s*)?(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})|\d+(?:[.,]\d{1,2})?)/gi);
  let amount = 0;
  if (amountMatches && amountMatches.length > 0) {
    const rawNum = amountMatches[0].replace(/r\$\s*/i, '').trim();
    if (rawNum.includes(',')) {
      amount = parseFloat(rawNum.replace(/\./g, '').replace(',', '.'));
    } else {
      amount = parseFloat(rawNum);
    }
  }

  if (!amount || !Number.isFinite(amount) || amount <= 0) {
    return null;
  }

  // Determine income vs expense (handles bank notifications too)
  const isIncome =
    /(receb|ganhei|sal[aá]rio|pix recebido|entrada|rendimento|reembolso|depositado|transfer[eê]ncia recebida|cr[eé]dito em conta)/.test(
      lower
    ) && !/(compra|pix enviado|gastei|paguei|pagamento aprovado)/.test(lower);

  const type: 'income' | 'expense' = isIncome ? 'income' : 'expense';

  let paymentMethod: PaymentMethod = 'pix';
  if (installments > 1 || /(cr[eé]dito|cart[aã]o|fatura|nubank|ita[uú]|inter|santander|bradesco|parcelado)/.test(lower)) {
    paymentMethod = 'credit';
  } else if (/(d[eé]bito)/.test(lower)) {
    paymentMethod = 'debit';
  } else if (/(dinheiro|esp[eé]cie)/.test(lower)) {
    paymentMethod = 'cash';
  }

  // Clean description from boilerplate words
  let cleaned = text
    .replace(/(?:r\$\s*)?\d{1,3}(?:\.\d{3})*(?:,\d{1,2})|(?:r\$\s*)?\d+(?:[.,]\d{1,2})?/gi, '')
    .replace(/(?:em\s+)?\d{1,2}\s*(?:x|vezes|parcelas?)/gi, '')
    .replace(/\b(reais|real|no|na|com|de|do|da|em|para|via|pelo|pela|gastei|paguei|comprei|recebi|ganhei|pix enviado|compra aprovada)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned || cleaned.length < 2) {
    cleaned = type === 'income' ? 'Receita rápida' : 'Despesa rápida';
  } else {
    cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  }

  const category = inferCategoryFromText(text, type);

  return {
    type,
    amount,
    description: cleaned.slice(0, 80),
    category,
    paymentMethod,
    installments,
  };
}

export function buildInstallmentTransactions(params: {
  description: string;
  totalAmount: number;
  installments: number;
  startDate: string;
  category: string;
  cardId?: string;
  source?: Transaction['source'];
}): Transaction[] {
  const count = Math.max(1, Math.min(36, Math.round(params.installments)));
  if (count === 1) {
    return [
      {
        id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        type: 'expense',
        amount: Number(params.totalAmount.toFixed(2)),
        description: params.description,
        date: params.startDate,
        category: params.category,
        paymentMethod: 'credit',
        cardId: params.cardId,
        isPaid: false,
        source: params.source || 'manual',
      },
    ];
  }

  const groupId = `inst-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const each = Number((params.totalAmount / count).toFixed(2));
  const diff = Number((params.totalAmount - each * count).toFixed(2));

  const list: Transaction[] = [];
  for (let i = 0; i < count; i++) {
    const val = i === 0 ? Number((each + diff).toFixed(2)) : each;
    list.push({
      id: `tx-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'expense',
      amount: val,
      description: `${params.description} (${i + 1}/${count})`,
      date: addMonthsToDateStr(params.startDate, i),
      category: params.category,
      paymentMethod: 'credit',
      cardId: params.cardId,
      isPaid: false,
      installmentCurrent: i + 1,
      installmentTotal: count,
      installmentGroupId: groupId,
      source: params.source || 'manual',
    });
  }
  return list;
}

export interface ParsedImportRow {
  tempId: string;
  date: string;
  description: string;
  amount: number;
  type: 'income' | 'expense';
  category: string;
  externalRef?: string;
  isDuplicate: boolean;
  selected: boolean;
}

function normalizeTextForMatch(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 24);
}

export function isDuplicateTransaction(
  candidate: { date: string; amount: number; description: string; externalRef?: string },
  existing: Transaction[]
): boolean {
  const candAmount = candidate.amount.toFixed(2);
  const candDesc = normalizeTextForMatch(candidate.description);

  return existing.some((tx) => {
    if (candidate.externalRef && tx.externalRef && candidate.externalRef === tx.externalRef) {
      return true;
    }
    if (tx.date !== candidate.date) return false;
    if (tx.amount.toFixed(2) !== candAmount) return false;
    const txDesc = normalizeTextForMatch(tx.description);
    return txDesc === candDesc || txDesc.includes(candDesc) || candDesc.includes(txDesc);
  });
}

export function parseOFX(ofxText: string): Omit<ParsedImportRow, 'tempId' | 'isDuplicate' | 'selected'>[] {
  const blocks = ofxText.split(/<STMTTRN>/i).slice(1);
  const rows: Omit<ParsedImportRow, 'tempId' | 'isDuplicate' | 'selected'>[] = [];

  for (const block of blocks) {
    const endIdx = block.search(/<\/STMTTRN>/i);
    const chunk = endIdx >= 0 ? block.slice(0, endIdx) : block;

    const getTag = (tag: string) => {
      const match = chunk.match(new RegExp(`<${tag}>([^<\\r\\n]+)`, 'i'));
      return match ? match[1].trim() : '';
    };

    const rawAmt = getTag('TRNAMT').replace(',', '.');
    const parsedAmt = parseFloat(rawAmt);
    if (!parsedAmt || !Number.isFinite(parsedAmt)) continue;

    const rawDate = getTag('DTPOSTED').replace(/[^0-9]/g, '');
    let dateStr = getTodayStr();
    if (rawDate.length >= 8) {
      dateStr = `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`;
    }

    const memo = getTag('MEMO') || getTag('NAME') || 'Lançamento bancário';
    const fitid = getTag('FITID') || undefined;
    const type: 'income' | 'expense' = parsedAmt >= 0 ? 'income' : 'expense';
    const absAmount = Number(Math.abs(parsedAmt).toFixed(2));

    rows.push({
      date: dateStr,
      description: memo.slice(0, 80),
      amount: absAmount,
      type,
      category: inferCategoryFromText(memo, type),
      externalRef: fitid,
    });
  }

  return rows;
}

export function parseCSV(csvText: string): Omit<ParsedImportRow, 'tempId' | 'isDuplicate' | 'selected'>[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) return [];

  const firstLine = lines[0];
  const delimiter = (firstLine.match(/;/g) || []).length >= (firstLine.match(/,/g) || []).length ? ';' : ',';

  const splitLine = (line: string) => {
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === delimiter && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells.map((c) => c.replace(/^"|"$/g, '').trim());
  };

  const headers = splitLine(lines[0]).map((h) => h.toLowerCase());
  const dateIdx = headers.findIndex((h) => /(data|date|dt)/.test(h));
  const descIdx = headers.findIndex((h) => /(descri|title|memo|hist[oó]rico|estabelecimento|lan[çc]amento)/.test(h));
  const amtIdx = headers.findIndex((h) => /(valor|amount|quantia|total)/.test(h));

  const rows: Omit<ParsedImportRow, 'tempId' | 'isDuplicate' | 'selected'>[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = splitLine(lines[i]);
    if (cols.length < 2) continue;

    const rawDate = (dateIdx >= 0 ? cols[dateIdx] : cols[0]) || '';
    const rawDesc = (descIdx >= 0 ? cols[descIdx] : cols[1]) || 'Extrato CSV';
    const rawAmtStr = (amtIdx >= 0 ? cols[amtIdx] : cols[cols.length - 1]) || '';

    // Parse date DD/MM/YYYY or YYYY-MM-DD
    let dateStr = getTodayStr();
    const brDate = rawDate.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    const isoDate = rawDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (brDate) {
      dateStr = `${brDate[3]}-${brDate[2]}-${brDate[1]}`;
    } else if (isoDate) {
      dateStr = `${isoDate[1]}-${isoDate[2]}-${isoDate[3]}`;
    }

    // Parse amount (handle R$, spaces, commas, dots)
    const cleanedAmt = rawAmtStr.replace(/[R$\s]/gi, '');
    let numericAmt = 0;
    if (cleanedAmt.includes(',') && cleanedAmt.includes('.')) {
      numericAmt = parseFloat(cleanedAmt.replace(/\./g, '').replace(',', '.'));
    } else if (cleanedAmt.includes(',')) {
      numericAmt = parseFloat(cleanedAmt.replace(',', '.'));
    } else {
      numericAmt = parseFloat(cleanedAmt);
    }

    if (!numericAmt || !Number.isFinite(numericAmt)) continue;

    const type: 'income' | 'expense' = numericAmt >= 0 ? 'income' : 'expense';
    const absAmount = Number(Math.abs(numericAmt).toFixed(2));

    rows.push({
      date: dateStr,
      description: rawDesc.slice(0, 80),
      amount: absAmount,
      type,
      category: inferCategoryFromText(rawDesc, type),
    });
  }

  return rows;
}

export function buildImportCandidates(
  rawRows: Omit<ParsedImportRow, 'tempId' | 'isDuplicate' | 'selected'>[],
  existingTransactions: Transaction[]
): ParsedImportRow[] {
  return rawRows.map((row, index) => {
    const duplicate = isDuplicateTransaction(row, existingTransactions);
    return {
      ...row,
      tempId: `imp-${Date.now()}-${index}`,
      isDuplicate: duplicate,
      selected: !duplicate,
    };
  });
}

export function exportTransactionsToCSV(transactions: Transaction[], cards: CreditCardItem[]): void {
  const cardMap = new Map(cards.map((c) => [c.id, c.name]));
  const header = ['Data', 'Tipo', 'Categoria', 'Descrição', 'Forma de Pagamento', 'Cartão', 'Parcela', 'Status', 'Valor (BRL)'];

  const lines = transactions.map((tx) => {
    const tipo = tx.type === 'income' ? 'Receita' : 'Despesa';
    const cat = tx.category || 'Outros';
    const method = tx.paymentMethod ? PAYMENT_METHOD_LABELS[tx.paymentMethod] : 'PIX';
    const cardName = tx.cardId ? cardMap.get(tx.cardId) || '' : '';
    const parcela = tx.installmentTotal && tx.installmentTotal > 1 ? `${tx.installmentCurrent}/${tx.installmentTotal}` : '';
    const status = tx.isPaid === false ? 'Em aberto' : 'Confirmado';
    const signedVal = tx.type === 'income' ? tx.amount : -tx.amount;
    const formattedVal = signedVal.toFixed(2).replace('.', ',');
    const safeDesc = `"${(tx.description || '').replace(/"/g, '""')}"`;
    return [tx.date, tipo, cat, safeDesc, method, cardName, parcela, status, formattedVal].join(';');
  });

  const csvContent = '\uFEFF' + [header.join(';'), ...lines].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `evolux-financas-${getTodayStr()}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function calculateFinanceSnapshot(params: {
  transactions: Transaction[];
  recurring: RecurringBill[];
  paidRecurringMonths: Record<string, string[]>;
  boxes: SavingsBox[];
  selectedMonthKey: string;
}) {
  const currentMonthKey = getMonthKey();
  const todayStr = getTodayStr();

  // Current real cash balance: only transactions up to today (excluding unpaid credit installments from future months)
  const realizedTransactions = params.transactions.filter((tx) => tx.date <= todayStr && tx.isPaid !== false);
  const currentBalance = realizedTransactions.reduce(
    (acc, tx) => (tx.type === 'income' ? acc + tx.amount : acc - tx.amount),
    0
  );

  // Month-filtered stats
  const monthTransactions = params.transactions.filter((tx) => tx.date.startsWith(params.selectedMonthKey));
  const monthIncome = monthTransactions
    .filter((tx) => tx.type === 'income')
    .reduce((acc, tx) => acc + tx.amount, 0);
  const monthExpense = monthTransactions
    .filter((tx) => tx.type === 'expense')
    .reduce((acc, tx) => acc + tx.amount, 0);

  // Unpaid recurring bills due this month
  const paidIdsThisMonth = params.paidRecurringMonths[currentMonthKey] || [];
  const pendingRecurringExpense = params.recurring
    .filter((bill) => bill.type === 'expense' && !paidIdsThisMonth.includes(bill.id))
    .reduce((acc, bill) => acc + bill.amount, 0);

  // Unpaid credit card charges in current month
  const unpaidCreditThisMonth = params.transactions
    .filter(
      (tx) =>
        tx.type === 'expense' &&
        tx.paymentMethod === 'credit' &&
        tx.isPaid === false &&
        tx.date.startsWith(currentMonthKey)
    )
    .reduce((acc, tx) => acc + tx.amount, 0);

  // Saved in virtual Caixinhas
  const totalInBoxes = params.boxes.reduce((acc, b) => acc + b.savedAmount, 0);

  // True Free-to-Spend Balance ("Saldo Livre para Gastar")
  const freeToSpend = currentBalance - pendingRecurringExpense - unpaidCreditThisMonth - totalInBoxes;

  return {
    currentBalance,
    monthIncome,
    monthExpense,
    pendingRecurringExpense,
    unpaidCreditThisMonth,
    totalInBoxes,
    freeToSpend,
    monthTransactions,
  };
}

export function calculateFutureProjection(
  transactions: Transaction[],
  recurring: RecurringBill[],
  monthsCount = 6
) {
  const now = new Date();
  const recurringMonthlyTotal = recurring
    .filter((r) => r.type === 'expense')
    .reduce((acc, r) => acc + r.amount, 0);

  const result: {
    monthKey: string;
    label: string;
    installments: number;
    recurring: number;
    total: number;
  }[] = [];

  for (let i = 0; i < monthsCount; i++) {
    const target = new Date(now.getFullYear(), now.getMonth() + i, 1);
    const monthKey = getMonthKey(target);

    const installmentsAmount = transactions
      .filter(
        (tx) =>
          tx.type === 'expense' &&
          tx.paymentMethod === 'credit' &&
          tx.date.startsWith(monthKey) &&
          tx.isPaid === false
      )
      .reduce((acc, tx) => acc + tx.amount, 0);

    const recurringAmount = i === 0 ? 0 : recurringMonthlyTotal;

    result.push({
      monthKey,
      label: formatMonthLabel(monthKey),
      installments: Number(installmentsAmount.toFixed(2)),
      recurring: Number(recurringAmount.toFixed(2)),
      total: Number((installmentsAmount + recurringAmount).toFixed(2)),
    });
  }

  return result;
}

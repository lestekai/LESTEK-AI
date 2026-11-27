'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  Mic,
  Plus,
  QrCode,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { CreditCardItem, PaymentMethod, Transaction, useAppStore } from '@/lib/store';
import { getUserEntitlements } from '@/lib/plans';
import { generateAI } from '@/src/services/geminiService';
import {
  ALL_FINANCE_CATEGORIES,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PAYMENT_METHOD_LABELS,
  buildInstallmentTransactions,
  formatBRL,
  getTodayStr,
  inferCategoryFromText,
  parseNaturalFinanceInput,
} from '@/lib/financeUtils';

interface QuickSuggestion {
  key: string;
  label: string;
  type: 'income' | 'expense';
  amount: number;
  category: string;
  paymentMethod: PaymentMethod;
  cardId?: string;
}

const STARTER_EXPENSE_SUGGESTIONS: QuickSuggestion[] = [
  { key: 'starter-cafe', label: 'Café', type: 'expense', amount: 12, category: 'Alimentação', paymentMethod: 'pix' },
  { key: 'starter-almoco', label: 'Almoço', type: 'expense', amount: 35, category: 'Alimentação', paymentMethod: 'debit' },
  { key: 'starter-transporte', label: 'Transporte', type: 'expense', amount: 22, category: 'Transporte', paymentMethod: 'pix' },
  { key: 'starter-mercado', label: 'Mercado', type: 'expense', amount: 120, category: 'Alimentação', paymentMethod: 'debit' },
];

function stripInstallmentSuffix(desc: string): string {
  return desc.replace(/\s*\(\d+\/\d+\)\s*$/, '').trim();
}

function buildSuggestionsFromHistory(
  transactions: Transaction[],
  targetType: 'income' | 'expense',
  limit = 4
): QuickSuggestion[] {
  const seen = new Set<string>();
  const list: QuickSuggestion[] = [];

  // Iterate newest first (respecting existing array order + date fallback)
  const sorted = [...transactions].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  for (const tx of sorted) {
    if (tx.type !== targetType) continue;
    if (!tx.description || !Number.isFinite(tx.amount) || tx.amount <= 0) continue;

    const cleanLabel = stripInstallmentSuffix(tx.description);
    const normKey = cleanLabel
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (!normKey || seen.has(normKey)) continue;
    seen.add(normKey);

    list.push({
      key: `${targetType}-${tx.id}`,
      label: cleanLabel,
      type: targetType,
      amount: tx.amount,
      category: tx.category || (targetType === 'income' ? 'Outros' : 'Outros'),
      paymentMethod: tx.paymentMethod || 'pix',
      cardId: tx.cardId,
    });

    if (list.length >= limit) break;
  }

  return list;
}

export function FinanceSmartEntry({
  cards,
  defaultExpandManual = false,
}: {
  cards: CreditCardItem[];
  defaultExpandManual?: boolean;
}) {
  const {
    profile,
    transactions,
    financePrivacyMode,
    showPremiumModal,
    addTransaction,
    addTransactionsBatch,
  } = useAppStore();

  const [smartText, setSmartText] = useState('');
  const [smartTypeMode, setSmartTypeMode] = useState<'auto' | 'expense' | 'income'>('auto');
  const [processingSmart, setProcessingSmart] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [processingReceipt, setProcessingReceipt] = useState(false);
  const [showManual, setShowManual] = useState(defaultExpandManual);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  // Manual / structured fields
  const [type, setType] = useState<'income' | 'expense'>('expense');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(getTodayStr());
  const [category, setCategory] = useState<string>('Alimentação');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pix');
  const [cardId, setCardId] = useState<string>(cards[0]?.id || '');
  const [installments, setInstallments] = useState<number>(1);

  const recognitionRef = useRef<any>(null);
  const receiptInputRef = useRef<HTMLInputElement>(null);
  const amountInputRef = useRef<HTMLInputElement>(null);

  const isNovaOrAbove = getUserEntitlements(profile).canUseFinanceAI;

  const effectiveCardId =
    cardId && cards.some((c) => c.id === cardId) ? cardId : cards[0]?.id || '';

  const recentExpenseSuggestions = useMemo(
    () => buildSuggestionsFromHistory(transactions, 'expense', 4),
    [transactions]
  );

  const recentIncomeSuggestions = useMemo(
    () => buildSuggestionsFromHistory(transactions, 'income', 4),
    [transactions]
  );

  const hasUserExpenses = recentExpenseSuggestions.length > 0;
  const displayedExpenseSuggestions = hasUserExpenses
    ? recentExpenseSuggestions
    : STARTER_EXPENSE_SUGGESTIONS;

  const showToast = (typeVal: 'success' | 'error' | 'info', text: string) => {
    setFeedback({ type: typeVal, text });
    setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  };

  const openQuickManualEntry = (targetType: 'expense' | 'income') => {
    setType(targetType);
    if (targetType === 'income') {
      setCategory('Salário');
      setPaymentMethod('pix');
      setInstallments(1);
    } else {
      setCategory('Alimentação');
    }
    setShowManual(true);
    setTimeout(() => {
      amountInputRef.current?.focus();
    }, 50);
  };

  const commitParsedEntry = (parsed: {
    type: 'income' | 'expense';
    amount: number;
    description: string;
    category: string;
    paymentMethod: PaymentMethod;
    installments: number;
    source: Transaction['source'];
    dateStr?: string;
    cardIdOverride?: string;
  }) => {
    const entryDate = parsed.dateStr || getTodayStr();
    const chosenCardId =
      parsed.paymentMethod === 'credit'
        ? parsed.cardIdOverride || effectiveCardId || undefined
        : undefined;

    if (parsed.type === 'expense' && parsed.paymentMethod === 'credit' && parsed.installments > 1) {
      const batch = buildInstallmentTransactions({
        description: parsed.description,
        totalAmount: parsed.amount,
        installments: parsed.installments,
        startDate: entryDate,
        category: parsed.category,
        cardId: chosenCardId,
        source: parsed.source,
      });
      addTransactionsBatch(batch);
      showToast(
        'success',
        `${parsed.description} lançado em ${parsed.installments}x de R$ ${(
          parsed.amount / parsed.installments
        ).toFixed(2)}.`
      );
    } else {
      addTransaction({
        id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        type: parsed.type,
        amount: Number(parsed.amount.toFixed(2)),
        description: parsed.description,
        date: entryDate,
        category: parsed.category,
        paymentMethod: parsed.paymentMethod,
        cardId: chosenCardId,
        isPaid: parsed.paymentMethod === 'credit' && chosenCardId ? false : true,
        source: parsed.source,
      });
      showToast(
        'success',
        `${parsed.type === 'income' ? 'Receita' : 'Despesa'} "${parsed.description}" (R$ ${parsed.amount.toFixed(
          2
        )}) registrada em ${parsed.category}.`
      );
    }
  };

  const processNaturalInput = async (rawPhrase: string, viaVoice = false) => {
    const trimmed = rawPhrase.trim();
    if (!trimmed) return;
    setProcessingSmart(true);
    setFeedback(null);

    try {
      const localParsed = parseNaturalFinanceInput(trimmed);

      const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
      if (isOnline && (viaVoice || isNovaOrAbove) && (!localParsed || trimmed.length > 48)) {
        try {
          const forcedHint =
            smartTypeMode === 'income'
              ? 'Considere obrigatoriamente como RECEITA ("income").'
              : smartTypeMode === 'expense'
                ? 'Considere obrigatoriamente como DESPESA ("expense").'
                : '';

          const prompt = `Analise este lançamento financeiro, mensagem ou notificação bancária em português: "${trimmed}". ${forcedHint}
Extraia:
- amount: número decimal positivo (valor total)
- description: nome curto do gasto/receita ou estabelecimento (máx 45 chars)
- type: "income" ou "expense"
- category: uma dentre [${ALL_FINANCE_CATEGORIES.join(', ')}]
- paymentMethod: uma dentre ["pix", "debit", "credit", "cash"]
- installments: inteiro >= 1 (padrão 1)
Responda APENAS JSON válido.`;

          const data = await generateAI({
            prompt,
            model: 'gemini-4-hydrogen',
            responseMimeType: 'application/json',
          });

          const cleanJson = (data.text || '')
            .replace(/```json/gi, '')
            .replace(/```/g, '')
            .trim();
          const parsed = JSON.parse(cleanJson);
          if (parsed && Number(parsed.amount) > 0 && parsed.description) {
            const finalType: 'income' | 'expense' =
              smartTypeMode !== 'auto'
                ? smartTypeMode
                : parsed.type === 'income'
                  ? 'income'
                  : 'expense';

            commitParsedEntry({
              type: finalType,
              amount: Number(parsed.amount),
              description: String(parsed.description).slice(0, 80),
              category: ALL_FINANCE_CATEGORIES.includes(parsed.category)
                ? parsed.category
                : inferCategoryFromText(trimmed, finalType),
              paymentMethod: ['pix', 'debit', 'credit', 'cash'].includes(parsed.paymentMethod)
                ? parsed.paymentMethod
                : 'pix',
              installments: finalType === 'income' ? 1 : Math.max(1, parseInt(parsed.installments, 10) || 1),
              source: 'ai',
            });
            setSmartText('');
            return;
          }
        } catch {
          // Fall back silently to local deterministic parser
        }
      }

      if (localParsed) {
        const finalType: 'income' | 'expense' =
          smartTypeMode !== 'auto' ? smartTypeMode : localParsed.type;
        const finalCategory =
          smartTypeMode !== 'auto'
            ? inferCategoryFromText(trimmed, finalType)
            : localParsed.category;

        commitParsedEntry({
          ...localParsed,
          type: finalType,
          category: finalCategory,
          installments: finalType === 'income' ? 1 : localParsed.installments,
          source: viaVoice ? 'ai' : 'manual',
        });
        setSmartText('');
      } else {
        showToast(
          'error',
          'Não identificamos um valor numérico. Exemplo: "Almoço 45 reais no débito" ou "Freela 350 pix".'
        );
      }
    } finally {
      setProcessingSmart(false);
    }
  };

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
        setSmartText(transcript);
        processNaturalInput(transcript, true);
      }
    };

    recognition.onerror = (event: any) => {
      setIsListening(false);
      if (event.error === 'not-allowed') {
        showToast(
          'error',
          'Permissão de microfone bloqueada. Libere o microfone no navegador para lançar por voz.'
        );
      } else if (event.error !== 'no-speech') {
        showToast('error', `Não foi possível capturar áudio (${event.error}). Tente digitar ou usar texto.`);
      }
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleListen = () => {
    if (!isNovaOrAbove) {
      showPremiumModal('Controle Financeiro por Voz IA está disponível a partir do plano Evolux Nova.');
      return;
    }
    if (!recognitionRef.current) {
      showToast('info', 'Seu navegador não suporta ditado por voz. Digite ou cole o texto acima!');
      return;
    }
    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      try {
        recognitionRef.current.start();
        setIsListening(true);
      } catch {
        showToast('error', 'Não foi possível iniciar o microfone agora.');
      }
    }
  };

  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!isNovaOrAbove) {
      showPremiumModal('Leitura automática de Cupom / Nota Fiscal por foto está disponível no plano Evolux Nova.');
      return;
    }

    setProcessingReceipt(true);
    setFeedback(null);

    try {
      let qrRawUrl = '';
      if ('BarcodeDetector' in window) {
        try {
          const detector = new (window as any).BarcodeDetector({ formats: ['qr_code'] });
          const bitmap = await createImageBitmap(file);
          const barcodes = await detector.detect(bitmap);
          if (barcodes?.[0]?.rawValue) {
            qrRawUrl = barcodes[0].rawValue;
          }
        } catch {
          // Proceed with Gemini Vision analysis
        }
      }

      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const res = String(reader.result || '');
          const commaIdx = res.indexOf(',');
          resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
        };
        reader.onerror = () => reject(new Error('Falha ao ler imagem'));
        reader.readAsDataURL(file);
      });

      const prompt = `Leia esta foto de cupom fiscal, nota NFC-e ou comprovante de pagamento.${
        qrRawUrl ? ` QR Code detectado: ${qrRawUrl}.` : ''
      }
Extraia o valor total pago (número decimal), o nome do estabelecimento/descrição curta, a data no formato YYYY-MM-DD (se visível, senão use ${getTodayStr()}), e escolha a melhor categoria entre [${EXPENSE_CATEGORIES.join(
        ', '
      )}].
Responda APENAS JSON válido: {"amount": 0, "description": "string", "date": "YYYY-MM-DD", "category": "string", "paymentMethod": "pix" | "debit" | "credit" | "cash"}`;

      const aiRes = await generateAI({
        prompt,
        model: 'gemini-4-hydrogen',
        responseMimeType: 'application/json',
        imageBase64: base64,
        imageMimeType: file.type || 'image/jpeg',
      });

      const cleanJson = (aiRes.text || '')
        .replace(/```json/gi, '')
        .replace(/```/g, '')
        .trim();
      const parsed = JSON.parse(cleanJson);

      if (parsed && Number(parsed.amount) > 0 && parsed.description) {
        commitParsedEntry({
          type: 'expense',
          amount: Number(parsed.amount),
          description: String(parsed.description).slice(0, 80),
          category: ALL_FINANCE_CATEGORIES.includes(parsed.category)
            ? parsed.category
            : inferCategoryFromText(parsed.description, 'expense'),
          paymentMethod: ['pix', 'debit', 'credit', 'cash'].includes(parsed.paymentMethod)
            ? parsed.paymentMethod
            : 'debit',
          installments: 1,
          source: 'receipt',
          dateStr: /^\d{4}-\d{2}-\d{2}$/.test(parsed.date) ? parsed.date : getTodayStr(),
        });
      } else {
        showToast(
          'error',
          'Não foi possível ler o valor total do comprovante. Tente uma foto mais nítida ou digite abaixo.'
        );
      }
    } catch {
      showToast(
        'error',
        'Erro ao processar imagem do cupom. Verifique sua conexão ou preencha manualmente.'
      );
    } finally {
      setProcessingReceipt(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedVal = amount.trim();
    const numeric = cleanedVal.includes(',')
      ? parseFloat(cleanedVal.replace(/\./g, '').replace(',', '.'))
      : parseFloat(cleanedVal);

    if (!numeric || !Number.isFinite(numeric) || numeric <= 0 || !description.trim()) {
      showToast('error', 'Informe um valor válido maior que zero e uma descrição.');
      return;
    }

    commitParsedEntry({
      type,
      amount: numeric,
      description: description.trim(),
      category,
      paymentMethod,
      installments: type === 'expense' && paymentMethod === 'credit' ? installments : 1,
      source: 'manual',
      dateStr: date || getTodayStr(),
    });

    setAmount('');
    setDescription('');
    setInstallments(1);
  };

  const categoryOptions = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  return (
    <section className="bg-surface border border-surface-light rounded-2xl p-4 sm:p-5 space-y-4">
      {/* Header + Dedicated Expense / Income Quick Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <Zap size={16} className="text-neon-blue" />
          <h2 className="text-sm font-bold text-text-primary">Registro Rápido (&lt; 5s)</h2>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => openQuickManualEntry('expense')}
            className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              showManual && type === 'expense'
                ? 'bg-neon-pink text-white border-neon-pink'
                : 'bg-neon-pink/10 border-neon-pink/30 text-neon-pink hover:bg-neon-pink/20'
            }`}
          >
            <TrendingDown size={14} />
            <span>Registrar Despesa</span>
          </button>

          <button
            type="button"
            onClick={() => openQuickManualEntry('income')}
            className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              showManual && type === 'income'
                ? 'bg-emerald-500 text-black border-emerald-500'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20'
            }`}
          >
            <TrendingUp size={14} />
            <span>Registrar Receita</span>
          </button>

          {showManual && (
            <button
              type="button"
              onClick={() => setShowManual(false)}
              className="text-xs font-semibold text-text-secondary hover:text-text-primary px-2 py-1 cursor-pointer"
            >
              Ocultar
            </button>
          )}
        </div>
      </div>

      {/* Unified Smart Input Bar (Natural Text + Mode Selector + Voice + Receipt Photo) */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          processNaturalInput(smartText, false);
        }}
        className="space-y-2"
      >
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex-1 relative">
            <input
              type="text"
              value={smartText}
              onChange={(e) => setSmartText(e.target.value)}
              placeholder={
                smartTypeMode === 'income'
                  ? 'Ex: "Salário 3500 pix" ou "Freela 450"...'
                  : smartTypeMode === 'expense'
                    ? 'Ex: "Almoço 45 débito" ou "Tênis 600 em 6x"...'
                    : 'Digite ou cole: "Almoço 45 débito" ou "Recebi 450 freela"...'
              }
              className="w-full h-11 bg-background border border-surface-light rounded-xl pl-3.5 pr-10 text-sm text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-neon-blue transition-colors"
            />
            <Sparkles
              size={15}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neon-blue/60 pointer-events-none"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex h-11 bg-background border border-surface-light rounded-xl p-1">
              {(
                [
                  { id: 'auto', label: 'Auto' },
                  { id: 'expense', label: 'Desp.' },
                  { id: 'income', label: 'Rec.' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSmartTypeMode(m.id)}
                  className={`px-2.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    smartTypeMode === m.id
                      ? m.id === 'income'
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : m.id === 'expense'
                          ? 'bg-neon-pink/20 text-neon-pink'
                          : 'bg-neon-blue/20 text-neon-blue'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={processingSmart || !smartText.trim()}
              className="h-11 px-4 rounded-xl bg-neon-blue text-black font-bold text-xs hover:bg-neon-blue/90 transition-colors disabled:opacity-45 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {processingSmart ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
              <span>Lançar</span>
            </button>

            <button
              type="button"
              onClick={toggleListen}
              disabled={processingSmart}
              title="Lançar por voz (IA)"
              aria-label="Lançar por voz"
              className={`h-11 w-11 rounded-xl border flex items-center justify-center transition-colors relative cursor-pointer ${
                isListening
                  ? 'bg-neon-pink text-text-primary border-neon-pink animate-pulse'
                  : 'bg-background border-surface-light text-text-primary hover:border-neon-blue/50'
              }`}
            >
              <Mic size={17} />
              {!isNovaOrAbove && (
                <Lock size={10} className="absolute -top-1 -right-1 text-text-secondary" />
              )}
            </button>

            <input
              ref={receiptInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleReceiptUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => receiptInputRef.current?.click()}
              disabled={processingReceipt}
              title="Ler foto de Cupom / Nota Fiscal (NFC-e)"
              aria-label="Ler foto de cupom fiscal"
              className="h-11 w-11 rounded-xl bg-background border border-surface-light text-text-primary hover:border-neon-blue/50 flex items-center justify-center transition-colors relative cursor-pointer"
            >
              {processingReceipt ? <Loader2 size={17} className="animate-spin" /> : <Camera size={17} />}
              {!isNovaOrAbove && (
                <Lock size={10} className="absolute -top-1 -right-1 text-text-secondary" />
              )}
            </button>
          </div>
        </div>
      </form>

      {/* Listening Indicator */}
      {isListening && (
        <div className="p-3 rounded-xl bg-neon-pink/10 border border-neon-pink/30 text-xs text-neon-pink font-semibold flex items-center justify-between">
          <span>Ouvindo... Fale algo como &ldquo;Gastei 48 reais no mercado no débito&rdquo;.</span>
          <button type="button" onClick={toggleListen} className="underline ml-2 cursor-pointer">
            Parar
          </button>
        </div>
      )}

      {/* Personalized 1-Tap Suggestions Based on User's Latest Expenses & Incomes */}
      <div className="space-y-2.5 pt-1">
        {/* Latest Expenses */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium text-text-secondary inline-flex items-center gap-1 mr-0.5">
            <TrendingDown size={12} className="text-neon-pink" />
            {hasUserExpenses ? 'Últimas despesas:' : 'Sugestões de despesa:'}
          </span>
          {displayedExpenseSuggestions.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() =>
                commitParsedEntry({
                  type: 'expense',
                  amount: item.amount,
                  description: item.label,
                  category: item.category,
                  paymentMethod: item.paymentMethod,
                  installments: 1,
                  source: 'manual',
                  cardIdOverride: item.cardId,
                })
              }
              className="min-h-[34px] px-3 py-1 rounded-lg bg-background border border-surface-light hover:border-neon-pink/50 text-xs font-medium text-text-primary transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <span className="truncate max-w-[140px]">{item.label}</span>
              <span className="font-mono tabular-nums text-neon-pink">
                -{formatBRL(item.amount, financePrivacyMode)}
              </span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => receiptInputRef.current?.click()}
            className="min-h-[34px] px-3 py-1 rounded-lg bg-background border border-surface-light hover:border-purple-500/50 text-xs font-medium text-text-secondary hover:text-text-primary transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <QrCode size={13} className="text-purple-400" />
            <span>Cupom / NFC-e</span>
          </button>
        </div>

        {/* Latest Incomes */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium text-text-secondary inline-flex items-center gap-1 mr-0.5">
            <TrendingUp size={12} className="text-emerald-400" />
            Últimas receitas:
          </span>
          {recentIncomeSuggestions.length > 0 ? (
            recentIncomeSuggestions.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() =>
                  commitParsedEntry({
                    type: 'income',
                    amount: item.amount,
                    description: item.label,
                    category: item.category,
                    paymentMethod: item.paymentMethod,
                    installments: 1,
                    source: 'manual',
                  })
                }
                className="min-h-[34px] px-3 py-1 rounded-lg bg-background border border-surface-light hover:border-emerald-500/50 text-xs font-medium text-text-primary transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <span className="truncate max-w-[140px]">{item.label}</span>
                <span className="font-mono tabular-nums text-emerald-400">
                  +{formatBRL(item.amount, financePrivacyMode)}
                </span>
              </button>
            ))
          ) : (
            <button
              type="button"
              onClick={() => openQuickManualEntry('income')}
              className="min-h-[34px] px-3 py-1 rounded-lg bg-background border border-dashed border-emerald-500/35 hover:border-emerald-500/60 text-xs text-emerald-400 font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Plus size={13} />
              <span>Registrar primeira receita (aparecerá aqui)</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : feedback.type === 'error'
                ? 'bg-red-500/10 border-red-500/30 text-red-300'
                : 'bg-neon-blue/10 border-neon-blue/30 text-neon-blue'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
          ) : (
            <AlertCircle size={15} className="shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Full Structured Form (for Expense/Income, Card, Installments, Categories, Custom Dates) */}
      {showManual && (
        <form
          onSubmit={handleManualSubmit}
          className="pt-4 border-t border-surface-light space-y-3"
        >
          <div className="grid grid-cols-2 bg-background border border-surface-light p-1 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setType('expense');
                setCategory('Alimentação');
              }}
              className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                type === 'expense'
                  ? 'bg-neon-pink/15 text-neon-pink'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Despesa
            </button>
            <button
              type="button"
              onClick={() => {
                setType('income');
                setCategory('Salário');
                setPaymentMethod('pix');
                setInstallments(1);
              }}
              className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                type === 'income'
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Receita
            </button>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] text-text-secondary block mb-1">Valor (R$)</label>
              <input
                ref={amountInputRef}
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full h-11 bg-background border border-surface-light rounded-xl px-3.5 text-sm font-mono text-text-primary focus:outline-none focus:border-neon-blue"
                required
              />
            </div>

            <div className="sm:col-span-2">
              <label className="text-[11px] text-text-secondary block mb-1">Descrição</label>
              <input
                type="text"
                placeholder={
                  type === 'income'
                    ? 'Ex: Salário, Freela, Reembolso...'
                    : 'Ex: Supermercado, Uber, Academia...'
                }
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full h-11 bg-background border border-surface-light rounded-xl px-3.5 text-sm text-text-primary focus:outline-none focus:border-neon-blue"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] text-text-secondary block mb-1">Categoria</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-11 bg-background border border-surface-light rounded-xl px-3 text-xs text-text-primary focus:outline-none focus:border-neon-blue"
              >
                {categoryOptions.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] text-text-secondary block mb-1">Pagamento</label>
              <select
                value={paymentMethod}
                onChange={(e) => {
                  const val = e.target.value as PaymentMethod;
                  setPaymentMethod(val);
                  if (val !== 'credit') setInstallments(1);
                }}
                className="w-full h-11 bg-background border border-surface-light rounded-xl px-3 text-xs text-text-primary focus:outline-none focus:border-neon-blue"
              >
                {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_METHOD_LABELS[m]}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <label className="text-[11px] text-text-secondary block mb-1">Data</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-11 bg-background border border-surface-light rounded-xl px-3 text-xs font-mono text-text-primary focus:outline-none focus:border-neon-blue"
              />
            </div>
          </div>

          {type === 'expense' && paymentMethod === 'credit' && (
            <div className="grid sm:grid-cols-2 gap-3 p-3 rounded-xl bg-background border border-surface-light">
              <div>
                <label className="text-[11px] text-text-secondary flex items-center gap-1 mb-1">
                  <CreditCard size={12} className="text-neon-blue" /> Cartão de Crédito
                </label>
                {cards.length === 0 ? (
                  <p className="text-xs text-text-secondary py-2">
                    Cadastre um cartão na aba &ldquo;Cartões &amp; Fixas&rdquo; para acompanhar limite real.
                  </p>
                ) : (
                  <select
                    value={effectiveCardId}
                    onChange={(e) => setCardId(e.target.value)}
                    className="w-full h-10 bg-surface border border-surface-light rounded-lg px-3 text-xs text-text-primary"
                  >
                    {cards.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="text-[11px] text-text-secondary block mb-1">
                  Parcelamento (projeção automática)
                </label>
                <select
                  value={installments}
                  onChange={(e) => setInstallments(Number(e.target.value))}
                  className="w-full h-10 bg-surface border border-surface-light rounded-lg px-3 text-xs font-mono text-text-primary"
                >
                  {[1, 2, 3, 4, 5, 6, 8, 10, 12, 18, 24].map((n) => (
                    <option key={n} value={n}>
                      {n === 1 ? 'À vista no crédito (1x)' : `${n}x mensais`}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <button
            type="submit"
            className={`w-full h-11 rounded-xl font-bold text-xs transition-colors cursor-pointer ${
              type === 'income'
                ? 'bg-emerald-500 text-black hover:bg-emerald-400'
                : 'bg-neon-blue text-black hover:bg-neon-blue/90'
            }`}
          >
            {type === 'income' ? 'Confirmar Receita' : 'Confirmar Despesa'}
          </button>
        </form>
      )}
    </section>
  );
}

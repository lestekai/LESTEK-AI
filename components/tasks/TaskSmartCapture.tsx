'use client';

import { useState, useRef, useMemo } from 'react';
import {
  Mic,
  MicOff,
  Plus,
  Sparkles,
  Calendar,
  Clock,
  Repeat,
  Tag,
  MessageSquareText,
  X,
  Loader2,
  Lock,
  Check,
  SlidersHorizontal,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Task, TaskCategory, useAppStore } from '@/lib/store';
import { consumeAIQuota, getUserEntitlements } from '@/lib/plans';
import { parseNaturalTaskInput } from '@/lib/taskUtils';
import { generateAI } from '@/src/services/geminiService';

interface TaskSmartCaptureProps {
  selectedDateStr: string;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onCreateTask: (draft: Partial<Task>) => boolean;
  onCreateBatch: (drafts: Partial<Task>[]) => void;
  onOpenAdvancedModal: () => void;
  showImportModal: boolean;
  setShowImportModal: (open: boolean) => void;
}

interface ExtractedBatchItem {
  title: string;
  date?: string;
  scheduledTime?: string;
  durationMinutes?: number;
  category?: TaskCategory;
  notes?: string;
  selected: boolean;
}

export function TaskSmartCapture({
  selectedDateStr,
  inputRef,
  onCreateTask,
  onCreateBatch,
  onOpenAdvancedModal,
  showImportModal,
  setShowImportModal,
}: TaskSmartCaptureProps) {
  const { profile, showPremiumModal } = useAppStore();
  const entitlements = getUserEntitlements(profile);

  const [rawInput, setRawInput] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);

  // External text / WhatsApp / Email AI extraction
  const [pasteText, setPasteText] = useState('');
  const [extractingAI, setExtractingAI] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [extractedItems, setExtractedItems] = useState<ExtractedBatchItem[]>([]);

  const parsedPreview = useMemo(() => {
    if (!rawInput.trim()) return null;
    return parseNaturalTaskInput(rawInput, selectedDateStr);
  }, [rawInput, selectedDateStr]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawInput.trim() || !parsedPreview) return;

    const ok = onCreateTask({
      title: parsedPreview.title,
      date: parsedPreview.date,
      scheduledTime: parsedPreview.scheduledTime,
      durationMinutes: parsedPreview.durationMinutes,
      category: parsedPreview.category,
      priority: parsedPreview.priority,
      isRecurring: parsedPreview.isRecurring,
      recurrenceType: parsedPreview.recurrenceType,
      recurrenceWeekdays: parsedPreview.recurrenceWeekdays,
      recurrenceMonthDay: parsedPreview.recurrenceMonthDay,
      recurrenceIntervalDays: parsedPreview.recurrenceIntervalDays,
      targetAmount: parsedPreview.targetAmount,
      unit: parsedPreview.unit,
      xpReward: parsedPreview.xpReward,
      baseDate: parsedPreview.date !== 'inbox' ? parsedPreview.date : undefined,
      isLongTerm: false,
    });

    if (ok) {
      setRawInput('');
      setVoiceMessage(null);
    }
  };

  const toggleVoiceCapture = () => {
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const win = typeof window !== 'undefined' ? (window as any) : null;
    const SpeechRecognition = win?.SpeechRecognition || win?.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setVoiceMessage('Seu navegador não suporta ditado por voz. Digite normalmente com atalhos (#financas, amanhã às 14h).');
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = 'pt-BR';
      recognition.interimResults = true;
      recognition.continuous = false;

      recognition.onstart = () => {
        setIsListening(true);
        setVoiceMessage('Ouvindo em português... fale sua tarefa naturalmente.');
      };

      recognition.onresult = (event: any) => {
        const transcript = Array.from(event.results)
          .map((res: any) => res[0]?.transcript || '')
          .join(' ')
          .trim();
        if (transcript) setRawInput(transcript);
      };

      recognition.onerror = () => {
        setIsListening(false);
        setVoiceMessage('Não foi possível capturar áudio. Verifique a permissão do microfone.');
      };

      recognition.onend = () => {
        setIsListening(false);
        setVoiceMessage(null);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceMessage('Microfone indisponível neste dispositivo.');
    }
  };

  const handleExtractFromText = async () => {
    if (!pasteText.trim()) return;
    if (!entitlements.canExtractTasksAI) {
      showPremiumModal(
        'A extração automática de tarefas de textos e WhatsApp via IA está disponível a partir do Evolux Orbit (R$ 9/ano).'
      );
      return;
    }
    const quota = consumeAIQuota(profile);
    if (!quota.allowed) {
      const msg = `Limite diário de IA atingido (${quota.used}/${quota.limit}). Evolua para o Nova para IA ilimitada.`;
      setExtractError(msg);
      showPremiumModal(msg);
      return;
    }

    setExtractingAI(true);
    setExtractError(null);
    try {
      const prompt = `Você é um extrator de tarefas de alta precisão.
Data de referência hoje: ${selectedDateStr}.
Extraia TODAS as ações, compromissos ou pendências do texto abaixo (que pode ser um e-mail, mensagem do WhatsApp, pauta de reunião ou lista solta).

Texto:
"""
${pasteText.trim()}
"""

Responda EXCLUSIVAMENTE com um JSON array de objetos neste formato:
[
  {
    "title": "Ação clara e objetiva",
    "date": "YYYY-MM-DD ou inbox",
    "scheduledTime": "HH:MM ou null",
    "durationMinutes": 30,
    "category": "routine | workout | finance | goal | custom",
    "notes": "Contexto curto opcional"
  }
]`;

      const res = await generateAI({
        prompt,
        model: 'gemini-4-hydrogen',
        responseMimeType: 'application/json',
      });

      const cleaned = res.text.replace(/```json|```/gi, '').trim();
      const parsed = JSON.parse(cleaned);
      if (Array.isArray(parsed) && parsed.length > 0) {
        setExtractedItems(
          parsed
            .filter((item) => item && typeof item.title === 'string' && item.title.trim())
            .map((item) => ({
              title: item.title.trim(),
              date: typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date) ? item.date : selectedDateStr,
              scheduledTime:
                typeof item.scheduledTime === 'string' && /^\d{2}:\d{2}$/.test(item.scheduledTime)
                  ? item.scheduledTime
                  : undefined,
              durationMinutes: typeof item.durationMinutes === 'number' ? item.durationMinutes : 30,
              category: ['routine', 'workout', 'finance', 'goal', 'custom'].includes(item.category)
                ? item.category
                : 'custom',
              notes: typeof item.notes === 'string' ? item.notes : undefined,
              selected: true,
            }))
        );
      } else {
        setExtractError('Nenhuma tarefa acionável identificada. Tente um texto mais específico.');
      }
    } catch (err: any) {
      setExtractError(err?.message || 'Erro ao analisar o texto com IA.');
    } finally {
      setExtractingAI(false);
    }
  };

  const handleConfirmExtracted = () => {
    const selected = extractedItems.filter((i) => i.selected);
    if (selected.length === 0) return;
    onCreateBatch(
      selected.map((i) => ({
        title: i.title,
        date: i.date || selectedDateStr,
        scheduledTime: i.scheduledTime,
        durationMinutes: i.durationMinutes,
        category: i.category || 'custom',
        notes: i.notes,
        isRecurring: false,
        isLongTerm: false,
      }))
    );
    setPasteText('');
    setExtractedItems([]);
    setShowImportModal(false);
  };

  return (
    <>
      <section className="bg-surface border border-surface-light rounded-2xl p-4 space-y-3">
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1 flex items-center bg-background border border-surface-light focus-within:border-neon-blue rounded-xl transition-colors">
            <Sparkles size={16} className="ml-3.5 text-neon-blue shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              placeholder='Ex: "Reunião com João amanhã às 14h #trabalho" ou "Pagar internet todo dia 10"'
              className="w-full bg-transparent px-3 py-3 text-sm text-text-primary placeholder:text-text-secondary/70 focus:outline-none min-h-[44px]"
            />
            {rawInput && (
              <button
                type="button"
                onClick={() => setRawInput('')}
                aria-label="Limpar entrada"
                className="p-2 text-text-secondary hover:text-text-primary"
              >
                <X size={15} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleVoiceCapture}
              title="Ditar tarefa por voz"
              aria-label="Ditar tarefa por voz"
              className={`min-h-[44px] min-w-[44px] px-3 rounded-xl border flex items-center justify-center transition-colors ${
                isListening
                  ? 'bg-red-500/20 border-red-500 text-red-400'
                  : 'bg-background border-surface-light text-text-secondary hover:text-text-primary'
              }`}
            >
              {isListening ? <MicOff size={17} /> : <Mic size={17} />}
            </button>

            <button
              type="button"
              onClick={() => {
                if (!entitlements.canExtractTasksAI) {
                  showPremiumModal(
                    'A extração automática de tarefas de textos e WhatsApp via IA está disponível a partir do Evolux Orbit (R$ 9/ano).'
                  );
                  return;
                }
                setShowImportModal(true);
              }}
              className="min-h-[44px] px-3.5 rounded-xl bg-background border border-surface-light hover:border-neon-purple/50 text-xs font-semibold text-text-primary flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MessageSquareText size={15} className="text-neon-purple" />
              <span className="hidden md:inline">Colar Texto IA</span>
              {!entitlements.canExtractTasksAI && (
                <Lock size={12} className="text-text-secondary shrink-0" />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenAdvancedModal}
              className="min-h-[44px] px-3.5 rounded-xl bg-background border border-surface-light hover:border-text-primary/30 text-xs font-semibold text-text-secondary hover:text-text-primary flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal size={15} />
              <span className="hidden md:inline">Completa</span>
            </button>

            <button
              type="submit"
              disabled={!rawInput.trim()}
              className="min-h-[44px] px-5 rounded-xl bg-neon-blue text-black font-bold text-xs uppercase tracking-wider hover:bg-neon-blue/90 transition-colors disabled:opacity-40 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus size={16} /> Adicionar
            </button>
          </div>
        </form>

        {/* Live NLP Detection Preview */}
        {parsedPreview && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-text-secondary px-1 pt-0.5">
            <span className="font-medium text-text-primary truncate max-w-xs">
              Título: <strong className="font-semibold">{parsedPreview.title}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Calendar size={12} className="text-neon-blue" />
              {parsedPreview.date === 'inbox' ? 'Inbox (sem data)' : parsedPreview.date}
            </span>
            {parsedPreview.scheduledTime && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-mono tabular-nums text-amber-400">
                  <Clock size={12} /> {parsedPreview.scheduledTime}
                  {parsedPreview.durationMinutes ? ` (${parsedPreview.durationMinutes}m)` : ''}
                </span>
              </>
            )}
            {parsedPreview.isRecurring && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-neon-purple">
                  <Repeat size={12} /> Recorrente
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Tag size={12} /> {parsedPreview.category}
            </span>
          </div>
        )}

        {voiceMessage && (
          <p className="text-xs text-amber-400 px-1">{voiceMessage}</p>
        )}
      </section>

      {/* AI WhatsApp / Email / Notes Extractor Modal */}
      <AnimatePresence>
        {showImportModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-background/90 z-[120] flex items-center justify-center p-4 backdrop-blur-md"
            onClick={() => setShowImportModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-surface border border-surface-light w-full max-w-lg rounded-3xl p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-text-primary flex items-center gap-2">
                    <MessageSquareText size={18} className="text-neon-purple" />
                    Captura Rápida por Mensagem ou E-mail
                  </h3>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Cole um texto do WhatsApp, e-mail ou pauta e extraia tarefas automaticamente.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  aria-label="Fechar captura"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-background border border-surface-light text-text-secondary hover:text-text-primary"
                >
                  <X size={18} />
                </button>
              </div>

              <textarea
                rows={5}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder="Ex: Precisamos enviar o relatório até amanhã 15h, pagar o boleto da internet hoje e agendar revisão médica na sexta."
                className="w-full bg-background border border-surface-light rounded-2xl p-3.5 text-sm text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-neon-purple"
              />

              {extractError && (
                <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl p-3">
                  {extractError}
                </p>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void handleExtractFromText()}
                  disabled={!pasteText.trim() || extractingAI}
                  className="px-4 py-2.5 rounded-xl bg-neon-purple text-white text-xs font-bold uppercase tracking-wider flex items-center gap-2 disabled:opacity-50 min-h-[44px]"
                >
                  {extractingAI ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
                  {extractingAI ? 'Analisando...' : 'Extrair Tarefas com IA'}
                </button>
              </div>

              {extractedItems.length > 0 && (
                <div className="space-y-3 pt-2 border-t border-surface-light">
                  <p className="text-xs font-bold text-text-primary">
                    {extractedItems.length} tarefa(s) identificada(s):
                  </p>
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {extractedItems.map((item, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          setExtractedItems((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, selected: !row.selected } : row))
                          )
                        }
                        className={`w-full text-left p-3 rounded-xl border flex items-start gap-3 transition-colors ${
                          item.selected
                            ? 'bg-neon-blue/5 border-neon-blue/50'
                            : 'bg-background/50 border-surface-light opacity-60'
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${
                            item.selected ? 'bg-neon-blue border-neon-blue text-black' : 'border-text-secondary'
                          }`}
                        >
                          {item.selected && <Check size={13} />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-text-primary">{item.title}</p>
                          <p className="text-[11px] text-text-secondary font-mono tabular-nums mt-0.5">
                            {item.date || selectedDateStr}
                            {item.scheduledTime ? ` · ${item.scheduledTime}` : ''}
                            {item.durationMinutes ? ` · ${item.durationMinutes}m` : ''}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handleConfirmExtracted}
                    className="w-full py-3 rounded-xl bg-neon-blue text-black font-bold text-xs uppercase tracking-wider min-h-[44px]"
                  >
                    Importar {extractedItems.filter((i) => i.selected).length} Selecionada(s)
                  </button>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

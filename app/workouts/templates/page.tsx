'use client';

import {
  useWorkoutStore,
  normalizeWorkoutPlan,
} from '@/lib/workoutStore';
import { useAppStore } from '@/lib/store';
import { getUserEntitlements } from '@/lib/plans';
import { useNavigate } from 'react-router-dom';
import { BottomNav } from '@/components/BottomNav';
import {
  ArrowLeft,
  Save,
  Activity,
  Upload,
  Download,
  Check,
  ChevronDown,
  ChevronUp,
  Zap,
  Search,
  X,
  Lock,
  AlertTriangle,
} from 'lucide-react';
import { useState, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { PREMADE_TEMPLATES } from '@/lib/templates';

const generateId = () =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : Math.random().toString(36).substring(2, 15);

export default function TemplatesPage() {
  const navigate = useNavigate();
  const {
    setPlan,
    currentPlan,
    setFreeWorkout,
    userTemplates,
    addUserTemplate,
  } = useWorkoutStore();
  const { profile, showPremiumModal } = useAppStore();
  const entitlements = getUserEntitlements(profile);
  const savedExtraCount = userTemplates?.length || 0;
  const reachedExtraLimit =
    entitlements.maxExtraWorkoutTemplates !== Infinity &&
    savedExtraCount >= entitlements.maxExtraWorkoutTemplates;

  const [importJson, setImportJson] = useState('');
  const [importError, setImportError] = useState('');
  const [copied, setCopied] = useState(false);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showJsonTools, setShowJsonTools] = useState(false);
  const [pendingApplyTemplate, setPendingApplyTemplate] = useState<any | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  const categories = useMemo(
    () =>
      Array.from(
        new Set(PREMADE_TEMPLATES.map((t) => t.category).filter(Boolean))
      ),
    []
  );

  const filteredTemplates = useMemo(() => {
    let list = selectedCategory
      ? PREMADE_TEMPLATES.filter((t) => t.category === selectedCategory)
      : PREMADE_TEMPLATES;

    if (searchQuery.trim()) {
      const q = searchQuery
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();
      list = list.filter((tpl) => {
        const hay = `${tpl.phaseName || ''} ${tpl.subcategory || ''} ${tpl.planPromptDescription || ''} ${tpl.level || ''}`
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        return hay.includes(q);
      });
    }
    return list;
  }, [selectedCategory, searchQuery]);

  const startFreeWorkoutFromTemplate = (day: any) => {
    const freeDay = {
      ...day,
      dayName: `Livre: ${day.focus}`,
      focus: day.focus || 'Treino Livre',
      isRest: false,
      exercises: (day.exercises || []).map((ex: any) => ({
        ...ex,
        sets: ex.sets || 3,
        reps: ex.reps || '10-12',
        restSeconds: ex.restSeconds || 60,
      })),
    };
    setFreeWorkout(freeDay);
    navigate('/workouts/active?free=true');
  };

  const applyTemplate = (template: any) => {
    const newId = generateId();
    const normalizedPlan = normalizeWorkoutPlan({
      ...template,
      id: newId,
      phaseId: newId,
      programName: template.programName || template.phaseName || 'Programa Evolux',
      generatedAt: new Date().toISOString(),
    });
    setPlan(normalizedPlan);
    navigate('/workouts');
  };

  const handleRequestApplyTemplate = (template: any) => {
    if (currentPlan) {
      setPendingApplyTemplate(template);
    } else {
      applyTemplate(template);
    }
  };

  const handleSaveAsExtra = (tpl: any) => {
    if (reachedExtraLimit) {
      showPremiumModal(
        `O Plano Base permite salvar ${entitlements.maxExtraWorkoutTemplates} treino extra. Assine o Evolux Orbit (R$ 9/ano) para biblioteca ilimitada.`
      );
      return;
    }

    const newId = generateId();
    const extraPlan = normalizeWorkoutPlan({
      ...tpl,
      id: newId,
      phaseId: newId,
      programName: tpl.programName || tpl.phaseName,
      generatedAt: new Date().toISOString(),
    });
    addUserTemplate(extraPlan);
    setSavedToast(`"${tpl.phaseName}" salvo nos Treinos Extras.`);
    setTimeout(() => setSavedToast(null), 3500);
  };

  const handleImport = () => {
    try {
      const parsed = JSON.parse(importJson);
      const candidatePlan =
        parsed.type === 'workout_plan' && parsed.plan
          ? parsed.plan
          : parsed.currentPlan
            ? parsed.currentPlan
            : parsed;

      if (!candidatePlan?.schedule || !Array.isArray(candidatePlan.schedule)) {
        throw new Error("JSON inválido (falta 'schedule' ou formato incorreto).");
      }
      applyTemplate(candidatePlan);
    } catch (e: any) {
      setImportError(e.message || 'Erro ao interpretar JSON.');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        setImportJson(text);
        const parsed = JSON.parse(text);
        const candidate =
          parsed.plan || parsed.currentPlan || parsed;
        if (!candidate?.schedule) throw new Error();
        setImportError('');
      } catch {
        setImportError('O arquivo não contém um treino JSON válido.');
      }
    };
    reader.readAsText(file);
  };

  const handleExport = () => {
    if (!currentPlan) return;
    const jsonStr = JSON.stringify(currentPlan, null, 2);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(jsonStr).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);

    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Evolux_${(currentPlan.phaseName || currentPlan.programName || 'treino').replace(/\s+/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-[100dvh] bg-background pb-safe-nav overflow-x-clip text-text-primary font-sans">
      <header className="px-safe-4 pt-safe-4 pb-3.5 sticky top-0 bg-background/95 backdrop-blur-xl z-20 border-b border-surface-light">
        <div className="max-w-4xl mx-auto flex justify-between items-center gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label="Voltar"
              className="w-11 h-11 flex items-center justify-center bg-surface border border-surface-light rounded-xl text-text-secondary hover:text-text-primary transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft size={18} />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg font-bold text-text-primary leading-tight truncate">
                Templates de Treino
              </h1>
              <p className="text-xs text-neon-blue font-medium truncate">
                Protocolos prontos e backup
              </p>
            </div>
          </div>

          {entitlements.maxExtraWorkoutTemplates !== Infinity && (
            <span className="text-[11px] font-mono tabular-nums text-text-secondary bg-surface border border-surface-light px-2.5 py-1.5 rounded-lg shrink-0">
              Extras: {savedExtraCount}/{entitlements.maxExtraWorkoutTemplates}
            </span>
          )}
        </div>
      </header>

      <main className="p-4 max-w-4xl mx-auto space-y-6">
        {savedToast && (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold flex items-center gap-2">
            <Check size={15} />
            <span>{savedToast}</span>
          </div>
        )}

        {/* Protocolos Prontos */}
        <section className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <h2 className="text-xs font-semibold text-text-secondary flex items-center gap-1.5">
              <Zap size={14} className="text-neon-blue" /> Protocolos prontos ({filteredTemplates.length})
            </h2>

            <div className="relative sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary w-3.5 h-3.5" />
              <input
                type="text"
                placeholder="Buscar protocolo..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-10 bg-surface border border-surface-light rounded-xl pl-9 pr-8 text-xs text-text-primary outline-none focus:border-neon-blue"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Limpar busca"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-text-secondary hover:text-text-primary cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {categories.length > 0 && (
            <div className="flex gap-1.5 overflow-x-auto pb-1 hide-scrollbar">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory(null);
                  setExpandedIndex(null);
                }}
                className={`h-10 px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                  !selectedCategory
                    ? 'bg-neon-blue text-black font-bold'
                    : 'bg-surface border border-surface-light text-text-secondary hover:text-text-primary'
                }`}
              >
                Todos
              </button>
              {categories.map((cat) => (
                <button
                  key={cat as string}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat as string);
                    setExpandedIndex(null);
                  }}
                  className={`h-10 px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                    selectedCategory === cat
                      ? 'bg-neon-blue text-black font-bold'
                      : 'bg-surface border border-surface-light text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {cat as string}
                </button>
              ))}
            </div>
          )}

          <div className="space-y-3">
            {filteredTemplates.map((tpl, idx) => {
              const originalIndex = PREMADE_TEMPLATES.indexOf(tpl);
              const isExpanded = expandedIndex === originalIndex;
              return (
                <div
                  key={tpl.id || originalIndex}
                  className={`bg-surface rounded-2xl overflow-hidden border transition-colors ${
                    isExpanded
                      ? 'border-neon-blue/50'
                      : 'border-surface-light hover:border-text-primary/20'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedIndex(isExpanded ? null : originalIndex)
                    }
                    className="w-full flex justify-between items-start gap-3 p-4 text-left cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="text-[11px] font-semibold text-neon-blue block">
                        {tpl.category || 'Template'}
                        {tpl.subcategory ? ` · ${tpl.subcategory}` : ''}
                      </span>
                      <h3 className="text-base font-bold text-text-primary mt-0.5 leading-snug">
                        {tpl.phaseName}
                      </h3>
                      <p
                        className={`text-xs text-text-secondary mt-1 ${
                          isExpanded ? '' : 'line-clamp-2'
                        }`}
                      >
                        {tpl.planPromptDescription}
                      </p>

                      <p className="text-[11px] font-mono tabular-nums text-text-secondary mt-2">
                        {[
                          tpl.level,
                          tpl.daysPerWeek ? `${tpl.daysPerWeek} dias/sem` : null,
                          tpl.durationWeeks ? `${tpl.durationWeeks} sem` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-background border border-surface-light flex items-center justify-center text-text-secondary shrink-0">
                      {isExpanded ? (
                        <ChevronUp size={16} />
                      ) : (
                        <ChevronDown size={16} />
                      )}
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="px-4 pb-4 pt-2 border-t border-surface-light space-y-4">
                      <div className="space-y-2">
                        <h4 className="text-xs font-semibold text-text-secondary">
                          Cronograma semanal
                        </h4>
                        <div className="space-y-2">
                          {tpl.schedule.map((day: any, j: number) => (
                            <div
                              key={j}
                              className="flex flex-col sm:flex-row sm:items-center justify-between p-3 rounded-xl bg-background border border-surface-light gap-3"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-text-primary text-xs">
                                    {(day.dayName || `Dia ${j + 1}`).split('-')[0]}
                                  </span>
                                  <span className="text-text-secondary">·</span>
                                  <span
                                    className={`text-xs font-medium truncate ${
                                      day.isRest
                                        ? 'text-text-secondary'
                                        : 'text-neon-blue'
                                    }`}
                                  >
                                    {day.focus}
                                  </span>
                                </div>
                                {!day.isRest && day.exercises && (
                                  <p className="text-[11px] text-text-secondary mt-1 truncate">
                                    {day.exercises
                                      .slice(0, 3)
                                      .map((ex: any) => `${ex.sets}x ${ex.name}`)
                                      .join(' · ')}
                                    {day.exercises.length > 3
                                      ? ` +${day.exercises.length - 3}`
                                      : ''}
                                  </p>
                                )}
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <span className="text-[11px] font-mono tabular-nums text-text-secondary">
                                  {day.exercises?.length || 0} exs
                                </span>
                                {!day.isRest && (
                                  <button
                                    type="button"
                                    onClick={() => startFreeWorkoutFromTemplate(day)}
                                    className="h-10 px-3.5 bg-surface border border-surface-light hover:border-neon-blue text-text-primary hover:text-neon-blue rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <Activity size={13} /> Testar
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleSaveAsExtra(tpl)}
                          className="flex-1 h-11 rounded-xl bg-background border border-surface-light hover:border-neon-blue/40 text-text-primary font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Save size={15} />
                          <span>Salvar no Extra</span>
                          {reachedExtraLimit && <Lock size={12} className="opacity-75" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRequestApplyTemplate(tpl)}
                          className="flex-[1.5] h-11 rounded-xl bg-neon-blue text-black font-bold text-xs flex items-center justify-center gap-1.5 hover:brightness-110 transition-all cursor-pointer"
                        >
                          <Check size={15} /> Aplicar Template
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {filteredTemplates.length === 0 && (
              <div className="py-10 px-4 bg-surface border border-dashed border-surface-light rounded-2xl text-center text-xs text-text-secondary">
                Nenhum template encontrado para essa busca.
              </div>
            )}
          </div>
        </section>

        {/* Exportar e Importar JSON (Compacto e Recolhível) */}
        <section className="border-t border-surface-light pt-5">
          <button
            type="button"
            onClick={() => setShowJsonTools((prev) => !prev)}
            className="w-full h-12 px-4 bg-surface border border-surface-light rounded-2xl flex items-center justify-between text-left hover:border-neon-blue/40 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <Upload size={16} className="text-neon-blue" />
              <span className="text-sm font-bold text-text-primary">
                Importar ou Exportar Backup JSON
              </span>
            </div>
            {showJsonTools ? (
              <ChevronUp size={16} className="text-text-secondary" />
            ) : (
              <ChevronDown size={16} className="text-text-secondary" />
            )}
          </button>

          {showJsonTools && (
            <div className="mt-3 space-y-4">
              {currentPlan && (
                <div className="bg-surface border border-surface-light p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-text-primary text-sm">
                      {currentPlan.phaseName ||
                        currentPlan.programName ||
                        'Treino Personalizado'}
                    </p>
                    <p className="text-xs text-text-secondary">
                      Exportar plano atual em JSON
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleExport}
                    className="h-11 px-4 bg-background border border-surface-light rounded-xl text-text-primary hover:border-neon-blue hover:text-neon-blue transition-colors font-semibold text-xs flex gap-2 items-center justify-center cursor-pointer"
                  >
                    {copied ? (
                      <Check size={15} className="text-emerald-400" />
                    ) : (
                      <Download size={15} />
                    )}
                    <span>{copied ? 'Copiado & Baixado' : 'Exportar JSON'}</span>
                  </button>
                </div>
              )}

              <div className="bg-surface border border-surface-light p-4 rounded-2xl space-y-3">
                <input
                  type="file"
                  accept=".json"
                  className="hidden"
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full h-14 border border-dashed border-surface-light text-text-secondary rounded-xl hover:border-neon-blue/50 hover:text-neon-blue transition-colors text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Upload size={16} /> Selecionar arquivo .json
                </button>

                <textarea
                  value={importJson}
                  onChange={(e) => {
                    setImportJson(e.target.value);
                    setImportError('');
                  }}
                  className="w-full bg-background border border-surface-light rounded-xl p-3 text-text-primary focus:border-neon-blue outline-none text-xs font-mono h-32 resize-none"
                  placeholder="Ou cole aqui o JSON do treino..."
                />
                {importError && (
                  <p className="text-xs font-medium text-red-400 bg-red-500/10 p-2.5 rounded-lg border border-red-500/20">
                    {importError}
                  </p>
                )}
                <button
                  type="button"
                  onClick={handleImport}
                  disabled={!importJson.trim()}
                  className="w-full h-11 bg-neon-blue text-black rounded-xl font-bold text-xs disabled:opacity-40 transition-all cursor-pointer"
                >
                  Importar e Aplicar
                </button>
              </div>
            </div>
          )}
        </section>
      </main>

      {/* Confirm Overwrite Modal */}
      <AnimatePresence>
        {pendingApplyTemplate && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-background/85 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="bg-surface border border-surface-light rounded-2xl p-5 max-w-sm w-full space-y-4"
            >
              <div className="flex items-center gap-2.5 text-neon-blue">
                <AlertTriangle size={20} />
                <h3 className="text-base font-bold text-text-primary">
                  Substituir Plano Atual?
                </h3>
              </div>
              <p className="text-xs text-text-secondary leading-relaxed">
                O template <strong className="text-text-primary">{pendingApplyTemplate.phaseName}</strong> passará a ser sua ficha semanal principal. Seu histórico concluído continuará intacto.
              </p>
              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setPendingApplyTemplate(null)}
                  className="flex-1 h-11 rounded-xl bg-background border border-surface-light text-text-primary text-xs font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const tpl = pendingApplyTemplate;
                    setPendingApplyTemplate(null);
                    applyTemplate(tpl);
                  }}
                  className="flex-1 h-11 rounded-xl bg-neon-blue text-black text-xs font-bold cursor-pointer"
                >
                  Aplicar Plano
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <BottomNav />
    </div>
  );
}

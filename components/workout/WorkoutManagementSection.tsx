'use client';

import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  Zap,
  TrendingUp,
  Sparkles,
  Dumbbell,
  Download,
  FolderDown,
  Upload,
  Trash2,
  ChevronRight,
  ChevronDown,
  AlertTriangle,
  CheckCircle2,
  X,
  ListChecks,
  Lock,
} from 'lucide-react';
import { useWorkoutStore, normalizeWorkoutPlan } from '@/lib/workoutStore';
import { useAppStore } from '@/lib/store';
import { getUserEntitlements } from '@/lib/plans';

export function WorkoutManagementSection() {
  const navigate = useNavigate();
  const { currentPlan, deleteCurrentPlan } = useWorkoutStore();
  const { profile, showPremiumModal } = useAppStore();
  const entitlements = getUserEntitlements(profile);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [confirmDeleteModal, setConfirmDeleteModal] = useState(false);
  const [showDataTools, setShowDataTools] = useState(false);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 4000);
  };

  const handleExportBackup = () => {
    const store = useWorkoutStore.getState();
    const backupData = {
      appName: 'EVOLUX',
      type: 'workout_backup',
      version: '1.0',
      exportedAt: new Date().toISOString(),
      currentPlan: store.currentPlan,
      questionnaire: store.questionnaire,
      workoutHistory: store.workoutHistory || [],
      userTemplates: store.userTemplates || [],
      settings: store.settings,
    };

    const jsonStr = JSON.stringify(backupData, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `evolux_backup_completo_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup completo baixado com sucesso!');
  };

  const handleExportCurrentPlan = () => {
    const store = useWorkoutStore.getState();
    if (!store.currentPlan) {
      showToast('Nenhum treino ativo para exportar.', 'error');
      return;
    }
    const planData = {
      appName: 'EVOLUX',
      type: 'workout_plan',
      version: '1.0',
      exportedAt: new Date().toISOString(),
      plan: store.currentPlan,
    };

    const jsonStr = JSON.stringify(planData, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const planName = (store.currentPlan.phaseName || store.currentPlan.programName || 'treino')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '_');
    a.download = `evolux_treino_${planName}_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Treino salvo em arquivo JSON!');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        const parsed = JSON.parse(content);
        const store = useWorkoutStore.getState();

        if (parsed.type === 'workout_backup' || parsed.currentPlan || parsed.userTemplates || parsed.workoutHistory) {
          if (parsed.currentPlan) store.setPlan(normalizeWorkoutPlan(parsed.currentPlan));
          if (parsed.questionnaire) store.setQuestionnaireData(parsed.questionnaire);
          if (parsed.workoutHistory && Array.isArray(parsed.workoutHistory)) store.setWorkoutHistory(parsed.workoutHistory);
          if (parsed.userTemplates && Array.isArray(parsed.userTemplates)) {
            store.setUserTemplates(parsed.userTemplates.map((t: any) => normalizeWorkoutPlan(t)));
          }
          if (parsed.settings) store.updateSettings(parsed.settings);
          showToast('Backup completo importado!');
        } else if (parsed.type === 'workout_plan' && parsed.plan) {
          const normalized = normalizeWorkoutPlan(parsed.plan);
          store.setPlan(normalized);
          showToast(`Treino "${normalized.programName || normalized.phaseName}" carregado!`);
        } else if (parsed.schedule && Array.isArray(parsed.schedule)) {
          store.setPlan(normalizeWorkoutPlan(parsed));
          showToast('Plano importado com sucesso!');
        } else if (parsed.exercises && Array.isArray(parsed.exercises)) {
          const customPlan = normalizeWorkoutPlan({
            id: `imported_${Date.now()}`,
            generatedAt: new Date().toISOString(),
            phaseName: parsed.focus || parsed.dayName || 'Treino Importado',
            schedule: [parsed],
          });
          store.setPlan(customPlan);
          showToast('Treino avulso importado!');
        } else {
          showToast('Formato JSON não reconhecido.', 'error');
        }
      } catch (err) {
        console.error(err);
        showToast('Erro ao ler arquivo JSON.', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const shortcuts = [
    {
      to: '/workouts/free',
      icon: Zap,
      title: 'Treino Livre',
      subtitle: 'Montar ou iniciar rápido',
      locked: false,
    },
    {
      to: '/workouts/history',
      icon: TrendingUp,
      title: 'Histórico & PRs',
      subtitle: 'Cargas, volume e recordes',
      locked: false,
    },
    {
      to: '/workouts/library',
      icon: Dumbbell,
      title: 'Biblioteca',
      subtitle: 'Movimentos e execuções',
      locked: false,
    },
    {
      to: '/workouts/templates',
      icon: Sparkles,
      title: 'Templates',
      subtitle: 'Fichas prontas e JSON',
      locked: false,
    },
    ...(currentPlan
      ? [
          {
            to: '/workouts/progression',
            icon: ListChecks,
            title: 'Progressão',
            subtitle: 'Fases e semanas do ciclo',
            locked: !entitlements.canUseWorkoutProgression,
          },
        ]
      : []),
  ];

  return (
    <section className="pb-6 space-y-4">
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className={`p-3.5 rounded-xl flex items-center justify-between gap-3 text-xs font-semibold border ${
              toast.type === 'error'
                ? 'bg-red-500/10 border-red-500/30 text-red-400'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
            }`}
          >
            <div className="flex items-center gap-2">
              {toast.type === 'error' ? <AlertTriangle size={15} /> : <CheckCircle2 size={15} />}
              <span>{toast.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Fechar aviso"
              className="opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X size={14} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Atalhos Simples */}
      <div className="space-y-2.5">
        <h2 className="text-sm font-bold text-text-secondary">Atalhos</h2>
        <div className="grid grid-cols-2 gap-2.5">
          {shortcuts.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.to}
                type="button"
                onClick={() => {
                  if (item.locked) {
                    showPremiumModal(
                      'A progressão semanal detalhada por fases está disponível a partir do Evolux Orbit (R$ 9/ano).'
                    );
                    return;
                  }
                  navigate(item.to);
                }}
                className="bg-surface border border-surface-light rounded-2xl p-3.5 flex items-start justify-between gap-2 hover:border-neon-blue/40 transition-colors group text-left cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-neon-blue/10 text-neon-blue flex items-center justify-center mb-2.5">
                    <Icon size={16} />
                  </div>
                  <h3 className="text-sm font-bold text-text-primary group-hover:text-neon-blue transition-colors truncate flex items-center gap-1.5">
                    <span>{item.title}</span>
                    {item.locked && <Lock size={12} className="text-text-secondary shrink-0" />}
                  </h3>
                  <p className="text-[11px] text-text-secondary mt-0.5 line-clamp-1">
                    {item.subtitle}
                  </p>
                </div>
                <ChevronRight
                  size={15}
                  className="text-text-secondary/50 group-hover:text-neon-blue shrink-0 mt-1 transition-colors"
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Gestão & Backup Enxuto */}
      <div className="bg-surface border border-surface-light rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowDataTools((prev) => !prev)}
          className="w-full min-h-[48px] px-4 py-3.5 flex items-center justify-between text-left hover:bg-surface-light/40 transition-colors cursor-pointer"
        >
          <span className="text-xs font-semibold text-text-secondary">
            Gerenciar Plano & Backup JSON
          </span>
          <ChevronDown
            size={16}
            className={`text-text-secondary transition-transform ${showDataTools ? 'rotate-180' : ''}`}
          />
        </button>

        <AnimatePresence>
          {showDataTools && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden border-t border-surface-light"
            >
              <input
                type="file"
                ref={fileInputRef}
                accept=".json"
                onChange={handleFileChange}
                className="hidden"
              />
              <div className="p-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleExportCurrentPlan}
                  disabled={!currentPlan}
                  className="h-11 px-3 rounded-xl bg-background border border-surface-light hover:border-neon-blue/40 text-xs font-semibold text-text-primary flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer transition-colors"
                >
                  <Download size={14} className="text-neon-blue" />
                  <span>Exportar Plano</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="h-11 px-3 rounded-xl bg-background border border-surface-light hover:border-neon-blue/40 text-xs font-semibold text-text-primary flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <FolderDown size={14} className="text-neon-blue" />
                  <span>Backup Completo</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-11 px-3 rounded-xl bg-background border border-surface-light hover:border-neon-blue/40 text-xs font-semibold text-text-primary flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Upload size={14} className="text-neon-blue" />
                  <span>Importar JSON</span>
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmDeleteModal(true)}
                  disabled={!currentPlan}
                  className="h-11 px-3 rounded-xl bg-red-500/10 border border-red-500/20 hover:bg-red-500/20 text-xs font-semibold text-red-400 flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer transition-colors"
                >
                  <Trash2 size={14} />
                  <span>Excluir Plano</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Confirm Delete Modal */}
      <AnimatePresence>
        {confirmDeleteModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-background/85 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="bg-surface w-full max-w-sm rounded-2xl p-5 border border-surface-light space-y-4"
            >
              <div className="flex items-center gap-2.5 text-red-400">
                <Trash2 size={20} />
                <h3 className="text-lg font-bold text-text-primary">Excluir Plano Ativo</h3>
              </div>
              <p className="text-text-secondary text-xs leading-relaxed">
                Isso removerá seu plano atual para que você crie ou importe outro. Seu histórico concluído permanecerá salvo.
              </p>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteModal(false)}
                  className="flex-1 h-11 bg-background border border-surface-light hover:bg-surface-light text-text-primary font-semibold text-xs rounded-xl cursor-pointer transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteCurrentPlan();
                    setConfirmDeleteModal(false);
                    showToast('Plano de treino excluído.');
                  }}
                  className="flex-1 h-11 bg-red-500 hover:bg-red-600 text-white font-bold text-xs rounded-xl cursor-pointer transition-colors"
                >
                  Excluir
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

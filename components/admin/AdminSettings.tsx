'use client';

import { useState, useEffect, useCallback } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { db, auth } from '@/lib/firebase';
import { useAppStore } from '@/lib/store';
import { logAdminAction } from '@/lib/admin';
import { Save, RefreshCw, AlertTriangle, CheckCircle, X } from 'lucide-react';

interface SystemFeatures {
  ai_coach: boolean;
  social_feed: boolean;
  store: boolean;
}

const FEATURE_META: Array<{ key: keyof SystemFeatures; label: string; description: string }> = [
  {
    key: 'ai_coach',
    label: 'Coach IA',
    description: 'Libera a tela /ai-coach e o card de Inteligência Evolux no dashboard.',
  },
  {
    key: 'social_feed',
    label: 'Ranking Social Global',
    description: 'Controla a aba "Supremacia" (ranking global entre exploradores) em /ranking.',
  },
  {
    key: 'store',
    label: 'Loja de Cosméticos & Planos',
    description: 'Controla compras de planos (/plans, /checkout) e a aba de Cosméticos no /avatar.',
  },
];

export default function AdminSettings() {
  const { profile } = useAppStore();
  const [maintenance, setMaintenance] = useState(false);
  const [version, setVersion] = useState('1.5.0-beta');
  const [features, setFeatures] = useState<SystemFeatures>({
    ai_coach: true,
    social_feed: false,
    store: true,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const snap = await getDoc(doc(db, 'system', 'global_settings'));
      if (snap.exists()) {
        const parsed = snap.data();
        setMaintenance(Boolean(parsed.maintenance));
        setVersion(typeof parsed.version === 'string' && parsed.version.trim() ? parsed.version : '1.5.0-beta');
        if (parsed.features) {
          setFeatures({
            ai_coach: parsed.features.ai_coach ?? true,
            social_feed: parsed.features.social_feed ?? false,
            store: parsed.features.store ?? true,
          });
        }
      }
    } catch (e: any) {
      setFeedback({ type: 'error', text: 'Erro ao carregar configurações: ' + (e?.message || 'permissão negada') });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        loadSettings();
      }
    });
    return () => unsubscribe();
  }, [loadSettings]);

  const handleSave = async () => {
    const cleanVersion = version.trim();
    if (!cleanVersion) {
      setFeedback({ type: 'error', text: 'Informe uma versão válida do aplicativo.' });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      await setDoc(
        doc(db, 'system', 'global_settings'),
        {
          maintenance,
          version: cleanVersion,
          features,
          updated_at: new Date().toISOString(),
        },
        { merge: true }
      );
      if (profile?.id) {
        await logAdminAction(profile.id, 'UPDATE_SETTINGS', 'global_settings', {
          maintenance,
          version: cleanVersion,
          features,
        });
      }
      setFeedback({
        type: 'success',
        text: 'Configurações salvas e aplicadas em tempo real para todos os usuários.',
      });
    } catch (e: any) {
      setFeedback({ type: 'error', text: 'Erro ao salvar configurações: ' + (e?.message || 'falha de rede') });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold font-display text-text-primary">Configurações Globais</h1>
          <p className="text-xs text-text-secondary mt-0.5">
            Modo manutenção e ativação de módulos aplicados imediatamente no app
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={loadSettings}
            disabled={loading}
            className="px-3.5 py-2 rounded-lg bg-surface border border-surface-light hover:border-neon-blue/40 text-xs font-semibold text-text-secondary hover:text-text-primary flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin text-neon-blue' : ''} />
            Recarregar
          </button>
          <button
            onClick={handleSave}
            disabled={loading || saving}
            className="px-4 py-2 bg-neon-blue text-black font-bold text-xs rounded-lg flex items-center gap-1.5 hover:bg-neon-blue/90 transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <Save size={14} />
            {saving ? 'Salvando...' : 'Salvar'}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-300'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === 'success' ? <CheckCircle size={15} /> : <AlertTriangle size={15} />}
            {feedback.text}
          </span>
          <button onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100">
            <X size={14} />
          </button>
        </div>
      )}

      <div className="bg-surface border border-surface-light rounded-xl divide-y divide-surface-light">
        <div className="p-5 grid sm:grid-cols-2 gap-5 items-center">
          <div>
            <h2 className="text-sm font-semibold text-text-primary">Versão do Aplicativo</h2>
            <p className="text-xs text-text-secondary mt-0.5">Identificador exibido em metadados globais do sistema.</p>
          </div>
          <input
            type="text"
            value={version}
            disabled={loading}
            onChange={(e) => setVersion(e.target.value)}
            className="w-full bg-background border border-surface-light rounded-lg px-3.5 py-2 text-sm focus:border-neon-blue focus:outline-none font-mono disabled:opacity-50"
          />
        </div>

        <div className="p-5 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-red-400">Modo Manutenção</h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Exibe tela de manutenção em tempo real para todos os usuários exceto administradores.
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => setMaintenance((prev) => !prev)}
            aria-pressed={maintenance}
            className={`w-12 h-6 rounded-full relative transition-colors shrink-0 disabled:opacity-50 ${
              maintenance ? 'bg-red-500' : 'bg-surface-light'
            }`}
          >
            <div
              className={`w-4 h-4 bg-white rounded-full absolute top-1 transition-transform ${
                maintenance ? 'translate-x-7' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {FEATURE_META.map((item) => {
          const enabled = features[item.key];
          return (
            <div key={item.key} className="p-5 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-text-primary">{item.label}</h2>
                <p className="text-xs text-text-secondary mt-0.5">{item.description}</p>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => setFeatures((prev) => ({ ...prev, [item.key]: !enabled }))}
                aria-pressed={enabled}
                className={`w-11 h-6 rounded-full relative transition-colors shrink-0 disabled:opacity-50 ${
                  enabled ? 'bg-emerald-500' : 'bg-surface-light'
                }`}
              >
                <div
                  className={`w-4 h-4 bg-white rounded-full absolute top-1 transition-transform ${
                    enabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

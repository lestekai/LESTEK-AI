'use client';

import { useState, useEffect, useCallback } from 'react';
import { db, auth } from '@/lib/firebase';
import { collection, getCountFromServer } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { RefreshCw, AlertTriangle, ShieldCheck } from 'lucide-react';
import AdminDiagnostics from './AdminDiagnostics';

interface TableMetric {
  name: string;
  label: string;
  rows: number;
  estMbPerDoc: number;
  sizeMb: string;
}

const TRACKED_COLLECTIONS: Array<{ name: string; label: string; estMbPerDoc: number }> = [
  { name: 'profiles', label: 'Perfis de Usuários', estMbPerDoc: 0.05 },
  { name: 'tasks', label: 'Tarefas & Hábitos', estMbPerDoc: 0.1 },
  { name: 'workouts', label: 'Treinos Ativos', estMbPerDoc: 0.2 },
  { name: 'workout_history', label: 'Histórico de Treinos', estMbPerDoc: 0.15 },
  { name: 'workout_generation_requests', label: 'Requisições IA de Treino', estMbPerDoc: 0.05 },
  { name: 'ai_memory', label: 'Memória do Coach IA', estMbPerDoc: 0.1 },
  { name: 'ai_history', label: 'Histórico de Prompts IA', estMbPerDoc: 0.08 },
  { name: 'finances', label: 'Registros Financeiros', estMbPerDoc: 0.05 },
  { name: 'user_inventory', label: 'Inventário Cosmético', estMbPerDoc: 0.05 },
  { name: 'notifications', label: 'Notificações Diretas', estMbPerDoc: 0.03 },
  { name: 'admin_broadcasts', label: 'Comunicados Globais', estMbPerDoc: 0.04 },
  { name: 'feedbacks', label: 'Feedbacks & Suporte', estMbPerDoc: 0.03 },
  { name: 'admin_logs', label: 'Logs de Auditoria', estMbPerDoc: 0.03 },
  { name: 'system', label: 'Configurações Globais', estMbPerDoc: 0.01 },
];

export default function AdminDatabase() {
  const [tables, setTables] = useState<TableMetric[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchCounts = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      let failedCount = 0;
      const results = await Promise.all(
        TRACKED_COLLECTIONS.map(async (col) => {
          try {
            const snap = await getCountFromServer(collection(db, col.name));
            const rows = snap.data().count || 0;
            return {
              ...col,
              rows,
              sizeMb: (rows * col.estMbPerDoc).toFixed(2),
            };
          } catch {
            failedCount++;
            return {
              ...col,
              rows: 0,
              sizeMb: '0.00',
            };
          }
        })
      );

      setTables(results);
      if (failedCount === TRACKED_COLLECTIONS.length) {
        setErrorMsg('Não foi possível consultar as coleções do Firestore. Verifique suas permissões de administrador.');
      } else if (failedCount > 0) {
        setErrorMsg(`${failedCount} coleção(ões) não puderam ser contadas por falta de permissão ou índice.`);
      }
    } catch (err: any) {
      setErrorMsg('Erro ao inspecionar coleções: ' + (err?.message || 'falha inesperada'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        fetchCounts();
      }
    });
    return () => unsubscribe();
  }, [fetchCounts]);

  const totalRows = tables.reduce((acc, curr) => acc + curr.rows, 0);
  const totalUsedMbNum = tables.reduce((acc, curr) => acc + parseFloat(curr.sizeMb), 0);
  const totalUsedMb = totalUsedMbNum.toFixed(2);
  const maxCapacityMb = 1024;
  const percentUsed = Math.min(100, (totalUsedMbNum / maxCapacityMb) * 100);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold font-display text-text-primary">Banco de Dados</h1>
          <p className="text-xs text-text-secondary mt-0.5">Integridade de perfis, contagens por coleção e regras de segurança</p>
        </div>
        <button
          onClick={fetchCounts}
          disabled={loading}
          className="px-4 py-2 rounded-lg bg-surface border border-surface-light hover:border-neon-blue/40 text-xs font-semibold text-text-secondary hover:text-text-primary flex items-center gap-2 transition-colors disabled:opacity-50 whitespace-nowrap"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin text-neon-blue' : ''} />
          Atualizar Contagens
        </button>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-center gap-2">
          <AlertTriangle size={16} className="shrink-0 text-amber-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      <AdminDiagnostics onDataUpdated={fetchCounts} />

      <div className="bg-surface border border-surface-light p-5 rounded-xl space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-text-primary">Volume Estimado de Documentos</h2>
            <p className="text-xs text-text-secondary mt-0.5">Estimativa aproximada por volume de documentos no Firestore</p>
          </div>
          <div className="text-right font-mono tabular-nums">
            <span className="text-2xl font-bold text-text-primary">{totalUsedMb} MB</span>
            <span className="text-xs text-text-secondary ml-1.5">/ {maxCapacityMb} MB</span>
          </div>
        </div>

        <div className="h-2.5 bg-background rounded-full overflow-hidden border border-surface-light">
          <div
            className="h-full bg-neon-blue transition-all"
            style={{ width: `${Math.max(percentUsed, totalRows > 0 ? 1.5 : 0)}%` }}
          />
        </div>

        <div className="flex flex-wrap justify-between gap-2 text-xs text-text-secondary font-mono tabular-nums">
          <span>{totalRows} documento(s) totais</span>
          <span>{percentUsed.toFixed(2)}% da cota de referência (1 GB)</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 bg-surface border border-surface-light rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-surface-light">
            <h2 className="text-sm font-semibold text-text-primary">Coleções Ativas</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="text-xs font-medium text-text-secondary border-b border-surface-light bg-background/40">
                <tr>
                  <th className="px-5 py-2.5">Coleção</th>
                  <th className="px-5 py-2.5">Descrição</th>
                  <th className="px-5 py-2.5 text-right">Docs</th>
                  <th className="px-5 py-2.5 text-right">Estimativa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-light">
                {tables.map((table) => (
                  <tr key={table.name} className="hover:bg-text-primary/[0.02]">
                    <td className="px-5 py-2.5 font-mono text-xs font-semibold text-text-primary">{table.name}</td>
                    <td className="px-5 py-2.5 text-xs text-text-secondary">{table.label}</td>
                    <td className="px-5 py-2.5 text-xs font-mono tabular-nums text-right text-text-primary">{table.rows}</td>
                    <td className="px-5 py-2.5 text-xs font-mono tabular-nums text-right text-neon-blue">~{table.sizeMb} MB</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-surface border border-surface-light rounded-xl p-5">
          <h2 className="text-sm font-semibold text-text-primary mb-4">Segurança e Arquitetura</h2>
          <div className="divide-y divide-surface-light text-xs">
            <div className="py-3 first:pt-0 flex items-center justify-between gap-2">
              <span className="text-text-secondary">Conexão</span>
              <span className="font-semibold text-emerald-400">Online</span>
            </div>
            <div className="py-3 flex items-center justify-between gap-2">
              <span className="text-text-secondary">Banco</span>
              <span className="font-semibold text-text-primary">Firebase Firestore</span>
            </div>
            <div className="py-3 flex items-center justify-between gap-2">
              <span className="text-text-secondary">Security Rules</span>
              <span className="font-semibold text-emerald-400 flex items-center gap-1">
                <ShieldCheck size={13} /> UID + Admin
              </span>
            </div>
            <div className="py-3 flex items-center justify-between gap-2">
              <span className="text-text-secondary">Senhas em texto</span>
              <span className="font-semibold text-emerald-400">Bloqueadas</span>
            </div>
            <div className="py-3 last:pb-0 flex items-center justify-between gap-2">
              <span className="text-text-secondary">Tempo real</span>
              <span className="font-semibold text-neon-blue">onSnapshot ativo</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

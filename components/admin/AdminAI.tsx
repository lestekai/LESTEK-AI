'use client';

import { useState, useEffect, useCallback } from 'react';
import { db, auth } from '@/lib/firebase';
import { collection, getDocs } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { parseTimestampMs, formatLocalDateYYYYMMDD } from '@/lib/admin';
import { BrainCircuit, RefreshCw, AlertTriangle } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

export default function AdminAI() {
  const [stats, setStats] = useState({ totalCalls: 0, usersUsingAI: 0, totalTokens: 0 });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [chartData, setChartData] = useState<Array<{ date: string; calls: number; tokens: number }>>([]);

  const fetchStats = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const snapshot = await getDocs(collection(db, 'ai_history'));
      const data = snapshot.docs.map((d) => d.data() as Record<string, any>);

      const uniqueUsers = new Set(data.map((d) => d.user_id).filter(Boolean)).size;
      const sumTokens = data.reduce((acc, curr) => acc + (Number(curr.tokens_used) || 0), 0);
      setStats({ totalCalls: data.length, usersUsingAI: uniqueUsers, totalTokens: sumTokens });

      const now = new Date();
      const grouped: Array<{ date: string; calls: number; tokens: number }> = [];
      for (let i = 14; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        const dateKey = formatLocalDateYYYYMMDD(d);
        const displayDate = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

        const dayData = data.filter((item) => {
          const ms = parseTimestampMs(item.created_at);
          if (!ms) return false;
          return formatLocalDateYYYYMMDD(new Date(ms)) === dateKey;
        });

        grouped.push({
          date: displayDate,
          calls: dayData.length,
          tokens: dayData.reduce((acc, curr) => acc + (Number(curr.tokens_used) || 0), 0),
        });
      }
      setChartData(grouped);
    } catch (err: any) {
      setErrorMsg('Erro ao carregar dados do Coach IA: ' + (err?.message || 'falha de leitura'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        fetchStats();
      }
    });
    return () => unsubscribe();
  }, [fetchStats]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold font-display text-text-primary">Monitoramento de IA</h1>
          <p className="text-xs text-text-secondary mt-0.5">Volume de interações registradas em ai_history</p>
        </div>
        <button
          onClick={fetchStats}
          disabled={loading}
          className="px-4 py-2 rounded-lg bg-surface border border-surface-light hover:border-neon-blue/40 text-xs font-semibold text-text-secondary hover:text-text-primary flex items-center gap-2 transition-colors disabled:opacity-50 whitespace-nowrap"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin text-neon-blue' : ''} />
          Atualizar
        </button>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
          <AlertTriangle size={16} className="shrink-0 text-red-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="bg-surface border border-surface-light rounded-xl grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-surface-light">
        <div className="p-5">
          <div className="text-xs font-medium text-text-secondary">Total de Prompts</div>
          <div className="text-2xl font-bold font-mono tabular-nums mt-1.5">
            {loading ? '—' : stats.totalCalls}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-text-secondary">Usuários Únicos</div>
          <div className="text-2xl font-bold font-mono tabular-nums mt-1.5">
            {loading ? '—' : stats.usersUsingAI}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-text-secondary">Tokens Estimados</div>
          <div className="text-2xl font-bold font-mono tabular-nums mt-1.5 text-emerald-400">
            {loading ? '—' : stats.totalTokens}
          </div>
        </div>
      </div>

      <div className="bg-surface border border-surface-light rounded-xl p-5">
        <h2 className="text-sm font-semibold text-text-primary mb-4">
          Interações por Dia (Últimos 15 dias)
        </h2>
        {loading ? (
          <div className="h-[280px] flex items-center justify-center text-xs text-text-secondary">
            Carregando histórico de IA...
          </div>
        ) : stats.totalCalls === 0 ? (
          <div className="h-[220px] flex flex-col items-center justify-center text-center">
            <BrainCircuit size={28} className="text-text-secondary/30 mb-2" />
            <p className="text-sm font-semibold text-text-secondary">Nenhuma interação registrada</p>
            <p className="text-xs text-text-secondary/70 mt-1">
              Quando usuários enviarem prompts ao Coach IA, o gráfico diário aparecerá aqui.
            </p>
          </div>
        ) : (
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
              <AreaChart data={chartData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorAICalls" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#00d2ff" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#00d2ff" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="date" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#070a14', border: '1px solid #0d1326', borderRadius: '8px', fontSize: '12px' }}
                  itemStyle={{ color: '#00d2ff' }}
                />
                <Area type="monotone" dataKey="calls" name="Prompts" stroke="#00d2ff" strokeWidth={2} fillOpacity={1} fill="url(#colorAICalls)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}

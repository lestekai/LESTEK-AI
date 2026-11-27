'use client';

import { useEffect, useState, useCallback } from 'react';
import { db, auth } from '@/lib/firebase';
import { collection, getCountFromServer, getDocs } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { parseTimestampMs } from '@/lib/admin';
import { RefreshCw, AlertTriangle } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

interface OverviewStats {
  totalUsers: number;
  activeUsers: number;
  pendingOrSuspendedUsers: number;
  bannedUsers: number;
  totalTasks: number;
  baseUsers: number;
  orbitUsers: number;
  novaUsers: number;
  infiniteUsers: number;
  weeklyGrowth: number;
  activeRate: number;
}

export default function AdminOverview() {
  const [stats, setStats] = useState<OverviewStats>({
    totalUsers: 0,
    activeUsers: 0,
    pendingOrSuspendedUsers: 0,
    bannedUsers: 0,
    totalTasks: 0,
    baseUsers: 0,
    orbitUsers: 0,
    novaUsers: 0,
    infiniteUsers: 0,
    weeklyGrowth: 0,
    activeRate: 0,
  });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [growthData, setGrowthData] = useState<Array<{ date: string; usuarios: number }>>([]);

  const fetchStats = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [allUsersSnap, totalTasksSnap] = await Promise.all([
        getDocs(collection(db, 'profiles')),
        getCountFromServer(collection(db, 'tasks')).catch(() => null),
      ]);

      const allUsers = allUsersSnap.docs.map((d) => d.data());
      const totalUsers = allUsers.length;
      let activeUsers = 0;
      let bannedUsers = 0;
      let pendingOrSuspendedUsers = 0;
      let baseUsers = 0;
      let orbitUsers = 0;
      let novaUsers = 0;
      let infiniteUsers = 0;

      allUsers.forEach((u: any) => {
        const st = u.status || 'active';
        if (st === 'active') activeUsers++;
        else if (st === 'banned') bannedUsers++;
        else pendingOrSuspendedUsers++;

        const plan = u.equipped_cosmetics?.plan || u.plan || 'base';
        if (plan === 'orbit') orbitUsers++;
        else if (plan === 'nova') novaUsers++;
        else if (plan === 'infinite') infiniteUsers++;
        else baseUsers++;
      });

      const totalTasks = totalTasksSnap ? totalTasksSnap.data().count : 0;
      const activeRate = totalUsers > 0 ? Math.round((activeUsers / totalUsers) * 100) : 0;

      const now = new Date();
      const endOf14DaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 14, 23, 59, 59, 999).getTime();
      const endOf7DaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7, 23, 59, 59, 999).getTime();

      const users14DaysAgo = allUsers.filter((u: any) => {
        const ms = parseTimestampMs(u.created_at);
        return ms > 0 && ms <= endOf14DaysAgo;
      }).length;
      const users7DaysAgo = allUsers.filter((u: any) => {
        const ms = parseTimestampMs(u.created_at);
        return ms > 0 && ms <= endOf7DaysAgo;
      }).length;

      const newPrevWeek = Math.max(0, users7DaysAgo - users14DaysAgo);
      const newThisWeek = Math.max(0, totalUsers - users7DaysAgo);

      let weeklyGrowth = 0;
      if (newPrevWeek > 0) {
        weeklyGrowth = Math.round(((newThisWeek - newPrevWeek) / newPrevWeek) * 100);
      } else if (newThisWeek > 0) {
        weeklyGrowth = 100;
      }

      setStats({
        totalUsers,
        activeUsers,
        pendingOrSuspendedUsers,
        bannedUsers,
        totalTasks,
        baseUsers,
        orbitUsers,
        novaUsers,
        infiniteUsers,
        weeklyGrowth,
        activeRate,
      });

      const data: Array<{ date: string; usuarios: number }> = [];
      for (let i = 14; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i, 23, 59, 59, 999);
        const endMs = d.getTime();
        const displayDate = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

        const usersUpToDate = allUsers.filter((u: any) => {
          const ms = parseTimestampMs(u.created_at);
          return ms > 0 && ms <= endMs;
        }).length;

        data.push({
          date: displayDate,
          usuarios: usersUpToDate,
        });
      }
      setGrowthData(data);
    } catch (err: any) {
      console.error('AdminOverview fetch error:', err);
      setErrorMsg('Não foi possível carregar os indicadores: ' + (err?.message || 'erro de permissão'));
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

  const plans = [
    { name: 'Base', tier: 'Gratuito', count: stats.baseUsers, accent: 'text-text-primary' },
    { name: 'Orbit', tier: 'Intermediário', count: stats.orbitUsers, accent: 'text-neon-blue' },
    { name: 'Nova', tier: 'Premium', count: stats.novaUsers, accent: 'text-amber-400' },
    { name: 'Infinite', tier: 'Elite', count: stats.infiniteUsers, accent: 'text-sky-400' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold font-display text-text-primary">Visão Geral</h1>
          <p className="text-xs text-text-secondary mt-0.5">Indicadores consolidados da plataforma</p>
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

      {/* Unified KPI Strip */}
      <div className="bg-surface border border-surface-light rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-surface-light">
        <div className="p-5">
          <div className="text-xs font-medium text-text-secondary">Total de Usuários</div>
          <div className="text-2xl font-bold font-mono tabular-nums mt-1.5">
            {loading ? '—' : stats.totalUsers}
          </div>
          <div className={`text-xs font-mono tabular-nums mt-1 ${stats.weeklyGrowth >= 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
            {stats.weeklyGrowth > 0 ? '+' : ''}{stats.weeklyGrowth}% esta semana
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-text-secondary">Usuários Ativos</div>
          <div className="text-2xl font-bold font-mono tabular-nums mt-1.5">
            {loading ? '—' : stats.activeUsers}
          </div>
          <div className="text-xs text-text-secondary font-mono tabular-nums mt-1">
            {stats.activeRate}% ativos · {stats.pendingOrSuspendedUsers} pend./susp.
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-text-secondary">Contas Banidas</div>
          <div className="text-2xl font-bold font-mono tabular-nums mt-1.5 text-red-400">
            {loading ? '—' : stats.bannedUsers}
          </div>
          <div className="text-xs text-text-secondary mt-1">Acesso bloqueado</div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-text-secondary">Tarefas no Banco</div>
          <div className="text-2xl font-bold font-mono tabular-nums mt-1.5">
            {loading ? '—' : stats.totalTasks}
          </div>
          <div className="text-xs text-text-secondary mt-1">Registros persistidos</div>
        </div>
      </div>

      {/* 2-column chart + plans table */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        <div className="lg:col-span-2 bg-surface border border-surface-light rounded-xl p-5 flex flex-col">
          <h2 className="text-sm font-semibold text-text-primary mb-4">
            Crescimento Acumulado (15 dias)
          </h2>
          {loading ? (
            <div className="h-[260px] flex items-center justify-center text-xs text-text-secondary">
              Carregando gráfico...
            </div>
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                <AreaChart data={growthData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorUsers" x1="0" y1="0" x2="0" y2="1">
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
                  <Area type="monotone" dataKey="usuarios" name="Usuários" stroke="#00d2ff" strokeWidth={2} fillOpacity={1} fill="url(#colorUsers)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-surface border border-surface-light rounded-xl p-5 flex flex-col">
          <h2 className="text-sm font-semibold text-text-primary mb-4">Distribuição por Plano</h2>
          <div className="flex-1 divide-y divide-surface-light flex flex-col justify-center">
            {plans.map((p) => {
              const pct = stats.totalUsers > 0 ? Math.round((p.count / stats.totalUsers) * 100) : 0;
              return (
                <div key={p.name} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                  <div>
                    <div className={`text-sm font-semibold ${p.accent}`}>{p.name}</div>
                    <div className="text-xs text-text-secondary">{p.tier}</div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-base font-bold text-text-primary">{loading ? '—' : p.count}</div>
                    <div className="text-xs text-text-secondary">{pct}%</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

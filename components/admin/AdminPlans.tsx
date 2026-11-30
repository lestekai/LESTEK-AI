'use client';

import { useState, useEffect, useCallback } from 'react';
import { db, auth } from '@/lib/firebase';
import { collection, query, getDocs, doc, getDoc, updateDoc } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { useAppStore } from '@/lib/store';
import {
  logAdminAction,
  parseTimestampMs,
  formatLocalDateYYYYMMDD,
  parseLocalExpirationEndMs,
} from '@/lib/admin';
import { Search, Save, RefreshCw, CheckCircle, AlertTriangle, X } from 'lucide-react';

export default function AdminPlans() {
  const { profile } = useAppStore();
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [onlyPending, setOnlyPending] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const q = query(collection(db, 'profiles'));
      const snapshot = await getDocs(q);
      const data = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      data.sort((a: any, b: any) => parseTimestampMs(b.created_at) - parseTimestampMs(a.created_at));
      setNowMs(Date.now());
      setUsers(data);
    } catch (err: any) {
      setErrorMsg('Erro ao carregar assinaturas: ' + (err?.message || 'erro desconhecido'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        fetchUsers();
      }
    });
    return () => unsubscribe();
  }, [fetchUsers]);

  const handleUpdatePlan = async (userId: string, newPlan: string, expiresAt: string) => {
    try {
      const docRef = doc(db, 'profiles', userId);
      const docSnap = await getDoc(docRef);
      const latestProfile = docSnap.exists() ? docSnap.data() : null;

      await updateDoc(docRef, {
        equipped_cosmetics: {
          ...(latestProfile?.equipped_cosmetics || {}),
          plan: newPlan,
          plan_expires_at: expiresAt,
          plan_request: '',
          plan_request_date: '',
        },
        updated_at: new Date().toISOString(),
      });

      showToast('success', 'Plano atualizado com sucesso.');
      if (profile?.id) logAdminAction(profile.id, 'UPDATE_PLAN', userId, { newPlan, expiresAt });
      fetchUsers();
    } catch (e: any) {
      showToast('error', 'Erro ao atualizar plano: ' + (e?.message || 'erro desconhecido'));
    }
  };

  const handleRejectPlan = async (userId: string) => {
    try {
      const docRef = doc(db, 'profiles', userId);
      const docSnap = await getDoc(docRef);
      const latestProfile = docSnap.exists() ? docSnap.data() : null;

      await updateDoc(docRef, {
        equipped_cosmetics: {
          ...(latestProfile?.equipped_cosmetics || {}),
          plan_request: '',
          plan_request_date: '',
        },
        updated_at: new Date().toISOString(),
      });

      showToast('success', 'Solicitação recusada e limpa.');
      if (profile?.id) logAdminAction(profile.id, 'REJECT_PLAN_REQUEST', userId, {});
      fetchUsers();
    } catch (e: any) {
      showToast('error', 'Erro ao recusar solicitação: ' + (e?.message || 'erro desconhecido'));
    }
  };

  const pendingCount = users.filter((u) => Boolean(u.equipped_cosmetics?.plan_request)).length;

  const filteredUsers = users.filter((u) => {
    const matchesSearch =
      (u.name || '').toLowerCase().includes(search.toLowerCase()) ||
      (u.username || '').toLowerCase().includes(search.toLowerCase()) ||
      (u.email || '').toLowerCase().includes(search.toLowerCase());
    const matchesPending = !onlyPending || Boolean(u.equipped_cosmetics?.plan_request);
    return matchesSearch && matchesPending;
  });

  const sortedFilteredUsers = [...filteredUsers].sort((a, b) => {
    const reqA = a.equipped_cosmetics?.plan_request ? 1 : 0;
    const reqB = b.equipped_cosmetics?.plan_request ? 1 : 0;
    return reqB - reqA;
  });

  return (
    <div className="space-y-6">
      {toast && (
        <div
          className={`fixed top-safe-3 right-4 z-[70] flex items-center gap-3 px-4 py-3 rounded-xl shadow-xl border max-w-md ${
            toast.type === 'success'
              ? 'bg-emerald-950/95 border-emerald-500/40 text-emerald-200'
              : 'bg-red-950/95 border-red-500/40 text-red-200'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle size={16} className="text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle size={16} className="text-red-400 shrink-0" />
          )}
          <span className="text-xs font-medium">{toast.message}</span>
          <button onClick={() => setToast(null)} className="ml-2 hover:opacity-75">
            <X size={14} />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold font-display text-text-primary">Planos e Assinaturas</h1>
          <p className="text-xs text-text-secondary mt-0.5 tabular-nums">
            {pendingCount > 0
              ? `${pendingCount} solicitação(ões) pendente(s) de aprovação`
              : 'Nenhuma solicitação pendente no momento'}
          </p>
        </div>
        <button
          onClick={fetchUsers}
          disabled={loading}
          className="px-4 py-2 rounded-lg bg-surface border border-surface-light hover:border-neon-blue/40 text-xs font-semibold text-text-secondary hover:text-text-primary flex items-center gap-1.5 transition-colors whitespace-nowrap"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin text-neon-blue' : ''} />
          Atualizar
        </button>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
          <AlertTriangle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="bg-surface border border-surface-light rounded-xl overflow-hidden">
        <div className="p-4 border-b border-surface-light flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="flex items-center gap-2.5 bg-background border border-surface-light rounded-lg px-3 py-2 flex-1">
            <Search size={15} className="text-text-secondary shrink-0" />
            <input
              type="text"
              placeholder="Buscar usuário por nome, @username ou e-mail..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="bg-transparent border-none focus:outline-none flex-1 text-sm"
            />
          </div>

          <div className="flex items-center gap-1 bg-background border border-surface-light rounded-lg p-1 shrink-0">
            <button
              onClick={() => setOnlyPending(false)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors ${
                !onlyPending ? 'bg-neon-blue text-black' : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Todos
            </button>
            <button
              onClick={() => setOnlyPending(true)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors ${
                onlyPending ? 'bg-neon-blue text-black' : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Pendentes ({pendingCount})
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="text-xs font-medium text-text-secondary border-b border-surface-light bg-background/40">
              <tr>
                <th className="px-4 py-3">Usuário</th>
                <th className="px-4 py-3">Plano</th>
                <th className="px-4 py-3">Solicitação</th>
                <th className="px-4 py-3">Vencimento</th>
                <th className="px-4 py-3 text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-light">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-text-secondary text-xs">
                    Carregando assinaturas...
                  </td>
                </tr>
              ) : sortedFilteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-text-secondary text-xs">
                    Nenhum usuário encontrado.
                  </td>
                </tr>
              ) : (
                sortedFilteredUsers.map((u) => {
                  const currentPlan = u.equipped_cosmetics?.plan || u.plan || 'base';
                  const planExpiresAt = u.equipped_cosmetics?.plan_expires_at || '';
                  const planRequest = u.equipped_cosmetics?.plan_request || '';
                  const planRequestDate = u.equipped_cosmetics?.plan_request_date || '';
                  return (
                    <PlanRow
                      key={`${u.id}-${currentPlan}-${planExpiresAt}-${planRequest}`}
                      user={u}
                      initialPlan={currentPlan}
                      initialExpiresAt={planExpiresAt}
                      planRequest={planRequest}
                      planRequestDate={planRequestDate}
                      nowMs={nowMs}
                      onSave={(plan: string, expiresAt: string) => handleUpdatePlan(u.id, plan, expiresAt)}
                      onReject={(id: string) => handleRejectPlan(id)}
                    />
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function PlanRow({ user, initialPlan, initialExpiresAt, planRequest, planRequestDate, nowMs, onSave, onReject }: any) {
  const [plan, setPlan] = useState(initialPlan);
  const [expiresAt, setExpiresAt] = useState(initialExpiresAt);
  const [customDays, setCustomDays] = useState('');
  const [saving, setSaving] = useState(false);

  const addDays = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    setExpiresAt(formatLocalDateYYYYMMDD(d));
  };

  const handleCustomDays = () => {
    const days = parseInt(customDays, 10);
    if (!isNaN(days) && days > 0) {
      addDays(days);
      setCustomDays('');
    }
  };

  const approveRequest = () => {
    setPlan(planRequest);
    addDays(365);
  };

  const expEndMs = parseLocalExpirationEndMs(expiresAt);
  const isExpired = expEndMs !== null && nowMs > expEndMs && plan !== 'base';
  const hasChanges = plan !== initialPlan || expiresAt !== initialExpiresAt;

  const handleSaveClick = async () => {
    setSaving(true);
    await onSave(plan, expiresAt);
    setSaving(false);
  };

  return (
    <tr className="hover:bg-text-primary/[0.02] transition-colors">
      <td className="px-4 py-3">
        <div className="font-semibold text-sm text-text-primary">{user.name || user.username || 'Sem nome'}</div>
        <div className="text-xs text-text-secondary font-mono">
          @{user.username || 'sem_username'} · {user.email}
        </div>
      </td>
      <td className="px-4 py-3">
        <select
          value={plan}
          onChange={(e) => setPlan(e.target.value)}
          className="bg-background border border-surface-light rounded-lg px-2.5 py-1.5 text-xs font-semibold focus:outline-none focus:border-neon-blue"
        >
          <option value="base">Base (Gratuito)</option>
          <option value="orbit">Orbit</option>
          <option value="nova">Nova</option>
          <option value="infinite">Infinite</option>
        </select>
      </td>
      <td className="px-4 py-3">
        {planRequest ? (
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-amber-400 uppercase">{planRequest}</span>
            {planRequestDate && (
              <span className="text-text-secondary font-mono tabular-nums">
                {new Date(planRequestDate).toLocaleDateString('pt-BR')}
              </span>
            )}
            <button
              onClick={approveRequest}
              className="px-2 py-1 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 rounded font-semibold transition-colors"
            >
              Aprovar 1 ano
            </button>
            <button
              onClick={() => onReject(user.id)}
              className="px-2 py-1 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded font-semibold transition-colors"
            >
              Recusar
            </button>
          </div>
        ) : (
          <span className="text-xs text-text-secondary/50">—</span>
        )}
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          <input
            type="date"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            className={`bg-background border rounded-lg px-2.5 py-1.5 text-xs font-mono tabular-nums focus:outline-none focus:border-neon-blue text-text-primary ${
              isExpired ? 'border-red-500/50 text-red-400' : 'border-surface-light'
            }`}
          />
          <button
            type="button"
            onClick={() => addDays(30)}
            className="text-xs px-2 py-1 rounded bg-background border border-surface-light hover:border-neon-blue/40 text-text-secondary hover:text-neon-blue transition-colors font-mono tabular-nums"
          >
            +30d
          </button>
          <button
            type="button"
            onClick={() => addDays(365)}
            className="text-xs px-2 py-1 rounded bg-background border border-surface-light hover:border-neon-blue/40 text-text-secondary hover:text-neon-blue transition-colors font-mono tabular-nums"
          >
            +1a
          </button>
          <div className="flex items-center">
            <input
              type="number"
              min="1"
              placeholder="Dias"
              value={customDays}
              onChange={(e) => setCustomDays(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleCustomDays();
                }
              }}
              className="w-14 bg-background border border-surface-light rounded-l-md px-2 py-1 text-xs font-mono tabular-nums focus:outline-none focus:border-neon-blue"
            />
            <button
              type="button"
              onClick={handleCustomDays}
              className="text-xs px-2 py-1 rounded-r-md bg-neon-blue/15 text-neon-blue font-semibold hover:bg-neon-blue/25 transition-colors"
            >
              OK
            </button>
          </div>
          {isExpired && <span className="text-xs font-semibold text-red-400">Vencido</span>}
        </div>
      </td>
      <td className="px-4 py-3 text-right">
        <button
          onClick={handleSaveClick}
          disabled={saving || !hasChanges}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
            hasChanges
              ? 'bg-neon-blue text-black hover:bg-neon-blue/90'
              : 'bg-background border border-surface-light text-text-secondary opacity-40 cursor-not-allowed'
          }`}
        >
          <Save size={13} /> {saving ? 'Salvando...' : 'Salvar'}
        </button>
      </td>
    </tr>
  );
}

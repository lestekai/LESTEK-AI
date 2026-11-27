'use client';

import { useState, useEffect, useCallback } from 'react';
import { db, auth } from '@/lib/firebase';
import { collection, query, getDocs, doc, updateDoc } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { useAppStore } from '@/lib/store';
import { logAdminAction, parseTimestampMs } from '@/lib/admin';
import { MessageSquare, CheckCircle, XCircle, RefreshCw, AlertTriangle, RotateCcw } from 'lucide-react';

type StatusFilter = 'all' | 'open' | 'resolvido' | 'ignorado';

export default function AdminFeedbacks() {
  const { profile } = useAppStore();
  const [feedbacks, setFeedbacks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [snapshot, profQ] = await Promise.all([
        getDocs(query(collection(db, 'feedbacks'))),
        getDocs(collection(db, 'profiles')),
      ]);

      const profiles: Record<string, any> = {};
      profQ.forEach((d) => {
        profiles[d.id] = d.data();
      });

      const data = snapshot.docs.map((d) => {
        const fb = d.data();
        const rawStatus = fb.status || 'aberto';
        return {
          id: d.id,
          ...fb,
          normalizedStatus: rawStatus === 'pending' ? 'aberto' : rawStatus,
          profiles: fb.user_id
            ? { name: profiles[fb.user_id]?.name, username: profiles[fb.user_id]?.username }
            : null,
        };
      });

      data.sort((a: any, b: any) => parseTimestampMs(b.created_at) - parseTimestampMs(a.created_at));
      setFeedbacks(data);
    } catch (e: any) {
      console.warn('AdminFeedbacks error:', e);
      setErrorMsg('Erro ao carregar feedbacks: ' + (e?.message || 'erro de permissão'));
      setFeedbacks([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        fetchData();
      }
    });
    return () => unsubscribe();
  }, [fetchData]);

  const updateFeedbackStatus = async (id: string, status: string) => {
    setUpdatingId(id);
    setErrorMsg(null);
    try {
      await updateDoc(doc(db, 'feedbacks', id), { status, updated_at: new Date().toISOString() });
      if (profile?.id) logAdminAction(profile.id, 'RESOLVE_FEEDBACK', id, { status });
      await fetchData();
    } catch (e: any) {
      setErrorMsg('Erro ao atualizar status do feedback: ' + (e?.message || 'erro desconhecido'));
    } finally {
      setUpdatingId(null);
    }
  };

  const filteredFeedbacks = feedbacks.filter((fb) => {
    if (filter === 'all') return true;
    if (filter === 'open') return fb.normalizedStatus === 'aberto';
    return fb.normalizedStatus === filter;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold font-display text-text-primary">Feedbacks e Suporte</h1>
          <p className="text-xs text-text-secondary mt-0.5">Bugs, sugestões e denúncias enviadas pelos usuários</p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-surface border border-surface-light rounded-lg p-1">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'open', label: 'Abertos' },
                { id: 'resolvido', label: 'Resolvidos' },
                { id: 'ignorado', label: 'Ignorados' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  filter === tab.id ? 'bg-neon-blue text-black' : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <button
            onClick={fetchData}
            disabled={loading}
            className="p-2.5 rounded-lg bg-surface border border-surface-light hover:border-neon-blue/40 text-text-secondary hover:text-text-primary"
            title="Atualizar"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin text-neon-blue' : ''} />
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
          <AlertTriangle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="bg-surface border border-surface-light rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-5 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-20 rounded-lg bg-background/60 animate-pulse" />
            ))}
          </div>
        ) : filteredFeedbacks.length === 0 ? (
          <div className="text-center p-12">
            <MessageSquare className="mx-auto text-text-secondary/30 mb-3" size={32} />
            <p className="text-sm text-text-secondary">Nenhum reporte encontrado nesta categoria.</p>
          </div>
        ) : (
          <div className="divide-y divide-surface-light">
            {filteredFeedbacks.map((fb) => {
              const isOpen = fb.normalizedStatus === 'aberto';
              const createdMs = parseTimestampMs(fb.created_at);
              return (
                <div key={fb.id} className="p-5 space-y-3">
                  <div className="flex flex-wrap justify-between items-center gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-semibold capitalize ${
                          fb.category === 'denuncia'
                            ? 'text-red-400'
                            : fb.category === 'problema'
                            ? 'text-amber-400'
                            : 'text-neon-blue'
                        }`}
                      >
                        {fb.category || 'feedback'}
                      </span>
                      <span aria-hidden="true" className="text-text-secondary">·</span>
                      <span className="font-semibold text-text-primary">
                        @{fb.profiles?.username || fb.profiles?.name || 'Usuário'}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-text-secondary">
                      {createdMs ? new Date(createdMs).toLocaleString('pt-BR') : 'Sem data'}
                    </span>
                  </div>

                  <p className="text-sm text-text-primary/90 leading-relaxed whitespace-pre-wrap">
                    {fb.message}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <span
                      className={`text-xs font-semibold flex items-center gap-1.5 ${
                        isOpen
                          ? 'text-amber-400'
                          : fb.normalizedStatus === 'resolvido'
                          ? 'text-emerald-400'
                          : 'text-text-secondary'
                      }`}
                    >
                      {isOpen ? (
                        'Aguardando ação'
                      ) : fb.normalizedStatus === 'resolvido' ? (
                        <>
                          <CheckCircle size={13} /> Resolvido
                        </>
                      ) : (
                        <>
                          <XCircle size={13} /> Ignorado
                        </>
                      )}
                    </span>

                    <div className="flex flex-wrap gap-2">
                      {isOpen ? (
                        <>
                          <button
                            disabled={updatingId === fb.id}
                            onClick={() => updateFeedbackStatus(fb.id, 'resolvido')}
                            className="flex items-center gap-1.5 text-xs font-semibold bg-emerald-500/10 text-emerald-400 px-3 py-1.5 rounded-lg border border-emerald-500/25 hover:bg-emerald-500/20 transition-colors disabled:opacity-50"
                          >
                            <CheckCircle size={13} /> Resolver
                          </button>
                          <button
                            disabled={updatingId === fb.id}
                            onClick={() => updateFeedbackStatus(fb.id, 'ignorado')}
                            className="flex items-center gap-1.5 text-xs font-semibold bg-background text-text-secondary px-3 py-1.5 rounded-lg border border-surface-light hover:text-text-primary transition-colors disabled:opacity-50"
                          >
                            <XCircle size={13} /> Ignorar
                          </button>
                        </>
                      ) : (
                        <button
                          disabled={updatingId === fb.id}
                          onClick={() => updateFeedbackStatus(fb.id, 'aberto')}
                          className="flex items-center gap-1.5 text-xs font-semibold bg-background text-text-secondary px-3 py-1.5 rounded-lg border border-surface-light hover:text-neon-blue transition-colors disabled:opacity-50"
                        >
                          <RotateCcw size={13} /> Reabrir
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

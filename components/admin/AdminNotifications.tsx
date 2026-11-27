'use client';

import { useState, useEffect, useCallback } from 'react';
import { db, auth } from '@/lib/firebase';
import {
  collection,
  query,
  orderBy,
  limit,
  getDocs,
  doc,
  writeBatch,
} from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { Send, Activity, Trash2, RefreshCw, AlertTriangle, CheckCircle, X } from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { logAdminAction, parseTimestampMs } from '@/lib/admin';

interface BroadcastSummary {
  key: string;
  title: string;
  message: string;
  createdAtMs: number;
  docIds: string[];
}

export default function AdminNotifications() {
  const { profile } = useAppStore();
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [broadcasts, setBroadcasts] = useState<BroadcastSummary[]>([]);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<BroadcastSummary | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fetchHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      let docs: Array<{ id: string; data: Record<string, any> }> = [];
      try {
        const q = query(collection(db, 'notifications'), orderBy('created_at', 'desc'), limit(250));
        const snap = await getDocs(q);
        docs = snap.docs.map((d) => ({ id: d.id, data: d.data() }));
      } catch {
        const snap = await getDocs(query(collection(db, 'notifications'), limit(250)));
        docs = snap.docs.map((d) => ({ id: d.id, data: d.data() }));
      }

      const grouped = new Map<string, BroadcastSummary>();
      docs.forEach(({ id, data }) => {
        const resolvedTitle = (typeof data.title === 'string' && data.title.trim()) || 'Aviso do Sistema';
        const resolvedMessage = typeof data.message === 'string' ? data.message : '';
        const ms = parseTimestampMs(data.created_at);
        const key = data.broadcast_id ? `bid:${data.broadcast_id}` : `msg:${resolvedTitle}|${resolvedMessage}`;

        const existing = grouped.get(key);
        if (existing) {
          existing.docIds.push(id);
          if (ms > existing.createdAtMs) existing.createdAtMs = ms;
        } else {
          grouped.set(key, {
            key,
            title: resolvedTitle,
            message: resolvedMessage,
            createdAtMs: ms,
            docIds: [id],
          });
        }
      });

      const list = Array.from(grouped.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
      setBroadcasts(list);
    } catch (e: any) {
      setFeedback({ type: 'error', text: 'Erro ao carregar notificações: ' + (e?.message || 'permissão negada') });
      setBroadcasts([]);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        fetchHistory();
      }
    });
    return () => unsubscribe();
  }, [fetchHistory]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanMessage = message.trim();
    if (!cleanTitle || !cleanMessage) return;

    setSending(true);
    setFeedback(null);

    try {
      const usersSnap = await getDocs(collection(db, 'profiles'));
      const userIds = usersSnap.docs.map((d) => d.id);

      if (userIds.length === 0) {
        setFeedback({ type: 'error', text: 'Nenhum perfil encontrado para receber a notificação.' });
        setSending(false);
        return;
      }

      const broadcastId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `bcast_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      const nowIso = new Date().toISOString();
      const CHUNK_SIZE = 400;

      for (let i = 0; i < userIds.length; i += CHUNK_SIZE) {
        const chunk = userIds.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);
        chunk.forEach((uid) => {
          const notifRef = doc(collection(db, 'notifications'));
          batch.set(notifRef, {
            user_id: uid,
            title: cleanTitle,
            message: cleanMessage,
            type: 'admin',
            sender_role: 'admin',
            category: 'admin',
            read: false,
            broadcast_id: broadcastId,
            created_at: nowIso,
          });
        });
        await batch.commit();
      }

      if (profile?.id) {
        await logAdminAction(profile.id, 'SEND_GLOBAL_NOTIFICATION', broadcastId, {
          title: cleanTitle,
          recipients: userIds.length,
        });
      }

      setFeedback({
        type: 'success',
        text: `Notificação "${cleanTitle}" enviada para ${userIds.length} usuário(s).`,
      });
      setTitle('');
      setMessage('');
      await fetchHistory();
    } catch (err: any) {
      setFeedback({ type: 'error', text: 'Erro ao enviar notificação: ' + (err?.message || 'falha de rede') });
    } finally {
      setSending(false);
    }
  };

  const handleDeleteBroadcast = async (target: BroadcastSummary) => {
    setDeletingKey(target.key);
    setFeedback(null);
    try {
      const CHUNK_SIZE = 400;
      for (let i = 0; i < target.docIds.length; i += CHUNK_SIZE) {
        const chunk = target.docIds.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);
        chunk.forEach((id) => {
          batch.delete(doc(db, 'notifications', id));
        });
        await batch.commit();
      }

      if (profile?.id) {
        await logAdminAction(profile.id, 'DELETE_NOTIFICATION', target.key, {
          title: target.title,
          deleted_docs: target.docIds.length,
        });
      }

      setConfirmTarget(null);
      setFeedback({
        type: 'success',
        text: `Envio "${target.title}" removido (${target.docIds.length} registro(s)).`,
      });
      await fetchHistory();
    } catch (err: any) {
      setFeedback({ type: 'error', text: 'Erro ao remover notificação: ' + (err?.message || 'falha inesperada') });
    } finally {
      setDeletingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold font-display text-text-primary">Notificações Globais</h1>
          <p className="text-xs text-text-secondary mt-0.5">Envie comunicados em lote e gerencie disparos recentes</p>
        </div>
        <button
          onClick={fetchHistory}
          disabled={loadingHistory}
          className="px-4 py-2 rounded-lg bg-surface border border-surface-light hover:border-neon-blue/40 text-xs font-semibold text-text-secondary hover:text-text-primary flex items-center gap-2 transition-colors disabled:opacity-50 whitespace-nowrap"
        >
          <RefreshCw size={14} className={loadingHistory ? 'animate-spin text-neon-blue' : ''} />
          Atualizar
        </button>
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

      <div className="grid md:grid-cols-2 gap-6 items-stretch">
        <div className="bg-surface border border-surface-light rounded-xl p-5">
          <h2 className="text-sm font-semibold text-text-primary mb-4">Nova Notificação</h2>
          <form onSubmit={handleSend} className="space-y-4">
            <div>
              <label className="text-xs font-medium text-text-secondary block mb-1.5">Título</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
                className="w-full bg-background border border-surface-light rounded-lg px-3.5 py-2.5 text-sm focus:border-neon-blue focus:outline-none"
                placeholder="Ex: Atualização do Sistema"
                required
              />
            </div>
            <div>
              <label className="text-xs font-medium text-text-secondary block mb-1.5">Mensagem</label>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={1000}
                className="w-full bg-background border border-surface-light rounded-lg px-3.5 py-2.5 text-sm h-32 focus:border-neon-blue focus:outline-none resize-none"
                placeholder="Escreva o comunicado para todos os usuários..."
                required
              />
            </div>
            <button
              type="submit"
              disabled={sending}
              className="w-full py-2.5 bg-neon-blue text-black rounded-lg font-bold text-xs flex items-center justify-center gap-2 transition-colors hover:bg-neon-blue/90 disabled:opacity-50"
            >
              {sending ? <Activity className="animate-spin" size={15} /> : <Send size={15} />}
              {sending ? 'Disparando lote...' : 'Disparar para Todos'}
            </button>
          </form>
        </div>

        <div className="bg-surface border border-surface-light rounded-xl flex flex-col overflow-hidden">
          <div className="px-5 py-4 border-b border-surface-light">
            <h2 className="text-sm font-semibold text-text-primary">Últimos Envios Agrupados</h2>
          </div>
          <div className="flex-1 max-h-[340px] overflow-y-auto divide-y divide-surface-light">
            {loadingHistory ? (
              <p className="text-xs text-text-secondary py-8 text-center">Carregando histórico...</p>
            ) : broadcasts.length === 0 ? (
              <p className="text-xs text-text-secondary py-8 text-center">Nenhuma notificação enviada ainda.</p>
            ) : (
              broadcasts.map((item) => (
                <div key={item.key} className="p-4 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="font-semibold text-sm text-text-primary truncate">{item.title}</div>
                    <p className="text-xs text-text-secondary leading-relaxed">{item.message}</p>
                    <div className="text-xs text-text-secondary font-mono tabular-nums pt-1">
                      {item.docIds.length} usuário(s)
                      <span aria-hidden="true"> · </span>
                      {item.createdAtMs
                        ? new Date(item.createdAtMs).toLocaleString('pt-BR', {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : 'Data desconhecida'}
                    </div>
                  </div>
                  <button
                    onClick={() => setConfirmTarget(item)}
                    disabled={deletingKey === item.key}
                    title="Remover lote de notificação"
                    className="p-1.5 hover:bg-red-500/15 text-red-400 rounded-lg transition-colors shrink-0 disabled:opacity-50"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {confirmTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-surface border border-surface-light rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-text-primary">Remover Notificação?</h3>
              <button onClick={() => setConfirmTarget(null)} className="text-text-secondary hover:text-text-primary">
                <X size={18} />
              </button>
            </div>
            <p className="text-xs text-text-secondary leading-relaxed">
              Isso excluirá <strong className="text-text-primary font-mono">{confirmTarget.docIds.length}</strong> registro(s) do disparo{' '}
              <strong className="text-text-primary">&quot;{confirmTarget.title}&quot;</strong>.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setConfirmTarget(null)}
                className="px-4 py-2 rounded-lg bg-background border border-surface-light text-xs font-semibold text-text-secondary hover:text-text-primary"
              >
                Cancelar
              </button>
              <button
                onClick={() => handleDeleteBroadcast(confirmTarget)}
                disabled={deletingKey === confirmTarget.key}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-500 disabled:opacity-50"
              >
                {deletingKey === confirmTarget.key ? 'Removendo...' : 'Excluir Lote'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

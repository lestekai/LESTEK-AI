'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { db, auth } from '@/lib/firebase';
import { collection, query, orderBy, limit, getDocs } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { parseTimestampMs } from '@/lib/admin';
import { Ghost, RefreshCw, AlertTriangle } from 'lucide-react';

interface AdminLogEntry {
  id: string;
  user_id?: string;
  action_type: string;
  target_id?: string;
  details?: Record<string, any>;
  created_at?: any;
  createdAtMs: number;
  actor?: { name?: string; username?: string } | null;
}

export default function AdminLogs() {
  const [logs, setLogs] = useState<AdminLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionFilter, setActionFilter] = useState<string>('ALL');

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      let logDocs: Array<{ id: string; data: Record<string, any> }> = [];
      try {
        const q = query(collection(db, 'admin_logs'), orderBy('created_at', 'desc'), limit(100));
        const snap = await getDocs(q);
        logDocs = snap.docs.map((d) => ({ id: d.id, data: d.data() }));
      } catch {
        const snap = await getDocs(query(collection(db, 'admin_logs'), limit(100)));
        logDocs = snap.docs.map((d) => ({ id: d.id, data: d.data() }));
      }

      const profQ = await getDocs(collection(db, 'profiles'));
      const profilesMap: Record<string, { name?: string; username?: string }> = {};
      profQ.forEach((d) => {
        const p = d.data();
        profilesMap[d.id] = { name: p.name, username: p.username };
      });

      const parsed: AdminLogEntry[] = logDocs.map(({ id, data }) => ({
        id,
        user_id: data.user_id,
        action_type: data.action_type || 'UNKNOWN',
        target_id: data.target_id,
        details: data.details,
        created_at: data.created_at,
        createdAtMs: parseTimestampMs(data.created_at),
        actor: data.user_id ? profilesMap[data.user_id] || null : null,
      }));

      parsed.sort((a, b) => b.createdAtMs - a.createdAtMs);
      setLogs(parsed);
    } catch (e: any) {
      setErrorMsg('Erro ao carregar logs de auditoria: ' + (e?.message || 'permissão negada'));
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        fetchLogs();
      }
    });
    return () => unsubscribe();
  }, [fetchLogs]);

  const actionTypes = useMemo(() => {
    const set = new Set(logs.map((l) => l.action_type));
    return ['ALL', ...Array.from(set).sort()];
  }, [logs]);

  const filteredLogs = useMemo(() => {
    if (actionFilter === 'ALL') return logs;
    return logs.filter((l) => l.action_type === actionFilter);
  }, [logs, actionFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold font-display text-text-primary">Logs de Auditoria</h1>
          <p className="text-xs text-text-secondary mt-0.5">Eventos administrativos ordenados do mais recente ao mais antigo</p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="bg-surface border border-surface-light rounded-lg px-3 py-2 text-xs font-semibold text-text-primary focus:outline-none focus:border-neon-blue"
          >
            {actionTypes.map((type) => (
              <option key={type} value={type} className="bg-surface text-text-primary">
                {type === 'ALL' ? 'Todas as ações' : type}
              </option>
            ))}
          </select>
          <button
            onClick={fetchLogs}
            disabled={loading}
            className="px-4 py-2 rounded-lg bg-surface border border-surface-light hover:border-neon-blue/40 text-xs font-semibold text-text-secondary hover:text-text-primary flex items-center gap-2 transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin text-neon-blue' : ''} />
            Atualizar
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
          <AlertTriangle size={16} className="shrink-0 text-red-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="bg-surface border border-surface-light rounded-xl overflow-hidden">
        {loading ? (
          <p className="text-xs text-text-secondary text-center py-10">Buscando logs de auditoria...</p>
        ) : filteredLogs.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-12 px-4">
            <Ghost size={32} className="text-text-secondary/30 mb-2" />
            <h3 className="text-sm font-semibold text-text-secondary">Nenhum evento encontrado</h3>
            <p className="text-xs text-text-secondary/70 mt-1">
              {actionFilter === 'ALL'
                ? 'Nenhuma ação administrativa foi registrada até o momento.'
                : `Nenhum evento do tipo "${actionFilter}" encontrado.`}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead className="font-medium text-text-secondary border-b border-surface-light bg-background/40">
                <tr>
                  <th className="px-4 py-3">Data / Hora</th>
                  <th className="px-4 py-3">Ação</th>
                  <th className="px-4 py-3">Administrador</th>
                  <th className="px-4 py-3">Alvo</th>
                  <th className="px-4 py-3">Detalhes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-light">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-text-primary/[0.02]">
                    <td className="px-4 py-3 font-mono tabular-nums text-text-secondary">
                      {log.createdAtMs
                        ? new Date(log.createdAtMs).toLocaleString('pt-BR', {
                            day: '2-digit',
                            month: '2-digit',
                            year: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })
                        : 'Sem data'}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-neon-blue">{log.action_type}</td>
                    <td className="px-4 py-3 text-text-primary font-medium">
                      @{log.actor?.username || log.user_id?.slice(0, 8) || 'Sistema'}
                    </td>
                    <td className="px-4 py-3 font-mono text-text-secondary max-w-[160px] truncate">
                      {log.target_id || '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-emerald-400 max-w-xs truncate">
                      {log.details && Object.keys(log.details).length > 0 ? JSON.stringify(log.details) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

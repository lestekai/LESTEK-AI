'use client';

import { useState } from 'react';
import { db } from '@/lib/firebase';
import { collection, getDocs, getDoc, doc, updateDoc, setDoc, deleteField } from 'firebase/firestore';
import { useAppStore } from '@/lib/store';
import { calculateAvatarLevel } from '@/lib/evolux';
import { logAdminAction } from '@/lib/admin';
import { syncUsernameLookup } from '@/lib/username';
import { ShieldAlert, CheckCircle, RefreshCw, AlertTriangle, X } from 'lucide-react';

interface DiagnosticResults {
  total: number;
  missingUsername: number;
  invalidRole: number;
  invalidStatus: number;
  missingCore: number;
  legacyPasswords: number;
  issues: Array<{
    id: string;
    user: string;
    reasons: string[];
    profile: Record<string, any>;
  }>;
}

interface AdminDiagnosticsProps {
  onDataUpdated?: () => void;
}

export default function AdminDiagnostics({ onDataUpdated }: AdminDiagnosticsProps) {
  const { profile } = useAppStore();
  const [analyzing, setAnalyzing] = useState(false);
  const [fixing, setFixing] = useState(false);
  const [results, setResults] = useState<DiagnosticResults | null>(null);

  const [syncUid, setSyncUid] = useState('');
  const [syncEmail, setSyncEmail] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);

  const [banner, setBanner] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  const runAnalysis = async () => {
    setAnalyzing(true);
    setBanner(null);
    try {
      const snap = await getDocs(collection(db, 'profiles'));
      const profiles: Array<Record<string, any> & { docId: string }> = snap.docs.map((d) => ({
        docId: d.id,
        ...(d.data() as Record<string, any>),
      }));

      let missingUsername = 0;
      let invalidRole = 0;
      let invalidStatus = 0;
      let missingCore = 0;
      let legacyPasswords = 0;
      const issues: DiagnosticResults['issues'] = [];

      profiles.forEach((p) => {
        const reasons: string[] = [];

        if (!p.username || typeof p.username !== 'string' || !p.username.trim()) {
          missingUsername++;
          reasons.push('username ausente');
        }
        if (!['user', 'moderator', 'admin'].includes(p.role)) {
          invalidRole++;
          reasons.push('cargo inválido');
        }
        if (!['active', 'pending', 'suspended', 'banned'].includes(p.status)) {
          invalidStatus++;
          reasons.push('status inválido');
        }
        if (
          p.xp === undefined ||
          p.avatar_level === undefined ||
          p.streak === undefined ||
          p.total_tasks_completed === undefined ||
          !p.email ||
          !p.name ||
          !p.equipped_cosmetics ||
          !p.id
        ) {
          missingCore++;
          reasons.push('campos base ausentes');
        }
        if ('visible_password' in p && p.visible_password !== undefined) {
          legacyPasswords++;
          reasons.push('senha legada em texto puro');
        }

        if (reasons.length > 0) {
          issues.push({
            id: p.docId,
            user: p.name || p.email || p.docId,
            reasons,
            profile: p,
          });
        }
      });

      setResults({
        total: profiles.length,
        missingUsername,
        invalidRole,
        invalidStatus,
        missingCore,
        legacyPasswords,
        issues,
      });
    } catch (e: any) {
      setBanner({ type: 'error', text: 'Erro ao analisar perfis: ' + (e?.message || 'permissão negada') });
    } finally {
      setAnalyzing(false);
    }
  };

  const runFix = async () => {
    if (!results || results.issues.length === 0) return;
    setFixing(true);
    setBanner(null);
    try {
      let fixedCount = 0;
      for (const issue of results.issues) {
        const ref = doc(db, 'profiles', issue.id);
        const p = issue.profile;
        const updates: Record<string, any> = {};

        const fallbackUsername =
          typeof p.username === 'string' && p.username.trim()
            ? p.username.trim()
            : 'user_' + issue.id.substring(0, 5).toLowerCase();

        if (!p.id) updates.id = issue.id;
        if (!p.username || typeof p.username !== 'string' || !p.username.trim()) {
          updates.username = fallbackUsername;
        }
        if (!p.name || typeof p.name !== 'string' || !p.name.trim()) {
          updates.name = fallbackUsername;
        }
        if (!['user', 'moderator', 'admin'].includes(p.role)) updates.role = 'user';
        if (!['active', 'pending', 'suspended', 'banned'].includes(p.status)) updates.status = 'active';

        const numericXp = typeof p.xp === 'number' ? p.xp : 0;
        if (p.xp === undefined) updates.xp = 0;
        if (p.avatar_level === undefined) updates.avatar_level = calculateAvatarLevel(numericXp);
        if (p.streak === undefined) updates.streak = 0;
        if (p.total_tasks_completed === undefined) updates.total_tasks_completed = 0;
        if (!p.email) updates.email = `${fallbackUsername}@evolux.app`;
        if (!p.equipped_cosmetics) updates.equipped_cosmetics = { plan: p.plan || 'base' };
        if ('visible_password' in p) updates.visible_password = deleteField();

        if (Object.keys(updates).length > 0) {
          await updateDoc(ref, updates);
          fixedCount++;
        }
        await syncUsernameLookup({
          uid: issue.id,
          username: updates.username || p.username || fallbackUsername,
          email: updates.email || p.email,
        });
      }

      if (profile?.id) {
        await logAdminAction(profile.id, 'NORMALIZE_PROFILES', 'batch', { fixed_count: fixedCount });
      }
      setBanner({
        type: 'success',
        text: `${fixedCount} perfil(is) normalizado(s) e senhas legadas removidas com segurança.`,
      });
      await runAnalysis();
      onDataUpdated?.();
    } catch (e: any) {
      setBanner({ type: 'error', text: 'Erro ao corrigir perfis: ' + (e?.message || 'falha de escrita') });
    } finally {
      setFixing(false);
    }
  };

  const handleManualSync = async (e: React.FormEvent) => {
    e.preventDefault();
    const uid = syncUid.trim();
    const email = syncEmail.trim();
    if (!uid || !email) {
      setBanner({ type: 'error', text: 'Preencha o UID e o E-mail do usuário antes de sincronizar.' });
      return;
    }
    setIsSyncing(true);
    setBanner(null);
    try {
      const newRef = doc(db, 'profiles', uid);
      const existingSnap = await getDoc(newRef);
      const rawUsername = email.split('@')[0]?.replace(/[^a-zA-Z0-9_]/g, '') || `user_${uid.slice(0, 5)}`;

      if (existingSnap.exists()) {
        const current = existingSnap.data() as Record<string, any>;
        const missingUpdates: Record<string, any> = {};

        if (!current.id) missingUpdates.id = uid;
        if (!current.email) missingUpdates.email = email;
        if (!current.username) missingUpdates.username = rawUsername;
        if (!current.name) missingUpdates.name = current.username || rawUsername;
        if (!['user', 'moderator', 'admin'].includes(current.role)) missingUpdates.role = 'user';
        if (!['active', 'pending', 'suspended', 'banned'].includes(current.status)) missingUpdates.status = 'active';
        if (current.xp === undefined) missingUpdates.xp = 0;
        if (current.avatar_level === undefined) {
          missingUpdates.avatar_level = calculateAvatarLevel(typeof current.xp === 'number' ? current.xp : 0);
        }
        if (current.streak === undefined) missingUpdates.streak = 0;
        if (current.total_tasks_completed === undefined) missingUpdates.total_tasks_completed = 0;
        if (!current.equipped_cosmetics) missingUpdates.equipped_cosmetics = { plan: current.plan || 'base' };
        if (!current.created_at) missingUpdates.created_at = new Date().toISOString();
        if ('visible_password' in current) missingUpdates.visible_password = deleteField();

        if (Object.keys(missingUpdates).length > 0) {
          await updateDoc(newRef, missingUpdates);
          if (profile?.id) {
            await logAdminAction(profile.id, 'MANUAL_SYNC_PROFILE', uid, { mode: 'filled_missing', email });
          }
          setBanner({
            type: 'info',
            text: 'Perfil já existia: apenas campos ausentes foram preenchidos sem sobrescrever XP, cargo ou plano.',
          });
        } else {
          setBanner({
            type: 'info',
            text: 'Este UID já possui um perfil completo no Firestore. Nenhum dado foi sobrescrito.',
          });
        }
      } else {
        await setDoc(newRef, {
          id: uid,
          email,
          name: rawUsername,
          username: rawUsername,
          role: 'user',
          status: 'active',
          xp: 0,
          avatar_level: 1,
          streak: 0,
          total_tasks_completed: 0,
          equipped_cosmetics: { plan: 'base' },
          isOnboarded: false,
          created_at: new Date().toISOString(),
        });
        await syncUsernameLookup({ uid, username: rawUsername, email });
        if (profile?.id) {
          await logAdminAction(profile.id, 'MANUAL_SYNC_PROFILE', uid, { mode: 'created', email });
        }
        setBanner({
          type: 'success',
          text: 'Novo perfil sincronizado com sucesso. O usuário já está visível no painel.',
        });
      }

      setSyncUid('');
      setSyncEmail('');
      await runAnalysis();
      onDataUpdated?.();
    } catch (err: any) {
      setBanner({ type: 'error', text: 'Erro ao sincronizar: ' + (err?.message || 'falha inesperada') });
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div className="bg-surface border border-surface-light rounded-xl divide-y divide-surface-light">
      <div className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-text-primary">Diagnóstico de Perfis</h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Verifica campos ausentes, cargos/status inválidos e senhas legadas em texto puro
            </p>
          </div>
          <button
            onClick={runAnalysis}
            disabled={analyzing}
            className="px-4 py-2 bg-neon-blue/10 border border-neon-blue/30 text-neon-blue rounded-lg text-xs font-semibold hover:bg-neon-blue/20 transition-colors flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
          >
            {analyzing ? <RefreshCw className="animate-spin" size={14} /> : <ShieldAlert size={14} />}
            {analyzing ? 'Analisando...' : results ? 'Reanalisar' : 'Analisar Integridade'}
          </button>
        </div>

        {banner && (
          <div
            className={`p-3 rounded-lg border text-xs flex items-center justify-between gap-3 ${
              banner.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : banner.type === 'error'
                ? 'bg-red-500/10 border-red-500/30 text-red-300'
                : 'bg-neon-blue/10 border-neon-blue/30 text-neon-blue'
            }`}
          >
            <span className="flex items-center gap-2">
              {banner.type === 'error' ? <AlertTriangle size={14} /> : <CheckCircle size={14} />}
              {banner.text}
            </span>
            <button onClick={() => setBanner(null)} className="opacity-70 hover:opacity-100">
              <X size={14} />
            </button>
          </div>
        )}

        {results && (
          <div className="space-y-4 pt-1">
            <div className="grid grid-cols-2 sm:grid-cols-5 border border-surface-light rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-surface-light bg-background/40">
              <div className="p-3">
                <div className="text-xs text-text-secondary">Perfis</div>
                <div className="text-lg font-bold font-mono tabular-nums text-text-primary mt-0.5">{results.total}</div>
              </div>
              <div className="p-3">
                <div className="text-xs text-text-secondary">Sem username</div>
                <div className="text-lg font-bold font-mono tabular-nums text-amber-400 mt-0.5">{results.missingUsername}</div>
              </div>
              <div className="p-3">
                <div className="text-xs text-text-secondary">Cargo inválido</div>
                <div className="text-lg font-bold font-mono tabular-nums text-red-400 mt-0.5">{results.invalidRole}</div>
              </div>
              <div className="p-3">
                <div className="text-xs text-text-secondary">Status inválido</div>
                <div className="text-lg font-bold font-mono tabular-nums text-red-400 mt-0.5">{results.invalidStatus}</div>
              </div>
              <div className="p-3">
                <div className="text-xs text-text-secondary">Senha legada</div>
                <div className="text-lg font-bold font-mono tabular-nums text-amber-400 mt-0.5">{results.legacyPasswords}</div>
              </div>
            </div>

            <div className="flex flex-wrap justify-between items-center gap-3">
              <p className="text-xs text-text-secondary">
                {results.issues.length > 0
                  ? `${results.issues.length} perfil(is) precisam de normalização.`
                  : 'Todos os perfis estão íntegros.'}
              </p>

              {results.issues.length > 0 ? (
                <button
                  onClick={runFix}
                  disabled={fixing}
                  className="px-4 py-2 bg-amber-500/15 border border-amber-500/30 text-amber-300 rounded-lg text-xs font-semibold hover:bg-amber-500/25 transition-colors flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                >
                  {fixing ? <RefreshCw className="animate-spin" size={14} /> : <CheckCircle size={14} />}
                  {fixing ? 'Normalizando...' : `Normalizar ${results.issues.length} Perfil(is)`}
                </button>
              ) : (
                <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle size={14} /> Integridade OK
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="p-5">
        <h3 className="text-sm font-semibold text-text-primary">Sincronização Manual (Auth para Firestore)</h3>
        <p className="text-xs text-text-secondary mt-0.5 mb-4">
          Cria um documento para UIDs do Firebase Authentication ausentes no painel. Perfis já existentes mantêm XP, cargo e plano intactos.
        </p>

        <form onSubmit={handleManualSync} className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-3 items-end">
          <div>
            <label className="text-xs font-medium text-text-secondary block mb-1.5">
              UID do Usuário
            </label>
            <input
              type="text"
              value={syncUid}
              onChange={(e) => setSyncUid(e.target.value)}
              placeholder="Ex: NXisCdr67YT..."
              className="w-full bg-background border border-surface-light rounded-lg px-3 py-2 text-sm font-mono focus:border-neon-blue focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-text-secondary block mb-1.5">
              E-mail do Usuário
            </label>
            <input
              type="email"
              value={syncEmail}
              onChange={(e) => setSyncEmail(e.target.value)}
              placeholder="Ex: usuario@dominio.com"
              className="w-full bg-background border border-surface-light rounded-lg px-3 py-2 text-sm focus:border-neon-blue focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={isSyncing}
            className="px-4 py-2 bg-neon-blue text-black font-bold text-xs rounded-lg hover:bg-neon-blue/90 transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            {isSyncing ? 'Sincronizando...' : 'Sincronizar Perfil'}
          </button>
        </form>
      </div>
    </div>
  );
}

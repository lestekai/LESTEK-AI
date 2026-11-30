'use client';

import { useState, useEffect, useCallback } from 'react';
import { db, auth, getSecondaryAuth } from '@/lib/firebase';
import firebaseConfig from '@/firebase-applet-config.json';
import { collection, query, getDocs, doc, updateDoc, setDoc, deleteDoc, deleteField } from 'firebase/firestore';
import { onAuthStateChanged, createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import { useAppStore } from '@/lib/store';
import { calculateAvatarLevel } from '@/lib/evolux';
import { logAdminAction, parseTimestampMs, parseLocalExpirationEndMs } from '@/lib/admin';
import { backfillUsernameLookups, deleteUsernameLookupIfOwned, syncUsernameLookup } from '@/lib/username';
import {
  Search,
  Edit2,
  Trash2,
  UserPlus,
  AlertTriangle,
  CheckCircle,
  X,
  Copy,
  Check,
  RefreshCw,
  KeyRound,
  ExternalLink,
} from 'lucide-react';

const FIREBASE_AUTH_USERS_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/users`;

function generateTempPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$';
  let out = '';
  for (let i = 0; i < 12; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

export default function AdminUsers() {
  const { profile } = useAppStore();
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'pending' | 'suspended' | 'banned'>('all');
  const [editingUser, setEditingUser] = useState<any>(null);
  const [savingUser, setSavingUser] = useState(false);
  const [syncLevelWithXp, setSyncLevelWithXp] = useState(true);
  const [deletingUserModal, setDeletingUserModal] = useState<any>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [createdCredentials, setCreatedCredentials] = useState<{ email: string; tempPassword: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const showNotification = useCallback((type: 'success' | 'error', message: string) => {
    setNotification({ type, message });
    setTimeout(() => {
      setNotification(null);
    }, 4500);
  }, []);

  const copyText = async (text: string, labelId: string, labelName?: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(labelId);
      if (labelName) {
        showNotification('success', `${labelName} copiado para a área de transferência.`);
      }
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      showNotification('error', 'Não foi possível copiar para a área de transferência.');
    }
  };

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const q = query(collection(db, 'profiles'));
      const snapshot = await getDocs(q);
      const data = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      const sortedData = [...data].sort((a: any, b: any) => parseTimestampMs(b.created_at) - parseTimestampMs(a.created_at));
      setNowMs(Date.now());
      setUsers(sortedData);
      void backfillUsernameLookups(sortedData);
    } catch (e: any) {
      console.error('Fetch users error:', e);
      setErrorMsg('Erro ao carregar usuários: ' + (e?.message || 'sem permissão'));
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

  const filteredUsers = users.filter((u) => {
    const matchesSearch =
      (u.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (u.username || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (u.email || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (u.id || '').toLowerCase().includes(searchTerm.toLowerCase());
    const userStatus = u.status || 'active';
    const matchesStatus = statusFilter === 'all' || userStatus === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const confirmDeleteUser = async () => {
    if (!deletingUserModal?.id) return;
    setIsDeleting(true);

    try {
      await deleteDoc(doc(db, 'profiles', deletingUserModal.id));
      await deleteUsernameLookupIfOwned(deletingUserModal.username, deletingUserModal.id);
      showNotification(
        'success',
        `Perfil de "${deletingUserModal.name || deletingUserModal.email}" removido do banco de dados.`
      );
      if (profile?.id) {
        logAdminAction(profile.id, 'DELETE_USER', deletingUserModal.id, { email: deletingUserModal.email });
      }
      if (editingUser?.id === deletingUserModal.id) setEditingUser(null);
      setDeletingUserModal(null);
      fetchUsers();
    } catch (err: any) {
      showNotification('error', 'Erro ao excluir usuário: ' + (err?.message || 'erro desconhecido'));
    } finally {
      setIsDeleting(false);
    }
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser || savingUser) return;
    setSavingUser(true);

    if (editingUser.isNew) {
      const email = (editingUser.email || '').trim();
      const tempPass = (editingUser.tempPassword || '').trim();
      if (!email || !email.includes('@')) {
        showNotification('error', 'Informe um e-mail válido para criar a conta.');
        setSavingUser(false);
        return;
      }
      if (tempPass.length < 6) {
        showNotification('error', 'A senha temporária deve ter pelo menos 6 caracteres.');
        setSavingUser(false);
        return;
      }

      try {
        const secondaryAuth = getSecondaryAuth();
        const userCredential = await createUserWithEmailAndPassword(secondaryAuth, email, tempPass);
        const newUid = userCredential.user.uid;
        await signOut(secondaryAuth);

        const cleanUsername = (editingUser.username || email.split('@')[0]).trim();
        await setDoc(doc(db, 'profiles', newUid), {
          id: newUid,
          name: (editingUser.name || cleanUsername).trim(),
          username: cleanUsername,
          email,
          phone: (editingUser.phone || '').trim(),
          role: editingUser.role || 'user',
          status: editingUser.status || 'active',
          isOnboarded: false,
          xp: 0,
          avatar_level: 1,
          streak: 0,
          total_tasks_completed: 0,
          equipped_cosmetics: {
            plan: editingUser.plan || 'base',
            plan_expires_at: editingUser.plan_expires_at || '',
          },
          created_at: new Date().toISOString(),
        });
        await syncUsernameLookup({ uid: newUid, username: cleanUsername, email });

        setCreatedCredentials({ email, tempPassword: tempPass });
        showNotification('success', 'Usuário criado no Firebase Auth e perfil sincronizado.');
        if (profile?.id) {
          logAdminAction(profile.id, 'CREATE_USER', newUid, { email, role: editingUser.role });
        }
        setEditingUser(null);
        fetchUsers();
      } catch (err: any) {
        showNotification('error', 'Erro ao criar usuário: ' + (err?.message || 'erro desconhecido'));
      } finally {
        setSavingUser(false);
      }
      return;
    }

    try {
      const parsedXp = Math.max(0, parseInt(String(editingUser.xp), 10) || 0);
      const computedLevel = syncLevelWithXp
        ? calculateAvatarLevel(parsedXp)
        : Math.max(1, parseInt(String(editingUser.avatar_level), 10) || 1);

      const updates: Record<string, any> = {
        name: (editingUser.name || '').trim(),
        username: (editingUser.username || '').trim(),
        email: (editingUser.email || '').trim(),
        phone: (editingUser.phone || '').trim(),
        role: editingUser.role || 'user',
        status: editingUser.status || 'active',
        xp: parsedXp,
        avatar_level: computedLevel,
        equipped_cosmetics: {
          ...(editingUser.equipped_cosmetics || {}),
          plan: editingUser.plan || editingUser.equipped_cosmetics?.plan || 'base',
          plan_expires_at: editingUser.plan_expires_at || '',
        },
        updated_at: new Date().toISOString(),
      };

      if (Object.prototype.hasOwnProperty.call(editingUser, 'visible_password')) {
        updates.visible_password = deleteField();
      }

      const existingUserRecord = users.find((u) => u.id === editingUser.id);
      await updateDoc(doc(db, 'profiles', editingUser.id), updates);
      await syncUsernameLookup({
        uid: editingUser.id,
        username: updates.username,
        email: updates.email,
        previousUsername: existingUserRecord?.username,
      });
      showNotification('success', 'Usuário atualizado com sucesso.');
      if (profile?.id) {
        logAdminAction(profile.id, 'UPDATE_USER', editingUser.id, {
          role: editingUser.role,
          status: editingUser.status,
          plan: updates.equipped_cosmetics.plan,
          plan_expires_at: updates.equipped_cosmetics.plan_expires_at,
        });
      }
      setEditingUser(null);
      fetchUsers();
    } catch (err: any) {
      showNotification('error', 'Erro ao atualizar usuário: ' + (err?.message || 'erro desconhecido'));
    } finally {
      setSavingUser(false);
    }
  };

  const statusLabel: Record<string, string> = {
    active: 'Ativo',
    pending: 'Pendente',
    suspended: 'Suspenso',
    banned: 'Banido',
  };

  return (
    <div className="space-y-6">
      {notification && (
        <div
          className={`fixed top-safe-3 right-4 z-[70] flex items-center gap-3 px-4 py-3 rounded-xl shadow-xl border max-w-md ${
            notification.type === 'success'
              ? 'bg-emerald-950/95 border-emerald-500/40 text-emerald-200'
              : 'bg-red-950/95 border-red-500/40 text-red-200'
          }`}
        >
          {notification.type === 'success' ? (
            <CheckCircle size={16} className="text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle size={16} className="text-red-400 shrink-0" />
          )}
          <span className="text-xs font-medium leading-snug">{notification.message}</span>
          <button onClick={() => setNotification(null)} className="ml-2 hover:opacity-75 shrink-0">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold font-display text-text-primary">Usuários</h1>
          <p className="text-xs text-text-secondary mt-0.5">
            Permissões, status de conta, planos e acesso direto ao Firebase Auth para senhas
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={FIREBASE_AUTH_USERS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 bg-surface border border-surface-light hover:border-neon-blue/40 rounded-lg text-xs font-semibold text-text-secondary hover:text-text-primary flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <KeyRound size={14} className="text-neon-blue" />
            Firebase Auth
            <ExternalLink size={12} />
          </a>
          <button
            onClick={fetchUsers}
            disabled={loading}
            className="px-3.5 py-2 bg-surface border border-surface-light hover:border-neon-blue/40 rounded-lg text-xs font-semibold text-text-secondary hover:text-text-primary flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin text-neon-blue' : ''} />
            Atualizar
          </button>
          <button
            onClick={() =>
              setEditingUser({
                isNew: true,
                role: 'user',
                status: 'active',
                plan: 'base',
                plan_expires_at: '',
                xp: 0,
                avatar_level: 1,
                email: '',
                phone: '',
                tempPassword: generateTempPassword(),
              })
            }
            className="flex items-center gap-1.5 px-4 py-2 bg-neon-blue text-black rounded-lg font-bold text-xs hover:bg-neon-blue/90 transition-colors whitespace-nowrap"
          >
            <UserPlus size={14} /> Novo Usuário
          </button>
        </div>
      </div>

      {/* One-time created credentials card */}
      {createdCredentials && (
        <div className="bg-surface border border-neon-blue/40 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-neon-blue text-xs font-semibold">
              <KeyRound size={14} /> Senha temporária criada (exibida uma única vez)
            </div>
            <p className="text-xs text-text-secondary">
              Copie e envie para <strong className="text-text-primary">{createdCredentials.email}</strong>:
            </p>
            <div className="inline-flex items-center gap-2 pt-1 font-mono text-sm text-text-primary">
              <span>{createdCredentials.tempPassword}</span>
              <button
                onClick={() => copyText(createdCredentials.tempPassword, 'temp-pass', 'Senha temporária')}
                className="text-neon-blue hover:opacity-80 p-1"
                title="Copiar senha temporária"
              >
                {copiedId === 'temp-pass' ? <Check size={14} /> : <Copy size={14} />}
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-center">
            <a
              href={FIREBASE_AUTH_USERS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2 rounded-lg border border-neon-blue/30 text-neon-blue text-xs font-semibold hover:bg-neon-blue/10 flex items-center gap-1.5 whitespace-nowrap"
            >
              Abrir Firebase Auth <ExternalLink size={12} />
            </a>
            <button
              onClick={() => setCreatedCredentials(null)}
              className="px-3 py-2 rounded-lg border border-surface-light text-xs font-medium text-text-secondary hover:text-text-primary whitespace-nowrap"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
          <AlertTriangle size={16} className="shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Unified Users Container */}
      <div className="bg-surface border border-surface-light rounded-xl overflow-hidden">
        <div className="p-4 border-b border-surface-light flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <div className="flex items-center gap-2.5 bg-background border border-surface-light rounded-lg px-3 py-2 flex-1">
            <Search size={15} className="text-text-secondary shrink-0" />
            <input
              type="text"
              placeholder="Buscar por nome, @username, e-mail ou UID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="bg-transparent border-none focus:outline-none flex-1 text-sm"
            />
          </div>

          <div className="flex items-center gap-1 bg-background border border-surface-light rounded-lg p-1 overflow-x-auto">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'active', label: 'Ativos' },
                { id: 'pending', label: 'Pendentes' },
                { id: 'suspended', label: 'Suspensos' },
                { id: 'banned', label: 'Banidos' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-neon-blue text-black'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="p-4 space-y-2">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="h-11 rounded-lg bg-background/60 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="text-xs font-medium text-text-secondary border-b border-surface-light bg-background/40">
                <tr>
                  <th className="px-4 py-3">Usuário</th>
                  <th className="px-4 py-3">Nível / XP</th>
                  <th className="px-4 py-3">Cargo</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Plano</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-light">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-text-secondary text-xs">
                      Nenhum usuário encontrado para o filtro atual.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => {
                    const userPlan = u.equipped_cosmetics?.plan || u.plan || 'base';
                    const expiresAt = u.equipped_cosmetics?.plan_expires_at || '';
                    const expMs = parseLocalExpirationEndMs(expiresAt);
                    const isExpired = expMs !== null && nowMs > expMs && userPlan !== 'base';
                    const status = u.status || 'active';

                    return (
                      <tr key={u.id} className="hover:bg-text-primary/[0.02] transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-text-primary">{u.name || u.username || 'Sem nome'}</div>
                          <div className="text-xs text-text-secondary flex items-center gap-1.5 mt-0.5">
                            <span>@{u.username || 'sem_username'}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">{u.email || 'sem_email'}</span>
                            <button
                              onClick={() => copyText(u.id, `uid-${u.id}`, 'UID')}
                              className="text-text-secondary/70 hover:text-neon-blue p-0.5"
                              title={`Copiar UID: ${u.id}`}
                            >
                              {copiedId === `uid-${u.id}` ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-xs">
                          Nvl {u.avatar_level || 1}{' '}
                          <span className="text-text-secondary">({u.xp || 0} XP)</span>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span className={u.role === 'admin' ? 'font-semibold text-neon-blue' : 'text-text-secondary'}>
                            {u.role || 'user'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold">
                          <span
                            className={
                              status === 'banned'
                                ? 'text-red-400'
                                : status === 'suspended'
                                ? 'text-amber-400'
                                : status === 'pending'
                                ? 'text-amber-300'
                                : 'text-emerald-400'
                            }
                          >
                            {statusLabel[status] || status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span className="font-semibold capitalize text-text-primary">{userPlan}</span>
                          {expiresAt && (
                            <span className={`ml-2 font-mono tabular-nums ${isExpired ? 'text-red-400' : 'text-text-secondary'}`}>
                              · {isExpired ? `Vencido (${expiresAt})` : expiresAt}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <a
                              href={FIREBASE_AUTH_USERS_URL}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-2 hover:bg-neon-blue/10 rounded-lg transition-colors text-text-secondary hover:text-neon-blue"
                              title="Alterar senha no Firebase Auth"
                            >
                              <KeyRound size={15} />
                            </a>
                            <button
                              onClick={() => {
                                setSyncLevelWithXp(true);
                                setEditingUser({
                                  ...u,
                                  plan: userPlan,
                                  plan_expires_at: expiresAt,
                                });
                              }}
                              className="p-2 hover:bg-neon-blue/10 rounded-lg transition-colors text-text-secondary hover:text-neon-blue"
                              title="Editar Usuário"
                            >
                              <Edit2 size={15} />
                            </button>
                            <button
                              onClick={() => setDeletingUserModal(u)}
                              className="p-2 hover:bg-red-500/15 rounded-lg transition-colors text-red-400 hover:text-red-300"
                              title="Excluir Perfil"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit / Create User Modal */}
      {editingUser && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50">
          <div className="bg-surface border border-surface-light rounded-xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-4 border-b border-surface-light flex items-center justify-between">
              <h3 className="font-bold text-base">
                {editingUser.isNew ? 'Criar Novo Usuário' : 'Editar Usuário'}
              </h3>
              <button onClick={() => setEditingUser(null)} className="text-text-secondary hover:text-text-primary p-1">
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              <form id="edit-user-form" onSubmit={handleUpdateUser} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-medium text-text-secondary block mb-1.5">Nome</label>
                    <input
                      type="text"
                      value={editingUser.name || ''}
                      onChange={(e) => setEditingUser({ ...editingUser, name: e.target.value })}
                      className="w-full bg-background border border-surface-light rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-neon-blue"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-text-secondary block mb-1.5">Username</label>
                    <input
                      type="text"
                      value={editingUser.username || ''}
                      onChange={(e) => setEditingUser({ ...editingUser, username: e.target.value })}
                      className="w-full bg-background border border-surface-light rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-neon-blue"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-medium text-text-secondary block mb-1.5">E-mail</label>
                    <input
                      type="email"
                      value={editingUser.email || ''}
                      onChange={(e) => setEditingUser({ ...editingUser, email: e.target.value })}
                      className="w-full bg-background border border-surface-light rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-neon-blue"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-text-secondary block mb-1.5">Telefone</label>
                    <input
                      type="tel"
                      value={editingUser.phone || ''}
                      onChange={(e) => setEditingUser({ ...editingUser, phone: e.target.value })}
                      placeholder="Ex: 11999999999"
                      className="w-full bg-background border border-surface-light rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-neon-blue font-mono"
                    />
                  </div>
                </div>

                {editingUser.isNew && (
                  <div>
                    <label className="text-xs font-medium text-text-secondary block mb-1.5">
                      Senha inicial (uso único no Firebase Auth)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={editingUser.tempPassword || ''}
                        onChange={(e) => setEditingUser({ ...editingUser, tempPassword: e.target.value })}
                        className="flex-1 bg-background border border-surface-light rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-neon-blue"
                        minLength={6}
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setEditingUser({ ...editingUser, tempPassword: generateTempPassword() })}
                        className="px-3 py-2 rounded-lg border border-surface-light text-xs font-semibold text-neon-blue hover:border-neon-blue/40 whitespace-nowrap"
                      >
                        Gerar
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-medium text-text-secondary block mb-1.5">Plano</label>
                    <select
                      value={editingUser.plan || 'base'}
                      onChange={(e) => setEditingUser({ ...editingUser, plan: e.target.value })}
                      className="w-full bg-background border border-surface-light rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-neon-blue"
                    >
                      <option value="base">Base (Gratuito)</option>
                      <option value="orbit">Orbit</option>
                      <option value="nova">Nova</option>
                      <option value="infinite">Infinite</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-text-secondary block mb-1.5">Vencimento</label>
                    <input
                      type="date"
                      value={editingUser.plan_expires_at || ''}
                      onChange={(e) => setEditingUser({ ...editingUser, plan_expires_at: e.target.value })}
                      className="w-full bg-background border border-surface-light rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-neon-blue text-text-primary"
                    />
                  </div>
                </div>

                {!editingUser.isNew && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="text-xs font-medium text-text-secondary block mb-1.5">Cargo</label>
                        <select
                          value={editingUser.role || 'user'}
                          onChange={(e) => setEditingUser({ ...editingUser, role: e.target.value })}
                          className="w-full bg-background border border-surface-light rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-neon-blue"
                        >
                          <option value="user">Usuário</option>
                          <option value="moderator">Moderador</option>
                          <option value="admin">Administrador</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-xs font-medium text-text-secondary block mb-1.5">XP Atual</label>
                        <input
                          type="number"
                          min={0}
                          value={editingUser.xp ?? 0}
                          onChange={(e) => {
                            const nextXp = Math.max(0, parseInt(e.target.value || '0', 10) || 0);
                            setEditingUser({
                              ...editingUser,
                              xp: nextXp,
                              avatar_level: syncLevelWithXp ? calculateAvatarLevel(nextXp) : editingUser.avatar_level,
                            });
                          }}
                          className="w-full bg-background border border-surface-light rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-neon-blue"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-text-secondary block mb-1.5">Nível</label>
                        <input
                          type="number"
                          min={1}
                          value={editingUser.avatar_level ?? 1}
                          disabled={syncLevelWithXp}
                          onChange={(e) => setEditingUser({ ...editingUser, avatar_level: e.target.value })}
                          className="w-full bg-background border border-surface-light rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-neon-blue disabled:opacity-60"
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs text-text-secondary cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={syncLevelWithXp}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setSyncLevelWithXp(checked);
                          if (checked) {
                            const nextXp = Math.max(0, parseInt(String(editingUser.xp || 0), 10) || 0);
                            setEditingUser({ ...editingUser, avatar_level: calculateAvatarLevel(nextXp) });
                          }
                        }}
                        className="accent-neon-blue"
                      />
                      Calcular nível automaticamente a partir do XP
                    </label>
                  </>
                )}

                <div>
                  <label className="text-xs font-medium text-text-secondary block mb-1.5">Status da Conta</label>
                  <select
                    value={editingUser.status || 'active'}
                    onChange={(e) => setEditingUser({ ...editingUser, status: e.target.value })}
                    className="w-full bg-background border border-surface-light rounded-lg px-3 py-2 text-sm font-medium focus:outline-none focus:border-neon-blue"
                  >
                    <option value="pending">Pendente (Aguardando aprovação)</option>
                    <option value="active">Ativo (Sem restrições)</option>
                    <option value="suspended">Suspenso (Acesso bloqueado)</option>
                    <option value="banned">Banido (Sem acesso)</option>
                  </select>
                </div>
              </form>

              {!editingUser.isNew && (
                <div className="pt-4 border-t border-surface-light space-y-3">
                  <div className="text-xs font-semibold text-text-secondary">Senha e ações da conta</div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-secondary">
                    <span className="font-mono truncate">UID: {editingUser.id}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => copyText(editingUser.email || '', 'modal-email', 'E-mail')}
                        className="text-neon-blue hover:underline font-semibold"
                      >
                        Copiar E-mail
                      </button>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => copyText(editingUser.id || '', 'modal-uid', 'UID')}
                        className="text-neon-blue hover:underline font-semibold"
                      >
                        Copiar UID
                      </button>
                    </div>
                  </div>

                  <a
                    href={FIREBASE_AUTH_USERS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full flex items-center justify-between px-4 py-2.5 rounded-lg border border-neon-blue/35 bg-neon-blue/10 hover:bg-neon-blue/15 text-neon-blue transition-colors text-xs font-semibold"
                  >
                    <span className="flex items-center gap-2">
                      <KeyRound size={15} /> Redefinir Senha no Firebase Auth
                    </span>
                    <ExternalLink size={14} />
                  </a>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingUser({ ...editingUser, xp: 0, avatar_level: 1 })}
                      className="px-3 py-2 rounded-lg border border-amber-500/30 hover:bg-amber-500/10 text-amber-400 text-xs font-semibold transition-colors text-center"
                    >
                      Zerar XP e Nível
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingUserModal(editingUser)}
                      className="px-3 py-2 rounded-lg border border-red-500/30 hover:bg-red-500/10 text-red-400 text-xs font-semibold transition-colors text-center"
                    >
                      Excluir Perfil
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-4 border-t border-surface-light flex gap-3">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="flex-1 py-2.5 text-xs font-semibold bg-background border border-surface-light rounded-lg hover:bg-text-primary/5"
              >
                Cancelar
              </button>
              <button
                form="edit-user-form"
                type="submit"
                disabled={savingUser}
                className="flex-1 py-2.5 text-xs font-bold bg-neon-blue text-black rounded-lg hover:bg-neon-blue/90 disabled:opacity-50"
              >
                {savingUser ? 'Salvando...' : editingUser.isNew ? 'Criar Usuário' : 'Salvar Alterações'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete User Confirmation Modal */}
      {deletingUserModal && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-[60]">
          <div className="bg-surface border border-red-500/30 rounded-xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center gap-3 text-red-400">
              <AlertTriangle size={20} className="shrink-0" />
              <div>
                <h3 className="font-bold text-base text-text-primary">Confirmar Exclusão de Perfil</h3>
                <p className="text-xs text-text-secondary">Esta ação remove o documento do Firestore.</p>
              </div>
            </div>

            <div className="text-xs space-y-1 border-y border-surface-light py-3">
              <div className="font-semibold text-sm text-text-primary">
                {deletingUserModal.name || deletingUserModal.username || 'Sem Nome'}
              </div>
              <div className="text-text-secondary">{deletingUserModal.email}</div>
              <div className="text-text-secondary font-mono">UID: {deletingUserModal.id}</div>
            </div>

            <p className="text-xs text-text-secondary leading-relaxed">
              Sem servidor Admin SDK, a conta no Firebase Authentication permanece ativa; para bloquear o acesso permanentemente, altere o status para <strong className="text-red-400">Banido</strong>.
            </p>

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeletingUserModal(null)}
                className="flex-1 py-2.5 px-4 text-xs font-semibold bg-background border border-surface-light rounded-lg hover:bg-text-primary/5 text-text-secondary"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={confirmDeleteUser}
                className="flex-1 py-2.5 px-4 text-xs font-bold bg-red-600 hover:bg-red-500 text-white rounded-lg transition-colors disabled:opacity-50"
              >
                {isDeleting ? 'Excluindo...' : 'Sim, Excluir Perfil'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

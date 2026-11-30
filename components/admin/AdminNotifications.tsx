'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { db, auth, handleFirestoreError } from '@/lib/firebase';
import {
  collection,
  query,
  orderBy,
  limit,
  getDocs,
  getDoc,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
} from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import {
  Send,
  Activity,
  Trash2,
  RefreshCw,
  AlertTriangle,
  CheckCircle,
  X,
  Megaphone,
  Bell,
  Pin,
  Pause,
  Play,
  Edit3,
  Clock,
  Users,
  Sparkles,
  Info,
  ArrowUpRight,
  Copy,
  Save,
} from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { logAdminAction, parseTimestampMs } from '@/lib/admin';
import {
  type AdminAnnouncementBannerConfig,
  type AdminBroadcast,
  type BannerDisplayMode,
  type NotificationAudience,
  type NotificationSeverity,
  isBroadcastExpired,
  normalizeAudience,
  normalizeSeverity,
  sanitizeInternalRoute,
} from '@/lib/notifications';

type AdminSubTab = 'broadcasts' | 'banner';
type ComposeTarget = NotificationAudience | 'single_user';

interface LegacyBatchSummary {
  key: string;
  title: string;
  message: string;
  severity: NotificationSeverity;
  createdAtMs: number;
  docIds: string[];
  readCount: number;
  singleUserId?: string;
}

interface SimpleUserOption {
  id: string;
  name: string;
  email: string;
  plan: string;
}

const APP_ROUTE_OPTIONS = [
  { label: 'Sem botão de ação', value: '' },
  { label: 'Painel Principal (/dashboard)', value: '/dashboard' },
  { label: 'Missões & Tarefas (/tasks)', value: '/tasks' },
  { label: 'Treinos (/workouts)', value: '/workouts' },
  { label: 'Financeiro (/finance)', value: '/finance' },
  { label: 'Ranking & Conquistas (/ranking)', value: '/ranking' },
  { label: 'Planos & Upgrade (/plans)', value: '/plans' },
  { label: 'Coach IA (/ai-coach)', value: '/ai-coach' },
  { label: 'Personalizar Avatar (/avatar)', value: '/avatar' },
  { label: 'Configurações (/settings)', value: '/settings' },
];

const INTERVAL_PRESETS = [
  { label: '5 min', minutes: 5 },
  { label: '15 min', minutes: 15 },
  { label: '30 min', minutes: 30 },
  { label: '1 hora', minutes: 60 },
  { label: '3 horas', minutes: 180 },
  { label: '6 horas', minutes: 360 },
  { label: '24 horas', minutes: 1440 },
];

const AUDIENCE_LABELS: Record<NotificationAudience, string> = {
  all: 'Todos + Novos usuários',
  new_users: 'Novos usuários (14d)',
  base: 'Plano Base',
  paid: 'Planos Pagos',
};

const SEVERITY_META: Record<
  NotificationSeverity,
  { label: string; badge: string; border: string; icon: typeof Info }
> = {
  info: {
    label: 'Informativo',
    badge: 'bg-neon-blue/15 text-neon-blue border-neon-blue/30',
    border: 'border-l-neon-blue',
    icon: Info,
  },
  success: {
    label: 'Novidade',
    badge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    border: 'border-l-emerald-400',
    icon: Sparkles,
  },
  warning: {
    label: 'Atenção',
    badge: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    border: 'border-l-amber-400',
    icon: AlertTriangle,
  },
  urgent: {
    label: 'Urgente',
    badge: 'bg-red-500/15 text-red-400 border-red-500/30',
    border: 'border-l-red-500',
    icon: Megaphone,
  },
};

export default function AdminNotifications() {
  const { profile } = useAppStore();

  const [subTab, setSubTab] = useState<AdminSubTab>('broadcasts');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Composer state
  const [editingBroadcastId, setEditingBroadcastId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [severity, setSeverity] = useState<NotificationSeverity>('info');
  const [targetMode, setTargetMode] = useState<ComposeTarget>('all');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [pinned, setPinned] = useState(false);
  const [expiresAtInput, setExpiresAtInput] = useState('');
  const [actionLabel, setActionLabel] = useState('');
  const [actionRoute, setActionRoute] = useState('');
  const [sending, setSending] = useState(false);

  // Loaded data
  const [loadingData, setLoadingData] = useState(true);
  const [globalBroadcasts, setGlobalBroadcasts] = useState<AdminBroadcast[]>([]);
  const [legacyBatches, setLegacyBatches] = useState<LegacyBatchSummary[]>([]);
  const [usersList, setUsersList] = useState<SimpleUserOption[]>([]);
  const [deletingTarget, setDeletingTarget] = useState<
    | { kind: 'broadcast'; item: AdminBroadcast }
    | { kind: 'legacy'; item: LegacyBatchSummary }
    | null
  >(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Banner config state
  const [bannerActive, setBannerActive] = useState(false);
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerMessage, setBannerMessage] = useState('');
  const [bannerSeverity, setBannerSeverity] = useState<NotificationSeverity>('info');
  const [bannerAudience, setBannerAudience] = useState<NotificationAudience>('all');
  const [bannerMode, setBannerMode] = useState<BannerDisplayMode>('on_login');
  const [bannerIntervalMinutes, setBannerIntervalMinutes] = useState(60);
  const [bannerActionLabel, setBannerActionLabel] = useState('');
  const [bannerActionRoute, setBannerActionRoute] = useState('');
  const [bannerDismissible, setBannerDismissible] = useState(true);
  const [bannerUpdatedAt, setBannerUpdatedAt] = useState<string>('');
  const [savingBanner, setSavingBanner] = useState(false);

  const fetchAllData = useCallback(async () => {
    setLoadingData(true);
    try {
      // 1. Fetch global broadcasts (persistent for current + new users)
      let loadedBroadcasts: AdminBroadcast[] = [];
      try {
        const bSnap = await getDocs(
          query(collection(db, 'admin_broadcasts'), orderBy('created_at', 'desc'), limit(100))
        );
        loadedBroadcasts = bSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Record<string, any>),
        })) as AdminBroadcast[];
      } catch {
        const bSnap = await getDocs(query(collection(db, 'admin_broadcasts'), limit(100)));
        loadedBroadcasts = bSnap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Record<string, any>),
          })) as AdminBroadcast[];
      }
      loadedBroadcasts.sort(
        (a, b) => parseTimestampMs(b.created_at) - parseTimestampMs(a.created_at)
      );
      setGlobalBroadcasts(loadedBroadcasts);

      // 2. Fetch targeted / legacy notifications
      let notifDocs: Array<{ id: string; data: Record<string, any> }> = [];
      try {
        const nSnap = await getDocs(
          query(collection(db, 'notifications'), orderBy('created_at', 'desc'), limit(250))
        );
        notifDocs = nSnap.docs.map((d) => ({ id: d.id, data: d.data() }));
      } catch {
        const nSnap = await getDocs(query(collection(db, 'notifications'), limit(250)));
        notifDocs = nSnap.docs.map((d) => ({ id: d.id, data: d.data() }));
      }

      const grouped = new Map<string, LegacyBatchSummary>();
      notifDocs.forEach(({ id, data }) => {
        const resolvedTitle =
          (typeof data.title === 'string' && data.title.trim()) || 'Aviso do Sistema';
        const resolvedMessage = typeof data.message === 'string' ? data.message : '';
        const ms = parseTimestampMs(data.created_at);
        const key = data.broadcast_id
          ? `bid:${data.broadcast_id}`
          : `msg:${resolvedTitle}|${resolvedMessage}|${data.user_id || ''}`;

        const existing = grouped.get(key);
        const isRead = Boolean(data.read);
        if (existing) {
          existing.docIds.push(id);
          if (isRead) existing.readCount += 1;
          if (ms > existing.createdAtMs) existing.createdAtMs = ms;
        } else {
          grouped.set(key, {
            key,
            title: resolvedTitle,
            message: resolvedMessage,
            severity: normalizeSeverity(data.severity),
            createdAtMs: ms,
            docIds: [id],
            readCount: isRead ? 1 : 0,
            singleUserId: typeof data.user_id === 'string' ? data.user_id : undefined,
          });
        }
      });

      setLegacyBatches(
        Array.from(grouped.values()).sort((a, b) => b.createdAtMs - a.createdAtMs)
      );

      // 3. Fetch profiles for specific-user targeting
      try {
        const profSnap = await getDocs(query(collection(db, 'profiles'), limit(200)));
        const list: SimpleUserOption[] = profSnap.docs
          .map((d) => {
            const p = d.data() as Record<string, any>;
            return {
              id: d.id,
              name: String(p.name || p.username || 'Usuário'),
              email: String(p.email || ''),
              plan: String(p.equipped_cosmetics?.plan || p.plan || 'base'),
            };
          })
          .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
        setUsersList(list);
      } catch {
        setUsersList([]);
      }

      // 4. Fetch global announcement banner config
      try {
        const bannerSnap = await getDoc(doc(db, 'system', 'announcement_banner'));
        if (bannerSnap.exists()) {
          const b = bannerSnap.data() as Partial<AdminAnnouncementBannerConfig>;
          setBannerActive(Boolean(b.active));
          setBannerTitle(typeof b.title === 'string' ? b.title : '');
          setBannerMessage(typeof b.message === 'string' ? b.message : '');
          setBannerSeverity(normalizeSeverity(b.severity));
          setBannerAudience(normalizeAudience(b.audience));
          setBannerMode(b.display_mode === 'interval' ? 'interval' : 'on_login');
          setBannerIntervalMinutes(Math.max(1, Number(b.interval_minutes) || 60));
          setBannerActionLabel(typeof b.action_label === 'string' ? b.action_label : '');
          setBannerActionRoute(sanitizeInternalRoute(b.action_route) || '');
          setBannerDismissible(b.dismissible !== false);
          setBannerUpdatedAt(typeof b.updated_at === 'string' ? b.updated_at : '');
        }
      } catch {
        // Non-blocking if banner doc doesn't exist yet
      }
    } catch (e: any) {
      handleFirestoreError(e, 'read', 'admin_notifications');
      setFeedback({
        type: 'error',
        text: 'Erro ao carregar notificações: ' + (e?.message || 'permissão negada'),
      });
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        fetchAllData();
      }
    });
    return () => unsubscribe();
  }, [fetchAllData]);

  const resetComposer = () => {
    setEditingBroadcastId(null);
    setTitle('');
    setMessage('');
    setSeverity('info');
    setTargetMode('all');
    setSelectedUserId('');
    setPinned(false);
    setExpiresAtInput('');
    setActionLabel('');
    setActionRoute('');
  };

  const handleSaveBroadcastOrDirect = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim().slice(0, 120);
    const cleanMessage = message.trim().slice(0, 1000);
    if (!cleanTitle || !cleanMessage) return;

    const cleanActionLabel = actionLabel.trim().slice(0, 60);
    const cleanActionRoute = sanitizeInternalRoute(actionRoute);
    const expiresIso = expiresAtInput
      ? new Date(expiresAtInput).toISOString()
      : null;

    setSending(true);
    setFeedback(null);

    try {
      const nowIso = new Date().toISOString();

      if (targetMode === 'single_user' && !editingBroadcastId) {
        if (!selectedUserId) {
          setFeedback({ type: 'error', text: 'Selecione o usuário que receberá esta notificação.' });
          setSending(false);
          return;
        }

        const notifRef = doc(collection(db, 'notifications'));
        await setDoc(notifRef, {
          user_id: selectedUserId,
          title: cleanTitle,
          message: cleanMessage,
          type: 'admin',
          sender_role: 'admin',
          category: 'admin',
          severity,
          read: false,
          ...(cleanActionLabel && cleanActionRoute
            ? { action_label: cleanActionLabel, action_route: cleanActionRoute }
            : {}),
          created_at: nowIso,
        });

        const recipient = usersList.find((u) => u.id === selectedUserId);
        if (profile?.id) {
          await logAdminAction(profile.id, 'SEND_DIRECT_NOTIFICATION', selectedUserId, {
            title: cleanTitle,
            severity,
          });
        }

        setFeedback({
          type: 'success',
          text: `Notificação direta enviada para ${recipient?.name || 'usuário selecionado'}.`,
        });
        resetComposer();
        await fetchAllData();
        setSending(false);
        return;
      }

      const audience: NotificationAudience =
        targetMode === 'single_user' ? 'all' : normalizeAudience(targetMode);

      const broadcastId =
        editingBroadcastId ||
        `bcast_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

      const existingBroadcast = editingBroadcastId
        ? globalBroadcasts.find((b) => b.id === editingBroadcastId)
        : null;

      const payload: Record<string, any> = {
        id: broadcastId,
        title: cleanTitle,
        message: cleanMessage,
        severity,
        audience,
        active: existingBroadcast ? existingBroadcast.active !== false : true,
        pinned,
        expires_at: expiresIso,
        created_at: existingBroadcast?.created_at || nowIso,
        updated_at: nowIso,
        created_by: profile?.id || auth.currentUser?.uid || 'admin',
      };

      if (cleanActionLabel && cleanActionRoute) {
        payload.action_label = cleanActionLabel;
        payload.action_route = cleanActionRoute;
      } else {
        payload.action_label = '';
        payload.action_route = '';
      }

      await setDoc(doc(db, 'admin_broadcasts', broadcastId), payload, { merge: true });

      if (profile?.id) {
        await logAdminAction(
          profile.id,
          editingBroadcastId ? 'UPDATE_GLOBAL_BROADCAST' : 'CREATE_GLOBAL_BROADCAST',
          broadcastId,
          { title: cleanTitle, audience, severity, pinned }
        );
      }

      setFeedback({
        type: 'success',
        text: editingBroadcastId
          ? `Comunicado "${cleanTitle}" atualizado com sucesso.`
          : `Comunicado "${cleanTitle}" publicado para ${AUDIENCE_LABELS[audience]} (inclui usuários futuros).`,
      });
      resetComposer();
      await fetchAllData();
    } catch (err: any) {
      handleFirestoreError(err, 'update', 'admin_broadcasts');
      setFeedback({
        type: 'error',
        text: 'Erro ao salvar notificação: ' + (err?.message || 'falha inesperada'),
      });
    } finally {
      setSending(false);
    }
  };

  const handleToggleBroadcastActive = async (item: AdminBroadcast) => {
    setBusyId(item.id);
    setFeedback(null);
    try {
      const nextActive = item.active === false;
      await updateDoc(doc(db, 'admin_broadcasts', item.id), {
        active: nextActive,
        updated_at: new Date().toISOString(),
      });
      if (profile?.id) {
        await logAdminAction(profile.id, 'TOGGLE_BROADCAST_ACTIVE', item.id, {
          active: nextActive,
        });
      }
      setFeedback({
        type: 'success',
        text: nextActive
          ? `Comunicado "${item.title}" reativado.`
          : `Comunicado "${item.title}" pausado.`,
      });
      await fetchAllData();
    } catch (err: any) {
      handleFirestoreError(err, 'update', `admin_broadcasts/${item.id}`);
      setFeedback({ type: 'error', text: 'Erro ao alterar status: ' + (err?.message || '') });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleBroadcastPinned = async (item: AdminBroadcast) => {
    setBusyId(item.id);
    try {
      const nextPinned = !item.pinned;
      await updateDoc(doc(db, 'admin_broadcasts', item.id), {
        pinned: nextPinned,
        updated_at: new Date().toISOString(),
      });
      await fetchAllData();
    } catch (err: any) {
      handleFirestoreError(err, 'update', `admin_broadcasts/${item.id}`);
      setFeedback({ type: 'error', text: 'Erro ao fixar comunicado.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleEditBroadcast = (item: AdminBroadcast) => {
    setSubTab('broadcasts');
    setEditingBroadcastId(item.id);
    setTitle(item.title || '');
    setMessage(item.message || '');
    setSeverity(normalizeSeverity(item.severity));
    setTargetMode(normalizeAudience(item.audience));
    setPinned(Boolean(item.pinned));
    setActionLabel(item.action_label || '');
    setActionRoute(item.action_route || '');
    if (item.expires_at) {
      const d = new Date(item.expires_at);
      if (!Number.isNaN(d.getTime())) {
        const localIso = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 16);
        setExpiresAtInput(localIso);
      }
    } else {
      setExpiresAtInput('');
    }
  };

  const handleCopyToBanner = (item: AdminBroadcast) => {
    setBannerTitle(item.title || '');
    setBannerMessage(item.message || '');
    setBannerSeverity(normalizeSeverity(item.severity));
    setBannerAudience(normalizeAudience(item.audience));
    setBannerActionLabel(item.action_label || '');
    setBannerActionRoute(item.action_route || '');
    setBannerActive(true);
    setSubTab('banner');
    setFeedback({
      type: 'success',
      text: 'Conteúdo copiado para o Banner de Aviso. Revise a frequência e salve para publicar.',
    });
  };

  const handleConfirmDelete = async () => {
    if (!deletingTarget) return;
    setBusyId(
      deletingTarget.kind === 'broadcast'
        ? deletingTarget.item.id
        : deletingTarget.item.key
    );
    setFeedback(null);

    try {
      if (deletingTarget.kind === 'broadcast') {
        await deleteDoc(doc(db, 'admin_broadcasts', deletingTarget.item.id));
        if (profile?.id) {
          await logAdminAction(profile.id, 'DELETE_GLOBAL_BROADCAST', deletingTarget.item.id, {
            title: deletingTarget.item.title,
          });
        }
        setFeedback({
          type: 'success',
          text: `Comunicado "${deletingTarget.item.title}" removido.`,
        });
      } else {
        const CHUNK_SIZE = 400;
        const docIds = deletingTarget.item.docIds;
        for (let i = 0; i < docIds.length; i += CHUNK_SIZE) {
          const chunk = docIds.slice(i, i + CHUNK_SIZE);
          const batch = writeBatch(db);
          chunk.forEach((id) => batch.delete(doc(db, 'notifications', id)));
          await batch.commit();
        }
        if (profile?.id) {
          await logAdminAction(profile.id, 'DELETE_NOTIFICATION', deletingTarget.item.key, {
            title: deletingTarget.item.title,
            deleted_docs: docIds.length,
          });
        }
        setFeedback({
          type: 'success',
          text: `Registro "${deletingTarget.item.title}" removido (${docIds.length} doc(s)).`,
        });
      }
      setDeletingTarget(null);
      await fetchAllData();
    } catch (err: any) {
      handleFirestoreError(err, 'delete', 'admin_notifications');
      setFeedback({
        type: 'error',
        text: 'Erro ao remover: ' + (err?.message || 'falha inesperada'),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = bannerTitle.trim().slice(0, 120);
    const cleanMessage = bannerMessage.trim().slice(0, 1000);
    if (!cleanTitle || !cleanMessage) {
      setFeedback({ type: 'error', text: 'Preencha o título e a mensagem do banner.' });
      return;
    }

    setSavingBanner(true);
    setFeedback(null);

    try {
      const nowIso = new Date().toISOString();
      const safeRoute = sanitizeInternalRoute(bannerActionRoute) || '';
      const payload: AdminAnnouncementBannerConfig = {
        active: bannerActive,
        title: cleanTitle,
        message: cleanMessage,
        severity: bannerSeverity,
        audience: bannerAudience,
        display_mode: bannerMode,
        interval_minutes: Math.max(1, Math.min(10080, Number(bannerIntervalMinutes) || 60)),
        action_label: bannerActionLabel.trim().slice(0, 60),
        action_route: safeRoute,
        dismissible: bannerDismissible,
        updated_at: nowIso,
      };

      await setDoc(doc(db, 'system', 'announcement_banner'), payload, { merge: true });
      setBannerUpdatedAt(nowIso);

      if (profile?.id) {
        await logAdminAction(profile.id, 'UPDATE_ANNOUNCEMENT_BANNER', 'announcement_banner', {
          active: payload.active,
          display_mode: payload.display_mode,
          interval_minutes: payload.interval_minutes,
          audience: payload.audience,
        });
      }

      setFeedback({
        type: 'success',
        text: payload.active
          ? `Banner publicado (${payload.display_mode === 'on_login' ? 'ao logar no app' : `a cada ${payload.interval_minutes} min`}).`
          : 'Configuração salva com o banner pausado.',
      });
    } catch (err: any) {
      handleFirestoreError(err, 'update', 'system/announcement_banner');
      setFeedback({
        type: 'error',
        text: 'Erro ao salvar banner: ' + (err?.message || 'permissão negada'),
      });
    } finally {
      setSavingBanner(false);
    }
  };

  const activeBroadcastCount = useMemo(
    () =>
      globalBroadcasts.filter(
        (b) => b.active !== false && !isBroadcastExpired(b.expires_at)
      ).length,
    [globalBroadcasts]
  );

  const previewMeta = SEVERITY_META[bannerSeverity];
  const PreviewIcon = previewMeta.icon;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold font-display text-text-primary">
            Central de Notificações & Banner
          </h1>
          <p className="text-xs text-text-secondary mt-0.5">
            Comunicados entregues inclusive para novos usuários e banner programável de entrada/intervalo
          </p>
        </div>
        <button
          onClick={fetchAllData}
          disabled={loadingData}
          className="px-4 py-2 rounded-lg bg-surface border border-surface-light hover:border-neon-blue/40 text-xs font-semibold text-text-secondary hover:text-text-primary flex items-center gap-2 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
        >
          <RefreshCw size={14} className={loadingData ? 'animate-spin text-neon-blue' : ''} />
          Atualizar
        </button>
      </div>

      {/* KPI Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-surface border border-surface-light rounded-xl p-4 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-medium text-text-secondary">
              Comunicados Globais Ativos
            </div>
            <div className="text-2xl font-bold font-mono text-text-primary mt-1 tabular-nums">
              {activeBroadcastCount}
            </div>
            <div className="text-[11px] text-emerald-400 mt-0.5">
              Visíveis também a novos cadastros
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-neon-blue/10 border border-neon-blue/25 flex items-center justify-center text-neon-blue">
            <Bell size={18} />
          </div>
        </div>

        <div className="bg-surface border border-surface-light rounded-xl p-4 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-medium text-text-secondary">
              Envios Diretos / Lotes
            </div>
            <div className="text-2xl font-bold font-mono text-text-primary mt-1 tabular-nums">
              {legacyBatches.length}
            </div>
            <div className="text-[11px] text-text-secondary mt-0.5">
              Histórico individual na coleção
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-neon-purple/10 border border-neon-purple/25 flex items-center justify-center text-neon-purple">
            <Users size={18} />
          </div>
        </div>

        <div className="bg-surface border border-surface-light rounded-xl p-4 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-medium text-text-secondary">
              Banner de Aviso Global
            </div>
            <div className="flex items-center gap-2 mt-1">
              <span
                className={`text-sm font-bold ${
                  bannerActive ? 'text-emerald-400' : 'text-text-secondary'
                }`}
              >
                {bannerActive ? 'Ativo' : 'Pausado'}
              </span>
            </div>
            <div className="text-[11px] text-text-secondary mt-0.5">
              {bannerMode === 'on_login'
                ? 'Modo: Apenas ao logar'
                : `Modo: A cada ${bannerIntervalMinutes} min`}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-400">
            <Megaphone size={18} />
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex gap-2 border-b border-surface-light pb-3">
        <button
          type="button"
          onClick={() => setSubTab('broadcasts')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
            subTab === 'broadcasts'
              ? 'bg-neon-blue text-black'
              : 'bg-surface border border-surface-light text-text-secondary hover:text-text-primary'
          }`}
        >
          <Send size={14} />
          Comunicados & Push In-App
        </button>
        <button
          type="button"
          onClick={() => setSubTab('banner')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
            subTab === 'banner'
              ? 'bg-neon-blue text-black'
              : 'bg-surface border border-surface-light text-text-secondary hover:text-text-primary'
          }`}
        >
          <Megaphone size={14} />
          Banner de Aviso
          {bannerActive && (
            <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
          )}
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
          <button onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100 cursor-pointer">
            <X size={14} />
          </button>
        </div>
      )}

      {subTab === 'broadcasts' ? (
        <div className="grid lg:grid-cols-2 gap-6 items-start">
          {/* Broadcast / Direct Composer */}
          <div className="bg-surface border border-surface-light rounded-xl p-5">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="text-sm font-semibold text-text-primary">
                {editingBroadcastId ? 'Editar Comunicado Global' : 'Nova Notificação'}
              </h2>
              {editingBroadcastId && (
                <button
                  type="button"
                  onClick={resetComposer}
                  className="text-xs text-text-secondary hover:text-text-primary underline cursor-pointer"
                >
                  Cancelar edição
                </button>
              )}
            </div>

            <form onSubmit={handleSaveBroadcastOrDirect} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-text-secondary block mb-1.5">
                    Público-alvo
                  </label>
                  <select
                    value={targetMode}
                    disabled={Boolean(editingBroadcastId)}
                    onChange={(e) => setTargetMode(e.target.value as ComposeTarget)}
                    className="w-full bg-background border border-surface-light rounded-lg px-3 py-2 text-xs text-text-primary focus:border-neon-blue focus:outline-none disabled:opacity-60"
                  >
                    <option value="all">Todos (inclui novos usuários)</option>
                    <option value="new_users">Apenas novos usuários (até 14 dias)</option>
                    <option value="base">Apenas Plano Base</option>
                    <option value="paid">Apenas Planos Pagos</option>
                    {!editingBroadcastId && (
                      <option value="single_user">Usuário específico</option>
                    )}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-text-secondary block mb-1.5">
                    Prioridade / Tipo
                  </label>
                  <select
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value as NotificationSeverity)}
                    className="w-full bg-background border border-surface-light rounded-lg px-3 py-2 text-xs text-text-primary focus:border-neon-blue focus:outline-none"
                  >
                    <option value="info">Informativo (Azul/Roxo)</option>
                    <option value="success">Novidade / Conquista (Verde)</option>
                    <option value="warning">Atenção (Âmbar)</option>
                    <option value="urgent">Urgente (Vermelho)</option>
                  </select>
                </div>
              </div>

              {targetMode === 'single_user' && !editingBroadcastId && (
                <div>
                  <label className="text-xs font-medium text-text-secondary block mb-1.5">
                    Selecionar Usuário
                  </label>
                  <select
                    value={selectedUserId}
                    onChange={(e) => setSelectedUserId(e.target.value)}
                    required
                    className="w-full bg-background border border-surface-light rounded-lg px-3 py-2 text-xs text-text-primary focus:border-neon-blue focus:outline-none"
                  >
                    <option value="">Escolha um usuário...</option>
                    {usersList.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} {u.email ? `(${u.email})` : ''} · {u.plan.toUpperCase()}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="text-xs font-medium text-text-secondary block mb-1.5">
                  Título
                </label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={120}
                  className="w-full bg-background border border-surface-light rounded-lg px-3.5 py-2.5 text-sm focus:border-neon-blue focus:outline-none"
                  placeholder="Ex: Novas Missões & Atualização Disponível"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-medium text-text-secondary block mb-1.5">
                  Mensagem
                </label>
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  maxLength={1000}
                  className="w-full bg-background border border-surface-light rounded-lg px-3.5 py-2.5 text-sm h-28 focus:border-neon-blue focus:outline-none resize-none"
                  placeholder="Escreva o comunicado. Todos os usuários elegíveis (inclusive novos cadastros) verão na Central de Avisos..."
                  required
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-text-secondary block mb-1.5">
                    Botão de Ação (Opcional)
                  </label>
                  <input
                    value={actionLabel}
                    onChange={(e) => setActionLabel(e.target.value)}
                    maxLength={60}
                    className="w-full bg-background border border-surface-light rounded-lg px-3 py-2 text-xs focus:border-neon-blue focus:outline-none"
                    placeholder="Ex: Ver Planos"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-text-secondary block mb-1.5">
                    Destino do Botão
                  </label>
                  <select
                    value={actionRoute}
                    onChange={(e) => setActionRoute(e.target.value)}
                    className="w-full bg-background border border-surface-light rounded-lg px-3 py-2 text-xs text-text-primary focus:border-neon-blue focus:outline-none"
                  >
                    {APP_ROUTE_OPTIONS.map((opt) => (
                      <option key={opt.value || 'none'} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {targetMode !== 'single_user' && (
                <div className="grid sm:grid-cols-2 gap-3 items-center pt-1">
                  <label className="flex items-center gap-2 text-xs text-text-primary cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={pinned}
                      onChange={(e) => setPinned(e.target.checked)}
                      className="rounded border-surface-light accent-neon-blue"
                    />
                    <Pin size={13} className="text-amber-400" />
                    Fixar no topo dos avisos
                  </label>

                  <div>
                    <label className="text-[11px] font-medium text-text-secondary block mb-1">
                      Expira em (Opcional)
                    </label>
                    <input
                      type="datetime-local"
                      value={expiresAtInput}
                      onChange={(e) => setExpiresAtInput(e.target.value)}
                      className="w-full bg-background border border-surface-light rounded-lg px-2.5 py-1.5 text-xs text-text-primary focus:border-neon-blue focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={sending}
                className="w-full py-2.5 bg-neon-blue text-black rounded-lg font-bold text-xs flex items-center justify-center gap-2 transition-colors hover:bg-neon-blue/90 disabled:opacity-50 cursor-pointer"
              >
                {sending ? <Activity className="animate-spin" size={15} /> : <Send size={15} />}
                {sending
                  ? 'Salvando...'
                  : editingBroadcastId
                    ? 'Salvar Alterações'
                    : targetMode === 'single_user'
                      ? 'Enviar para Usuário Selecionado'
                      : 'Publicar Comunicado Global'}
              </button>
            </form>
          </div>

          {/* Right column: Active/Archived Broadcasts + Direct History */}
          <div className="space-y-6">
            <div className="bg-surface border border-surface-light rounded-xl flex flex-col overflow-hidden">
              <div className="px-5 py-4 border-b border-surface-light flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-text-primary">
                    Comunicados Globais ({globalBroadcasts.length})
                  </h2>
                  <p className="text-[11px] text-text-secondary">
                    Entregues automaticamente para novos usuários ao criar conta
                  </p>
                </div>
              </div>

              <div className="max-h-[380px] overflow-y-auto divide-y divide-surface-light">
                {loadingData ? (
                  <p className="text-xs text-text-secondary py-8 text-center">
                    Carregando comunicados...
                  </p>
                ) : globalBroadcasts.length === 0 ? (
                  <p className="text-xs text-text-secondary py-8 text-center">
                    Nenhum comunicado global publicado ainda.
                  </p>
                ) : (
                  globalBroadcasts.map((item) => {
                    const sev = normalizeSeverity(item.severity);
                    const aud = normalizeAudience(item.audience);
                    const sevMeta = SEVERITY_META[sev];
                    const expired = isBroadcastExpired(item.expires_at);
                    const active = item.active !== false && !expired;
                    const tsMs = parseTimestampMs(item.created_at);

                    return (
                      <div
                        key={item.id}
                        className={`p-4 border-l-4 ${sevMeta.border} space-y-2 ${
                          !active ? 'opacity-65' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${sevMeta.badge}`}
                            >
                              {sevMeta.label}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-background border border-surface-light text-[10px] font-semibold text-text-secondary">
                              {AUDIENCE_LABELS[aud]}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                expired
                                  ? 'bg-red-500/15 text-red-400'
                                  : active
                                    ? 'bg-emerald-500/15 text-emerald-400'
                                    : 'bg-surface-light text-text-secondary'
                              }`}
                            >
                              {expired ? 'Expirado' : active ? 'Ativo' : 'Pausado'}
                            </span>
                            {item.pinned && (
                              <span className="px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-400 text-[10px] font-semibold inline-flex items-center gap-1">
                                <Pin size={9} /> Fixado
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleToggleBroadcastPinned(item)}
                              disabled={busyId === item.id}
                              title={item.pinned ? 'Desafixar' : 'Fixar no topo'}
                              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                item.pinned
                                  ? 'text-amber-400 bg-amber-500/15'
                                  : 'text-text-secondary hover:text-text-primary hover:bg-surface-light'
                              }`}
                            >
                              <Pin size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleBroadcastActive(item)}
                              disabled={busyId === item.id}
                              title={item.active === false ? 'Reativar' : 'Pausar'}
                              className="p-1.5 rounded-lg text-text-secondary hover:text-neon-blue hover:bg-neon-blue/10 transition-colors cursor-pointer"
                            >
                              {item.active === false ? <Play size={13} /> : <Pause size={13} />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEditBroadcast(item)}
                              title="Editar comunicado"
                              className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface-light transition-colors cursor-pointer"
                            >
                              <Edit3 size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopyToBanner(item)}
                              title="Usar no Banner de Aviso"
                              className="p-1.5 rounded-lg text-text-secondary hover:text-neon-purple hover:bg-neon-purple/10 transition-colors cursor-pointer"
                            >
                              <Copy size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingTarget({ kind: 'broadcast', item })}
                              disabled={busyId === item.id}
                              title="Excluir comunicado"
                              className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/15 transition-colors cursor-pointer"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>

                        <div>
                          <div className="font-semibold text-sm text-text-primary">
                            {item.title}
                          </div>
                          <p className="text-xs text-text-secondary leading-relaxed mt-0.5">
                            {item.message}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-secondary font-mono pt-0.5">
                          <span>
                            {tsMs
                              ? new Date(tsMs).toLocaleString('pt-BR', {
                                  day: '2-digit',
                                  month: '2-digit',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : 'Sem data'}
                          </span>
                          {item.action_label && item.action_route && (
                            <span className="text-neon-blue">
                              CTA: {item.action_label} ({item.action_route})
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Direct / Legacy Batches */}
            {legacyBatches.length > 0 && (
              <div className="bg-surface border border-surface-light rounded-xl flex flex-col overflow-hidden">
                <div className="px-5 py-3.5 border-b border-surface-light">
                  <h2 className="text-sm font-semibold text-text-primary">
                    Envios Diretos & Lotes Individuais
                  </h2>
                </div>
                <div className="max-h-[240px] overflow-y-auto divide-y divide-surface-light">
                  {legacyBatches.map((item) => (
                    <div key={item.key} className="p-4 flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="font-semibold text-sm text-text-primary truncate">
                          {item.title}
                        </div>
                        <p className="text-xs text-text-secondary leading-relaxed">
                          {item.message}
                        </p>
                        <div className="text-[11px] text-text-secondary font-mono tabular-nums pt-0.5">
                          {item.docIds.length} destinatário(s) · {item.readCount} lida(s)
                          {' · '}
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
                        type="button"
                        onClick={() => setDeletingTarget({ kind: 'legacy', item })}
                        disabled={busyId === item.key}
                        title="Remover envio"
                        className="p-1.5 hover:bg-red-500/15 text-red-400 rounded-lg transition-colors shrink-0 cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Tab 2: Global Announcement Banner Editor + Live Preview */
        <div className="grid lg:grid-cols-2 gap-6 items-start">
          <form
            onSubmit={handleSaveBanner}
            className="bg-surface border border-surface-light rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-surface-light">
              <div>
                <h2 className="text-sm font-semibold text-text-primary">
                  Configurar Banner de Aviso
                </h2>
                <p className="text-[11px] text-text-secondary">
                  Exibido no topo do aplicativo conforme a frequência escolhida
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBannerActive((prev) => !prev)}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                  bannerActive
                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35'
                    : 'bg-background text-text-secondary border-surface-light'
                }`}
              >
                {bannerActive ? 'Banner Ativo' : 'Banner Pausado'}
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-text-secondary block mb-1.5">
                  Estilo / Severidade
                </label>
                <select
                  value={bannerSeverity}
                  onChange={(e) => setBannerSeverity(e.target.value as NotificationSeverity)}
                  className="w-full bg-background border border-surface-light rounded-lg px-3 py-2 text-xs text-text-primary focus:border-neon-blue focus:outline-none"
                >
                  <option value="info">Informativo (Azul)</option>
                  <option value="success">Novidade (Verde)</option>
                  <option value="warning">Atenção (Âmbar)</option>
                  <option value="urgent">Urgente (Vermelho)</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-text-secondary block mb-1.5">
                  Público-alvo
                </label>
                <select
                  value={bannerAudience}
                  onChange={(e) => setBannerAudience(e.target.value as NotificationAudience)}
                  className="w-full bg-background border border-surface-light rounded-lg px-3 py-2 text-xs text-text-primary focus:border-neon-blue focus:outline-none"
                >
                  <option value="all">Todos os usuários</option>
                  <option value="new_users">Novos usuários (14 dias)</option>
                  <option value="base">Plano Base</option>
                  <option value="paid">Planos Pagos</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-text-secondary block mb-1.5">
                Quando exibir o banner
              </label>
              <div className="grid sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setBannerMode('on_login')}
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    bannerMode === 'on_login'
                      ? 'bg-neon-blue/10 border-neon-blue text-text-primary'
                      : 'bg-background border-surface-light text-text-secondary hover:text-text-primary'
                  }`}
                >
                  <div className="text-xs font-bold">Apenas ao logar no app</div>
                  <div className="text-[11px] opacity-80 mt-0.5">
                    Mostra 1 vez quando o usuário entrar no aplicativo.
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setBannerMode('interval')}
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    bannerMode === 'interval'
                      ? 'bg-neon-blue/10 border-neon-blue text-text-primary'
                      : 'bg-background border-surface-light text-text-secondary hover:text-text-primary'
                  }`}
                >
                  <div className="text-xs font-bold">De tempo em tempo</div>
                  <div className="text-[11px] opacity-80 mt-0.5">
                    Reexibe periodicamente após o intervalo configurado.
                  </div>
                </button>
              </div>
            </div>

            {bannerMode === 'interval' && (
              <div className="p-3.5 rounded-xl bg-background border border-surface-light space-y-2.5">
                <label className="text-xs font-medium text-text-secondary flex items-center gap-1.5">
                  <Clock size={13} className="text-neon-blue" />
                  Intervalo de reexibição (em minutos)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {INTERVAL_PRESETS.map((preset) => (
                    <button
                      key={preset.minutes}
                      type="button"
                      onClick={() => setBannerIntervalMinutes(preset.minutes)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                        bannerIntervalMinutes === preset.minutes
                          ? 'bg-neon-blue text-black border-neon-blue font-bold'
                          : 'bg-surface border-surface-light text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="number"
                    min={1}
                    max={10080}
                    value={bannerIntervalMinutes}
                    onChange={(e) =>
                      setBannerIntervalMinutes(Math.max(1, Number(e.target.value) || 1))
                    }
                    className="w-28 bg-surface border border-surface-light rounded-lg px-3 py-1.5 text-xs font-mono text-text-primary focus:border-neon-blue focus:outline-none"
                  />
                  <span className="text-xs text-text-secondary">minutos entre exibições</span>
                </div>
              </div>
            )}

            <div>
              <label className="text-xs font-medium text-text-secondary block mb-1.5">
                Título do Banner
              </label>
              <input
                value={bannerTitle}
                onChange={(e) => setBannerTitle(e.target.value)}
                maxLength={120}
                className="w-full bg-background border border-surface-light rounded-lg px-3.5 py-2.5 text-sm focus:border-neon-blue focus:outline-none"
                placeholder="Ex: Desafio da Semana Liberado!"
                required
              />
            </div>

            <div>
              <label className="text-xs font-medium text-text-secondary block mb-1.5">
                Mensagem do Banner
              </label>
              <textarea
                value={bannerMessage}
                onChange={(e) => setBannerMessage(e.target.value)}
                maxLength={1000}
                className="w-full bg-background border border-surface-light rounded-lg px-3.5 py-2.5 text-sm h-24 focus:border-neon-blue focus:outline-none resize-none"
                placeholder="Texto curto e objetivo exibido no banner flutuante..."
                required
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-text-secondary block mb-1.5">
                  Botão de Ação (Opcional)
                </label>
                <input
                  value={bannerActionLabel}
                  onChange={(e) => setBannerActionLabel(e.target.value)}
                  maxLength={60}
                  className="w-full bg-background border border-surface-light rounded-lg px-3 py-2 text-xs focus:border-neon-blue focus:outline-none"
                  placeholder="Ex: Conferir Agora"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-text-secondary block mb-1.5">
                  Rota do Botão
                </label>
                <select
                  value={bannerActionRoute}
                  onChange={(e) => setBannerActionRoute(e.target.value)}
                  className="w-full bg-background border border-surface-light rounded-lg px-3 py-2 text-xs text-text-primary focus:border-neon-blue focus:outline-none"
                >
                  {APP_ROUTE_OPTIONS.map((opt) => (
                    <option key={opt.value || 'none'} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-text-primary cursor-pointer select-none">
              <input
                type="checkbox"
                checked={bannerDismissible}
                onChange={(e) => setBannerDismissible(e.target.checked)}
                className="rounded border-surface-light accent-neon-blue"
              />
              Permitir que o usuário feche o banner (&quot;Entendi&quot;)
            </label>

            <button
              type="submit"
              disabled={savingBanner}
              className="w-full py-2.5 bg-neon-blue text-black rounded-lg font-bold text-xs flex items-center justify-center gap-2 transition-colors hover:bg-neon-blue/90 disabled:opacity-50 cursor-pointer"
            >
              {savingBanner ? <Activity className="animate-spin" size={15} /> : <Save size={15} />}
              {savingBanner ? 'Salvando Banner...' : 'Salvar Configuração do Banner'}
            </button>
          </form>

          {/* Live Banner Preview */}
          <div className="bg-surface border border-surface-light rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-text-primary">Pré-visualização ao vivo</h2>
              {bannerUpdatedAt && (
                <span className="text-[11px] font-mono text-text-secondary">
                  Atualizado{' '}
                  {new Date(bannerUpdatedAt).toLocaleString('pt-BR', {
                    day: '2-digit',
                    month: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              )}
            </div>

            <div className="p-4 rounded-xl bg-background border border-dashed border-surface-light">
              <div
                className={`bg-surface border border-surface-light border-l-4 rounded-2xl p-4 shadow-xl ${previewMeta.border}`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${previewMeta.badge}`}
                  >
                    <PreviewIcon size={17} />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${previewMeta.badge}`}
                        >
                          {previewMeta.label}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-background border border-surface-light text-[10px] text-text-secondary inline-flex items-center gap-1">
                          <Clock size={10} />
                          {bannerMode === 'on_login'
                            ? 'Aviso ao entrar'
                            : `A cada ${bannerIntervalMinutes} min`}
                        </span>
                      </div>
                      {bannerDismissible && <X size={15} className="text-text-secondary" />}
                    </div>
                    <h4 className="text-sm font-bold text-text-primary">
                      {bannerTitle.trim() || 'Título do banner aparecerá aqui'}
                    </h4>
                    <p className="text-xs text-text-secondary leading-relaxed">
                      {bannerMessage.trim() ||
                        'Escreva a mensagem ao lado para visualizar exatamente como os usuários verão o aviso.'}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {bannerActionLabel.trim() && bannerActionRoute && (
                        <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-neon-blue text-black text-xs font-bold">
                          {bannerActionLabel.trim()}
                          <ArrowUpRight size={12} />
                        </span>
                      )}
                      {bannerDismissible && (
                        <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-background border border-surface-light text-xs font-semibold text-text-primary">
                          Entendi
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="text-xs text-text-secondary space-y-1.5 leading-relaxed">
              <p>
                • <strong>Ao logar no app:</strong> o banner aparece uma vez por sessão assim que o
                usuário concluir login/onboarding/tutorial. Sempre que você editar e salvar o
                banner, uma nova versão é liberada.
              </p>
              <p>
                • <strong>De tempo em tempo:</strong> após o usuário fechar o banner, ele voltará a
                ser exibido automaticamente assim que o intervalo escolhido em minutos se passar.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-surface border border-surface-light rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-text-primary">Remover Notificação?</h3>
              <button
                onClick={() => setDeletingTarget(null)}
                className="text-text-secondary hover:text-text-primary cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <p className="text-xs text-text-secondary leading-relaxed">
              {deletingTarget.kind === 'broadcast' ? (
                <>
                  Isso excluirá o comunicado global{' '}
                  <strong className="text-text-primary">&quot;{deletingTarget.item.title}&quot;</strong>{' '}
                  para todos os usuários atuais e futuros.
                </>
              ) : (
                <>
                  Isso excluirá{' '}
                  <strong className="text-text-primary font-mono">
                    {deletingTarget.item.docIds.length}
                  </strong>{' '}
                  registro(s) de{' '}
                  <strong className="text-text-primary">&quot;{deletingTarget.item.title}&quot;</strong>.
                </>
              )}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setDeletingTarget(null)}
                className="px-4 py-2 rounded-lg bg-background border border-surface-light text-xs font-semibold text-text-secondary hover:text-text-primary cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmDelete}
                disabled={Boolean(busyId)}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-500 disabled:opacity-50 cursor-pointer"
              >
                {busyId ? 'Removendo...' : 'Confirmar Exclusão'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

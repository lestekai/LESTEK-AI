'use client';

import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { db, auth, handleFirestoreError } from '@/lib/firebase';
import {
  collection,
  query,
  where,
  onSnapshot,
  doc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import {
  Bell,
  Check,
  CheckCheck,
  X,
  ShieldCheck,
  User,
  Pin,
  ArrowUpRight,
  AlertTriangle,
  Sparkles,
  Megaphone,
  Info,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useAppStore } from '@/lib/store';
import {
  type AdminBroadcast,
  type NotificationSeverity,
  type TargetedRemoteNotification,
  type UnifiedNotification,
  mergeNotificationsForUser,
  parseNotificationTimestampMs,
} from '@/lib/notifications';

type FilterTab = 'all' | 'unread' | 'user' | 'admin';

function getSeverityMeta(severity: NotificationSeverity) {
  switch (severity) {
    case 'urgent':
      return {
        label: 'Urgente',
        icon: Megaphone,
        borderClass: 'border-red-500/35 border-l-red-500 bg-red-500/[0.08]',
        badgeClass: 'bg-red-500/15 text-red-400 border border-red-500/30',
        dotClass: 'bg-red-400',
      };
    case 'warning':
      return {
        label: 'Atenção',
        icon: AlertTriangle,
        borderClass: 'border-amber-500/35 border-l-amber-400 bg-amber-500/[0.08]',
        badgeClass: 'bg-amber-500/15 text-amber-400 border border-amber-500/30',
        dotClass: 'bg-amber-400',
      };
    case 'success':
      return {
        label: 'Novidade',
        icon: Sparkles,
        borderClass: 'border-emerald-500/30 border-l-emerald-400 bg-emerald-500/[0.07]',
        badgeClass: 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30',
        dotClass: 'bg-emerald-400',
      };
    default:
      return {
        label: 'Aviso',
        icon: Info,
        borderClass: 'border-neon-purple/30 border-l-neon-purple bg-neon-purple/[0.07]',
        badgeClass: 'bg-neon-purple/15 text-neon-purple border border-neon-purple/30',
        dotClass: 'bg-neon-purple',
      };
  }
}

export function GlobalNotifications() {
  const navigate = useNavigate();
  const [targetedNotifications, setTargetedNotifications] = useState<TargetedRemoteNotification[]>([]);
  const [globalBroadcasts, setGlobalBroadcasts] = useState<AdminBroadcast[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<FilterTab>('all');

  const {
    profile,
    localNotifications,
    readNotificationIds,
    markLocalNotificationRead,
    markRemoteNotificationRead,
    markAllNotificationsRead,
  } = useAppStore();

  useEffect(() => {
    let unsubTargeted: (() => void) | null = null;
    let unsubBroadcasts: (() => void) | null = null;

    const cleanupListeners = () => {
      if (unsubTargeted) {
        unsubTargeted();
        unsubTargeted = null;
      }
      if (unsubBroadcasts) {
        unsubBroadcasts();
        unsubBroadcasts = null;
      }
    };

    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      cleanupListeners();

      if (!user) {
        setTargetedNotifications([]);
        setGlobalBroadcasts([]);
        return;
      }

      const targetedQuery = query(
        collection(db, 'notifications'),
        where('user_id', '==', user.uid)
      );

      unsubTargeted = onSnapshot(
        targetedQuery,
        (snapshot) => {
          const items = snapshot.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Record<string, any>),
          })) as TargetedRemoteNotification[];
          setTargetedNotifications(items);
        },
        (error) => {
          handleFirestoreError(error, 'list', 'notifications');
        }
      );

      unsubBroadcasts = onSnapshot(
        collection(db, 'admin_broadcasts'),
        (snapshot) => {
          const items = snapshot.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Record<string, any>),
          })) as AdminBroadcast[];
          setGlobalBroadcasts(items);
        },
        (error) => {
          handleFirestoreError(error, 'list', 'admin_broadcasts');
        }
      );
    });

    return () => {
      unsubscribeAuth();
      cleanupListeners();
    };
  }, []);

  const combinedNotifications = useMemo<UnifiedNotification[]>(() => {
    return mergeNotificationsForUser({
      localNotifications,
      targetedNotifications,
      globalBroadcasts,
      readNotificationIds,
      userContext: {
        userId: profile?.id || auth.currentUser?.uid,
        plan: profile?.plan,
        createdAt: profile?.createdAt,
      },
    });
  }, [
    localNotifications,
    targetedNotifications,
    globalBroadcasts,
    readNotificationIds,
    profile?.id,
    profile?.plan,
    profile?.createdAt,
  ]);

  const unreadNotifications = useMemo(
    () => combinedNotifications.filter((n) => !n.read),
    [combinedNotifications]
  );

  const unreadCount = unreadNotifications.length;

  const userCount = useMemo(
    () => combinedNotifications.filter((n) => n.origin === 'user').length,
    [combinedNotifications]
  );

  const adminCount = useMemo(
    () => combinedNotifications.filter((n) => n.origin === 'admin').length,
    [combinedNotifications]
  );

  const filteredNotifications = useMemo(() => {
    if (activeTab === 'all') return combinedNotifications;
    if (activeTab === 'unread') return unreadNotifications;
    return combinedNotifications.filter((n) => n.origin === activeTab);
  }, [combinedNotifications, unreadNotifications, activeTab]);

  const syncTargetedDocRead = async (docId: string) => {
    try {
      await updateDoc(doc(db, 'notifications', docId), {
        read: true,
        read_at: new Date().toISOString(),
      });
    } catch {
      // Remote read state is also persisted in readNotificationIds backup
    }
  };

  const handleMarkOneRead = async (notification: UnifiedNotification) => {
    if (notification.read) return;

    if (notification.source === 'local') {
      markLocalNotificationRead(notification.id);
      return;
    }

    markRemoteNotificationRead(notification.id);
    if (notification.broadcast_id && notification.broadcast_id !== notification.id) {
      markRemoteNotificationRead(notification.broadcast_id);
    }

    if (notification.source === 'targeted') {
      await syncTargetedDocRead(notification.id);
    } else if (notification.source === 'broadcast') {
      const matchingTargeted = targetedNotifications.find(
        (t) => t.broadcast_id === notification.id && !t.read
      );
      if (matchingTargeted) {
        await syncTargetedDocRead(matchingTargeted.id);
      }
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;

    const remoteIdsToMark = unreadNotifications
      .filter((n) => n.source !== 'local')
      .flatMap((n) => (n.broadcast_id ? [n.id, n.broadcast_id] : [n.id]));

    markAllNotificationsRead(remoteIdsToMark);

    const unreadTargetedDocs = targetedNotifications.filter((t) => !t.read);
    if (unreadTargetedDocs.length > 0) {
      try {
        const nowIso = new Date().toISOString();
        const batch = writeBatch(db);
        unreadTargetedDocs.slice(0, 400).forEach((t) => {
          batch.update(doc(db, 'notifications', t.id), {
            read: true,
            read_at: nowIso,
          });
        });
        await batch.commit();
      } catch {
        // Already persisted locally and synced via user backup
      }
    }
  };

  const handleActionClick = async (notification: UnifiedNotification) => {
    if (!notification.read) {
      await handleMarkOneRead(notification);
    }
    if (notification.action_route) {
      setIsOpen(false);
      navigate(notification.action_route);
    }
  };

  const handleToggle = () => {
    setIsOpen((prev) => !prev);
  };

  const portalContent =
    typeof window !== 'undefined'
      ? createPortal(
          <AnimatePresence>
            {isOpen && (
              <>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.14 }}
                  className="fixed inset-0 z-[190] bg-black/45 backdrop-blur-[2px]"
                  onClick={() => setIsOpen(false)}
                />
                <motion.div
                  initial={{ opacity: 0, scale: 0.96, y: -6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: -6 }}
                  transition={{ duration: 0.16 }}
                  role="dialog"
                  aria-label="Central de Avisos"
                  className="fixed inset-x-3 top-safe-header sm:left-auto sm:right-6 sm:w-[410px] z-[200] max-h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-6rem)] bg-surface border border-surface-light rounded-2xl shadow-2xl overflow-hidden flex flex-col"
                >
                  <div className="px-4 py-3.5 border-b border-surface-light flex items-center justify-between gap-2 bg-background/60 shrink-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <Bell size={16} className="text-neon-blue shrink-0" />
                      <h3 className="text-sm font-bold text-text-primary truncate">
                        Central de Avisos
                      </h3>
                      {unreadCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-md bg-neon-blue/15 text-neon-blue border border-neon-blue/30 text-[10px] font-bold font-mono tabular-nums shrink-0">
                          {unreadCount} nova{unreadCount > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {combinedNotifications.length > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllRead}
                          disabled={unreadCount === 0}
                          title="Marcar todas como lidas"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-surface-light/60 hover:bg-neon-blue/15 text-text-primary hover:text-neon-blue border border-surface-light hover:border-neon-blue/30 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                        >
                          <CheckCheck size={13} />
                          <span>Marcar todas como lidas</span>
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label="Fechar avisos"
                        onClick={() => setIsOpen(false)}
                        className="text-text-secondary hover:text-text-primary p-1.5 rounded-lg hover:bg-surface-light/60 transition-colors cursor-pointer"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  </div>

                  {/* Origin & Status Filter Tabs */}
                  <div className="px-3 py-2 border-b border-surface-light bg-background/30 grid grid-cols-4 gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setActiveTab('all')}
                      className={`py-1.5 px-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer truncate ${
                        activeTab === 'all'
                          ? 'bg-neon-blue text-black font-bold'
                          : 'bg-background border border-surface-light text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      Todas ({combinedNotifications.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('unread')}
                      className={`py-1.5 px-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer truncate ${
                        activeTab === 'unread'
                          ? 'bg-neon-blue text-black font-bold'
                          : 'bg-background border border-surface-light text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      Não lidas ({unreadCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('user')}
                      className={`py-1.5 px-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-1 truncate ${
                        activeTab === 'user'
                          ? 'bg-neon-blue text-black font-bold'
                          : 'bg-background border border-surface-light text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      <User size={11} className="shrink-0" />
                      <span>Usuário ({userCount})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('admin')}
                      className={`py-1.5 px-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-1 truncate ${
                        activeTab === 'admin'
                          ? 'bg-neon-purple text-white font-bold'
                          : 'bg-background border border-surface-light text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      <ShieldCheck size={11} className="shrink-0" />
                      <span>Admin ({adminCount})</span>
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto p-3 space-y-2.5 custom-scrollbar">
                    {filteredNotifications.length === 0 ? (
                      <p className="text-xs text-text-secondary text-center py-8">
                        {activeTab === 'unread'
                          ? 'Você está em dia! Nenhuma notificação não lida.'
                          : activeTab === 'admin'
                            ? 'Nenhum comunicado do administrador no momento.'
                            : activeTab === 'user'
                              ? 'Nenhum lembrete pessoal no momento.'
                              : 'Nenhum aviso no momento.'}
                      </p>
                    ) : (
                      filteredNotifications.map((n) => {
                        const isAdmin = n.origin === 'admin';
                        const tsMs = parseNotificationTimestampMs(n.created_at);
                        const sevMeta = isAdmin ? getSeverityMeta(n.severity) : null;
                        const SevIcon = sevMeta?.icon;

                        const cardClass = isAdmin
                          ? sevMeta?.borderClass || 'bg-neon-purple/[0.07] border-neon-purple/25 border-l-neon-purple'
                          : 'bg-background border-surface-light border-l-neon-blue';

                        return (
                          <div
                            key={`${n.source}_${n.id}`}
                            className={`p-3 rounded-xl border border-l-4 space-y-2 transition-all ${cardClass} ${
                              n.read ? 'opacity-70' : 'shadow-sm ring-1 ring-white/5'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                                {!n.read && (
                                  <span
                                    className={`w-2 h-2 rounded-full shrink-0 ${
                                      isAdmin ? sevMeta?.dotClass || 'bg-neon-purple' : 'bg-neon-blue'
                                    }`}
                                    aria-label="Não lida"
                                  />
                                )}
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                                    isAdmin
                                      ? sevMeta?.badgeClass || 'bg-neon-purple/15 text-neon-purple border border-neon-purple/30'
                                      : 'bg-neon-blue/15 text-neon-blue border border-neon-blue/30'
                                  }`}
                                >
                                  {isAdmin ? (
                                    SevIcon ? <SevIcon size={10} /> : <ShieldCheck size={10} />
                                  ) : (
                                    <User size={10} />
                                  )}
                                  {isAdmin ? `Admin · ${sevMeta?.label}` : 'Usuário'}
                                </span>
                                {n.pinned && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                                    <Pin size={9} />
                                    Fixado
                                  </span>
                                )}
                              </div>

                              <span className="text-[10px] font-mono tabular-nums text-text-secondary shrink-0">
                                {tsMs
                                  ? new Date(tsMs).toLocaleString('pt-BR', {
                                      day: '2-digit',
                                      month: '2-digit',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })
                                  : ''}
                              </span>
                            </div>

                            <div className="flex items-start justify-between gap-2.5">
                              <div className="min-w-0 flex-1 space-y-1">
                                <h4
                                  className={`text-xs leading-snug ${
                                    n.read ? 'font-semibold text-text-secondary' : 'font-bold text-text-primary'
                                  }`}
                                >
                                  {n.title || (isAdmin ? 'Comunicado Oficial' : 'Lembrete')}
                                </h4>
                                <p className="text-xs text-text-secondary leading-relaxed break-words">
                                  {n.message}
                                </p>
                              </div>

                              {!n.read ? (
                                <button
                                  type="button"
                                  onClick={() => handleMarkOneRead(n)}
                                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-neon-blue/15 hover:bg-neon-blue/25 text-neon-blue border border-neon-blue/35 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                                  title="Marcar esta notificação como lida"
                                >
                                  <Check size={12} />
                                  <span>Marcar como lida</span>
                                </button>
                              ) : (
                                <span className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold text-emerald-400/90 bg-emerald-500/10 border border-emerald-500/20 whitespace-nowrap">
                                  <CheckCheck size={11} />
                                  Lida
                                </span>
                              )}
                            </div>

                            {n.action_route && n.action_label && (
                              <div className="pt-0.5">
                                <button
                                  type="button"
                                  onClick={() => handleActionClick(n)}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-surface-light/80 hover:bg-neon-blue/15 text-text-primary hover:text-neon-blue border border-surface-light hover:border-neon-blue/30 text-[11px] font-semibold transition-colors cursor-pointer"
                                >
                                  <span>{n.action_label}</span>
                                  <ArrowUpRight size={12} />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </motion.div>
              </>
            )}
          </AnimatePresence>,
          document.body
        )
      : null;

  return (
    <div className="relative z-50">
      <button
        type="button"
        aria-label="Abrir central de avisos"
        onClick={handleToggle}
        className={`w-10 h-10 rounded-full bg-surface-light border flex items-center justify-center hover:bg-text-primary/5 transition-colors relative cursor-pointer ${
          unreadCount > 0 ? 'border-neon-blue/45' : 'border-text-primary/10'
        }`}
      >
        <Bell
          size={18}
          className={unreadCount > 0 ? 'text-neon-blue' : 'text-text-secondary'}
        />
        {unreadCount > 0 && (
          <span
            aria-label={`${unreadCount} notificações não lidas`}
            className="absolute -top-1 -right-1 flex min-w-[18px] h-[18px] items-center justify-center"
          >
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-neon-blue opacity-80" />
            <span className="relative inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-neon-blue text-black text-[10px] font-bold font-mono tabular-nums shadow-[0_0_10px_rgba(0,240,255,0.65)]">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          </span>
        )}
      </button>
      {portalContent}
    </div>
  );
}

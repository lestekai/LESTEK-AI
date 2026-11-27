'use client';

import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { db, auth } from '@/lib/firebase';
import { collection, query, getDocs, where } from 'firebase/firestore';
import { Bell, CheckCheck, X, ShieldCheck, User } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useAppStore } from '@/lib/store';

type NotificationOrigin = 'user' | 'admin';
type FilterTab = 'all' | 'user' | 'admin';

interface DisplayNotification {
  id: string;
  title?: string;
  message?: string;
  created_at?: any;
  read?: boolean;
  source?: string;
  sender_role?: string;
  category?: string;
  type?: string;
  broadcast_id?: string;
  origin: NotificationOrigin;
}

function resolveNotificationOrigin(n: any): NotificationOrigin {
  if (
    n?.source === 'remote' ||
    n?.sender_role === 'admin' ||
    n?.category === 'admin' ||
    n?.type === 'admin' ||
    Boolean(n?.broadcast_id)
  ) {
    return 'admin';
  }
  return 'user';
}

function getTimestampMs(v: any): number {
  if (!v) return 0;
  if (typeof v?.toMillis === 'function') return v.toMillis();
  if (typeof v?.seconds === 'number') return v.seconds * 1000;
  const parsed = new Date(v).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function GlobalNotifications() {
  const [remoteNotifications, setRemoteNotifications] = useState<any[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const { localNotifications, markAllLocalNotificationsRead } = useAppStore();

  useEffect(() => {
    const fetchNotifs = async () => {
      try {
        const user = auth.currentUser;
        if (!user) return;
        const q = query(collection(db, 'notifications'), where('user_id', '==', user.uid));
        const snapshot = await getDocs(q);
        const data = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data(), source: 'remote' }));
        setRemoteNotifications(data.slice(0, 15));
      } catch (e) {
        console.warn('Global Notifications error or permission error:', e);
        setRemoteNotifications([]);
      }
    };

    const unsubscribe = auth.onAuthStateChanged((user) => {
      if (user) fetchNotifs();
    });

    return () => unsubscribe();
  }, []);

  const combinedNotifications = useMemo<DisplayNotification[]>(() => {
    const merged: DisplayNotification[] = [
      ...(localNotifications || []).map((n) => ({
        ...n,
        source: 'local',
        origin: resolveNotificationOrigin({ ...n, source: 'local' }),
      })),
      ...remoteNotifications.map((n) => ({
        ...n,
        source: 'remote',
        origin: resolveNotificationOrigin({ ...n, source: 'remote' }),
      })),
    ];

    return merged
      .sort((a, b) => getTimestampMs(b.created_at) - getTimestampMs(a.created_at))
      .slice(0, 20);
  }, [localNotifications, remoteNotifications]);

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
    return combinedNotifications.filter((n) => n.origin === activeTab);
  }, [combinedNotifications, activeTab]);

  const unreadCount = useMemo(
    () => (localNotifications || []).filter((n) => !n.read).length,
    [localNotifications]
  );

  const handleToggle = () => {
    const nextOpen = !isOpen;
    setIsOpen(nextOpen);
    if (nextOpen && unreadCount > 0) {
      markAllLocalNotificationsRead();
    }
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
                  className="fixed inset-x-3 top-20 sm:left-auto sm:right-6 sm:w-[380px] z-[200] max-h-[72dvh] bg-surface border border-surface-light rounded-2xl shadow-2xl overflow-hidden flex flex-col"
                >
                  <div className="px-4 py-3.5 border-b border-surface-light flex items-center justify-between bg-background/60 shrink-0">
                    <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                      <Bell size={16} className="text-neon-blue" />
                      Central de Avisos
                    </h3>
                    <div className="flex items-center gap-1.5">
                      {combinedNotifications.length > 0 && (
                        <button
                          type="button"
                          onClick={() => markAllLocalNotificationsRead()}
                          title="Marcar todos como lidos"
                          className="text-text-secondary hover:text-text-primary p-1.5 rounded-lg hover:bg-surface-light/60 transition-colors cursor-pointer"
                        >
                          <CheckCheck size={15} />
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

                  {/* Origin Filter Tabs */}
                  <div className="px-3 py-2 border-b border-surface-light bg-background/30 grid grid-cols-3 gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setActiveTab('all')}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer truncate ${
                        activeTab === 'all'
                          ? 'bg-neon-blue text-black font-bold'
                          : 'bg-background border border-surface-light text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      Todos ({combinedNotifications.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('user')}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-1 truncate ${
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
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-1 truncate ${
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
                        {activeTab === 'admin'
                          ? 'Nenhum comunicado do administrador no momento.'
                          : activeTab === 'user'
                            ? 'Nenhum lembrete pessoal no momento.'
                            : 'Nenhum aviso no momento.'}
                      </p>
                    ) : (
                      filteredNotifications.map((n) => {
                        const isAdmin = n.origin === 'admin';
                        const tsMs = getTimestampMs(n.created_at);
                        return (
                          <div
                            key={n.id}
                            className={`p-3 rounded-xl border border-l-4 space-y-1.5 transition-colors ${
                              isAdmin
                                ? 'bg-neon-purple/[0.07] border-neon-purple/25 border-l-neon-purple'
                                : 'bg-background border-surface-light border-l-neon-blue'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                                  isAdmin
                                    ? 'bg-neon-purple/15 text-neon-purple border border-neon-purple/30'
                                    : 'bg-neon-blue/15 text-neon-blue border border-neon-blue/30'
                                }`}
                              >
                                {isAdmin ? <ShieldCheck size={10} /> : <User size={10} />}
                                {isAdmin ? 'Administrador' : 'Usuário'}
                              </span>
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
                            <h4 className="text-xs font-bold text-text-primary leading-snug">
                              {n.title || (isAdmin ? 'Comunicado Oficial' : 'Lembrete')}
                            </h4>
                            <p className="text-xs text-text-secondary leading-relaxed break-words">
                              {n.message}
                            </p>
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
        className="w-10 h-10 rounded-full bg-surface-light border border-text-primary/10 flex items-center justify-center hover:bg-text-primary/5 transition-colors relative cursor-pointer"
      >
        <Bell size={18} className="text-text-secondary" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-neon-blue text-black text-[10px] font-bold font-mono tabular-nums flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>
      {portalContent}
    </div>
  );
}

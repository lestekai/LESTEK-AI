'use client';

import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Info,
  Megaphone,
  Sparkles,
  X,
} from 'lucide-react';
import { auth, db, handleFirestoreError } from '@/lib/firebase';
import { useAppStore } from '@/lib/store';
import { usePWA } from '@/lib/pwa';
import { shouldShowNotificationPrompt } from '@/lib/tutorialSteps';
import {
  type AdminAnnouncementBannerConfig,
  type NotificationSeverity,
  BANNER_INTERVAL_KEY_PREFIX,
  BANNER_SESSION_KEY_PREFIX,
  getBannerVersionKey,
  normalizeAudience,
  normalizeSeverity,
  sanitizeInternalRoute,
  shouldDisplayAnnouncementBanner,
} from '@/lib/notifications';

function getBannerStyle(severity: NotificationSeverity) {
  switch (severity) {
    case 'urgent':
      return {
        icon: Megaphone,
        wrapper: 'border-red-500/40 border-l-red-500 shadow-[0_18px_45px_rgba(239,68,68,0.18)]',
        iconBox: 'bg-red-500/15 text-red-400 border-red-500/35',
        badge: 'bg-red-500/15 text-red-400 border-red-500/30',
        cta: 'bg-red-500 text-white hover:bg-red-400',
        label: 'Urgente',
      };
    case 'warning':
      return {
        icon: AlertTriangle,
        wrapper: 'border-amber-500/40 border-l-amber-400 shadow-[0_18px_45px_rgba(245,158,11,0.16)]',
        iconBox: 'bg-amber-500/15 text-amber-400 border-amber-500/35',
        badge: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
        cta: 'bg-amber-400 text-black hover:bg-amber-300',
        label: 'Atenção',
      };
    case 'success':
      return {
        icon: Sparkles,
        wrapper: 'border-emerald-500/40 border-l-emerald-400 shadow-[0_18px_45px_rgba(16,185,129,0.16)]',
        iconBox: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35',
        badge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
        cta: 'bg-emerald-400 text-black hover:bg-emerald-300',
        label: 'Novidade',
      };
    default:
      return {
        icon: Info,
        wrapper: 'border-neon-blue/40 border-l-neon-blue shadow-[0_18px_45px_rgba(0,240,255,0.15)]',
        iconBox: 'bg-neon-blue/15 text-neon-blue border-neon-blue/35',
        badge: 'bg-neon-blue/15 text-neon-blue border-neon-blue/30',
        cta: 'bg-neon-blue text-black hover:bg-neon-blue/90',
        label: 'Comunicado',
      };
  }
}

function formatIntervalLabel(minutes: number): string {
  if (minutes >= 60 && minutes % 60 === 0) {
    const hours = minutes / 60;
    return `A cada ${hours}h`;
  }
  return `A cada ${minutes} min`;
}

export function AdminAnnouncementBanner() {
  const location = useLocation();
  const navigate = useNavigate();
  const { profile, notificationPromptResolved } = useAppStore();
  const { postOnboardingPending, isInstalled, postOnboardingCelebration } = usePWA();

  const [config, setConfig] = useState<AdminAnnouncementBannerConfig | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [revisionTick, setRevisionTick] = useState(0);

  useEffect(() => {
    let unsubscribeBanner: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (unsubscribeBanner) {
        unsubscribeBanner();
        unsubscribeBanner = null;
      }

      if (!user) {
        setConfig(null);
        return;
      }

      unsubscribeBanner = onSnapshot(
        doc(db, 'system', 'announcement_banner'),
        (snap) => {
          if (!snap.exists()) {
            setConfig(null);
            return;
          }
          const data = snap.data() as Record<string, any>;
          setConfig({
            active: Boolean(data.active),
            title: typeof data.title === 'string' ? data.title : '',
            message: typeof data.message === 'string' ? data.message : '',
            severity: normalizeSeverity(data.severity),
            audience: normalizeAudience(data.audience),
            display_mode: data.display_mode === 'interval' ? 'interval' : 'on_login',
            interval_minutes: Math.max(1, Number(data.interval_minutes) || 60),
            action_label: typeof data.action_label === 'string' ? data.action_label : '',
            action_route: sanitizeInternalRoute(data.action_route) || '',
            dismissible: data.dismissible !== false,
            updated_at: typeof data.updated_at === 'string' ? data.updated_at : '',
          });
          setNowMs(Date.now());
        },
        (error) => {
          handleFirestoreError(error, 'read', 'system/announcement_banner');
        }
      );
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeBanner) unsubscribeBanner();
    };
  }, []);

  useEffect(() => {
    if (!config?.active || config.display_mode !== 'interval') return;

    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 15_000);

    return () => window.clearInterval(interval);
  }, [config?.active, config?.display_mode]);

  const userId = profile?.id || null;
  const isInstallModalBlocking =
    location.pathname === '/dashboard' &&
    ((postOnboardingPending && !isInstalled) || postOnboardingCelebration);

  const isNotificationPromptBlocking = shouldShowNotificationPrompt({
    pathname: location.pathname,
    profile,
    isInstallModalBlocking,
    notificationPromptResolved,
  });

  const isTutorialBlocking = Boolean(
    profile?.id &&
      profile?.isOnboarded !== false &&
      (!profile?.status || profile.status === 'active') &&
      !profile?.hasSeenTutorial
  );

  const isAccountPendingOrBlocked = Boolean(
    !profile?.id ||
      profile.isOnboarded === false ||
      (profile.status && profile.status !== 'active')
  );

  const isBlockingOverlayOpen =
    isAccountPendingOrBlocked ||
    isInstallModalBlocking ||
    isNotificationPromptBlocking ||
    isTutorialBlocking;

  const versionKey = getBannerVersionKey(config);
  const sessionStorageKey = userId ? `${BANNER_SESSION_KEY_PREFIX}${userId}` : '';
  const intervalStorageKey = userId
    ? `${BANNER_INTERVAL_KEY_PREFIX}${userId}_${config?.updated_at || 'v1'}`
    : '';

  const isVisible = useMemo(() => {
    if (!config || !userId) return false;

    let sessionSeenMatch = false;
    let lastDismissedAtMs: number | null = null;

    if (typeof window !== 'undefined') {
      try {
        if (sessionStorageKey) {
          sessionSeenMatch = sessionStorage.getItem(sessionStorageKey) === versionKey;
        }
        if (intervalStorageKey) {
          const rawTs = localStorage.getItem(intervalStorageKey);
          if (rawTs) {
            const parsed = Number(rawTs);
            if (!Number.isNaN(parsed) && parsed > 0) {
              lastDismissedAtMs = parsed;
            }
          }
        }
      } catch {
        // Ignore storage read restrictions
      }
    }

    // Consume revisionTick to recalculate after dismiss interactions
    void revisionTick;

    return shouldDisplayAnnouncementBanner({
      config,
      userContext: {
        userId,
        plan: profile?.plan,
        createdAt: profile?.createdAt,
      },
      pathname: location.pathname,
      isBlockingOverlayOpen,
      nowMs,
      sessionSeenMatch,
      lastDismissedAtMs,
    });
  }, [
    config,
    userId,
    profile?.plan,
    profile?.createdAt,
    location.pathname,
    isBlockingOverlayOpen,
    nowMs,
    revisionTick,
    sessionStorageKey,
    intervalStorageKey,
    versionKey,
  ]);

  const recordDismissal = () => {
    if (!config || !userId) return;
    try {
      if (config.display_mode === 'on_login' && sessionStorageKey) {
        sessionStorage.setItem(sessionStorageKey, versionKey);
      } else if (config.display_mode === 'interval' && intervalStorageKey) {
        localStorage.setItem(intervalStorageKey, String(Date.now()));
      }
    } catch {
      // Ignore storage restrictions
    }
    setNowMs(Date.now());
    setRevisionTick((prev) => prev + 1);
  };

  const handleAction = () => {
    const route = sanitizeInternalRoute(config?.action_route);
    recordDismissal();
    if (route) {
      navigate(route);
    }
  };

  if (!config) return null;

  const styleMeta = getBannerStyle(config.severity);
  const Icon = styleMeta.icon;
  const safeRoute = sanitizeInternalRoute(config.action_route);

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          role="region"
          aria-label="Banner de aviso administrativo"
          initial={{ opacity: 0, y: -16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -12, scale: 0.98 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className={`fixed top-safe-3 inset-x-3 sm:left-1/2 sm:-translate-x-1/2 sm:w-full sm:max-w-xl z-[95] bg-surface/95 backdrop-blur-xl border border-l-4 rounded-2xl p-4 ${styleMeta.wrapper}`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${styleMeta.iconBox}`}
            >
              <Icon size={18} />
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wider ${styleMeta.badge}`}
                  >
                    {styleMeta.label}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-background/80 border border-surface-light text-[10px] font-medium text-text-secondary">
                    <Clock size={10} />
                    {config.display_mode === 'interval'
                      ? formatIntervalLabel(config.interval_minutes)
                      : 'Aviso ao entrar'}
                  </span>
                </div>

                {config.dismissible !== false && (
                  <button
                    type="button"
                    aria-label="Fechar banner de aviso"
                    onClick={recordDismissal}
                    className="p-1.5 -mr-1.5 -mt-1 text-text-secondary hover:text-text-primary rounded-lg hover:bg-surface-light/60 transition-colors cursor-pointer shrink-0"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>

              <h4 className="text-sm font-bold text-text-primary leading-snug">
                {config.title}
              </h4>
              <p className="text-xs text-text-secondary leading-relaxed break-words">
                {config.message}
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {safeRoute && config.action_label?.trim() && (
                  <button
                    type="button"
                    onClick={handleAction}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${styleMeta.cta}`}
                  >
                    <span>{config.action_label.trim()}</span>
                    <ArrowUpRight size={13} />
                  </button>
                )}
                {config.dismissible !== false && (
                  <button
                    type="button"
                    onClick={recordDismissal}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-background hover:bg-surface-light border border-surface-light text-xs font-semibold text-text-primary transition-colors cursor-pointer"
                  >
                    <CheckCircle2 size={13} className="text-emerald-400" />
                    <span>Entendi</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

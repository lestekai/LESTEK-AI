import type { LocalNotificationItem } from './onboarding';

export type NotificationSeverity = 'info' | 'success' | 'warning' | 'urgent';
export type NotificationAudience = 'all' | 'new_users' | 'base' | 'paid';
export type BannerDisplayMode = 'on_login' | 'interval';

export interface AdminBroadcast {
  id: string;
  title: string;
  message: string;
  severity?: NotificationSeverity;
  audience?: NotificationAudience;
  action_label?: string;
  action_route?: string;
  active?: boolean;
  pinned?: boolean;
  expires_at?: string | null;
  created_at: string;
  updated_at?: string;
  created_by?: string;
}

export interface TargetedRemoteNotification {
  id: string;
  user_id?: string;
  title?: string;
  message?: string;
  type?: string;
  sender_role?: string;
  category?: string;
  severity?: NotificationSeverity;
  read?: boolean;
  read_at?: string;
  broadcast_id?: string;
  action_label?: string;
  action_route?: string;
  created_at?: unknown;
}

export interface AdminAnnouncementBannerConfig {
  active: boolean;
  title: string;
  message: string;
  severity: NotificationSeverity;
  audience: NotificationAudience;
  display_mode: BannerDisplayMode;
  interval_minutes: number;
  action_label?: string;
  action_route?: string;
  dismissible?: boolean;
  updated_at: string;
}

export interface UserNotificationContext {
  userId?: string | null;
  plan?: string | null;
  createdAt?: string | null;
}

export interface UnifiedNotification {
  id: string;
  title: string;
  message: string;
  created_at: unknown;
  read: boolean;
  source: 'local' | 'targeted' | 'broadcast';
  origin: 'user' | 'admin';
  severity: NotificationSeverity;
  pinned?: boolean;
  broadcast_id?: string;
  action_label?: string;
  action_route?: string;
  audience?: NotificationAudience;
  expires_at?: string | null;
}

export const BANNER_EXCLUDED_ROUTES = new Set([
  '/',
  '/login',
  '/onboarding',
  '/workouts/active',
  '/checkout',
  '/setup',
  '/plans',
]);

export const BANNER_SESSION_KEY_PREFIX = 'evolux_banner_login_seen_';
export const BANNER_INTERVAL_KEY_PREFIX = 'evolux_banner_interval_ts_';

export function parseNotificationTimestampMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'object' && value !== null) {
    const maybeTs = value as { toMillis?: () => number; seconds?: number };
    if (typeof maybeTs.toMillis === 'function') {
      return maybeTs.toMillis();
    }
    if (typeof maybeTs.seconds === 'number') {
      return maybeTs.seconds * 1000;
    }
  }
  if (typeof value === 'string') {
    const parsed = new Date(value).getTime();
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

export function normalizeSeverity(value: unknown): NotificationSeverity {
  if (value === 'success' || value === 'warning' || value === 'urgent') {
    return value;
  }
  return 'info';
}

export function normalizeAudience(value: unknown): NotificationAudience {
  if (value === 'new_users' || value === 'base' || value === 'paid') {
    return value;
  }
  return 'all';
}

export function sanitizeInternalRoute(route: unknown): string | undefined {
  if (typeof route !== 'string') return undefined;
  const trimmed = route.trim();
  if (!trimmed.startsWith('/')) return undefined;
  if (trimmed.startsWith('//')) return undefined;
  return trimmed.slice(0, 120);
}

export function isNewUserAccount(
  createdAt: string | null | undefined,
  nowMs = Date.now(),
  windowDays = 14
): boolean {
  if (!createdAt) return true;
  const createdMs = parseNotificationTimestampMs(createdAt);
  if (!createdMs) return true;
  const maxAgeMs = windowDays * 24 * 60 * 60 * 1000;
  return nowMs - createdMs <= maxAgeMs;
}

export function matchesNotificationAudience(
  audience: NotificationAudience | undefined,
  ctx: UserNotificationContext,
  nowMs = Date.now()
): boolean {
  const normalized = normalizeAudience(audience);
  if (normalized === 'all') return true;
  if (normalized === 'base') {
    return (ctx.plan || 'base') === 'base';
  }
  if (normalized === 'paid') {
    return Boolean(ctx.plan && ctx.plan !== 'base');
  }
  if (normalized === 'new_users') {
    return isNewUserAccount(ctx.createdAt, nowMs);
  }
  return true;
}

export function isBroadcastExpired(
  expiresAt: string | null | undefined,
  nowMs = Date.now()
): boolean {
  if (!expiresAt) return false;
  const expMs = parseNotificationTimestampMs(expiresAt);
  if (!expMs) return false;
  return expMs <= nowMs;
}

export function isBroadcastActiveAndEligible(
  broadcast: Partial<AdminBroadcast>,
  ctx: UserNotificationContext,
  nowMs = Date.now()
): boolean {
  if (broadcast.active === false) return false;
  if (isBroadcastExpired(broadcast.expires_at, nowMs)) return false;
  return matchesNotificationAudience(broadcast.audience, ctx, nowMs);
}

export function resolveNotificationOrigin(n: {
  source?: string;
  sender_role?: string;
  category?: string;
  type?: string;
  broadcast_id?: string;
}): 'user' | 'admin' {
  if (
    n.source === 'targeted' ||
    n.source === 'broadcast' ||
    n.source === 'remote' ||
    n.sender_role === 'admin' ||
    n.category === 'admin' ||
    n.type === 'admin' ||
    Boolean(n.broadcast_id)
  ) {
    return 'admin';
  }
  return 'user';
}

export function mergeNotificationsForUser(params: {
  localNotifications: LocalNotificationItem[];
  targetedNotifications: TargetedRemoteNotification[];
  globalBroadcasts: AdminBroadcast[];
  readNotificationIds: string[];
  userContext: UserNotificationContext;
  nowMs?: number;
}): UnifiedNotification[] {
  const {
    localNotifications,
    targetedNotifications,
    globalBroadcasts,
    readNotificationIds,
    userContext,
    nowMs = Date.now(),
  } = params;

  const readSet = new Set(readNotificationIds || []);
  const broadcastMap = new Map<string, AdminBroadcast>();
  (globalBroadcasts || []).forEach((b) => {
    if (b?.id) broadcastMap.set(b.id, b);
  });

  const targetedByBroadcastId = new Map<string, TargetedRemoteNotification>();
  (targetedNotifications || []).forEach((t) => {
    if (t?.broadcast_id) {
      targetedByBroadcastId.set(t.broadcast_id, t);
    }
  });

  const unified: UnifiedNotification[] = [];

  (localNotifications || []).forEach((n) => {
    const origin = resolveNotificationOrigin({
      source: 'local',
      category: n.category,
    });
    unified.push({
      id: n.id,
      title: n.title || 'Lembrete',
      message: n.message || '',
      created_at: n.created_at,
      read: Boolean(n.read) || readSet.has(n.id),
      source: 'local',
      origin,
      severity: n.category === 'welcome' ? 'success' : 'info',
    });
  });

  (globalBroadcasts || []).forEach((b) => {
    if (!b?.id) return;
    if (!isBroadcastActiveAndEligible(b, userContext, nowMs)) return;

    const matchingTargeted = targetedByBroadcastId.get(b.id);
    const isRead =
      readSet.has(b.id) ||
      Boolean(matchingTargeted?.read) ||
      Boolean(matchingTargeted?.id && readSet.has(matchingTargeted.id));

    unified.push({
      id: b.id,
      title: b.title || 'Comunicado Oficial',
      message: b.message || '',
      created_at: b.created_at,
      read: isRead,
      source: 'broadcast',
      origin: 'admin',
      severity: normalizeSeverity(b.severity),
      pinned: Boolean(b.pinned),
      broadcast_id: b.id,
      action_label: b.action_label,
      action_route: sanitizeInternalRoute(b.action_route),
      audience: normalizeAudience(b.audience),
      expires_at: b.expires_at ?? null,
    });
  });

  (targetedNotifications || []).forEach((n) => {
    if (!n?.id) return;
    // Deduplicate against global broadcast records (and suppress if broadcast was paused/expired)
    if (n.broadcast_id && broadcastMap.has(n.broadcast_id)) {
      return;
    }

    const origin = resolveNotificationOrigin({
      source: 'targeted',
      sender_role: n.sender_role,
      category: n.category,
      type: n.type,
      broadcast_id: n.broadcast_id,
    });

    unified.push({
      id: n.id,
      title: n.title || (origin === 'admin' ? 'Comunicado Oficial' : 'Aviso'),
      message: n.message || '',
      created_at: n.created_at,
      read: Boolean(n.read) || readSet.has(n.id) || Boolean(n.broadcast_id && readSet.has(n.broadcast_id)),
      source: 'targeted',
      origin,
      severity: normalizeSeverity(n.severity),
      broadcast_id: n.broadcast_id,
      action_label: n.action_label,
      action_route: sanitizeInternalRoute(n.action_route),
    });
  });

  return unified
    .sort((a, b) => {
      const aPinnedUnread = Boolean(a.pinned && !a.read);
      const bPinnedUnread = Boolean(b.pinned && !b.read);
      if (aPinnedUnread !== bPinnedUnread) {
        return aPinnedUnread ? -1 : 1;
      }
      if (Boolean(a.pinned) !== Boolean(b.pinned)) {
        return a.pinned ? -1 : 1;
      }
      return parseNotificationTimestampMs(b.created_at) - parseNotificationTimestampMs(a.created_at);
    })
    .slice(0, 40);
}

export function getBannerVersionKey(config: Partial<AdminAnnouncementBannerConfig> | null | undefined): string {
  if (!config) return 'none';
  return [
    config.updated_at || '',
    config.display_mode || 'on_login',
    config.interval_minutes || 60,
    config.title || '',
  ].join('|');
}

export function shouldDisplayAnnouncementBanner(params: {
  config: AdminAnnouncementBannerConfig | null | undefined;
  userContext: UserNotificationContext;
  pathname: string;
  isBlockingOverlayOpen: boolean;
  nowMs?: number;
  sessionSeenMatch: boolean;
  lastDismissedAtMs: number | null;
}): boolean {
  const {
    config,
    userContext,
    pathname,
    isBlockingOverlayOpen,
    nowMs = Date.now(),
    sessionSeenMatch,
    lastDismissedAtMs,
  } = params;

  if (!userContext.userId) return false;
  if (BANNER_EXCLUDED_ROUTES.has(pathname)) return false;
  if (isBlockingOverlayOpen) return false;
  if (!config || !config.active) return false;
  if (!config.title?.trim() || !config.message?.trim()) return false;
  if (!matchesNotificationAudience(config.audience, userContext, nowMs)) return false;

  if (config.display_mode === 'on_login') {
    return !sessionSeenMatch;
  }

  const intervalMinutes = Math.max(1, Number(config.interval_minutes) || 60);
  const intervalMs = intervalMinutes * 60_000;
  if (lastDismissedAtMs === null || Number.isNaN(lastDismissedAtMs)) {
    return true;
  }
  return nowMs - lastDismissedAtMs >= intervalMs;
}

export function clearBannerSessionMarkers(): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const key = sessionStorage.key(i);
      if (key && key.startsWith(BANNER_SESSION_KEY_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => sessionStorage.removeItem(k));
  } catch {
    // Ignore storage access errors
  }
}

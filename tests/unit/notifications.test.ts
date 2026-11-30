import { describe, it, expect } from 'vitest';
import {
  type AdminAnnouncementBannerConfig,
  type AdminBroadcast,
  mergeNotificationsForUser,
  shouldDisplayAnnouncementBanner,
} from '../../lib/notifications';
import type { LocalNotificationItem } from '../../lib/onboarding';

describe('Notifications & Admin Broadcasts logic', () => {
  const nowMs = new Date('2026-11-28T12:00:00.000Z').getTime();

  it('delivers existing active admin broadcasts to brand-new users and deduplicates legacy copies', () => {
    const brandNewUserCtx = {
      userId: 'new-user-999',
      plan: 'base',
      createdAt: '2026-11-28T11:55:00.000Z',
    };

    const broadcasts: AdminBroadcast[] = [
      {
        id: 'bcast_global_1',
        title: 'Bem-vindo à v2.0',
        message: 'Confira os novos módulos!',
        severity: 'info',
        audience: 'all',
        active: true,
        pinned: true,
        created_at: '2026-11-01T10:00:00.000Z', // sent weeks before user existed
      },
      {
        id: 'bcast_new_only',
        title: 'Guia inicial',
        message: 'Complete suas primeiras metas!',
        severity: 'success',
        audience: 'new_users',
        active: true,
        created_at: '2026-11-10T10:00:00.000Z',
      },
      {
        id: 'bcast_paid_only',
        title: 'Exclusivo VIP',
        message: 'Somente planos pagos.',
        audience: 'paid',
        active: true,
        created_at: '2026-11-20T10:00:00.000Z',
      },
      {
        id: 'bcast_paused',
        title: 'Pausado',
        message: 'Não deve aparecer.',
        audience: 'all',
        active: false,
        created_at: '2026-11-25T10:00:00.000Z',
      },
      {
        id: 'bcast_expired',
        title: 'Expirado',
        message: 'Já expirou.',
        audience: 'all',
        active: true,
        expires_at: '2026-11-27T00:00:00.000Z',
        created_at: '2026-11-20T10:00:00.000Z',
      },
    ];

    const merged = mergeNotificationsForUser({
      localNotifications: [],
      targetedNotifications: [
        {
          id: 'legacy_doc_1',
          broadcast_id: 'bcast_global_1', // duplicates bcast_global_1
          title: 'Bem-vindo à v2.0',
          message: 'Confira os novos módulos!',
          created_at: '2026-11-01T10:00:00.000Z',
          read: false,
        },
        {
          id: 'direct_doc_2',
          title: 'Mensagem Direta',
          message: 'Olá!',
          sender_role: 'admin',
          created_at: '2026-11-28T11:58:00.000Z',
          read: false,
        },
      ],
      globalBroadcasts: broadcasts,
      readNotificationIds: [],
      userContext: brandNewUserCtx,
      nowMs,
    });

    const ids = merged.map((n) => n.id);
    expect(ids).toContain('bcast_global_1');
    expect(ids).toContain('bcast_new_only');
    expect(ids).toContain('direct_doc_2');
    expect(ids).not.toContain('legacy_doc_1'); // deduplicated
    expect(ids).not.toContain('bcast_paid_only');
    expect(ids).not.toContain('bcast_paused');
    expect(ids).not.toContain('bcast_expired');

    // Pinned unread item comes first
    expect(merged[0].id).toBe('bcast_global_1');
  });

  it('excludes new_users broadcasts for older veteran accounts', () => {
    const veteranCtx = {
      userId: 'vet-1',
      plan: 'orbit',
      createdAt: '2026-08-01T00:00:00.000Z',
    };

    const merged = mergeNotificationsForUser({
      localNotifications: [],
      targetedNotifications: [],
      globalBroadcasts: [
        {
          id: 'bcast_new_only',
          title: 'Boas-vindas',
          message: 'Somente novos.',
          audience: 'new_users',
          active: true,
          created_at: '2026-11-01T10:00:00.000Z',
        },
        {
          id: 'bcast_paid',
          title: 'Benefício Orbit',
          message: 'Para assinantes.',
          audience: 'paid',
          active: true,
          created_at: '2026-11-20T10:00:00.000Z',
        },
      ],
      readNotificationIds: ['bcast_paid'],
      userContext: veteranCtx,
      nowMs,
    });

    expect(merged).toHaveLength(1);
    expect(merged[0].id).toBe('bcast_paid');
    expect(merged[0].read).toBe(true);
  });

  it('tracks individual read states across local and remote notifications cleanly', () => {
    const local: LocalNotificationItem[] = [
      {
        id: 'local_1',
        title: 'Lembrete',
        message: 'Treinar às 18h',
        category: 'reminder',
        created_at: '2026-11-28T10:00:00.000Z',
        read: true,
      },
      {
        id: 'local_2',
        title: 'Lembrete 2',
        message: 'Beber água',
        category: 'reminder',
        created_at: '2026-11-28T11:00:00.000Z',
        read: false,
      },
    ];

    const merged = mergeNotificationsForUser({
      localNotifications: local,
      targetedNotifications: [],
      globalBroadcasts: [
        {
          id: 'bcast_1',
          title: 'Comunicado',
          message: 'Texto',
          active: true,
          created_at: '2026-11-28T09:00:00.000Z',
        },
      ],
      readNotificationIds: ['bcast_1'],
      userContext: { userId: 'u1', plan: 'base', createdAt: '2026-11-28T08:00:00.000Z' },
      nowMs,
    });

    const byId = Object.fromEntries(merged.map((m) => [m.id, m]));
    expect(byId.local_1.read).toBe(true);
    expect(byId.local_2.read).toBe(false);
    expect(byId.bcast_1.read).toBe(true);
  });
});

describe('AdminAnnouncementBanner scheduling', () => {
  const baseBanner: AdminAnnouncementBannerConfig = {
    active: true,
    title: 'Aviso Importante',
    message: 'Manutenção às 23h.',
    severity: 'warning',
    audience: 'all',
    display_mode: 'on_login',
    interval_minutes: 30,
    dismissible: true,
    updated_at: '2026-11-28T10:00:00.000Z',
  };

  const userContext = {
    userId: 'u1',
    plan: 'base',
    createdAt: '2026-11-20T00:00:00.000Z',
  };

  it('shows once on login and hides once dismissed for the session, and respects blocking overlays', () => {
    expect(
      shouldDisplayAnnouncementBanner({
        config: baseBanner,
        userContext,
        pathname: '/dashboard',
        isBlockingOverlayOpen: true,
        sessionSeenMatch: false,
        lastDismissedAtMs: null,
      })
    ).toBe(false);

    expect(
      shouldDisplayAnnouncementBanner({
        config: baseBanner,
        userContext,
        pathname: '/login',
        isBlockingOverlayOpen: false,
        sessionSeenMatch: false,
        lastDismissedAtMs: null,
      })
    ).toBe(false);

    expect(
      shouldDisplayAnnouncementBanner({
        config: baseBanner,
        userContext,
        pathname: '/dashboard',
        isBlockingOverlayOpen: false,
        sessionSeenMatch: false,
        lastDismissedAtMs: null,
      })
    ).toBe(true);

    expect(
      shouldDisplayAnnouncementBanner({
        config: baseBanner,
        userContext,
        pathname: '/dashboard',
        isBlockingOverlayOpen: false,
        sessionSeenMatch: true,
        lastDismissedAtMs: null,
      })
    ).toBe(false);
  });

  it('re-displays interval banners only after configured interval_minutes elapse', () => {
    const intervalBanner: AdminAnnouncementBannerConfig = {
      ...baseBanner,
      display_mode: 'interval',
      interval_minutes: 30,
    };

    const dismissedAt = new Date('2026-11-28T12:00:00.000Z').getTime();

    // Never dismissed -> show immediately
    expect(
      shouldDisplayAnnouncementBanner({
        config: intervalBanner,
        userContext,
        pathname: '/tasks',
        isBlockingOverlayOpen: false,
        nowMs: dismissedAt,
        sessionSeenMatch: true,
        lastDismissedAtMs: null,
      })
    ).toBe(true);

    // 15 minutes later -> still within cooldown
    expect(
      shouldDisplayAnnouncementBanner({
        config: intervalBanner,
        userContext,
        pathname: '/tasks',
        isBlockingOverlayOpen: false,
        nowMs: dismissedAt + 15 * 60_000,
        sessionSeenMatch: true,
        lastDismissedAtMs: dismissedAt,
      })
    ).toBe(false);

    // 30 minutes later -> re-display
    expect(
      shouldDisplayAnnouncementBanner({
        config: intervalBanner,
        userContext,
        pathname: '/tasks',
        isBlockingOverlayOpen: false,
        nowMs: dismissedAt + 30 * 60_000,
        sessionSeenMatch: true,
        lastDismissedAtMs: dismissedAt,
      })
    ).toBe(true);
  });
});

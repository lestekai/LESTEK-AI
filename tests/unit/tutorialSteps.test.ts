import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { FIRST_LOGIN_TUTORIAL_STEPS, shouldShowNotificationPrompt } from '../../lib/tutorialSteps';
import type { UserProfile } from '../../lib/store';

const baseProfile: UserProfile = {
  id: 'u1',
  name: 'Teste',
  avatarLevel: 1,
  streak: 1,
  totalTasksCompleted: 0,
  lastLoginDate: '2026-11-28',
  plan: 'base',
  xp: 0,
  unlockedAchievements: [],
  unlockedCosmetics: [],
  equippedCosmetics: {},
  isOnboarded: true,
  hasSeenTutorial: false,
  status: 'active',
};

describe('First-login tutorial steps & anchor coverage', () => {
  const originalNotification = globalThis.Notification;

  afterEach(() => {
    if (originalNotification) {
      Object.defineProperty(globalThis, 'Notification', {
        value: originalNotification,
        configurable: true,
      });
    }
  });

  it('covers all 5 bottom navigation routes with unique ids', () => {
    const routes = new Set(FIRST_LOGIN_TUTORIAL_STEPS.map((s) => s.route));
    expect(routes.has('/dashboard')).toBe(true);
    expect(routes.has('/workouts')).toBe(true);
    expect(routes.has('/finance')).toBe(true);
    expect(routes.has('/ranking')).toBe(true);
    expect(routes.has('/tasks')).toBe(true);

    const ids = FIRST_LOGIN_TUTORIAL_STEPS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);

    for (const step of FIRST_LOGIN_TUTORIAL_STEPS) {
      expect(step.selectors.length).toBeGreaterThan(0);
      expect(step.title.trim().length).toBeGreaterThan(3);
      expect(step.description.trim().length).toBeGreaterThan(20);
      expect(step.highlights.length).toBeGreaterThan(0);
    }
  });

  it('references data-tour anchors that exist in the corresponding page or shared components', () => {
    const root = process.cwd();
    const filesToCheck = [
      'app/dashboard/page.tsx',
      'app/workouts/page.tsx',
      'app/finance/page.tsx',
      'app/ranking/page.tsx',
      'app/tasks/page.tsx',
      'components/Header.tsx',
      'components/BottomNav.tsx',
    ];
    const combinedSource = filesToCheck
      .map((rel) => fs.readFileSync(path.join(root, rel), 'utf-8'))
      .join('\n');

    for (const step of FIRST_LOGIN_TUTORIAL_STEPS) {
      for (const selector of step.selectors) {
        const match = selector.match(/\[data-tour="([^"]+)"\]/);
        expect(match).not.toBeNull();
        const tourKey = match![1];
        expect(combinedSource).toContain(`data-tour="${tourKey}"`);
      }
    }
  });

  it('shows notification prompt only after app install modal closes and before tutorial', () => {
    Object.defineProperty(globalThis, 'Notification', {
      value: { permission: 'default' },
      configurable: true,
    });

    // Blocked while install modal or install celebration is active
    expect(
      shouldShowNotificationPrompt({
        pathname: '/dashboard',
        profile: baseProfile,
        isInstallModalBlocking: true,
        notificationPromptResolved: false,
      })
    ).toBe(false);

    // Shown immediately once install modal finishes and permission is default
    expect(
      shouldShowNotificationPrompt({
        pathname: '/dashboard',
        profile: baseProfile,
        isInstallModalBlocking: false,
        notificationPromptResolved: false,
      })
    ).toBe(true);

    // Hidden once resolved or once tutorial was seen
    expect(
      shouldShowNotificationPrompt({
        pathname: '/dashboard',
        profile: baseProfile,
        isInstallModalBlocking: false,
        notificationPromptResolved: true,
      })
    ).toBe(false);

    expect(
      shouldShowNotificationPrompt({
        pathname: '/dashboard',
        profile: { ...baseProfile, hasSeenTutorial: true },
        isInstallModalBlocking: false,
        notificationPromptResolved: false,
      })
    ).toBe(false);
  });
});

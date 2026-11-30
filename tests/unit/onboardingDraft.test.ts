import { describe, expect, it } from 'vitest';
import {
  getDefaultNotificationPreferences,
  getDefaultOnboardingFormState,
  normalizeOnboardingDraft,
  pickNewestOnboardingDraft,
  resolveAuthenticatedEntryRoute,
} from '@/lib/onboarding';

describe('onboarding draft persistence and resume helpers', () => {
  it('normalizes valid drafts and clamps out-of-range steps and levels', () => {
    const normalized = normalizeOnboardingDraft({
      uid: 'user-1',
      step: 99,
      answers: {
        goals: ['Disciplina', 'Dinheiro'],
        levels: { Disciplina: 14, Sono: 0 },
        sleep: '7-8h',
        exercise: '3-4x semana',
        freetime: '1h',
        preferredShift: 'night',
        difficulties: ['Procrastinação'],
        aiTone: 'Estratégica',
        mainGoal: 'Manter consistência de 90 dias',
      },
      selectedPaidPlan: 'nova',
      pendingPlanIntent: 'infinite',
      hasCustomizedTimes: true,
      updatedAt: '2026-11-30T10:00:00.000Z',
    });

    expect(normalized).not.toBeNull();
    expect(normalized?.step).toBe(7);
    expect(normalized?.answers.levels.Disciplina).toBe(10);
    expect(normalized?.answers.levels.Sono).toBe(1);
    expect(normalized?.answers.preferredShift).toBe('night');
    expect(normalized?.selectedPaidPlan).toBe('nova');
    expect(normalized?.pendingPlanIntent).toBe('infinite');
    expect(normalized?.hasCustomizedTimes).toBe(true);
  });

  it('rejects drafts belonging to another uid', () => {
    const draft = normalizeOnboardingDraft(
      {
        uid: 'other-user',
        step: 6,
        answers: getDefaultOnboardingFormState(),
        updatedAt: '2026-11-30T10:00:00.000Z',
      },
      'current-user'
    );

    expect(draft).toBeNull();
  });

  it('prefers remote Firestore draft over empty local draft after PWA install on isolated storage (e.g. iOS)', () => {
    const emptyLocal = normalizeOnboardingDraft({
      uid: 'u1',
      step: 0,
      answers: getDefaultOnboardingFormState(),
      updatedAt: '2026-11-30T10:05:00.000Z',
    });

    const remoteAtStep6 = normalizeOnboardingDraft({
      uid: 'u1',
      step: 6,
      answers: {
        ...getDefaultOnboardingFormState(),
        goals: ['Foco'],
        sleep: '7-8h',
        exercise: '3-4x semana',
        freetime: '1h',
        difficulties: ['Procrastinação'],
        aiTone: 'Equilibrada',
        mainGoal: 'Concluir minhas missões diárias',
      },
      notifPrefs: getDefaultNotificationPreferences('morning', true),
      updatedAt: '2026-11-30T10:01:00.000Z',
    });

    const picked = pickNewestOnboardingDraft(emptyLocal, remoteAtStep6);
    expect(picked?.step).toBe(6);
    expect(picked?.answers.mainGoal).toBe('Concluir minhas missões diárias');
  });

  it('prefers the draft with newer updatedAt when both have progress', () => {
    const localNewer = normalizeOnboardingDraft({
      uid: 'u1',
      step: 7,
      answers: { ...getDefaultOnboardingFormState(), goals: ['Saúde'] },
      updatedAt: '2026-11-30T10:10:00.000Z',
    });

    const remoteOlder = normalizeOnboardingDraft({
      uid: 'u1',
      step: 6,
      answers: { ...getDefaultOnboardingFormState(), goals: ['Saúde'] },
      updatedAt: '2026-11-30T10:05:00.000Z',
    });

    const picked = pickNewestOnboardingDraft(localNewer, remoteOlder);
    expect(picked?.step).toBe(7);
  });

  it('routes authenticated users with unfinished onboarding straight to /onboarding', () => {
    expect(resolveAuthenticatedEntryRoute(null)).toBe('/login');
    expect(resolveAuthenticatedEntryRoute({ isOnboarded: false })).toBe('/onboarding');
    expect(resolveAuthenticatedEntryRoute({ isOnboarded: true })).toBe('/dashboard');
    expect(resolveAuthenticatedEntryRoute({})).toBe('/dashboard');
  });
});

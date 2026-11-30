'use client';

import { createContext, useContext, useEffect, useRef, useCallback, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { db, auth, isRegistrationLocked } from '@/lib/firebase';
import { doc, getDoc, getDocs, collection, setDoc, onSnapshot, updateDoc, deleteField } from 'firebase/firestore';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { useAppStore } from '@/lib/store';
import { useWorkoutStore, type WorkoutPlan } from '@/lib/workoutStore';
import { type CosmeticType } from '@/lib/evolux';
import { useSystemStore } from '@/lib/systemStore';
import { isAdminProfile, parseLocalExpirationEndMs } from '@/lib/admin';
import { clearBannerSessionMarkers } from '@/lib/notifications';
import { ONBOARDING_DRAFT_STORAGE_KEY, normalizeOnboardingDraft } from '@/lib/onboarding';
import { backfillUsernameLookups, deriveUsernameFromEmail, syncUsernameLookup } from '@/lib/username';
import { ShieldAlert, Wrench, LogOut, Ban, Clock, AlertTriangle } from 'lucide-react';

interface AuthStatusContextValue {
  authInitialized: boolean;
  profileLoading: boolean;
}

const AuthStatusContext = createContext<AuthStatusContextValue>({
  authInitialized: false,
  profileLoading: false,
});

export function useAuthStatus() {
  return useContext(AuthStatusContext);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    setProfile, setTasks, setLocalNotifications, setReadNotificationIds, setGoals, setTransactions,
    setFinanceCards, setFinanceBudgets, setFinanceBoxes, setFinanceRecurring, setPaidRecurringMonths,
    profile, tasks, localNotifications, readNotificationIds, goals, transactions,
    financeCards, financeBudgets, financeBoxes, financeRecurring, paidRecurringMonths
  } = useAppStore();
  const {
    setPlan, setQuestionnaireData, setWorkoutHistory, setFreeWorkout, setUserTemplates, updateSettings, setSelectedProgressionWeek,
    currentPlan, workoutHistory, questionnaire, userTemplates, activeFreeWorkout, settings, selectedProgressionWeek
  } = useWorkoutStore();
  const { maintenance, version, loaded: systemLoaded, setSystemSettings, resetSystemSettings } = useSystemStore();
  const [signingOut, setSigningOut] = useState(false);
  const [authInitialized, setAuthInitialized] = useState(false);
  const [profileLoading, setProfileLoading] = useState(true);

  // Track last loaded state to prevent redundant sync loops
  const syncLock = useRef(false);
  const adminBackfillUidRef = useRef<string | null>(null);
  const pathnameRef = useRef(location.pathname);

  useEffect(() => {
    pathnameRef.current = location.pathname;
  }, [location.pathname]);

  const fetchProfile = useCallback(async function doFetch(userId: string, retryCount = 0) {
    setProfileLoading(true);
    // Wait briefly if LoginPage is currently completing registration write
    if (isRegistrationLocked() && retryCount < 10) {
      setTimeout(() => doFetch(userId, retryCount + 1), 200);
      return;
    }

    syncLock.current = true;
    let scheduledRetry = false;
    try {
      const docRef = doc(db, 'profiles', userId);
      let docSnap = await getDoc(docRef);

      if (!docSnap.exists()) {
        const currentUser = auth.currentUser;
        if (currentUser && currentUser.uid === userId) {
          const defaultUsername = currentUser.email ? currentUser.email.split('@')[0] : 'user';
          const defaultName = currentUser.displayName || defaultUsername;
          const initialProfile = {
            id: userId,
            username: defaultUsername,
            name: defaultName,
            email: currentUser.email || `${defaultUsername}@evolux.app`,
            phone: '',
            role: 'user',
            status: 'active',
            isOnboarded: false,
            avatar_level: 1,
            xp: 0,
            streak: 0,
            total_tasks_completed: 0,
            equipped_cosmetics: { plan: 'base' },
            has_seen_tutorial: false,
            created_at: new Date().toISOString()
          };
          await setDoc(docRef, initialProfile, { merge: true });
          docSnap = await getDoc(docRef);
        } else if (retryCount < 5) {
          setTimeout(() => doFetch(userId, retryCount + 1), 500);
          return;
        } else {
          syncLock.current = false;
          return;
        }
      }

      const pData = { id: docSnap.id, ...docSnap.data() } as any;

      // Strip legacy plaintext visible_password field if it exists on older profiles
      if (Object.prototype.hasOwnProperty.call(pData, 'visible_password')) {
        try {
          await updateDoc(docRef, { visible_password: deleteField() });
        } catch {
          // Non-blocking cleanup
        }
      }

      let currentPlanStr = pData.equipped_cosmetics?.plan || 'base';
      const expiresAt = pData.equipped_cosmetics?.plan_expires_at;

      // Handle plan expiration accurately using local end-of-day
      if (expiresAt && currentPlanStr !== 'base') {
        const expEndMs = parseLocalExpirationEndMs(expiresAt);
        if (expEndMs !== null && Date.now() > expEndMs) {
          currentPlanStr = 'base';
          await setDoc(docRef, {
            equipped_cosmetics: {
              ...(pData.equipped_cosmetics || {}),
              plan: 'base',
              plan_expires_at: ''
            }
          }, { merge: true });

          pData.equipped_cosmetics = {
            ...(pData.equipped_cosmetics || {}),
            plan: 'base',
            plan_expires_at: ''
          };
        }
      }

      const backup = pData.equipped_cosmetics?._backup;
      const hydratedOnboardingProfile =
        pData.onboarding_profile || backup?.onboardingProfile || undefined;
      const hydratedNotificationPrefs =
        pData.notification_preferences || backup?.notificationPreferences || undefined;
      const hydratedAiTone =
        pData.ai_personality ||
        backup?.ai_personality ||
        hydratedOnboardingProfile?.aiTone ||
        undefined;

      setProfile({
        id: pData.id,
        email: pData.email || '',
        username: pData.username || '',
        phone: pData.phone || '',
        name: pData.name || pData.username || 'Usuário',
        avatarLevel: pData.avatar_level || 1,
        streak: pData.streak || 0,
        totalTasksCompleted: pData.total_tasks_completed || 0,
        lastLoginDate: pData.updated_at || new Date().toISOString(),
        plan: currentPlanStr,
        plan_expires_at: pData.equipped_cosmetics?.plan_expires_at,
        xp: pData.xp || 0,
        unlockedAchievements: pData.unlocked_achievements || [],
        unlockedCosmetics: pData.unlocked_cosmetics || ['aura_base', 'tex_carbon', 'part_none', 'eye_blue'],
        equippedCosmetics: pData.equipped_cosmetics || {},
        isOnboarded: pData.isOnboarded !== undefined ? Boolean(pData.isOnboarded) : true,
        role: pData.role || 'user',
        status: pData.status || 'active',
        ai_personality: hydratedAiTone,
        onboardingProfile: hydratedOnboardingProfile,
        onboardingDraft: normalizeOnboardingDraft(pData.onboarding_draft, pData.id) ?? undefined,
        notificationPreferences: hydratedNotificationPrefs,
        hasSeenTutorial: Boolean(pData.has_seen_tutorial ?? backup?.hasSeenTutorial ?? false),
        createdAt: typeof pData.created_at === 'string' ? pData.created_at : undefined,
      });

      // Keep username_lookup synchronized for the signed-in user
      const resolvedAuthEmail = (auth.currentUser?.email || pData.email || '').trim().toLowerCase();
      if (resolvedAuthEmail) {
        void syncUsernameLookup({
          uid: pData.id,
          username: pData.username || deriveUsernameFromEmail(resolvedAuthEmail),
          email: resolvedAuthEmail,
        });
      }

      // If an admin signs in, backfill missing username_lookup entries for existing users once per session
      if (isAdminProfile(pData) && adminBackfillUidRef.current !== pData.id) {
        adminBackfillUidRef.current = pData.id;
        void getDocs(collection(db, 'profiles'))
          .then((snap) => {
            const list = snap.docs.map((d) => ({
              id: d.id,
              username: d.data()?.username,
              email: d.data()?.email,
            }));
            return backfillUsernameLookups(list);
          })
          .catch(() => {
            // Non-blocking background sync
          });
      }

      // Hydrate state from JSON blob in equipped_cosmetics temporarily until full table migration
      if (backup) {
        if (backup.tasks) setTasks(backup.tasks);
        if (backup.localNotifications) setLocalNotifications(backup.localNotifications);
        if (Array.isArray(backup.readNotificationIds)) setReadNotificationIds(backup.readNotificationIds);
        if (backup.goals) setGoals(backup.goals);
        if (backup.transactions) setTransactions(backup.transactions);
        if (backup.financeCards) setFinanceCards(backup.financeCards);
        if (backup.financeBudgets) setFinanceBudgets(backup.financeBudgets);
        if (backup.financeBoxes) setFinanceBoxes(backup.financeBoxes);
        if (backup.financeRecurring) setFinanceRecurring(backup.financeRecurring);
        if (backup.paidRecurringMonths) setPaidRecurringMonths(backup.paidRecurringMonths);
        if (backup.workoutPlan !== undefined) setPlan(backup.workoutPlan);
        if (backup.workoutHistory) setWorkoutHistory(Array.isArray(backup.workoutHistory) ? backup.workoutHistory : []);
        if (
          backup.questionnaire &&
          typeof backup.questionnaire === 'object' &&
          ('experienceLevel' in backup.questionnaire ||
            'daysPerWeek' in backup.questionnaire ||
            'location' in backup.questionnaire ||
            'minutesPerSession' in backup.questionnaire)
        ) {
          setQuestionnaireData(backup.questionnaire);
        }
        if (backup.userTemplates) setUserTemplates(backup.userTemplates);
        if (backup.activeFreeWorkout !== undefined) setFreeWorkout(backup.activeFreeWorkout);
        if (backup.settings) updateSettings(backup.settings);
        if (backup.selectedProgressionWeek !== undefined) setSelectedProgressionWeek(backup.selectedProgressionWeek);
      }
    } catch (error) {
      console.error(`Error fetching profile (retry ${retryCount}):`, error);
      if (retryCount < 5) {
        scheduledRetry = true;
        setTimeout(() => doFetch(userId, retryCount + 1), 500);
      }
    } finally {
      syncLock.current = false;
      if (!scheduledRetry) {
        setProfileLoading(false);
      }
    }
  }, [setGoals, setLocalNotifications, setReadNotificationIds, setPlan, setProfile, setQuestionnaireData, setTasks, setWorkoutHistory, setUserTemplates, setFreeWorkout, updateSettings, setSelectedProgressionWeek, setTransactions, setFinanceCards, setFinanceBudgets, setFinanceBoxes, setFinanceRecurring, setPaidRecurringMonths]);

  useEffect(() => {
    let unsubscribeSystem: (() => void) | null = null;

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAuthInitialized(true);
      if (unsubscribeSystem) {
        unsubscribeSystem();
        unsubscribeSystem = null;
      }

      if (user) {
        fetchProfile(user.uid);

        unsubscribeSystem = onSnapshot(
          doc(db, 'system', 'global_settings'),
          (snap) => {
            if (snap.exists()) {
              const data = snap.data();
              setSystemSettings({
                maintenance: Boolean(data.maintenance),
                version: data.version || '1.5.0-beta',
                features: {
                  ai_coach: data.features?.ai_coach ?? true,
                  social_feed: data.features?.social_feed ?? false,
                  store: data.features?.store ?? true,
                },
              });
            } else {
              setSystemSettings({ maintenance: false });
            }
          },
          (err) => {
            console.warn('Global system settings listener fallback:', err?.message || err);
            setSystemSettings({ maintenance: false });
          }
        );
      } else {
        setProfileLoading(false);
        const { logout } = useAppStore.getState();
        const { resetWorkoutSystem } = useWorkoutStore.getState();
        logout();
        resetWorkoutSystem();
        resetSystemSettings();
        clearBannerSessionMarkers();
        localStorage.removeItem('workout_q_step');
        localStorage.removeItem('workout_q_data');
        localStorage.removeItem('onboarding_step');
        localStorage.removeItem('onboarding_answers');
        localStorage.removeItem(ONBOARDING_DRAFT_STORAGE_KEY);
        localStorage.removeItem('evolux_finance');
        const currentPath = pathnameRef.current;
        if (currentPath !== '/' && currentPath !== '/login' && currentPath !== '/plans') {
          navigate('/login');
        }
      }
    });

    return () => {
      unsubscribe();
      if (unsubscribeSystem) unsubscribeSystem();
    };
  }, [navigate, fetchProfile, setSystemSettings, resetSystemSettings]);

  // Global background listener for pending workout generation requests (both AI questionnaire and text import)
  useEffect(() => {
    let unsubscribeReq: (() => void) | null = null;
    let activeReqId: string | null = null;

    const checkAndListenPending = () => {
      const pendingReqId = typeof localStorage !== 'undefined' ? localStorage.getItem('pending_workout_request') : null;
      if (!pendingReqId) {
        if (unsubscribeReq) {
          unsubscribeReq();
          unsubscribeReq = null;
          activeReqId = null;
        }
        return;
      }

      if (activeReqId === pendingReqId) return;
      activeReqId = pendingReqId;

      if (unsubscribeReq) unsubscribeReq();

      unsubscribeReq = onSnapshot(doc(db, 'workout_generation_requests', pendingReqId), async (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          if (data.status === 'completed' && data.workoutId) {
            try {
              const workoutDoc = await getDoc(doc(db, 'workouts', data.workoutId));
              if (workoutDoc.exists()) {
                const newPlan = workoutDoc.data() as WorkoutPlan;
                setPlan(newPlan);
                localStorage.removeItem('workout_q_step');
                localStorage.removeItem('workout_q_data');
                localStorage.removeItem('pending_workout_request');
              }
            } catch (err) {
              console.error('Error hydrating background completed workout in AuthProvider:', err);
            }
          } else if (data.status === 'failed') {
            localStorage.removeItem('pending_workout_request');
          }
        }
      });
    };

    checkAndListenPending();
    const interval = setInterval(checkAndListenPending, 2000);

    return () => {
      if (unsubscribeReq) unsubscribeReq();
      clearInterval(interval);
    };
  }, [setPlan]);

  // SYNC UP: Whenever local state changes, push to database (skip blocked accounts)
  useEffect(() => {
    const currentUid = auth.currentUser?.uid;
    if (syncLock.current || !profile?.id || !currentUid || profile.id !== currentUid) return;
    if (profile.status && profile.status !== 'active' && !isAdminProfile(profile)) return;

    const syncBackup = async () => {
      try {
        const docRef = doc(db, 'profiles', profile.id!);
        const docSnap = await getDoc(docRef);

        let currentCosmetics = {};
        if (docSnap.exists()) {
          currentCosmetics = docSnap.data()?.equipped_cosmetics || {};
        }

        const backupData = JSON.parse(JSON.stringify({
          tasks: tasks || [],
          localNotifications: localNotifications || [],
          readNotificationIds: readNotificationIds || [],
          goals: goals || [],
          transactions: transactions || [],
          financeCards: financeCards || [],
          financeBudgets: financeBudgets || [],
          financeBoxes: financeBoxes || [],
          financeRecurring: financeRecurring || [],
          paidRecurringMonths: paidRecurringMonths || {},
          workoutPlan: currentPlan || null,
          workoutHistory: workoutHistory || [],
          questionnaire: questionnaire || null,
          userTemplates: userTemplates || [],
          activeFreeWorkout: activeFreeWorkout || null,
          settings: settings || {},
          selectedProgressionWeek: selectedProgressionWeek || 1,
          ai_personality: profile.ai_personality || null,
          onboardingProfile: profile.onboardingProfile || null,
          notificationPreferences: profile.notificationPreferences || null,
          hasSeenTutorial: Boolean(profile.hasSeenTutorial),
        }));

        const slotKeys: CosmeticType[] = ['aura', 'coroa', 'olhos', 'armadura', 'arma', 'satelite', 'particula'];
        const localEquippedSlots: Record<string, string> = {};
        if (profile.equippedCosmetics) {
          for (const key of slotKeys) {
            if (Object.prototype.hasOwnProperty.call(profile.equippedCosmetics, key)) {
              localEquippedSlots[key] = profile.equippedCosmetics[key] || '';
            }
          }
        }

        const payload: any = {
          id: profile.id,
          name: profile.name || 'Usuário',
          email: profile.email || auth.currentUser?.email || '',
          isOnboarded: profile.isOnboarded ?? true,
          has_seen_tutorial: Boolean(profile.hasSeenTutorial),
          xp: profile.xp || 0,
          streak: profile.streak || 0,
          total_tasks_completed: profile.totalTasksCompleted || 0,
          avatar_level: profile.avatarLevel || 1,
          ai_personality: profile.ai_personality || undefined,
          onboarding_profile: profile.onboardingProfile || undefined,
          notification_preferences: profile.notificationPreferences || undefined,
          equipped_cosmetics: {
            ...currentCosmetics,
            ...localEquippedSlots,
            _backup: backupData
          },
          updated_at: new Date().toISOString()
        };

        // Strip undefined values completely
        const stripUndefined = (obj: any): any => {
          if (obj === null || typeof obj !== 'object') return obj;
          if (Array.isArray(obj)) return obj.map(stripUndefined);
          const newObj: Record<string, any> = {};
          for (const key in obj) {
            if (obj[key] !== undefined) {
              newObj[key] = stripUndefined(obj[key]);
            }
          }
          return newObj;
        };

        await setDoc(docRef, stripUndefined(payload), { merge: true });
      } catch (err) {
        console.error('Failed to sync state', err);
      }
    };

    const debounce = setTimeout(syncBackup, 500);
    return () => clearTimeout(debounce);
  }, [tasks, localNotifications, readNotificationIds, goals, transactions, financeCards, financeBudgets, financeBoxes, financeRecurring, paidRecurringMonths, currentPlan, workoutHistory, questionnaire, userTemplates, activeFreeWorkout, settings, selectedProgressionWeek, profile?.id, profile?.name, profile?.email, profile?.role, profile?.status, profile?.xp, profile?.streak, profile?.totalTasksCompleted, profile?.avatarLevel, profile?.equippedCosmetics, profile?.isOnboarded, profile?.hasSeenTutorial, profile?.ai_personality, profile?.onboardingProfile, profile?.notificationPreferences]);

  const handleForceLogout = async () => {
    setSigningOut(true);
    try {
      await signOut(auth);
      useAppStore.getState().logout();
      useWorkoutStore.getState().resetWorkoutSystem();
      resetSystemSettings();
      clearBannerSessionMarkers();
      navigate('/login');
    } finally {
      setSigningOut(false);
    }
  };

  const isPublicRoute = location.pathname === '/' || location.pathname === '/login';
  const adminUser = isAdminProfile(profile);

  // 1. Account Status Gate (Banned / Suspended / Pending)
  if (!isPublicRoute && profile && !adminUser && profile.status && profile.status !== 'active') {
    const statusMeta =
      profile.status === 'banned'
        ? {
            icon: Ban,
            accent: 'text-red-400 bg-red-500/10 border-red-500/20',
            title: 'Conta Banida',
            desc: 'O acesso desta conta ao Evolux foi revogado pela administração por violação das diretrizes ou encerramento.',
          }
        : profile.status === 'suspended'
        ? {
            icon: AlertTriangle,
            accent: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
            title: 'Conta Temporariamente Suspensa',
            desc: 'Sua conta está suspensa no momento. Entre em contato com o suporte para verificar o motivo e prazos.',
          }
        : {
            icon: Clock,
            accent: 'text-neon-blue bg-neon-blue/10 border-neon-blue/20',
            title: 'Conta Aguardando Aprovação',
            desc: 'Seu cadastro está pendente de liberação pela administração. Tente novamente em breve.',
          };

    const StatusIcon = statusMeta.icon;

    return (
      <div className="min-h-[100dvh] bg-background flex items-center justify-center px-safe-6 pt-safe-6 pb-safe-6">
        <div className="max-w-md w-full bg-surface border border-surface-light rounded-2xl p-6 text-center space-y-5">
          <div className={`w-14 h-14 mx-auto rounded-2xl border flex items-center justify-center ${statusMeta.accent}`}>
            <StatusIcon size={26} />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-bold font-display text-text-primary">{statusMeta.title}</h1>
            <p className="text-xs text-text-secondary leading-relaxed">{statusMeta.desc}</p>
            {profile.email && (
              <p className="text-[11px] font-mono text-text-secondary/80 pt-1">{profile.email}</p>
            )}
          </div>
          <button
            onClick={handleForceLogout}
            disabled={signingOut}
            className="w-full py-3 px-4 rounded-xl bg-surface-light hover:bg-text-primary/10 border border-text-primary/10 text-text-primary text-xs font-bold uppercase tracking-widest flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
          >
            <LogOut size={15} /> {signingOut ? 'Saindo...' : 'Sair desta Conta'}
          </button>
        </div>
      </div>
    );
  }

  // 2. Global Maintenance Mode Gate (blocks non-admins on authenticated routes)
  if (!isPublicRoute && systemLoaded && maintenance && profile && !adminUser) {
    return (
      <div className="min-h-[100dvh] bg-background flex items-center justify-center px-safe-6 pt-safe-6 pb-safe-6">
        <div className="max-w-md w-full bg-surface border border-surface-light rounded-2xl p-6 text-center space-y-5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
            <Wrench size={26} />
          </div>
          <div className="space-y-2">
            <span className="inline-block text-[10px] font-mono uppercase tracking-widest text-amber-400">
              Manutenção Programada · v{version}
            </span>
            <h1 className="text-xl font-bold font-display text-text-primary">Sistema em Manutenção</h1>
            <p className="text-xs text-text-secondary leading-relaxed">
              O Evolux está passando por ajustes e atualizações programadas. O acesso será restabelecido assim que os administradores concluírem a operação.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => window.location.reload()}
              className="flex-1 py-3 px-4 rounded-xl bg-neon-blue text-black font-bold text-xs uppercase tracking-widest hover:bg-neon-blue/90 transition-colors"
            >
              Verificar Novamente
            </button>
            <button
              onClick={handleForceLogout}
              disabled={signingOut}
              className="py-3 px-4 rounded-xl bg-background border border-text-primary/10 text-text-secondary hover:text-text-primary text-xs font-bold uppercase tracking-widest flex items-center justify-center gap-2 transition-colors"
            >
              <LogOut size={15} /> Sair
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <AuthStatusContext.Provider value={{ authInitialized, profileLoading }}>
      {!isPublicRoute && maintenance && adminUser && (
        <div className="bg-amber-500/10 border-b border-amber-500/30 px-safe-4 pt-safe-2 pb-2 text-center text-[11px] font-medium text-amber-300 flex items-center justify-center gap-2 z-[200] relative">
          <ShieldAlert size={14} className="shrink-0 text-amber-400" />
          <span>Modo Manutenção ativo para usuários comuns.</span>
          {location.pathname !== '/admin' && (
            <button
              onClick={() => navigate('/admin')}
              className="underline font-bold hover:text-amber-200 ml-1"
            >
              Gerenciar no Admin
            </button>
          )}
        </div>
      )}
      {children}
    </AuthStatusContext.Provider>
  );
}

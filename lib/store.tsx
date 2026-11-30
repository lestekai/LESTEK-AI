'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { CosmeticType, calculateAvatarLevel } from './evolux';
import { getUserEntitlements } from './plans';
import type {
  LocalNotificationItem,
  NotificationPreferences,
  OnboardingDraft,
  OnboardingProfile,
} from './onboarding';

export type TaskCategory = 'routine' | 'workout' | 'finance' | 'goal' | 'custom' | 'long_term';

export type TaskRecurrenceType = 'none' | 'daily' | 'weekly' | 'monthly' | 'after_completion';
export type TaskStatusColumn = 'todo' | 'doing' | 'done';

export type TaskLink = {
  id: string;
  label: string;
  url: string;
};

export type Task = {
  id: string;
  title: string;
  completed: boolean;
  date: string; // YYYY-MM-DD, 'long_term', or 'inbox'
  category?: TaskCategory;
  xpReward?: number;

  // Progress & Hierarchy
  targetAmount?: number;
  currentAmount?: number;
  unit?: string;
  subTasks?: { id: string; title: string; completed: boolean }[];
  isLongTerm?: boolean;

  // Recurrence & Scheduling
  isRecurring?: boolean;
  baseDate?: string;
  recurrenceType?: TaskRecurrenceType;
  recurrenceWeekdays?: number[]; // 0 (Sun) - 6 (Sat)
  recurrenceMonthDay?: number; // 1 - 31
  recurrenceIntervalDays?: number; // Days after completion

  // Time Blocking, Kanban & Focus
  scheduledTime?: string; // HH:MM
  durationMinutes?: number;
  status?: TaskStatusColumn;
  priority?: 'low' | 'medium' | 'high';
  notes?: string;
  links?: TaskLink[];
  focusMinutesSpent?: number;
  completedAt?: string;
};


export type PaymentMethod = 'pix' | 'debit' | 'credit' | 'cash';

export type Transaction = {
  id: string;
  type: 'income' | 'expense';
  amount: number;
  description: string;
  date: string;
  category?: string;
  paymentMethod?: PaymentMethod;
  cardId?: string;
  isPaid?: boolean;
  installmentCurrent?: number;
  installmentTotal?: number;
  installmentGroupId?: string;
  recurringId?: string;
  externalRef?: string;
  source?: 'manual' | 'ai' | 'import' | 'recurring' | 'receipt';
};

export type CreditCardItem = {
  id: string;
  name: string;
  limit: number;
  closingDay: number;
  dueDay: number;
  color: string;
  lastPaidMonth?: string;
};

export type CategoryBudget = {
  category: string;
  limit: number;
};

export type SavingsBox = {
  id: string;
  name: string;
  targetAmount: number;
  savedAmount: number;
  color?: string;
};

export type RecurringBill = {
  id: string;
  title: string;
  amount: number;
  type: 'income' | 'expense';
  category: string;
  dueDay: number;
  paymentMethod: PaymentMethod;
  cardId?: string;
};

export type Goal = {
  id: string;
  title: string;
  type: 'short' | 'long';
  completed: boolean;
};

export type UserProfile = {
  name: string;
  username?: string;
  email?: string;
  avatarLevel: number;
  streak: number;
  totalTasksCompleted: number;
  lastLoginDate: string;
  plan: 'base' | 'orbit' | 'nova' | 'infinite';
  plan_expires_at?: string;
  
  // New Evolux Data
  xp: number;
  unlockedAchievements: string[];
  unlockedCosmetics: string[];
  equippedCosmetics: Partial<Record<CosmeticType, string>>;
  isOnboarded?: boolean;
  role?: string;
  status?: string;
  phone?: string;
  id?: string;
  ai_personality?: string;
  onboardingProfile?: OnboardingProfile;
  onboardingDraft?: OnboardingDraft | null;
  notificationPreferences?: NotificationPreferences;
  hasSeenTutorial?: boolean;
  createdAt?: string;
};

interface AppState {
  profile: UserProfile | null;
  tasks: Task[];
  localNotifications: LocalNotificationItem[];
  readNotificationIds: string[];

  goals: Goal[];
  transactions: Transaction[];
  financeCards: CreditCardItem[];
  financeBudgets: CategoryBudget[];
  financeBoxes: SavingsBox[];
  financeRecurring: RecurringBill[];
  paidRecurringMonths: Record<string, string[]>;
  financePrivacyMode: boolean;

  premiumModalOpen: boolean;
  premiumModalMessage: string;
  login: (name: string, plan: UserProfile['plan']) => void;
  logout: () => void;
  completeOnboarding: (
    tasks: Task[],
    options?: {
      onboardingProfile?: OnboardingProfile;
      notificationPreferences?: NotificationPreferences;
      aiPersonality?: string;
      initialGoalTitle?: string;
    }
  ) => void;
  setLocalNotifications: (items: LocalNotificationItem[]) => void;
  addLocalNotification: (
    item: Omit<LocalNotificationItem, 'id' | 'created_at' | 'read'>
  ) => void;
  setReadNotificationIds: (ids: string[]) => void;
  markLocalNotificationRead: (id: string) => void;
  markRemoteNotificationRead: (id: string) => void;
  markAllNotificationsRead: (remoteIds?: string[]) => void;
  markAllLocalNotificationsRead: () => void;
  updateNotificationPreferences: (
    prefs: Partial<NotificationPreferences>
  ) => void;
  addTask: (taskData: Partial<Task>) => void;
  updateTask: (id: string, updates: Partial<Task>) => void;
  removeTask: (id: string) => void;
  addSubTask: (taskId: string, title: string) => void;
  logTaskFocusMinutes: (taskId: string, minutes: number) => void;
  rescheduleOverdueTasks: (targetDateStr: string) => number;
  updateTaskProgress: (id: string, amount: number) => void;
  toggleSubTask: (taskId: string, subTaskId: string) => void;
  toggleTask: (id: string) => void;
  addGoal: (title: string, type: 'short' | 'long') => void;
  toggleGoal: (id: string) => void;
  checkStreak: () => void;
  addXp: (amount: number) => void;
  equipCosmetic: (type: CosmeticType, id: string) => void;
  syncUnlockedProgression: (unlockedAchievements: string[], unlockedCosmetics: string[]) => void;
  setProfile: (profile: UserProfile | null) => void;
  updateProfile: (updates: Partial<UserProfile>) => void;
  markTutorialSeen: () => void;
  notificationPromptResolved: boolean;
  resolveNotificationPrompt: () => void;
  showPremiumModal: (message?: string) => void;
  hidePremiumModal: () => void;
  zoomLevel: number;
  hasAppliedMobileZoomDefault: boolean;
  setZoomLevel: (zoom: number) => void;
  isElderlyMode: boolean;
  toggleElderlyMode: () => void;
  setTasks: (tasks: Task[]) => void;

  setGoals: (goals: Goal[]) => void;
  setTransactions: (transactions: Transaction[]) => void;
  addTransaction: (tx: Transaction) => void;
  addTransactionsBatch: (txs: Transaction[]) => void;
  removeTransaction: (id: string) => void;
  toggleTransactionPaid: (id: string) => void;

  setFinanceCards: (cards: CreditCardItem[]) => void;
  addFinanceCard: (card: Omit<CreditCardItem, 'id'>) => void;
  removeFinanceCard: (id: string) => void;
  markCardMonthPaid: (cardId: string, monthKey: string) => void;

  setFinanceBudgets: (budgets: CategoryBudget[]) => void;
  upsertFinanceBudget: (category: string, limit: number) => void;
  removeFinanceBudget: (category: string) => void;

  setFinanceBoxes: (boxes: SavingsBox[]) => void;
  addFinanceBox: (box: Omit<SavingsBox, 'id'>) => void;
  updateFinanceBoxAmount: (id: string, delta: number) => void;
  removeFinanceBox: (id: string) => void;

  setFinanceRecurring: (bills: RecurringBill[]) => void;
  addFinanceRecurring: (bill: Omit<RecurringBill, 'id'>) => void;
  removeFinanceRecurring: (id: string) => void;
  setPaidRecurringMonths: (map: Record<string, string[]>) => void;
  confirmRecurringForMonth: (bill: RecurringBill, monthKey: string) => void;

  toggleFinancePrivacyMode: () => void;

}

export function getLocalDateStr(date: Date) {
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      profile: null,
      tasks: [],
      localNotifications: [],
      readNotificationIds: [],

      goals: [],
      transactions: [],
      financeCards: [],
      financeBudgets: [],
      financeBoxes: [],
      financeRecurring: [],
      paidRecurringMonths: {},
      financePrivacyMode: false,

      premiumModalOpen: false,
      premiumModalMessage: '',
      notificationPromptResolved: false,
      zoomLevel: 90,
      hasAppliedMobileZoomDefault: true,
      isElderlyMode: true,
      toggleElderlyMode: () => set((state) => ({ isElderlyMode: !state.isElderlyMode })),

      setTasks: (tasks) => {
        const seenIds = new Set<string>();
        const sanitizedTasks = (tasks || []).map((t) => {
          let id = t.id;
          if (!id || seenIds.has(id)) {
            id = `${id || 'task'}-${Math.random().toString(36).substr(2, 9)}`;
          }
          seenIds.add(id);
          return { ...t, id };
        });
        set({ tasks: sanitizedTasks });
      },
      setGoals: (goals) => {
        const seenIds = new Set<string>();
        const sanitizedGoals = (goals || []).map((g) => {
          let id = g.id;
          if (!id || seenIds.has(id)) {
            id = `${id || 'goal'}-${Math.random().toString(36).substr(2, 9)}`;
          }
          seenIds.add(id);
          return { ...g, id };
        });
        set({ goals: sanitizedGoals });
      },

      setZoomLevel: (zoom) => set({ zoomLevel: zoom, hasAppliedMobileZoomDefault: true }),

      showPremiumModal: (message = 'Essa funcionalidade é exclusiva para assinantes Premium. Faça um upgrade de plano para desbloquear.') => set({ premiumModalOpen: true, premiumModalMessage: message }),
      hidePremiumModal: () => set({ premiumModalOpen: false, premiumModalMessage: '' }),

      login: (name, plan) => {
        const today = getLocalDateStr(new Date());
        set({
          profile: {
            name,
            avatarLevel: 1,
            streak: 1,
            totalTasksCompleted: 0,
            lastLoginDate: today,
            plan,
            xp: 0,
            unlockedAchievements: [],
            unlockedCosmetics: ['aura_base', 'tex_carbon', 'part_none', 'eye_blue'],
            equippedCosmetics: {
              aura: 'aura_base',
              particula: 'part_none',
              armadura: 'tex_carbon',
              olhos: 'eye_blue',
            },
            isOnboarded: false,
            hasSeenTutorial: false,
          },
          notificationPromptResolved: false,
        });
      },


      
      setTransactions: (transactions) => set({ transactions }),
      addTransaction: (tx) => set((state) => ({ transactions: [tx, ...state.transactions] })),
      addTransactionsBatch: (txs) => set((state) => ({ transactions: [...txs, ...state.transactions] })),
      removeTransaction: (id) => set((state) => ({ transactions: state.transactions.filter(t => t.id !== id) })),
      toggleTransactionPaid: (id) => set((state) => ({
        transactions: state.transactions.map(t => t.id === id ? { ...t, isPaid: t.isPaid === false } : t)
      })),

      setFinanceCards: (financeCards) => set({ financeCards }),
      addFinanceCard: (card) => set((state) => ({
        financeCards: [...state.financeCards, { ...card, id: `card-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` }]
      })),
      removeFinanceCard: (id) => set((state) => ({
        financeCards: state.financeCards.filter(c => c.id !== id)
      })),
      markCardMonthPaid: (cardId, monthKey) => set((state) => ({
        financeCards: state.financeCards.map(c => c.id === cardId ? { ...c, lastPaidMonth: monthKey } : c),
        transactions: state.transactions.map(t =>
          t.cardId === cardId && t.date.startsWith(monthKey) ? { ...t, isPaid: true } : t
        )
      })),

      setFinanceBudgets: (financeBudgets) => set({ financeBudgets }),
      upsertFinanceBudget: (category, limit) => set((state) => {
        const exists = state.financeBudgets.some(b => b.category === category);
        return {
          financeBudgets: exists
            ? state.financeBudgets.map(b => b.category === category ? { ...b, limit } : b)
            : [...state.financeBudgets, { category, limit }]
        };
      }),
      removeFinanceBudget: (category) => set((state) => ({
        financeBudgets: state.financeBudgets.filter(b => b.category !== category)
      })),

      setFinanceBoxes: (financeBoxes) => set({ financeBoxes }),
      addFinanceBox: (box) => set((state) => ({
        financeBoxes: [...state.financeBoxes, { ...box, id: `box-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` }]
      })),
      updateFinanceBoxAmount: (id, delta) => set((state) => ({
        financeBoxes: state.financeBoxes.map(b =>
          b.id === id ? { ...b, savedAmount: Math.max(0, Number((b.savedAmount + delta).toFixed(2))) } : b
        )
      })),
      removeFinanceBox: (id) => set((state) => ({
        financeBoxes: state.financeBoxes.filter(b => b.id !== id)
      })),

      setFinanceRecurring: (financeRecurring) => set({ financeRecurring }),
      addFinanceRecurring: (bill) => set((state) => ({
        financeRecurring: [...state.financeRecurring, { ...bill, id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` }]
      })),
      removeFinanceRecurring: (id) => set((state) => ({
        financeRecurring: state.financeRecurring.filter(r => r.id !== id)
      })),
      setPaidRecurringMonths: (paidRecurringMonths) => set({ paidRecurringMonths }),
      confirmRecurringForMonth: (bill, monthKey) => set((state) => {
        const currentPaid = state.paidRecurringMonths[monthKey] || [];
        if (currentPaid.includes(bill.id)) return state;
        const pad = (n: number) => n.toString().padStart(2, '0');
        const safeDay = pad(Math.min(28, Math.max(1, bill.dueDay)));
        const newTx: Transaction = {
          id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          type: bill.type,
          amount: bill.amount,
          description: bill.title,
          date: `${monthKey}-${safeDay}`,
          category: bill.category,
          paymentMethod: bill.paymentMethod,
          cardId: bill.cardId,
          isPaid: true,
          recurringId: bill.id,
          source: 'recurring',
        };
        return {
          transactions: [newTx, ...state.transactions],
          paidRecurringMonths: {
            ...state.paidRecurringMonths,
            [monthKey]: [...currentPaid, bill.id]
          }
        };
      }),

      toggleFinancePrivacyMode: () => set((state) => ({ financePrivacyMode: !state.financePrivacyMode })),

      logout: () => set({
        profile: null,
        tasks: [],
        localNotifications: [],
        readNotificationIds: [],
        goals: [],
        transactions: [],
        financeCards: [],
        financeBudgets: [],
        financeBoxes: [],
        financeRecurring: [],
        paidRecurringMonths: {},
        notificationPromptResolved: false,
      }),

      setProfile: (profile) => set({ profile }),

      updateProfile: (updates) => set((state) => ({
        profile: state.profile ? { ...state.profile, ...updates } : null
      })),

      markTutorialSeen: () => set((state) => ({
        profile: state.profile ? { ...state.profile, hasSeenTutorial: true } : null
      })),

      resolveNotificationPrompt: () => set({ notificationPromptResolved: true }),

      setLocalNotifications: (localNotifications) =>
        set({ localNotifications: (localNotifications || []).slice(0, 25) }),

      addLocalNotification: (item) =>
        set((state) => ({
          localNotifications: [
            {
              ...item,
              id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              created_at: new Date().toISOString(),
              read: false,
            },
            ...state.localNotifications,
          ].slice(0, 25),
        })),

      setReadNotificationIds: (ids) =>
        set({
          readNotificationIds: Array.from(new Set((ids || []).filter(Boolean))).slice(-200),
        }),

      markLocalNotificationRead: (id) =>
        set((state) => ({
          localNotifications: state.localNotifications.map((n) =>
            n.id === id ? { ...n, read: true } : n
          ),
        })),

      markRemoteNotificationRead: (id) =>
        set((state) => {
          if (!id || state.readNotificationIds.includes(id)) return state;
          return {
            readNotificationIds: [...state.readNotificationIds, id].slice(-200),
          };
        }),

      markAllNotificationsRead: (remoteIds = []) =>
        set((state) => ({
          localNotifications: state.localNotifications.map((n) => ({
            ...n,
            read: true,
          })),
          readNotificationIds: Array.from(
            new Set([...state.readNotificationIds, ...(remoteIds || []).filter(Boolean)])
          ).slice(-200),
        })),

      markAllLocalNotificationsRead: () =>
        set((state) => ({
          localNotifications: state.localNotifications.map((n) => ({
            ...n,
            read: true,
          })),
        })),

      updateNotificationPreferences: (prefs) =>
        set((state) => {
          if (!state.profile) return state;
          const current = state.profile.notificationPreferences || {
            enabled: true,
            browserPermissionGranted: false,
            morningEnabled: true,
            morningTime: '07:30',
            focusOrWorkoutEnabled: true,
            focusOrWorkoutTime: '09:30',
            sleepEnabled: true,
            sleepTime: '22:00',
            lastTriggeredMap: {},
          };
          return {
            profile: {
              ...state.profile,
              notificationPreferences: {
                ...current,
                ...prefs,
              },
            },
          };
        }),

      completeOnboarding: (initialTasks, options) => set((state) => {
        const existingTitles = new Set(state.tasks.map((t) => t.title.trim().toLowerCase()));
        const uniqueNewTasks = (initialTasks || []).filter(
          (t) => !existingTitles.has(t.title.trim().toLowerCase())
        );

        let nextGoals = state.goals;
        const rawGoalTitle = options?.initialGoalTitle?.trim();
        if (rawGoalTitle) {
          const hasGoalAlready = state.goals.some(
            (g) => g.title.trim().toLowerCase() === rawGoalTitle.toLowerCase()
          );
          if (!hasGoalAlready) {
            nextGoals = [
              ...state.goals,
              {
                id: `goal-90d-${Date.now()}`,
                title: rawGoalTitle,
                type: 'long',
                completed: false,
              },
            ];
          }
        }

        return {
          profile: state.profile
            ? {
                ...state.profile,
                isOnboarded: true,
                ai_personality: options?.aiPersonality ?? state.profile.ai_personality,
                onboardingProfile:
                  options?.onboardingProfile ?? state.profile.onboardingProfile,
                onboardingDraft: undefined,
                notificationPreferences:
                  options?.notificationPreferences ??
                  state.profile.notificationPreferences,
                hasSeenTutorial: state.profile.hasSeenTutorial ?? false,
              }
            : null,
          tasks: [...state.tasks, ...uniqueNewTasks],
          goals: nextGoals,
        };
      }),

      checkStreak: () => {
        const { profile, tasks } = get();
        if (!profile) return;
        
        const today = getLocalDateStr(new Date());
        if (profile.lastLoginDate !== today) {
          const lastDate = new Date(profile.lastLoginDate);
          const currentDate = new Date(today);
          const diffTime = Math.abs(currentDate.getTime() - lastDate.getTime());
          const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
          
          let newStreak = profile.streak;
          if (diffDays === 1) {
            newStreak += 1;
          } else if (diffDays > 1) {
            newStreak = 1;
          }

          set({
            profile: {
              ...profile,
              streak: newStreak,
              lastLoginDate: today,
            },
            tasks: tasks.map(t => {
              if (t.isRecurring && t.recurrenceType !== 'after_completion') {
                const base = t.baseDate || t.date;
                if (base <= today) {
                  return {
                    ...t,
                    completed: false,
                    status: 'todo' as TaskStatusColumn,
                    currentAmount: 0,
                    date: today,
                    baseDate: base,
                    subTasks: t.subTasks?.map(st => ({ ...st, completed: false }))
                  };
                }
              }
              return t;
            })
          });
        }
      },

      equipCosmetic: (type, id) => set((state) => {
        if (!state.profile) return state;
        return {
          profile: {
            ...state.profile,
            equippedCosmetics: {
              ...state.profile.equippedCosmetics,
              [type]: id
            }
          }
        };
      }),

      syncUnlockedProgression: (unlockedAchievements, unlockedCosmetics) => set((state) => {
        if (!state.profile) return state;
        const prevAch = state.profile.unlockedAchievements || [];
        const prevCos = state.profile.unlockedCosmetics || [];
        const mergedAch = Array.from(new Set([...prevAch, ...unlockedAchievements]));
        const mergedCos = Array.from(new Set([...prevCos, ...unlockedCosmetics]));
        if (mergedAch.length === prevAch.length && mergedCos.length === prevCos.length) {
          return state;
        }
        return {
          profile: {
            ...state.profile,
            unlockedAchievements: mergedAch,
            unlockedCosmetics: mergedCos,
          },
        };
      }),

      toggleTask: (id) => set((state) => {
        let profileUpdate: Partial<UserProfile> = {};
        const todayStr = getLocalDateStr(new Date());
        const newTasks = state.tasks.map(t => {
          if (t.id === id) {
            const completed = !t.completed;
            if (state.profile && !t.subTasks?.length && !t.targetAmount) {
              const reward = t.xpReward || 10;
              const multiplier = 1 + Math.min(2, state.profile.streak / 10);
              const planMult = getUserEntitlements(state.profile).xpMultiplier;
              const totalGain = Math.floor(reward * multiplier * planMult);
              const xpChange = completed ? totalGain : -totalGain;
              const newXp = Math.max(0, state.profile.xp + xpChange);
              const newLevel = calculateAvatarLevel(newXp);
              const newTotal = state.profile.totalTasksCompleted + (completed ? 1 : -1);

              profileUpdate = {
                xp: newXp,
                avatarLevel: newLevel,
                totalTasksCompleted: Math.max(0, newTotal)
              };
            }

            // Recurrence based on completion ("N dias após eu concluir")
            if (completed && t.recurrenceType === 'after_completion') {
              const intervalDays = Math.max(1, t.recurrenceIntervalDays || 7);
              const nextDate = new Date();
              nextDate.setDate(nextDate.getDate() + intervalDays);
              const nextDateStr = getLocalDateStr(nextDate);
              return {
                ...t,
                completed: false,
                status: 'todo' as TaskStatusColumn,
                date: nextDateStr,
                baseDate: nextDateStr,
                completedAt: todayStr,
              };
            }

            return {
              ...t,
              completed,
              status: completed ? ('done' as TaskStatusColumn) : ('todo' as TaskStatusColumn),
              completedAt: completed ? todayStr : undefined,
            };
          }
          return t;
        });

        return {
          profile: state.profile ? { ...state.profile, ...profileUpdate } : state.profile,
          tasks: newTasks
        };
      }),

      updateTaskProgress: (id, amount) => set((state) => {
        let profileUpdate: Partial<UserProfile> = {};
        const newTasks = state.tasks.map(t => {
          if (t.id === id) {
            const newAmount = Math.max(0, Math.min((t.currentAmount || 0) + amount, t.targetAmount || 100));
            const completedNow = t.targetAmount ? newAmount >= t.targetAmount : t.completed;
            
            if (state.profile && completedNow && !t.completed) {
              const reward = t.xpReward || 10;
              const multiplier = 1 + Math.min(2, state.profile.streak / 10);
              const planMult = getUserEntitlements(state.profile).xpMultiplier;
              const newXp = Math.max(0, state.profile.xp + Math.floor(reward * multiplier * planMult));
              profileUpdate = {
                xp: newXp,
                avatarLevel: calculateAvatarLevel(newXp),
                totalTasksCompleted: state.profile.totalTasksCompleted + 1
              };
            }
            return { ...t, currentAmount: newAmount, completed: completedNow };
          }
          return t;
        });
        return {
          profile: state.profile ? { ...state.profile, ...profileUpdate } : state.profile,
          tasks: newTasks
        };
      }),

      toggleSubTask: (taskId, subTaskId) => set((state) => {
        let profileUpdate: Partial<UserProfile> = {};
        const newTasks = state.tasks.map(t => {
          if (t.id === taskId && t.subTasks) {
            const subTaskWasCompleted = t.subTasks.find(st => st.id === subTaskId)?.completed;
            const newSubTasks = t.subTasks.map(st => st.id === subTaskId ? { ...st, completed: !st.completed } : st);
            const allCompleted = newSubTasks.every(st => st.completed);
            
            if (state.profile) {
              const multiplier = 1 + Math.min(2, state.profile.streak / 10);
              const planMult = getUserEntitlements(state.profile).xpMultiplier;
              const subXp = Math.round(5 * planMult);
              let xpChange = subTaskWasCompleted ? -subXp : subXp;
              
              if (allCompleted && !t.completed) {
                const reward = t.xpReward || 10;
                xpChange += Math.floor(reward * multiplier * planMult);
              } else if (!allCompleted && t.completed) {
                const reward = t.xpReward || 10;
                xpChange -= Math.floor(reward * multiplier * planMult);
              }
              
              const newXp = Math.max(0, state.profile.xp + xpChange);
              profileUpdate = {
                xp: newXp,
                avatarLevel: calculateAvatarLevel(newXp),
                totalTasksCompleted: state.profile.totalTasksCompleted + (allCompleted && !t.completed ? 1 : (!allCompleted && t.completed ? -1 : 0))
              };
            }
            return { ...t, subTasks: newSubTasks, completed: allCompleted };
          }
          return t;
        });
        return {
          profile: state.profile ? { ...state.profile, ...profileUpdate } : state.profile,
          tasks: newTasks
        };
      }),

      addTask: (taskData) => {
        const today = getLocalDateStr(new Date());
        
        let calculatedReward = taskData.xpReward || 10;
        if (!taskData.xpReward) {
           switch(taskData.category) {
              case 'routine': calculatedReward = 15; break;
              case 'workout': calculatedReward = 100; break;
              case 'goal': 
              case 'long_term': calculatedReward = 50; break;
              case 'finance': calculatedReward = 20; break;
              default: calculatedReward = 10; break;
           }
        }

        const newTask: Task = {
          id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          title: taskData.title || 'Nova Missão',
          completed: false,
          date: taskData.isLongTerm ? 'long_term' : (taskData.date || today),
          baseDate: taskData.baseDate || (taskData.date && taskData.date !== 'inbox' ? taskData.date : today),
          category: taskData.category || 'custom',
          xpReward: calculatedReward,
          targetAmount: taskData.targetAmount,
          currentAmount: taskData.currentAmount || 0,
          unit: taskData.unit,
          subTasks: taskData.subTasks,
          isLongTerm: taskData.isLongTerm,
          isRecurring: taskData.isRecurring,
          recurrenceType: taskData.recurrenceType || (taskData.isRecurring ? 'daily' : 'none'),
          recurrenceWeekdays: taskData.recurrenceWeekdays,
          recurrenceMonthDay: taskData.recurrenceMonthDay,
          recurrenceIntervalDays: taskData.recurrenceIntervalDays,
          scheduledTime: taskData.scheduledTime,
          durationMinutes: taskData.durationMinutes,
          status: taskData.status || 'todo',
          priority: taskData.priority || 'medium',
          notes: taskData.notes,
          links: taskData.links,
          focusMinutesSpent: taskData.focusMinutesSpent || 0,
        };
        set((state) => ({ tasks: [...state.tasks, newTask] }));
      },

      updateTask: (id, updates) => set((state) => ({
        tasks: state.tasks.map(t => {
          if (t.id !== id) return t;
          const nextCompleted = updates.completed !== undefined ? updates.completed : (updates.status === 'done' ? true : updates.status === 'todo' || updates.status === 'doing' ? false : t.completed);
          const nextStatus = updates.status !== undefined ? updates.status : (updates.completed !== undefined ? (updates.completed ? 'done' : 'todo') : t.status);
          return {
            ...t,
            ...updates,
            completed: nextCompleted,
            status: nextStatus,
          };
        })
      })),

      removeTask: (id) => set((state) => ({
        tasks: state.tasks.filter(t => t.id !== id)
      })),

      addSubTask: (taskId, title) => set((state) => ({
        tasks: state.tasks.map(t => {
          if (t.id !== taskId || !title.trim()) return t;
          const current = t.subTasks || [];
          return {
            ...t,
            subTasks: [
              ...current,
              { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, title: title.trim(), completed: false }
            ]
          };
        })
      })),

      logTaskFocusMinutes: (taskId, minutes) => set((state) => {
        const safeMin = Math.max(0, Math.round(minutes));
        if (safeMin <= 0) return state;
        const planMult = state.profile ? getUserEntitlements(state.profile).xpMultiplier : 1;
        const gainedXp = Math.round(Math.min(30, safeMin) * planMult);
        const newXp = state.profile ? state.profile.xp + gainedXp : 0;
        return {
          tasks: state.tasks.map(t => t.id === taskId ? { ...t, focusMinutesSpent: (t.focusMinutesSpent || 0) + safeMin } : t),
          profile: state.profile ? {
            ...state.profile,
            xp: newXp,
            avatarLevel: calculateAvatarLevel(newXp),
          } : state.profile
        };
      }),

      rescheduleOverdueTasks: (targetDateStr) => {
        const todayStr = getLocalDateStr(new Date());
        let movedCount = 0;
        set((state) => ({
          tasks: state.tasks.map(t => {
            const isOverdue = !t.completed && !t.isLongTerm && !t.isRecurring && t.date !== 'inbox' && t.date < todayStr;
            if (!isOverdue) return t;
            movedCount += 1;
            return { ...t, date: targetDateStr };
          })
        }));
        return movedCount;
      },

      addGoal: (title, type) => set((state) => ({
        goals: [...state.goals, { id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`, title, type, completed: false }]
      })),

      toggleGoal: (id) => set((state) => {
        let profileUpdate: Partial<UserProfile> = {};
        const newGoals = state.goals.map(g => {
          if (g.id === id) {
             const wasCompleted = g.completed;
             if (state.profile) {
                const planMult = getUserEntitlements(state.profile).xpMultiplier;
                const goalXp = Math.round(200 * planMult);
                const xpChange = wasCompleted ? -goalXp : goalXp;
                const newXp = Math.max(0, state.profile.xp + xpChange);
                profileUpdate = {
                   xp: newXp,
                   avatarLevel: calculateAvatarLevel(newXp),
                };
             }
             return { ...g, completed: !wasCompleted };
          }
          return g;
        });

        return {
          profile: state.profile ? { ...state.profile, ...profileUpdate } : state.profile,
          goals: newGoals
        };
      }),

      addXp: (amount) => set((state) => {
        if (!state.profile) return state;
        const newXp = Math.max(0, state.profile.xp + amount);
        const newLevel = calculateAvatarLevel(newXp);
        return {
          profile: {
            ...state.profile,
            xp: newXp,
            avatarLevel: newLevel,
          }
        };
      })
    }),
    {
      name: 'evolux_storage',
      merge: (persistedState: any, currentState: AppState) => {
        if (!persistedState) return currentState;
        
        const seenTaskIds = new Set<string>();
        const sanitizedTasks = (persistedState.tasks || []).map((t: any) => {
          let id = t.id;
          if (!id || seenTaskIds.has(id)) {
            id = `${id || 'task'}-${Math.random().toString(36).substr(2, 9)}`;
          }
          seenTaskIds.add(id);
          
          // BACKFILL baseDate for older recurring tasks so they don't disappear from past days
          let baseDate = t.baseDate;
          if (t.isRecurring) {
             const parts = id.split('-');
             const timestamp = parseInt(parts[0]);
             if (!isNaN(timestamp) && timestamp > 1600000000000) {
                const d = new Date(timestamp);
                const pad = (n: number) => n.toString().padStart(2, '0');
                const realBaseDate = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
                
                const today = new Date();
                const todayStr = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
                const yesterday = new Date(Date.now() - 86400000);
                const yesterdayStr = `${yesterday.getFullYear()}-${pad(yesterday.getMonth() + 1)}-${pad(yesterday.getDate())}`;

                // If baseDate is missing, OR if it was corrupted by the previous backfill (set to today/yesterday while the task is actually older)
                if (!baseDate || (baseDate > realBaseDate && (baseDate === todayStr || baseDate === yesterdayStr))) {
                   baseDate = realBaseDate;
                }
             } else if (!baseDate) {
                baseDate = '2024-01-01'; // Default to old date to preserve history if timestamp parsing fails
             }
          }
          
          return { ...t, id, baseDate };
        });

        const seenGoalIds = new Set<string>();

        const sanitizedGoals = (persistedState.goals || []).map((g: any) => {
          let id = g.id;
          if (!id || seenGoalIds.has(id)) {
            id = `${id || 'goal'}-${Math.random().toString(36).substr(2, 9)}`;
          }
          seenGoalIds.add(id);
          return { ...g, id };
        });

        const sanitizedTransactions = persistedState.transactions || [];
        const sanitizedCards = persistedState.financeCards || [];
        const sanitizedBudgets = persistedState.financeBudgets || [];
        const sanitizedBoxes = persistedState.financeBoxes || [];
        const sanitizedRecurring = persistedState.financeRecurring || [];
        const sanitizedPaidMonths = persistedState.paidRecurringMonths || {};

        const shouldApplyDefaultMobileZoom =
          !persistedState.hasAppliedMobileZoomDefault &&
          (persistedState.zoomLevel === undefined || persistedState.zoomLevel === 100);

        return {
          ...currentState,

          ...persistedState,
          zoomLevel: shouldApplyDefaultMobileZoom ? 90 : (persistedState.zoomLevel ?? 90),
          hasAppliedMobileZoomDefault: true,
          tasks: sanitizedTasks,
          goals: sanitizedGoals,
          transactions: sanitizedTransactions,
          financeCards: sanitizedCards,
          financeBudgets: sanitizedBudgets,
          financeBoxes: sanitizedBoxes,
          financeRecurring: sanitizedRecurring,
          paidRecurringMonths: sanitizedPaidMonths,

        };
      }
    }
  )
);

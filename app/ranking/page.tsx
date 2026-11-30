'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAppStore } from '@/lib/store';
import { getUserEntitlements } from '@/lib/plans';
import { useWorkoutStore } from '@/lib/workoutStore';
import { useSystemStore } from '@/lib/systemStore';
import { FeatureDisabledState } from '@/components/FeatureDisabledState';
import { db } from '@/lib/firebase';
import { collection, getDocs, query, orderBy, limit } from 'firebase/firestore';
import { BottomNav } from '@/components/BottomNav';
import {
  Trophy,
  Flame,
  Star,
  Crown,
  Shield,
  Target,
  Lock,
  Gift,
  Eye,
  Sword,
  Cpu,
  Sparkles,
  KeyRound,
  X,
  Search,
  RefreshCw,
  ArrowUpRight,
  CheckCircle2,
  Info,
  Award,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Header } from '@/components/Header';
import {
  PLANET_MISSIONS,
  getRankTier,
  getRankFrameStyle,
  getPlanetTextureStyle,
  COSMETICS,
  ACHIEVEMENTS,
  calculateAvatarLevel,
  calculatePlanets,
  calculateEvoluxScore,
  buildEvoluxContext,
  isCosmeticUnlocked,
  getCosmeticProgress,
  CosmeticItem,
  CosmeticType,
} from '@/lib/evolux';
import { MiniCosmicAvatar } from '@/components/MiniCosmicAvatar';
import { AchievementsSection } from '@/components/ranking/AchievementsSection';
import { RewardDetailModal } from '@/components/ranking/RewardDetailModal';

interface LeaderboardUser {
  id: string;
  name: string;
  streak: number;
  xp: number;
  tasksCompleted: number;
  level: number;
  isMe: boolean;
  planets: number;
  badges: string[];
  aura: string;
  plan: string;
  score: number;
  cosmetics: CosmeticItem[];
}

const RANK_TIERS = [
  { minLevel: 1, maxLevel: 2, name: 'Desperto', color: 'text-neon-blue', frame: 'frame-bronze' },
  { minLevel: 3, maxLevel: 5, name: 'Constante', color: 'text-emerald-400', frame: 'frame-silver' },
  { minLevel: 6, maxLevel: 9, name: 'Focus', color: 'text-purple-400', frame: 'frame-gold' },
  { minLevel: 10, maxLevel: 14, name: 'Artífice', color: 'text-neon-pink', frame: 'frame-diamond' },
  { minLevel: 15, maxLevel: 24, name: 'Executor', color: 'text-orange-500', frame: 'frame-diamond' },
  { minLevel: 25, maxLevel: 39, name: 'Dominante', color: 'text-red-500', frame: 'frame-cosmic' },
  { minLevel: 40, maxLevel: Infinity, name: 'Transcendente', color: 'text-amber-500', frame: 'frame-transcendent' },
];

const COSMETIC_CATEGORIES: { id: 'todos' | CosmeticType; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'aura', label: 'Aura' },
  { id: 'coroa', label: 'Coroa' },
  { id: 'olhos', label: 'Olhos' },
  { id: 'armadura', label: 'Armadura' },
  { id: 'arma', label: 'Arma' },
  { id: 'satelite', label: 'Satélite' },
  { id: 'particula', label: 'Partícula' },
];

const SLOT_LABELS: Record<CosmeticType, string> = {
  aura: 'Aura',
  coroa: 'Coroa',
  olhos: 'Olhos',
  armadura: 'Armadura',
  arma: 'Arma',
  satelite: 'Satélite',
  particula: 'Partícula',
};

const RARITY_LABELS: Record<string, string> = {
  common: 'Comum',
  rare: 'Raro',
  epic: 'Épico',
  legendary: 'Lendário',
};

function renderSlotIcon(slot: CosmeticType, color?: string, size = 18) {
  const style = { color: color || '#ffffff' };
  switch (slot) {
    case 'aura':
      return <Sparkles size={size} style={style} />;
    case 'coroa':
      return <Crown size={size} style={style} />;
    case 'olhos':
      return <Eye size={size} style={style} />;
    case 'armadura':
      return <Shield size={size} style={style} />;
    case 'arma':
      return <Sword size={size} style={style} />;
    case 'satelite':
      return <Cpu size={size} style={style} />;
    case 'particula':
      return <Star size={size} style={style} />;
  }
}

export default function RankingPage() {
  const {
    profile,
    tasks,
    transactions,
    financeBoxes,
    equipCosmetic,
    syncUnlockedProgression,
    showPremiumModal,
  } = useAppStore();
  const { workoutHistory } = useWorkoutStore();
  const { features, loaded: systemLoaded } = useSystemStore();
  const entitlements = getUserEntitlements(profile);

  const [activeTab, setActiveTab] = useState<'meu_imperio' | 'global'>('meu_imperio');
  const [activeCosmeticTab, setActiveCosmeticTab] = useState<'todos' | CosmeticType>('todos');
  const [ownershipFilter, setOwnershipFilter] = useState<'todos' | 'desbloqueados' | 'equipados'>('todos');

  const [inspectUser, setInspectUser] = useState<LeaderboardUser | null>(null);
  const handleInspectUser = useCallback(
    (user: LeaderboardUser) => {
      if (!user.isMe && !entitlements.canInspectGlobalProfiles) {
        showPremiumModal(
          'A inspeção completa de perfis no Ranking Global é liberada a partir do Evolux Orbit (R$ 9/ano).'
        );
        return;
      }
      setInspectUser(user);
    },
    [entitlements.canInspectGlobalProfiles, showPremiumModal]
  );
  const [inspectCosmetic, setInspectCosmetic] = useState<CosmeticItem | null>(null);
  const [realUsers, setRealUsers] = useState<LeaderboardUser[]>([]);
  const [loadingGlobal, setLoadingGlobal] = useState(false);
  const [globalError, setGlobalError] = useState<'none' | 'private' | 'error'>('none');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'score' | 'streak' | 'xp' | 'tasks'>('score');

  const fetchRealUsers = useCallback(async () => {
    setLoadingGlobal(true);
    setGlobalError('none');
    try {
      const q = query(collection(db, 'profiles'), orderBy('xp', 'desc'), limit(50));
      const snapshot = await getDocs(q);
      const mapped: LeaderboardUser[] = snapshot.docs.map((docSnap) => {
        const p = docSnap.data() as Record<string, any>;
        const equippedObj = (p.equipped_cosmetics || {}) as Record<string, unknown>;
        const equippedIds = Object.values(equippedObj).filter((v): v is string => typeof v === 'string' && v.length > 0);
        const equippedCosmeticsList = COSMETICS.filter((c) => equippedIds.includes(c.id));
        const cosmeticAura = equippedCosmeticsList.find((c) => c.type === 'aura');

        const userXp = Number(p.xp || 0);
        const userStreak = Number(p.streak || 0);
        const userTasks = Number(p.total_tasks_completed || 0);
        const userLevel = Number(p.avatar_level || calculateAvatarLevel(userXp));

        return {
          id: docSnap.id,
          name: p.name || p.username || 'Explorador',
          streak: userStreak,
          xp: userXp,
          tasksCompleted: userTasks,
          level: userLevel,
          isMe: docSnap.id === profile?.id,
          planets: calculatePlanets(userStreak),
          badges:
            userLevel >= 11
              ? ['epic', 'legendary']
              : userLevel >= 5
                ? ['rare', 'epic']
                : userLevel >= 3
                  ? ['rare']
                  : [],
          aura: cosmeticAura?.color || 'rgba(0,240,255,0.25)',
          plan: (equippedObj.plan as string) || p.plan || 'base',
          score: calculateEvoluxScore(userStreak, userXp, userTasks),
          cosmetics: equippedCosmeticsList,
        };
      });
      setRealUsers(mapped);
    } catch (err: any) {
      if (err?.code === 'permission-denied') {
        setGlobalError('private');
      } else {
        setGlobalError('error');
      }
    } finally {
      setLoadingGlobal(false);
    }
  }, [profile?.id]);

  useEffect(() => {
    if (activeTab !== 'global') return;
    const timer = setTimeout(() => {
      void fetchRealUsers();
    }, 0);
    return () => clearTimeout(timer);
  }, [activeTab, fetchRealUsers]);

  const evalCtx = useMemo(
    () =>
      buildEvoluxContext({
        profile,
        tasks,
        transactions,
        financeBoxes,
        workoutHistory,
      }),
    [profile, tasks, transactions, financeBoxes, workoutHistory]
  );

  const unlockedAchievementIds = useMemo(
    () => ACHIEVEMENTS.filter((ach) => ach.requirement(evalCtx)).map((ach) => ach.id),
    [evalCtx]
  );

  const unlockedCosmeticSet = useMemo(() => {
    const set = new Set<string>();
    for (const c of COSMETICS) {
      if (isCosmeticUnlocked(c, evalCtx)) {
        set.add(c.id);
      }
    }
    return set;
  }, [evalCtx]);

  useEffect(() => {
    if (!profile) return;
    syncUnlockedProgression(unlockedAchievementIds, Array.from(unlockedCosmeticSet));
  }, [profile, unlockedAchievementIds, unlockedCosmeticSet, syncUnlockedProgression]);

  const equippedCosmetics = useMemo(() => {
    if (!profile?.equippedCosmetics) return [];
    const values = Object.values(profile.equippedCosmetics);
    return COSMETICS.filter((c) => values.includes(c.id));
  }, [profile]);

  const filteredCosmetics = useMemo(() => {
    return COSMETICS.filter((c) => {
      if (activeCosmeticTab !== 'todos' && c.type !== activeCosmeticTab) return false;
      const isUnlocked = unlockedCosmeticSet.has(c.id);
      const isEquipped = profile?.equippedCosmetics?.[c.type] === c.id;
      if (ownershipFilter === 'desbloqueados' && !isUnlocked) return false;
      if (ownershipFilter === 'equipados' && !isEquipped) return false;
      return true;
    });
  }, [activeCosmeticTab, ownershipFilter, unlockedCosmeticSet, profile]);

  const myStrictLevel = profile ? Math.max(1, profile.avatarLevel || calculateAvatarLevel(profile.xp || 0)) : 1;
  const myStreak = profile?.streak || 0;
  const myXp = profile?.xp || 0;
  const myTasks = profile?.totalTasksCompleted || 0;
  const myPlanets = calculatePlanets(myStreak);
  const myScore = calculateEvoluxScore(myStreak, myXp, myTasks);
  const myRank = getRankTier(myStrictLevel);
  const myAuraColor = equippedCosmetics.find((c) => c.type === 'aura')?.color || 'rgba(0,240,255,0.25)';

  const myBadges = useMemo(() => {
    if (myStrictLevel >= 11) return ['epic', 'legendary'];
    if (myStrictLevel >= 5) return ['rare', 'epic'];
    if (myStrictLevel >= 3) return ['rare'];
    return [];
  }, [myStrictLevel]);

  const allUsers = useMemo(() => {
    if (!profile) return [];
    const meEntry: LeaderboardUser = {
      id: profile.id || 'local-user',
      name: profile.name,
      streak: myStreak,
      xp: myXp,
      tasksCompleted: myTasks,
      level: myStrictLevel,
      isMe: true,
      planets: myPlanets,
      badges: myBadges,
      aura: myAuraColor,
      score: myScore,
      plan: profile.plan || 'base',
      cosmetics: equippedCosmetics,
    };

    const otherUsers = realUsers.filter((u) => u.id !== profile.id);
    const merged = [...otherUsers, meEntry];

    merged.sort((a, b) => {
      if (sortBy === 'streak') return b.streak - a.streak || b.score - a.score;
      if (sortBy === 'xp') return b.xp - a.xp || b.score - a.score;
      if (sortBy === 'tasks') return b.tasksCompleted - a.tasksCompleted || b.score - a.score;
      return b.score - a.score;
    });

    return merged;
  }, [profile, realUsers, myStreak, myXp, myTasks, myStrictLevel, myPlanets, myBadges, myAuraColor, myScore, equippedCosmetics, sortBy]);

  const displayedUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allUsers;
    return allUsers.filter((u) => u.name.toLowerCase().includes(q));
  }, [allUsers, searchQuery]);

  if (!profile) return null;

  // Progress calculations
  const currentLevelMinXp = Math.pow(myStrictLevel - 1, 2) * 50;
  const nextLevelMinXp = Math.pow(myStrictLevel, 2) * 50;
  const xpProgress = Math.max(
    0,
    Math.min(100, ((myXp - currentLevelMinXp) / Math.max(1, nextLevelMinXp - currentLevelMinXp)) * 100)
  );

  const currentTierIndex = RANK_TIERS.findIndex(
    (t) => myStrictLevel >= t.minLevel && myStrictLevel <= t.maxLevel
  );
  const nextTier = currentTierIndex >= 0 ? RANK_TIERS[currentTierIndex + 1] : undefined;
  const nextTierXpTarget = nextTier ? Math.pow(nextTier.minLevel - 1, 2) * 50 : nextLevelMinXp;
  const currentTierXpBase =
    currentTierIndex >= 0 ? Math.pow(RANK_TIERS[currentTierIndex].minLevel - 1, 2) * 50 : 0;
  const tierProgress = nextTier
    ? Math.max(0, Math.min(100, ((myXp - currentTierXpBase) / Math.max(1, nextTierXpTarget - currentTierXpBase)) * 100))
    : 100;

  const nextPlanet = PLANET_MISSIONS.find((p) => myStreak < p.streakReq);
  const prevPlanetReq =
    nextPlanet && PLANET_MISSIONS.indexOf(nextPlanet) > 0
      ? PLANET_MISSIONS[PLANET_MISSIONS.indexOf(nextPlanet) - 1].streakReq
      : 0;
  const nextPlanetProgress = nextPlanet
    ? Math.max(0, Math.min(100, ((myStreak - prevPlanetReq) / Math.max(1, nextPlanet.streakReq - prevPlanetReq)) * 100))
    : 100;

  const myGlobalPosition = allUsers.findIndex((u) => u.isMe) + 1;
  const showPodium = !loadingGlobal && displayedUsers.length >= 2 && searchQuery.trim() === '';

  return (
    <div className="min-h-[100dvh] bg-background pb-safe-nav overflow-x-clip relative">
      <Header title="Hub Global" subtitle="Domínio cósmico, loadout e supremacia." />

      {/* Subtle top ambience */}
      <div className="absolute top-0 right-0 w-[460px] h-[460px] bg-neon-purple/5 blur-[120px] rounded-full pointer-events-none" />

      {/* Top Navigation Switch */}
      <div data-tour="ranking-switch" className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 relative z-20 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex bg-surface border border-surface-light rounded-2xl p-1 w-full sm:w-auto sm:min-w-[320px]">
          <button
            type="button"
            onClick={() => setActiveTab('meu_imperio')}
            className={`flex-1 py-2.5 px-4 text-xs font-bold uppercase tracking-wider rounded-xl transition-all flex items-center justify-center gap-2 whitespace-nowrap shrink-0 min-h-[44px] ${
              activeTab === 'meu_imperio'
                ? 'bg-neon-purple text-white shadow-[0_0_16px_rgba(157,0,255,0.35)]'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            <Star size={15} /> Meu Império
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('global')}
            className={`flex-1 py-2.5 px-4 text-xs font-bold uppercase tracking-wider rounded-xl transition-all flex items-center justify-center gap-2 whitespace-nowrap shrink-0 min-h-[44px] ${
              activeTab === 'global'
                ? 'bg-neon-blue text-black shadow-[0_0_16px_rgba(0,240,255,0.35)]'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            <Trophy size={15} /> Supremacia
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/avatar"
            className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-surface border border-surface-light hover:border-neon-purple/40 text-xs font-semibold text-text-primary flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
          >
            Avatar Completo <ArrowUpRight size={14} className="text-neon-purple" />
          </Link>
          <Link
            to="/tasks"
            className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-surface border border-surface-light hover:border-neon-blue/40 text-xs font-semibold text-text-primary flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
          >
            Ganhar XP <Target size={14} className="text-neon-blue" />
          </Link>
        </div>
      </div>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 space-y-8 relative z-10">
        <AnimatePresence mode="wait">
          {/* TAB 1: MEU IMPÉRIO */}
          {activeTab === 'meu_imperio' && (
            <motion.div
              key="tab-meu_imperio"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="space-y-8"
            >
              {/* Quick Section Jump Bar */}
              <div className="flex gap-2 overflow-x-auto sm:flex-wrap hide-scrollbar">
                {[
                  { id: 'sistema-solar', label: 'Sistema Solar' },
                  { id: 'armario', label: 'Equipamento' },
                  { id: 'armazem', label: 'Armazém' },
                  { id: 'conquistas', label: `Conquistas (${unlockedAchievementIds.length}/${ACHIEVEMENTS.length})` },
                ].map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() =>
                      document.getElementById(sec.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                    }
                    className="px-3.5 py-2 rounded-xl bg-surface border border-surface-light hover:border-neon-blue/40 text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
                  >
                    {sec.label}
                  </button>
                ))}
              </div>

              {/* HERO COMMAND BANNER */}
              <section data-tour="ranking-hero" className="bg-surface/80 border border-surface-light rounded-3xl p-5 sm:p-7 relative overflow-hidden">
                <div
                  className="absolute -top-24 -left-24 w-72 h-72 rounded-full blur-[90px] opacity-25 pointer-events-none"
                  style={{ backgroundColor: myAuraColor }}
                />

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center relative z-10">
                  {/* Avatar Column */}
                  <div className="lg:col-span-5 flex flex-col items-center justify-center pt-16 pb-6">
                    <div className="relative flex flex-col items-center">
                      <MiniCosmicAvatar
                        streak={myStreak}
                        auraColor={myAuraColor}
                        size={148}
                        cosmetics={equippedCosmetics}
                      />

                      <div className="mt-8 bg-background/90 border border-surface-light px-5 py-2 rounded-full shadow-lg flex items-center gap-2.5 whitespace-nowrap">
                        <Star size={15} className={myRank.color} />
                        <span className="text-sm font-bold text-text-primary">{profile.name}</span>
                        <span className="text-xs text-text-secondary font-mono tabular-nums">
                          NVL {myStrictLevel}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Metrics & Progression Column */}
                  <div className="lg:col-span-7 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-surface-light pb-4">
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-widest text-text-secondary block mb-1">
                          Poder Evolux
                        </span>
                        <div className="flex items-baseline gap-3">
                          <span className="text-4xl sm:text-5xl font-black font-display tracking-tight text-text-primary tabular-nums">
                            {myScore.toLocaleString('pt-BR')}
                          </span>
                          <span className={`text-xs font-bold uppercase tracking-wider ${myRank.color}`}>
                            Classe {myRank.name}
                          </span>
                        </div>
                        <p className="text-[11px] text-text-secondary mt-1 font-mono tabular-nums">
                          (Streak × 50) + XP ({myXp.toLocaleString('pt-BR')}) + (Missões × 10)
                        </p>
                      </div>
                    </div>

                    {/* 4 Core KPI Tiles */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="bg-background/70 border border-surface-light rounded-2xl p-3.5">
                        <span className="text-[10px] uppercase tracking-wider text-text-secondary block mb-1">
                          Streak
                        </span>
                        <span className="text-xl font-bold text-amber-400 flex items-center gap-1.5 font-mono tabular-nums">
                          <Flame size={16} /> {myStreak}d
                        </span>
                      </div>
                      <div className="bg-background/70 border border-surface-light rounded-2xl p-3.5">
                        <span className="text-[10px] uppercase tracking-wider text-text-secondary block mb-1">
                          Missões
                        </span>
                        <span className="text-xl font-bold text-neon-purple flex items-center gap-1.5 font-mono tabular-nums">
                          <Target size={16} /> {myTasks}
                        </span>
                      </div>
                      <div className="bg-background/70 border border-surface-light rounded-2xl p-3.5">
                        <span className="text-[10px] uppercase tracking-wider text-text-secondary block mb-1">
                          Planetas
                        </span>
                        <span className="text-xl font-bold text-neon-blue font-mono tabular-nums">
                          {myPlanets}
                          <span className="text-xs font-normal text-text-secondary">/{PLANET_MISSIONS.length}</span>
                        </span>
                      </div>
                      <div className="bg-background/70 border border-surface-light rounded-2xl p-3.5">
                        <span className="text-[10px] uppercase tracking-wider text-text-secondary block mb-1">
                          Cosméticos
                        </span>
                        <span className="text-xl font-bold text-text-primary font-mono tabular-nums">
                          {unlockedCosmeticSet.size}
                          <span className="text-xs font-normal text-text-secondary">/{COSMETICS.length}</span>
                        </span>
                      </div>
                    </div>

                    {/* Dual Progress Bars */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Rank / XP Progress */}
                      <div className="bg-background/50 border border-surface-light rounded-2xl p-3.5 space-y-2">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-text-primary">
                            {nextTier ? `Próxima patente: ${nextTier.name}` : 'Patente Máxima'}
                          </span>
                          <span className="font-mono tabular-nums text-text-secondary">
                            {nextTier ? `Nvl ${nextTier.minLevel}` : `Nvl ${myStrictLevel}`}
                          </span>
                        </div>
                        <div className="h-2 w-full bg-surface-light rounded-full overflow-hidden">
                          <div
                            className="h-full bg-neon-purple rounded-full transition-all duration-500"
                            style={{ width: `${nextTier ? tierProgress : xpProgress}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-text-secondary tabular-nums">
                          {nextTier
                            ? `Faltam ${Math.max(0, nextTierXpTarget - myXp).toLocaleString('pt-BR')} XP para ${nextTier.name}`
                            : `Próximo nível em ${Math.max(0, nextLevelMinXp - myXp).toLocaleString('pt-BR')} XP`}
                        </p>
                      </div>

                      {/* Next Planet Progress */}
                      <div className="bg-background/50 border border-surface-light rounded-2xl p-3.5 space-y-2">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-text-primary">
                            {nextPlanet ? `Próximo planeta: ${nextPlanet.name}` : 'Sistema Solar Completo'}
                          </span>
                          <span className="font-mono tabular-nums text-amber-400">
                            {nextPlanet ? `${myStreak}/${nextPlanet.streakReq}d` : '100%'}
                          </span>
                        </div>
                        <div className="h-2 w-full bg-surface-light rounded-full overflow-hidden">
                          <div
                            className="h-full bg-amber-500 rounded-full transition-all duration-500"
                            style={{ width: `${nextPlanetProgress}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-text-secondary tabular-nums">
                          {nextPlanet
                            ? `Faltam ${Math.max(0, nextPlanet.streakReq - myStreak)} dia(s) de streak`
                            : 'Todos os 11 mundos foram dominados.'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* SISTEMA SOLAR (PLANETAS) */}
              <section id="sistema-solar" data-tour="ranking-solar" className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <Crown size={18} className="text-amber-500 shrink-0" />
                    <div>
                      <h2 className="text-base font-bold text-text-primary uppercase tracking-wider">
                        Sistema Solar
                      </h2>
                      <p className="text-xs text-text-secondary">
                        Expanda seu domínio mantendo a sequência diária ativa.
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-text-secondary bg-surface border border-surface-light px-3 py-1.5 rounded-xl self-start sm:self-auto">
                    {myPlanets} de {PLANET_MISSIONS.length} conquistados
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {PLANET_MISSIONS.map((planet, i) => {
                    const isUnlocked = myStreak >= planet.streakReq;
                    const planetPct = Math.min(100, Math.round((myStreak / planet.streakReq) * 100));

                    return (
                      <motion.div
                        key={planet.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.03 }}
                        className={`relative overflow-hidden p-4 rounded-2xl border flex items-center gap-4 transition-colors ${
                          isUnlocked
                            ? 'bg-surface border-surface-light hover:border-text-primary/20'
                            : 'bg-surface/40 border-surface-light/60'
                        }`}
                      >
                        {isUnlocked && (
                          <div
                            className="absolute top-0 right-0 w-24 h-24 blur-[44px] pointer-events-none opacity-20"
                            style={{ backgroundColor: planet.color }}
                          />
                        )}

                        {/* Spherical Planet Visual */}
                        <div className="w-14 h-14 rounded-full relative shrink-0 flex items-center justify-center">
                          {!isUnlocked && <Lock size={16} className="text-text-secondary relative z-30" />}
                          {isUnlocked && (
                            <div
                              className="absolute inset-0 rounded-full blur-[8px] opacity-55"
                              style={{ backgroundColor: planet.color }}
                            />
                          )}
                          <div
                            className={`absolute ${isUnlocked ? 'inset-0.5' : 'inset-0'} rounded-full overflow-hidden flex items-center justify-center`}
                            style={{
                              backgroundColor: isUnlocked ? planet.color : '#1b1d24',
                              boxShadow: isUnlocked
                                ? `inset -5px -5px 10px rgba(0,0,0,0.8), inset 2px 2px 6px rgba(255,255,255,0.45), 0 0 12px ${planet.color}`
                                : 'inset -2px -2px 8px rgba(0,0,0,0.8)',
                            }}
                          >
                            {isUnlocked && (
                              <>
                                <div
                                  className="absolute inset-0 opacity-70"
                                  style={{
                                    background:
                                      'radial-gradient(circle at 30% 30%, transparent 30%, rgba(0,0,0,0.9) 90%)',
                                  }}
                                />
                                <div
                                  className="absolute inset-0 opacity-50 mix-blend-overlay"
                                  style={getPlanetTextureStyle(planet.name)}
                                />
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex-1 min-w-0 z-10 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="font-bold text-sm text-text-primary truncate">{planet.name}</h3>
                            <span
                              className={`text-[11px] font-mono tabular-nums shrink-0 ${
                                isUnlocked ? 'text-amber-400 font-semibold' : 'text-text-secondary'
                              }`}
                            >
                              {planet.streakReq}d
                            </span>
                          </div>

                          {isUnlocked ? (
                            <>
                              <p className="text-[11px] text-text-secondary truncate">{planet.atmosphere}</p>
                              <p className="text-xs text-text-primary/90 italic leading-snug">
                                &ldquo;{planet.earnedPhrase}&rdquo;
                              </p>
                            </>
                          ) : (
                            <>
                              <div className="h-1.5 w-full bg-background rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-text-secondary/50 rounded-full"
                                  style={{ width: `${planetPct}%` }}
                                />
                              </div>
                              <p className="text-[11px] text-text-secondary tabular-nums">
                                Progresso: {myStreak}/{planet.streakReq} dias de streak
                              </p>
                            </>
                          )}
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </section>

              {/* EQUIPAMENTO ATUAL (LOADOUT INTERATIVO) */}
              <section id="armario" data-tour="ranking-loadout" className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <Shield size={18} className="text-neon-blue shrink-0" />
                    <div>
                      <h2 className="text-base font-bold text-text-primary uppercase tracking-wider">
                        Equipamento Atual
                      </h2>
                      <p className="text-xs text-text-secondary">
                        Toque em qualquer slot para filtrar o armazém abaixo.
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-text-secondary">
                    {equippedCosmetics.length}/7 slots ativos
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                  {(Object.keys(SLOT_LABELS) as CosmeticType[]).map((slot) => {
                    const equippedItem = equippedCosmetics.find((c) => c.type === slot);
                    const isSelectedCategory = activeCosmeticTab === slot;

                    return (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => setActiveCosmeticTab(isSelectedCategory ? 'todos' : slot)}
                        className={`p-3 rounded-2xl border flex flex-col items-center justify-center text-center transition-all min-h-[104px] ${
                          isSelectedCategory
                            ? 'bg-neon-blue/10 border-neon-blue'
                            : 'bg-surface border-surface-light hover:border-text-primary/25'
                        }`}
                      >
                        <span className="text-[10px] font-bold text-text-secondary uppercase tracking-wider mb-2">
                          {SLOT_LABELS[slot]}
                        </span>
                        <div
                          className="w-10 h-10 rounded-xl bg-background border flex items-center justify-center mb-2"
                          style={{
                            borderColor: equippedItem
                              ? equippedItem.color || 'rgba(0,240,255,0.4)'
                              : 'rgba(148,163,184,0.2)',
                          }}
                        >
                          {equippedItem ? (
                            renderSlotIcon(slot, equippedItem.color || '#00f0ff', 18)
                          ) : (
                            <div className="w-2 h-2 bg-text-secondary/30 rounded-full" />
                          )}
                        </div>
                        <span
                          className={`text-[11px] font-semibold truncate w-full ${
                            equippedItem ? 'text-text-primary' : 'text-text-secondary'
                          }`}
                        >
                          {equippedItem ? equippedItem.name : 'Vazio'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* ARMAZÉM EVOLUX */}
              <section id="armazem" className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Gift size={18} className="text-neon-purple shrink-0" />
                    <div>
                      <h2 className="text-base font-bold text-text-primary uppercase tracking-wider">
                        Armazém Evolux
                      </h2>
                      <p className="text-xs text-text-secondary">
                        Colete recompensas por metas e equipe instantaneamente no avatar.
                      </p>
                    </div>
                  </div>

                  {/* Ownership Filter */}
                  <div className="flex bg-surface border border-surface-light rounded-xl p-1 self-start sm:self-auto">
                    {(
                      [
                        { id: 'todos', label: 'Todos' },
                        { id: 'desbloqueados', label: 'Desbloqueados' },
                        { id: 'equipados', label: 'Equipados' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setOwnershipFilter(opt.id)}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          ownershipFilter === opt.id
                            ? 'bg-surface-light text-text-primary'
                            : 'text-text-secondary hover:text-text-primary'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Category Filter Tabs */}
                <div className="flex gap-2 overflow-x-auto sm:flex-wrap pb-1 hide-scrollbar">
                  {COSMETIC_CATEGORIES.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveCosmeticTab(tab.id)}
                      className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors border min-h-[40px] ${
                        activeCosmeticTab === tab.id
                          ? 'bg-text-primary text-background border-text-primary'
                          : 'bg-surface border-surface-light text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {filteredCosmetics.length === 0 ? (
                  <div className="bg-surface/50 border border-surface-light rounded-2xl p-8 text-center space-y-2">
                    <p className="text-sm font-semibold text-text-primary">Nenhum cosmético neste filtro</p>
                    <p className="text-xs text-text-secondary">
                      Altere a categoria ou o filtro de posse para visualizar os itens disponíveis.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredCosmetics.map((cosmetic) => {
                      const unlocked = unlockedCosmeticSet.has(cosmetic.id);
                      const isEquipped = profile.equippedCosmetics?.[cosmetic.type] === cosmetic.id;
                      const prog = getCosmeticProgress(cosmetic, evalCtx);
                      const pct = unlocked
                        ? 100
                        : prog && prog.target > 0
                          ? Math.min(99, Math.round((prog.current / prog.target) * 100))
                          : 0;

                      const isLegendary = cosmetic.rarity === 'legendary';
                      const isEpic = cosmetic.rarity === 'epic';
                      const isRare = cosmetic.rarity === 'rare';

                      const accentHex = isLegendary
                        ? '#f59e0b'
                        : isEpic
                          ? '#a855f7'
                          : isRare
                            ? '#00f0ff'
                            : '#64748b';

                      const cardBorderClass = isEquipped
                        ? 'border-neon-blue bg-neon-blue/5'
                        : isLegendary
                          ? 'border-amber-500/40 bg-surface'
                          : isEpic
                            ? 'border-purple-500/40 bg-surface'
                            : isRare
                              ? 'border-neon-blue/35 bg-surface'
                              : 'border-surface-light bg-surface';

                      return (
                        <div
                          key={cosmetic.id}
                          className={`p-4 rounded-2xl border flex flex-col justify-between relative overflow-hidden transition-colors ${cardBorderClass} ${
                            !unlocked ? 'opacity-85' : ''
                          }`}
                        >
                          {/* Top rarity bar */}
                          <div
                            className={`absolute top-0 left-0 w-full h-1 ${!unlocked ? 'opacity-40' : ''}`}
                            style={{ backgroundColor: accentHex }}
                          />

                          <div>
                            <div className="flex items-start gap-3.5">
                              {/* Preview Icon Box */}
                              <div
                                className={`w-14 h-14 rounded-xl shrink-0 flex items-center justify-center bg-background border ${
                                  !unlocked ? 'grayscale opacity-70' : ''
                                }`}
                                style={{ borderColor: `${accentHex}55` }}
                              >
                                {renderSlotIcon(cosmetic.type, cosmetic.color || accentHex, 24)}
                              </div>

                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-2 mb-1">
                                  <span
                                    className={`text-[10px] font-bold uppercase tracking-wider ${
                                      isLegendary
                                        ? 'text-amber-400'
                                        : isEpic
                                          ? 'text-purple-400'
                                          : isRare
                                            ? 'text-neon-blue'
                                            : 'text-text-secondary'
                                    }`}
                                  >
                                    {RARITY_LABELS[cosmetic.rarity] || cosmetic.rarity} ·{' '}
                                    {SLOT_LABELS[cosmetic.type]}
                                  </span>

                                  {isEquipped ? (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-neon-blue shrink-0">
                                      <CheckCircle2 size={12} /> Equipado
                                    </span>
                                  ) : unlocked ? (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400 shrink-0">
                                      <CheckCircle2 size={12} /> Liberado
                                    </span>
                                  ) : (
                                    <Lock size={14} className="text-text-secondary shrink-0" />
                                  )}
                                </div>

                                <h3 className="text-sm font-bold text-text-primary truncate">{cosmetic.name}</h3>
                                {cosmetic.description && (
                                  <p className="text-xs text-text-secondary mt-1 line-clamp-2">
                                    {cosmetic.description}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="mt-3 pt-3 border-t border-surface-light space-y-2.5">
                              {unlocked ? (
                                <p className="text-xs text-text-primary/90 italic leading-relaxed">
                                  &ldquo;{cosmetic.earnedPhrase}&rdquo;
                                </p>
                              ) : (
                                prog && (
                                  <div className="space-y-1">
                                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-text-secondary">
                                      <span>Progresso</span>
                                      <span>
                                        {prog.current.toLocaleString('pt-BR')} /{' '}
                                        {prog.target.toLocaleString('pt-BR')} {prog.unit}
                                      </span>
                                    </div>
                                    <div className="h-1.5 w-full bg-background rounded-full overflow-hidden">
                                      <div
                                        className="h-full bg-neon-blue rounded-full transition-all duration-300"
                                        style={{ width: `${pct}%` }}
                                      />
                                    </div>
                                  </div>
                                )
                              )}

                              <p className="text-[11px] text-text-secondary flex items-center gap-1.5">
                                <KeyRound size={12} className="text-neon-blue shrink-0" />
                                <span className="truncate">{cosmetic.requirements.join(' · ')}</span>
                              </p>
                            </div>
                          </div>

                          <div className="mt-4 flex items-center gap-2">
                            {unlocked && (
                              <button
                                type="button"
                                onClick={() => equipCosmetic(cosmetic.type, isEquipped ? '' : cosmetic.id)}
                                className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors min-h-[42px] whitespace-nowrap ${
                                  isEquipped
                                    ? 'bg-background border border-surface-light text-text-primary hover:bg-surface-light'
                                    : 'bg-neon-blue text-black hover:bg-neon-blue/90'
                                }`}
                              >
                                {isEquipped ? 'Desequipar' : 'Equipar'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setInspectCosmetic(cosmetic)}
                              className={`${
                                unlocked ? 'px-3.5' : 'w-full'
                              } py-2.5 rounded-xl bg-background border border-surface-light hover:border-text-primary/25 text-xs font-semibold text-text-primary transition-colors min-h-[42px] whitespace-nowrap`}
                            >
                              {unlocked ? 'Detalhes' : 'Ver requisitos'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* NOVA SEÇÃO: CONQUISTAS EVOLUX */}
              <AchievementsSection
                evalCtx={evalCtx}
                onInspectCosmetic={(item) => setInspectCosmetic(item)}
              />
            </motion.div>
          )}

          {/* TAB 2: SUPREMACIA (GLOBAL) */}
          {activeTab === 'global' && (
            <motion.div
              key="tab-global"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="space-y-6"
            >
              {systemLoaded && !features.social_feed ? (
                <FeatureDisabledState
                  title="Ranking Social Desativado"
                  description="A classificação global e o feed social foram pausados nas configurações do sistema."
                  backPath="/dashboard"
                />
              ) : (
                <>
                  {/* Header & Controls */}
                  <div className="bg-surface border border-surface-light rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                        <Trophy size={18} />
                      </div>
                      <div>
                        <h2 className="text-sm font-bold text-text-primary uppercase tracking-wider">
                          Supremacia Global
                        </h2>
                        <p className="text-xs text-text-secondary tabular-nums">
                          Sua posição atual: #{myGlobalPosition || 1} · {myScore.toLocaleString('pt-BR')} pts
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative flex-1 sm:w-52">
                        <Search
                          size={14}
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary pointer-events-none"
                        />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Buscar explorador..."
                          className="w-full bg-background border border-surface-light rounded-xl pl-9 pr-3 py-2 text-xs text-text-primary placeholder:text-text-secondary focus:outline-none focus:border-neon-blue min-h-[40px]"
                        />
                      </div>

                      <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value as 'score' | 'streak' | 'xp' | 'tasks')}
                        aria-label="Ordenar ranking por"
                        className="bg-background border border-surface-light rounded-xl px-3 py-2 text-xs font-semibold text-text-primary focus:outline-none focus:border-neon-blue min-h-[40px]"
                      >
                        <option value="score">Poder Evolux</option>
                        <option value="streak">Maior Streak</option>
                        <option value="xp">Maior XP</option>
                        <option value="tasks">Missões</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => void fetchRealUsers()}
                        disabled={loadingGlobal}
                        className="px-3 py-2 rounded-xl bg-background border border-surface-light hover:border-neon-blue/40 text-xs font-semibold text-text-primary flex items-center gap-1.5 transition-colors disabled:opacity-50 min-h-[40px] whitespace-nowrap shrink-0"
                      >
                        <RefreshCw size={14} className={loadingGlobal ? 'animate-spin text-neon-blue' : ''} />
                        Atualizar
                      </button>
                    </div>
                  </div>

                  {/* Private mode or error notice */}
                  {globalError === 'private' && (
                    <div className="bg-neon-blue/5 border border-neon-blue/25 rounded-2xl p-4 flex items-start gap-3">
                      <Info size={18} className="text-neon-blue shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <p className="text-xs font-bold text-text-primary">
                          Modo de Privacidade Ativo
                        </p>
                        <p className="text-xs text-text-secondary leading-relaxed">
                          As regras de segurança atuais restringem a leitura pública de outros perfis. Você pode acompanhar seu Poder Evolux em tempo real abaixo e conferir as patentes de progressão.
                        </p>
                      </div>
                    </div>
                  )}

                  {globalError === 'error' && (
                    <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-4 flex items-center justify-between gap-3">
                      <p className="text-xs text-red-300">
                        Não foi possível carregar todos os competidores no momento. Exibindo seu perfil local.
                      </p>
                      <button
                        type="button"
                        onClick={() => void fetchRealUsers()}
                        className="px-3 py-1.5 rounded-lg bg-red-500/20 text-xs font-semibold text-red-200 whitespace-nowrap shrink-0"
                      >
                        Tentar novamente
                      </button>
                    </div>
                  )}

                  {/* Loading Skeleton */}
                  {loadingGlobal && (
                    <div className="space-y-3">
                      {[1, 2, 3].map((row) => (
                        <div
                          key={row}
                          className="h-20 rounded-2xl bg-surface border border-surface-light animate-pulse"
                        />
                      ))}
                    </div>
                  )}

                  {/* Top 3 Podium */}
                  {showPodium && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                      {displayedUsers.slice(0, 3).map((user, idx) => {
                        const rank = getRankTier(user.level);
                        const medalColors = [
                          'border-amber-400/60 bg-amber-500/5',
                          'border-slate-300/40 bg-surface',
                          'border-amber-700/50 bg-surface',
                        ];
                        const orderClass = idx === 0 ? 'sm:order-2' : idx === 1 ? 'sm:order-1' : 'sm:order-3';

                        return (
                          <button
                            key={user.id}
                            type="button"
                            onClick={() => handleInspectUser(user)}
                            className={`text-left rounded-2xl border p-5 transition-all hover:border-neon-blue/50 relative overflow-hidden flex flex-col items-center ${medalColors[idx]} ${orderClass}`}
                          >
                            <span className="text-xs font-black font-mono tabular-nums text-text-secondary mb-1">
                              #{idx + 1} LUGAR
                            </span>
                            <div className="pt-10 pb-3">
                              <MiniCosmicAvatar
                                streak={user.streak}
                                auraColor={user.aura}
                                size={76}
                                cosmetics={user.cosmetics}
                              />
                            </div>
                            <p className="font-bold text-sm text-text-primary truncate max-w-full mt-2">
                              {user.name} {user.isMe ? '(Você)' : ''}
                            </p>
                            <span className={`text-[11px] font-bold uppercase tracking-wider ${rank.color}`}>
                              {rank.name} · Nvl {user.level}
                            </span>
                            <span className="mt-2 text-2xl font-black font-display tabular-nums text-text-primary">
                              {user.score.toLocaleString('pt-BR')}
                            </span>
                            <div className="flex items-center gap-3 mt-1.5 text-[11px] text-text-secondary font-mono tabular-nums">
                              <span className="flex items-center gap-1 text-amber-400">
                                <Flame size={12} /> {user.streak}d
                              </span>
                              <span className="flex items-center gap-1 text-neon-purple">
                                <Target size={12} /> {user.tasksCompleted}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Full Ranked List */}
                  {!loadingGlobal && (
                    <div className="space-y-3">
                      {displayedUsers.length === 0 ? (
                        <div className="bg-surface border border-surface-light rounded-2xl p-8 text-center">
                          <p className="text-sm font-semibold text-text-primary">Nenhum explorador encontrado</p>
                          <p className="text-xs text-text-secondary mt-1">
                            Tente limpar o campo de busca.
                          </p>
                        </div>
                      ) : (
                        displayedUsers.map((user, index) => {
                          const globalRankIndex = allUsers.findIndex((u) => u.id === user.id);
                          const pos = globalRankIndex >= 0 ? globalRankIndex + 1 : index + 1;
                          const isTop3 = pos <= 3;
                          const rank = getRankTier(user.level);

                          return (
                            <motion.div
                              key={user.id}
                              onClick={() => handleInspectUser(user)}
                              initial={{ opacity: 0, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ delay: Math.min(index * 0.03, 0.3) }}
                              className={`flex items-center p-4 cursor-pointer rounded-2xl border transition-colors ${
                                user.isMe
                                  ? 'bg-neon-blue/5 border-neon-blue'
                                  : isTop3
                                    ? 'bg-surface border-text-primary/20 hover:border-neon-blue/40'
                                    : 'bg-surface border-surface-light hover:border-text-primary/20'
                              }`}
                            >
                              <div
                                className="w-11 h-11 shrink-0 rounded-full border-2 bg-background flex items-center justify-center font-bold text-sm font-mono tabular-nums text-white"
                                style={getRankFrameStyle(rank.frame)}
                              >
                                {pos}
                              </div>

                              <div className="flex-1 min-w-0 ml-4">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <p
                                    className={`font-bold truncate ${
                                      user.plan === 'infinite'
                                        ? 'text-neon-pink text-base'
                                        : user.isMe
                                          ? 'text-neon-blue text-base'
                                          : 'text-text-primary text-sm'
                                    }`}
                                  >
                                    {user.name}
                                  </p>
                                  {user.isMe && (
                                    <span className="text-[11px] text-text-secondary font-medium">(Você)</span>
                                  )}
                                  {user.plan === 'infinite' && (
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-neon-pink border border-neon-pink/30 bg-neon-pink/10 px-1.5 py-0.5 rounded-md">
                                      Fundador
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-3 mt-1 flex-wrap">
                                  <span className="flex items-center gap-1 text-xs text-text-secondary font-mono tabular-nums">
                                    <Star size={12} className={rank.color} /> Nvl {user.level}
                                  </span>
                                  <span className={`text-[11px] font-bold uppercase tracking-wider ${rank.color}`}>
                                    {rank.name}
                                  </span>
                                  <span className="text-[11px] text-text-secondary font-mono tabular-nums">
                                    {user.planets} planeta(s)
                                  </span>
                                </div>
                              </div>

                              <div className="flex flex-col items-end shrink-0 ml-3">
                                <div
                                  className={`font-black font-display tracking-tight tabular-nums ${
                                    user.isMe ? 'text-neon-blue text-xl' : 'text-text-primary text-lg'
                                  }`}
                                >
                                  {user.score.toLocaleString('pt-BR')}
                                </div>
                                <div className="flex items-center gap-2.5 text-[11px] text-text-secondary font-mono tabular-nums mt-1">
                                  <span className="flex items-center gap-0.5 text-amber-400 font-semibold">
                                    <Flame size={11} /> {user.streak}d
                                  </span>
                                  <span className="flex items-center gap-0.5 text-neon-purple font-semibold">
                                    <Target size={11} /> {user.tasksCompleted}
                                  </span>
                                </div>
                              </div>
                            </motion.div>
                          );
                        })
                      )}
                    </div>
                  )}

                  {/* Escala de Patentes Evolux (Always useful reference) */}
                  <section className="bg-surface/60 border border-surface-light rounded-2xl p-5 space-y-4">
                    <div className="flex items-center gap-2">
                      <Award size={18} className="text-neon-purple" />
                      <div>
                        <h3 className="text-sm font-bold text-text-primary uppercase tracking-wider">
                          Escala de Patentes Evolux
                        </h3>
                        <p className="text-xs text-text-secondary">
                          Sua patente evolui conforme o nível de XP acumulado.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                      {RANK_TIERS.map((tier) => {
                        const isCurrent = myRank.name === tier.name;
                        return (
                          <div
                            key={tier.name}
                            className={`p-3 rounded-xl border transition-colors ${
                              isCurrent
                                ? 'bg-neon-blue/10 border-neon-blue'
                                : 'bg-background/60 border-surface-light'
                            }`}
                          >
                            <span className={`text-xs font-bold block ${tier.color}`}>{tier.name}</span>
                            <span className="text-[11px] text-text-secondary font-mono tabular-nums mt-0.5 block">
                              {tier.maxLevel === Infinity
                                ? `Nvl ${tier.minLevel}+`
                                : `Nvl ${tier.minLevel}–${tier.maxLevel}`}
                            </span>
                            {isCurrent && (
                              <span className="text-[10px] font-bold text-neon-blue mt-1 block">Atual</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* INSPECT PLAYER MODAL */}
      <AnimatePresence>
        {inspectUser && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-background/90 z-[120] flex items-center justify-center p-4 backdrop-blur-md"
            onClick={() => setInspectUser(null)}
          >
            <motion.div
              initial={{ scale: 0.94, y: 16 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.94, y: 16 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-surface border border-surface-light w-full max-w-sm rounded-3xl p-6 text-center shadow-2xl relative overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setInspectUser(null)}
                aria-label="Fechar inspeção de jogador"
                className="absolute top-3 right-3 min-w-[44px] min-h-[44px] flex items-center justify-center bg-background/80 border border-surface-light text-text-primary rounded-full z-20 hover:bg-surface-light transition-colors"
              >
                <X size={18} />
              </button>

              <div
                className="absolute top-0 right-[-10%] w-36 h-36 blur-[48px] pointer-events-none opacity-40"
                style={{ backgroundColor: inspectUser.aura || '#00f0ff' }}
              />

              <div className="flex justify-center pt-12 pb-4 relative">
                <MiniCosmicAvatar
                  streak={inspectUser.streak}
                  auraColor={inspectUser.aura || '#00f0ff'}
                  size={112}
                  cosmetics={inspectUser.cosmetics}
                />
              </div>

              <h3 className="text-xl font-display font-bold text-text-primary mt-2">
                {inspectUser.name}
              </h3>
              <p className={`text-xs font-bold uppercase tracking-widest mb-5 ${getRankTier(inspectUser.level).color}`}>
                {getRankTier(inspectUser.level).name} · Nível {inspectUser.level}
              </p>

              <div className="grid grid-cols-2 gap-3 mb-5 relative z-10">
                <div className="bg-background/80 p-3 rounded-xl border border-surface-light flex flex-col items-center">
                  <span className="text-[10px] text-text-secondary uppercase tracking-wider mb-1">Streak</span>
                  <span className="text-lg font-bold text-amber-400 font-mono tabular-nums">
                    {inspectUser.streak}d
                  </span>
                </div>
                <div className="bg-background/80 p-3 rounded-xl border border-surface-light flex flex-col items-center">
                  <span className="text-[10px] text-text-secondary uppercase tracking-wider mb-1">
                    Poder Global
                  </span>
                  <span className="text-lg font-bold text-text-primary font-mono tabular-nums">
                    {inspectUser.score.toLocaleString('pt-BR')}
                  </span>
                </div>
                <div className="bg-background/80 p-3 rounded-xl border border-surface-light flex flex-col items-center">
                  <span className="text-[10px] text-text-secondary uppercase tracking-wider mb-1">Planetas</span>
                  <span className="text-lg font-bold text-neon-blue font-mono tabular-nums">
                    {inspectUser.planets}/{PLANET_MISSIONS.length}
                  </span>
                </div>
                <div className="bg-background/80 p-3 rounded-xl border border-surface-light flex flex-col items-center">
                  <span className="text-[10px] text-text-secondary uppercase tracking-wider mb-1">Missões</span>
                  <span className="text-lg font-bold text-neon-purple font-mono tabular-nums">
                    {inspectUser.tasksCompleted}
                  </span>
                </div>
              </div>

              <div className="text-left border-t border-surface-light pt-4 relative z-10 space-y-2">
                <span className="text-[10px] text-text-secondary uppercase font-bold tracking-wider block">
                  Equipamento Ativo
                </span>
                {inspectUser.cosmetics.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {inspectUser.cosmetics.map((item) => (
                      <span
                        key={item.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-background border border-surface-light text-[11px] text-text-primary"
                      >
                        {renderSlotIcon(item.type, item.color, 12)}
                        {item.name}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="text-xs text-text-secondary">Nenhum cosmético equipado</span>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* INSPECT REWARD DETAIL MODAL */}
      {inspectCosmetic && (
        <RewardDetailModal
          cosmetic={inspectCosmetic}
          evalCtx={evalCtx}
          isEquipped={profile.equippedCosmetics?.[inspectCosmetic.type] === inspectCosmetic.id}
          onClose={() => setInspectCosmetic(null)}
          onToggleEquip={(item) =>
            equipCosmetic(
              item.type,
              profile.equippedCosmetics?.[item.type] === item.id ? '' : item.id
            )
          }
          renderIcon={renderSlotIcon}
          slotLabel={SLOT_LABELS[inspectCosmetic.type]}
          rarityLabel={RARITY_LABELS[inspectCosmetic.rarity] || inspectCosmetic.rarity}
        />
      )}

      <BottomNav />
    </div>
  );
}

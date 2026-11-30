'use client';

import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { auth, db, setRegistrationLock } from '@/lib/firebase';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
} from 'firebase/auth';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { useAppStore } from '@/lib/store';
import { getPlanetTextureStyle } from '@/lib/evolux';
import { resolveAuthenticatedEntryRoute } from '@/lib/onboarding';
import {
  deriveUsernameFromEmail,
  isUsernameAvailable,
  isValidEmailAddress,
  looksLikeEmailInput,
  normalizeUsernameKey,
  resolveLoginIdentifier,
  syncUsernameLookup,
} from '@/lib/username';
import {
  Shield,
  Flame,
  Dumbbell,
  Wallet,
  BrainCircuit,
  ArrowRight,
  ArrowLeft,
  ArrowDown,
  Loader2,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  Mail,
  X,
  Check,
  Mic,
  Target,
} from 'lucide-react';
import { RealAppShowcase } from '@/components/login/RealAppShowcase';
import { SubscriptionSection, EVOLUX_PLANS, PlanId } from '@/components/login/SubscriptionSection';

function mapAuthError(error: any, isLogin: boolean): string {
  const code = error?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'E-mail/usuário ou senha incorretos.';
    case 'auth/email-already-in-use':
      return 'Este e-mail ou nome de usuário já está cadastrado.';
    case 'auth/weak-password':
      return 'A senha deve ter pelo menos 6 caracteres.';
    case 'auth/invalid-email':
      return 'Formato de e-mail inválido. Verifique o endereço digitado.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.';
    case 'auth/user-disabled':
      return 'Esta conta foi desativada pela administração.';
    case 'auth/network-request-failed':
      return 'Falha de conexão com a internet. Tente novamente.';
    default:
      return isLogin
        ? 'Não foi possível entrar. Verifique seus dados e tente novamente.'
        : 'Não foi possível concluir o cadastro: ' + (error?.message || 'tente novamente.');
  }
}

export default function LoginPage() {
  const navigate = useNavigate();
  const { profile } = useAppStore();

  // Bottom account section defaults to "Criar conta" when visitors scroll down;
  // clicking "Entrar" in the top bar, hero, switcher, or footer activates login mode.
  const [isLogin, setIsLogin] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [selectedPlanIntent, setSelectedPlanIntent] = useState<PlanId | null>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('evolux_pending_plan') as PlanId | null;
      return saved && ['base', 'orbit', 'nova', 'infinite'].includes(saved) ? saved : null;
    }
    return null;
  });

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [showResetBox, setShowResetBox] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSending, setResetSending] = useState(false);
  const [resetFeedback, setResetFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const authCardRef = useRef<HTMLDivElement>(null);
  const identifierInputRef = useRef<HTMLInputElement>(null);
  const signupNameInputRef = useRef<HTMLInputElement>(null);

  const switchAuthMode = (loginMode: boolean) => {
    setIsLogin(loginMode);
    setShowResetBox(false);
    setErrorMsg('');
    setResetFeedback(null);
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const focusAuthCard = (signupMode = true) => {
    switchAuthMode(!signupMode);
    authCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => {
      if (signupMode) {
        signupNameInputRef.current?.focus();
      } else {
        identifierInputRef.current?.focus();
      }
    }, 380);
  };

  const handlePlanIntent = (planId: PlanId) => {
    if (profile?.id) {
      if (planId === 'base') {
        navigate('/plans');
      } else {
        navigate(`/checkout?plan=${planId}`);
      }
      return;
    }

    setSelectedPlanIntent(planId);
    try {
      localStorage.setItem('evolux_pending_plan', planId);
    } catch {
      // Ignore storage errors
    }
    focusAuthCard(true);
  };

  const clearPlanIntent = () => {
    setSelectedPlanIntent(null);
    try {
      localStorage.removeItem('evolux_pending_plan');
    } catch {
      // Ignore storage errors
    }
  };

  const openResetView = () => {
    setShowResetBox(true);
    setErrorMsg('');
    setResetFeedback(null);
    const trimmed = identifier.trim();
    if (trimmed) {
      setResetEmail(trimmed);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetFeedback(null);

    const rawTarget = resetEmail.trim();
    if (!rawTarget) {
      setResetFeedback({
        type: 'error',
        text: 'Informe seu e-mail ou nome de usuário para receber o link de redefinição.',
      });
      return;
    }

    setResetSending(true);
    try {
      const resolved = await resolveLoginIdentifier(rawTarget);
      if (resolved.invalidEmail || !resolved.email) {
        setResetFeedback({
          type: 'error',
          text: 'Informe um e-mail ou usuário válido para receber o link de redefinição.',
        });
        return;
      }
      if (resolved.email.toLowerCase().endsWith('@evolux.app')) {
        setResetFeedback({
          type: 'error',
          text: 'Contas criadas apenas com codinome (@evolux.app) não possuem caixa de entrada externa. Solicite apoio ao suporte.',
        });
        return;
      }

      await sendPasswordResetEmail(auth, resolved.email);
      setResetFeedback({
        type: 'success',
        text: `Link de redefinição enviado para ${resolved.email}. Confira sua caixa de entrada e spam.`,
      });
    } catch (error: any) {
      if (error?.code === 'auth/user-not-found') {
        setResetFeedback({ type: 'error', text: 'Nenhuma conta encontrada com este e-mail ou usuário.' });
      } else if (error?.code === 'auth/invalid-email') {
        setResetFeedback({ type: 'error', text: 'Formato de e-mail inválido.' });
      } else if (error?.code === 'auth/too-many-requests') {
        setResetFeedback({ type: 'error', text: 'Muitas solicitações recentes. Aguarde alguns minutos.' });
      } else {
        setResetFeedback({
          type: 'error',
          text: 'Não foi possível enviar o e-mail: ' + (error?.message || 'erro desconhecido'),
        });
      }
    } finally {
      setResetSending(false);
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const rawId = identifier.trim();
    if (!rawId) {
      setErrorMsg('Informe seu e-mail ou nome de usuário.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('A senha deve ter pelo menos 6 caracteres.');
      return;
    }

    const isEmailInput = looksLikeEmailInput(rawId);
    if (isEmailInput && !isValidEmailAddress(rawId)) {
      setErrorMsg('Formato de e-mail inválido. Verifique o endereço digitado.');
      return;
    }

    setIsLoading(true);

    const resolvePostAuthRoute = (fallbackRoute: string, keepIntentForOnboarding = false) => {
      if (keepIntentForOnboarding) {
        return '/onboarding';
      }
      if (selectedPlanIntent && selectedPlanIntent !== 'base') {
        clearPlanIntent();
        return `/checkout?plan=${selectedPlanIntent}`;
      }
      clearPlanIntent();
      return fallbackRoute;
    };

    if (isLogin) {
      let resolvedKind: 'email' | 'username' = isEmailInput ? 'email' : 'username';
      let resolvedFromLookup = false;

      try {
        const resolved = await resolveLoginIdentifier(rawId);
        resolvedKind = resolved.kind;
        resolvedFromLookup = resolved.fromLookup;

        if (resolved.invalidEmail) {
          setErrorMsg('Formato de e-mail inválido. Verifique o endereço digitado.');
          return;
        }
        if (!resolved.email) {
          setErrorMsg('Use apenas letras, números, ponto, hífen ou sublinhado no nome de usuário.');
          return;
        }

        const userCredential = await signInWithEmailAndPassword(auth, resolved.email, password);
        const signedUid = userCredential.user.uid;
        const authEmail = (userCredential.user.email || resolved.email).trim().toLowerCase();
        const fallbackUsername = resolved.usernameKey || deriveUsernameFromEmail(authEmail);

        const profileRef = doc(db, 'profiles', signedUid);
        const profileSnap = await getDoc(profileRef);

        if (!profileSnap.exists()) {
          await setDoc(profileRef, {
            id: signedUid,
            username: fallbackUsername.slice(0, 100),
            name: fallbackUsername.slice(0, 100),
            email: authEmail,
            phone: '',
            role: 'user',
            status: 'active',
            isOnboarded: true,
            avatar_level: 1,
            xp: 0,
            streak: 0,
            total_tasks_completed: 0,
            equipped_cosmetics: { plan: 'base' },
            has_seen_tutorial: false,
            created_at: new Date().toISOString(),
          });
          await syncUsernameLookup({
            uid: signedUid,
            username: fallbackUsername,
            email: authEmail,
          });
        } else {
          const pData = profileSnap.data();
          await syncUsernameLookup({
            uid: signedUid,
            username: pData?.username || fallbackUsername,
            email: authEmail,
          });
        }

        const needsOnboarding =
          profileSnap.exists() && profileSnap.data()?.isOnboarded === false;
        navigate(resolvePostAuthRoute('/dashboard', needsOnboarding));
      } catch (error: any) {
        const code = error?.code || '';
        if (
          resolvedKind === 'username' &&
          !resolvedFromLookup &&
          (code === 'auth/invalid-credential' ||
            code === 'auth/user-not-found' ||
            code === 'auth/wrong-password')
        ) {
          setErrorMsg(
            'Usuário ou senha incorretos. Caso tenha criado a conta com um e-mail próprio antes desta atualização, entre uma vez com o e-mail para vincular seu usuário.'
          );
        } else {
          setErrorMsg(mapAuthError(error, true));
        }
      } finally {
        setIsLoading(false);
      }
      return;
    }

    let email = '';
    let derivedUsername = '';

    if (isEmailInput) {
      email = rawId.toLowerCase().slice(0, 150);
      derivedUsername = deriveUsernameFromEmail(email);
    } else {
      const safeUsername = normalizeUsernameKey(rawId);
      if (!safeUsername) {
        setErrorMsg('Use apenas letras, números, ponto, hífen ou sublinhado no nome de usuário.');
        setIsLoading(false);
        return;
      }
      const available = await isUsernameAvailable(safeUsername);
      if (!available) {
        setErrorMsg('Este nome de usuário já está em uso. Escolha outro ou acesse sua conta na aba Entrar.');
        setIsLoading(false);
        return;
      }
      derivedUsername = safeUsername;
      email = `${safeUsername}@evolux.app`.slice(0, 150);
    }

    const cleanName = (displayName.trim() || derivedUsername).slice(0, 100);
    const cleanPhone = phone.trim().slice(0, 32);

    setRegistrationLock(true);
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const newUid = userCredential.user.uid;

      let cleanUsername = derivedUsername.slice(0, 100);
      if (isEmailInput) {
        const available = await isUsernameAvailable(cleanUsername, newUid);
        if (!available) {
          cleanUsername = `${cleanUsername.slice(0, 90)}_${newUid.slice(0, 5)}`;
        }
      }

      await setDoc(doc(db, 'profiles', newUid), {
        id: newUid,
        username: cleanUsername,
        name: cleanName,
        email,
        phone: cleanPhone,
        role: 'user',
        status: 'active',
        isOnboarded: false,
        avatar_level: 1,
        xp: 0,
        streak: 0,
        total_tasks_completed: 0,
        equipped_cosmetics: { plan: 'base' },
        has_seen_tutorial: false,
        created_at: new Date().toISOString(),
      });

      await syncUsernameLookup({
        uid: newUid,
        username: cleanUsername,
        email,
      });

      setRegistrationLock(false);
      navigate(resolvePostAuthRoute('/onboarding', true));
    } catch (error: any) {
      setRegistrationLock(false);
      console.error('SignUp Error:', error);
      setErrorMsg(mapAuthError(error, false));
    } finally {
      setIsLoading(false);
    }
  };

  const trimmedIdentifier = identifier.trim();
  const isSyntheticCodename = !isLogin && trimmedIdentifier.length > 0 && !looksLikeEmailInput(trimmedIdentifier);
  const activePlanInfo = selectedPlanIntent
    ? EVOLUX_PLANS.find((p) => p.id === selectedPlanIntent)
    : null;

  return (
    <div className="min-h-[100dvh] bg-background text-text-primary flex flex-col relative overflow-x-clip selection:bg-neon-blue/30">
      {/* Subtle Cosmic Ambient Glow */}
      <div aria-hidden="true" className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-44 right-[-10%] w-[540px] h-[540px] rounded-full bg-neon-blue/10 blur-[150px]" />
        <div className="absolute top-[42%] -left-44 w-[480px] h-[480px] rounded-full bg-neon-purple/10 blur-[150px]" />
      </div>

      {/* Top Navigation Bar (Strict 3-Zone Contract) */}
      <header className="pt-safe border-b border-surface-light bg-background/90 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-6xl mx-auto h-14 sm:h-16 px-safe-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Clean Brand Wordmark */}
          <a
            href="#topo"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
          >
            <img
              src="/logo.png"
              alt="Evolux"
              width={28}
              height={28}
              referrerPolicy="no-referrer"
              className="w-7 h-7 object-contain"
            />
            <span className="font-display font-bold text-base sm:text-lg tracking-tight text-text-primary">
              Evolux
            </span>
          </a>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-6 text-xs sm:text-sm font-semibold text-text-secondary">
            <button
              type="button"
              onClick={() => scrollToSection('telas')}
              className="hover:text-text-primary hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Telas reais
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('recursos')}
              className="hover:text-text-primary hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Como funciona
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('planos')}
              className="hover:text-text-primary hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Planos anuais
            </button>
            {!profile?.id && (
              <button
                type="button"
                onClick={() => focusAuthCard(true)}
                className="hover:text-text-primary hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Criar conta
              </button>
            )}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="shrink-0">
            {profile?.id ? (
              <button
                type="button"
                onClick={() => navigate(resolveAuthenticatedEntryRoute(profile))}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-neon-blue text-black text-xs sm:text-sm font-bold hover:bg-neon-blue/90 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {profile.isOnboarded === false ? 'Continuar cadastro' : 'Abrir painel'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => focusAuthCard(false)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-neon-blue text-black text-xs sm:text-sm font-bold hover:bg-neon-blue/90 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Entrar
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="topo" className="relative z-10 flex-1">
        {/* SECTION 1: Focused Editorial Hero + Authentic System Visual */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-7 sm:pt-12 lg:pt-16 pb-12 sm:pb-20">
          <div className="grid lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-12 items-center">
            {/* Hero Value Proposition */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
              className="lg:col-span-6 space-y-5 sm:space-y-6"
            >
              {profile?.id && (
                <div className="p-3.5 sm:p-4 rounded-xl bg-surface border border-neon-blue/40 flex items-center justify-between gap-3 box-glow-blue">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-neon-blue">Sessão ativa</div>
                    <div className="text-sm sm:text-base font-bold text-text-primary truncate">
                      {profile.name || profile.username}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(resolveAuthenticatedEntryRoute(profile))}
                    className="min-h-[40px] px-4 py-2 rounded-lg bg-neon-blue text-black text-xs sm:text-sm font-bold hover:bg-neon-blue/90 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {profile.isOnboarded === false ? 'Continuar cadastro' : 'Continuar'} <ArrowRight size={14} />
                  </button>
                </div>
              )}

              <div className="text-xs sm:text-sm font-semibold text-neon-blue tracking-wide">
                Treinos · Missões · Finanças · Coach IA
              </div>

              <h1
                className="font-display font-bold tracking-tight text-text-primary leading-[1.1] sm:leading-[1.06]"
                style={{ fontSize: 'clamp(1.875rem, 4.5vw, 3.5rem)', textWrap: 'balance' }}
              >
                Evolua sua rotina com{' '}
                <span className="text-gradient-neon">disciplina visível</span> todos os dias.
              </h1>

              <p className="text-[15px] sm:text-lg text-text-secondary leading-relaxed max-w-xl">
                Reúna ficha de treino por fases, missões com Time-Blocking e Modo Foco, finanças por comando de voz e um Coach IA em um único sistema diário.
              </p>

              {/* Primary CTA + Secondary Exploration (Stacked Full-Width on Mobile) */}
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 pt-1">
                {profile?.id ? (
                  <button
                    type="button"
                    onClick={() => navigate(resolveAuthenticatedEntryRoute(profile))}
                    className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-xl bg-gradient-neon text-text-primary text-sm sm:text-base font-bold flex items-center justify-center gap-2 hover:opacity-95 transition-opacity box-glow-blue whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>
                      {profile.isOnboarded === false
                        ? 'Continuar meu questionário'
                        : 'Ir para o meu painel'}
                    </span>
                    <ArrowRight size={16} />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => focusAuthCard(true)}
                    className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-xl bg-gradient-neon text-text-primary text-sm sm:text-base font-bold flex items-center justify-center gap-2 hover:opacity-95 transition-opacity box-glow-blue whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Criar conta gratuita</span>
                    <ArrowDown size={16} />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => scrollToSection('telas')}
                  className="w-full sm:w-auto min-h-[48px] px-5 py-3 rounded-xl bg-surface border border-surface-light hover:border-neon-blue/50 text-sm sm:text-base font-semibold text-text-primary flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Ver telas reais</span>
                  <ArrowRight size={15} className="text-neon-blue" />
                </button>
              </div>

              {!profile?.id && (
                <div className="text-sm text-text-secondary">
                  Já possui cadastro?{' '}
                  <button
                    type="button"
                    onClick={() => focusAuthCard(false)}
                    className="font-semibold text-neon-blue hover:underline py-1 cursor-pointer"
                  >
                    Entrar na minha conta
                  </button>
                </div>
              )}

              {/* Unboxed Proof Strip */}
              <div className="pt-4 border-t border-surface-light flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-[13px] text-text-secondary">
                <span>Plano Base gratuito</span>
                <span aria-hidden="true">·</span>
                <span>Anual a partir de R$ 9/ano</span>
                <span aria-hidden="true">·</span>
                <span>Ativação via PIX</span>
              </div>
            </motion.div>

            {/* Right: Focal System Preview Carrier */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.08, ease: 'easeOut' }}
              className="lg:col-span-6"
            >
              <div className="bg-surface border border-surface-light rounded-2xl p-4 sm:p-7 space-y-4 sm:space-y-5 shadow-[0_24px_70px_rgba(0,0,0,0.48)]">
                {/* Orbital Progression Row */}
                <div className="flex items-center gap-3.5 sm:gap-4 pb-4 sm:pb-5 border-b border-surface-light">
                  <div className="relative w-14 h-14 sm:w-16 sm:h-16 shrink-0">
                    <div
                      className="w-full h-full rounded-full overflow-hidden"
                      style={{
                        backgroundColor: '#805ad5',
                        boxShadow:
                          'inset -6px -6px 12px rgba(0,0,0,0.8), inset 2px 2px 7px rgba(255,255,255,0.4), 0 0 24px rgba(128,90,213,0.45)',
                      }}
                    >
                      <div className="w-full h-full opacity-55" style={getPlanetTextureStyle('Zephyr')} />
                    </div>
                  </div>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                      <span className="text-xs font-semibold text-neon-blue">Domínio Espacial</span>
                      <span className="text-xs font-mono tabular-nums text-text-secondary">
                        Nível 14 · 8.420 XP
                      </span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-text-primary leading-snug">
                      Planeta Zephyr · 21 dias seguidos
                    </div>
                    <div className="h-1.5 bg-background rounded-full overflow-hidden border border-surface-light">
                      <div className="h-full w-[76%] bg-gradient-neon" />
                    </div>
                  </div>
                </div>

                {/* Live Integrated Pillars Inside One Routine */}
                <div className="space-y-2.5 sm:space-y-3">
                  <div className="p-3 sm:p-3.5 rounded-xl bg-background border border-surface-light flex items-start sm:items-center justify-between gap-3">
                    <div className="flex items-start sm:items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-surface border border-surface-light flex items-center justify-center text-neon-blue shrink-0">
                        <Target size={16} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold text-text-primary leading-snug">
                          Central de Execução & Foco
                        </div>
                        <div className="text-[11px] sm:text-xs text-text-secondary leading-snug">
                          Lista, Kanban, Time-Blocking e Pomodoro
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-mono tabular-nums font-semibold text-neon-blue shrink-0 pt-0.5 sm:pt-0">
                      4 / 5 hoje
                    </span>
                  </div>

                  <div className="p-3 sm:p-3.5 rounded-xl bg-background border border-surface-light flex items-start sm:items-center justify-between gap-3">
                    <div className="flex items-start sm:items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-surface border border-surface-light flex items-center justify-center text-amber-400 shrink-0">
                        <Dumbbell size={16} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold text-text-primary leading-snug">
                          Treino B · Costas & Bíceps
                        </div>
                        <div className="text-[11px] sm:text-xs text-text-secondary leading-snug">
                          Séries guiadas, descanso e progressão
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-mono tabular-nums font-semibold text-amber-400 shrink-0 pt-0.5 sm:pt-0">
                      Fase 2/4
                    </span>
                  </div>

                  <div className="p-3 sm:p-3.5 rounded-xl bg-background border border-surface-light flex items-start sm:items-center justify-between gap-3">
                    <div className="flex items-start sm:items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-surface border border-surface-light flex items-center justify-center text-emerald-400 shrink-0">
                        <Mic size={16} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold text-text-primary leading-snug">
                          Finanças por Voz & Cupom IA
                        </div>
                        <div className="text-[11px] sm:text-xs text-text-secondary leading-snug">
                          Lançamento em segundos e diagnóstico
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-mono tabular-nums font-semibold text-emerald-400 shrink-0 pt-0.5 sm:pt-0">
                      R$ 4.818,50
                    </span>
                  </div>
                </div>

                <div className="pt-1 sm:pt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-text-secondary">
                  <span>Sincronizado no celular e desktop</span>
                  <button
                    type="button"
                    onClick={() => scrollToSection('telas')}
                    className="inline-flex items-center gap-1 font-semibold text-neon-blue hover:underline py-1 cursor-pointer shrink-0"
                  >
                    <span>Explorar telas</span>
                    <ArrowRight size={13} />
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* SECTION 2: Real App Screenshots / Interactive Prints */}
        <section
          id="telas"
          className="border-t border-surface-light bg-surface/35 py-12 sm:py-20 scroll-mt-14"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <RealAppShowcase onSelectPlan={handlePlanIntent} />
          </div>
        </section>

        {/* SECTION 3: Mechanism & Value Pillars (Asymmetric Bento) */}
        <section id="recursos" className="py-12 sm:py-20 border-t border-surface-light scroll-mt-14">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8 sm:space-y-10">
            <div className="max-w-2xl space-y-2.5 sm:space-y-3">
              <div className="text-xs sm:text-sm font-semibold text-neon-blue">
                Como o Evolux funciona na prática
              </div>
              <h2
                className="font-display font-bold text-2xl sm:text-4xl text-text-primary leading-tight"
                style={{ textWrap: 'balance' }}
              >
                Menos aplicativos espalhados. Mais execução diária de verdade.
              </h2>
            </div>

            <div className="grid md:grid-cols-12 gap-4 sm:gap-5">
              <div className="md:col-span-7 bg-surface border border-surface-light rounded-2xl p-5 sm:p-8 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-base font-bold text-text-primary">
                    <Dumbbell size={18} className="text-neon-blue shrink-0" />
                    <span>01. Treinos estruturados com evolução de cargas</span>
                  </div>
                  <p className="text-sm sm:text-[15px] text-text-secondary leading-relaxed">
                    Monte sua divisão respondendo ao questionário inicial, execute séries e descanso direto no celular durante o treino e acompanhe sua progressão semanal por fases.
                  </p>
                </div>
                <div className="text-xs sm:text-[13px] text-text-secondary pt-3 border-t border-surface-light flex flex-wrap gap-x-3 gap-y-1">
                  <span>Execução guiada no treino</span>
                  <span aria-hidden="true">·</span>
                  <span>Progressão por fase no Orbit e superiores</span>
                </div>
              </div>

              <div className="md:col-span-5 bg-surface border border-surface-light rounded-2xl p-5 sm:p-8 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-base font-bold text-text-primary">
                    <Flame size={18} className="text-amber-400 shrink-0" />
                    <span>02. Missões, Foco e 11 planetas</span>
                  </div>
                  <p className="text-sm sm:text-[15px] text-text-secondary leading-relaxed">
                    Alterne entre Lista, Calendário, Kanban, Time-Blocking e Modo Foco Pomodoro enquanto acumula XP real e desbloqueia planetas por constância.
                  </p>
                </div>
                <div className="text-xs sm:text-[13px] text-text-secondary pt-3 border-t border-surface-light">
                  Sequência diária até 365 dias de disciplina
                </div>
              </div>

              <div className="md:col-span-5 bg-surface border border-surface-light rounded-2xl p-5 sm:p-8 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-base font-bold text-text-primary">
                    <Wallet size={18} className="text-emerald-400 shrink-0" />
                    <span>03. Finanças por voz, foto e envelopes</span>
                  </div>
                  <p className="text-sm sm:text-[15px] text-text-secondary leading-relaxed">
                    Organize cartões, contas fixas, caixinhas e extratos OFX/CSV. No plano Nova, lance despesas por voz ou foto de cupom fiscal com diagnóstico automático.
                  </p>
                </div>
                <div className="text-xs sm:text-[13px] text-text-secondary pt-3 border-t border-surface-light">
                  Essencial no Base · Completo no Orbit · Voz IA no Nova
                </div>
              </div>

              <div className="md:col-span-7 bg-surface border border-surface-light rounded-2xl p-5 sm:p-8 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-base font-bold text-text-primary">
                    <BrainCircuit size={18} className="text-neon-purple shrink-0" />
                    <span>04. Coach IA com modos especialistas</span>
                  </div>
                  <p className="text-sm sm:text-[15px] text-text-secondary leading-relaxed">
                    Converse por texto ou áudio com o Coach para adaptar treinos ao tempo disponível, reorganizar sua semana e revisar orçamento nos modos Geral, Rotina, Treino e Finanças.
                  </p>
                </div>
                <div className="text-xs sm:text-[13px] text-text-secondary pt-3 border-t border-surface-light flex flex-wrap gap-x-3 gap-y-1">
                  <span>Respostas práticas com sua rotina real</span>
                  <span aria-hidden="true">·</span>
                  <span>IA ilimitada 24h no plano Nova</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 4: Annual Subscription & Plans Section */}
        <div className="border-t border-surface-light bg-surface/35 py-12 sm:py-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <SubscriptionSection
              currentUserPlan={profile?.plan}
              onSelectPlan={handlePlanIntent}
            />
          </div>
        </div>

        {/* SECTION 5: Bottom Account Creation & Sign-In Section */}
        <section
          id="conta"
          className="border-t border-surface-light bg-surface/20 py-12 sm:py-20 scroll-mt-14"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="grid lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-12 items-start">
              {/* Left on desktop / Below form on mobile */}
              <div className="lg:col-span-5 order-2 lg:order-1 space-y-6">
                <div className="hidden lg:block space-y-3">
                  <div className="text-sm font-semibold text-neon-blue tracking-wide">
                    {isLogin ? 'Acesso à conta' : 'Comece gratuitamente'}
                  </div>
                  <h2
                    className="font-display font-bold text-3xl lg:text-4xl text-text-primary leading-tight"
                    style={{ textWrap: 'balance' }}
                  >
                    {isLogin
                      ? 'Entre para retomar sua rotina e treinos.'
                      : 'Crie sua conta em segundos e comece hoje.'}
                  </h2>
                  <p className="text-base text-text-secondary leading-relaxed">
                    {isLogin
                      ? 'Acesse sua central diária com tarefas, ficha de treino, finanças e histórico sincronizados em tempo real.'
                      : 'Você começa sem custo no plano Base e, se quiser liberar recursos anuais via PIX, ativa na hora após o cadastro.'}
                  </p>
                </div>

                {profile?.id && (
                  <div className="p-4 rounded-xl bg-surface border border-neon-blue/40 flex items-center justify-between gap-3 box-glow-blue">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-neon-blue">Sessão ativa</div>
                      <div className="text-sm font-bold text-text-primary truncate">
                        {profile.name || profile.username}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(resolveAuthenticatedEntryRoute(profile))}
                      className="min-h-[40px] px-4 py-2 rounded-lg bg-neon-blue text-black text-xs sm:text-sm font-bold hover:bg-neon-blue/90 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {profile.isOnboarded === false ? 'Continuar cadastro' : 'Abrir painel'} <ArrowRight size={14} />
                    </button>
                  </div>
                )}

                <div className="space-y-3.5 pt-2 border-t border-surface-light">
                  {[
                    {
                      step: '01.',
                      title: 'Cadastro direto sem cartão',
                      desc: 'Use seu e-mail real ou um codinome interno para entrar rapidamente.',
                    },
                    {
                      step: '02.',
                      title: 'Onboarding de 1 minuto',
                      desc: 'Defina foco principal, rotina e monte sua ficha de treino personalizada.',
                    },
                    {
                      step: '03.',
                      title: 'Upgrade anual opcional via PIX',
                      desc: 'Orbit por R$ 9/ano, Nova por R$ 29/ano ou Infinite por R$ 49/ano sem renovação surpresa.',
                    },
                  ].map((item) => (
                    <div key={item.step} className="flex items-start gap-3">
                      <span className="font-mono text-xs font-bold text-neon-blue tabular-nums mt-0.5 shrink-0">
                        {item.step}
                      </span>
                      <div className="space-y-0.5">
                        <div className="text-sm font-semibold text-text-primary flex items-center gap-1.5">
                          <Check size={15} className="text-emerald-400 shrink-0" />
                          <span>{item.title}</span>
                        </div>
                        <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                          {item.desc}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right on desktop / Immediate first view on mobile */}
              <div
                ref={authCardRef}
                className="lg:col-span-7 order-1 lg:order-2 w-full max-w-xl mx-auto lg:ml-auto scroll-mt-20"
              >
                <div className="lg:hidden mb-5 space-y-1.5">
                  <div className="text-xs font-semibold text-neon-blue tracking-wide">
                    {isLogin ? 'Acesso à conta' : 'Comece gratuitamente'}
                  </div>
                  <h2
                    className="font-display font-bold text-2xl text-text-primary leading-tight"
                    style={{ textWrap: 'balance' }}
                  >
                    {isLogin
                      ? 'Entre na sua conta Evolux.'
                      : 'Crie sua conta gratuita agora.'}
                  </h2>
                </div>

                <div className="bg-surface border border-surface-light rounded-2xl p-5 sm:p-8 space-y-5 shadow-[0_20px_60px_rgba(0,0,0,0.45)]">
                  {activePlanInfo && (
                    <div className="p-3.5 rounded-xl bg-neon-purple/10 border border-neon-purple/40 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold text-text-primary">
                          Plano escolhido: {activePlanInfo.name} ({activePlanInfo.price}
                          {activePlanInfo.annualPrice > 0 ? activePlanInfo.cadence : ''})
                        </div>
                        <div className="text-xs text-text-secondary">
                          {isLogin
                            ? 'Entre abaixo para seguir diretamente para a ativação.'
                            : 'Crie sua conta abaixo para seguir para a ativação.'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={clearPlanIntent}
                        aria-label="Remover plano selecionado"
                        className="p-2 text-text-secondary hover:text-text-primary shrink-0 cursor-pointer"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  )}

                  {!showResetBox ? (
                    <>
                      {/* Mode Switcher */}
                      <div className="grid grid-cols-2 bg-background border border-surface-light p-1 rounded-xl">
                        <button
                          type="button"
                          onClick={() => switchAuthMode(false)}
                          className={`min-h-[46px] rounded-lg text-sm font-bold transition-colors cursor-pointer ${
                            !isLogin
                              ? 'bg-neon-blue text-black'
                              : 'text-text-secondary hover:text-text-primary'
                          }`}
                        >
                          Criar conta
                        </button>
                        <button
                          type="button"
                          onClick={() => switchAuthMode(true)}
                          className={`min-h-[46px] rounded-lg text-sm font-bold transition-colors cursor-pointer ${
                            isLogin
                              ? 'bg-neon-blue text-black'
                              : 'text-text-secondary hover:text-text-primary'
                          }`}
                        >
                          Entrar
                        </button>
                      </div>

                      <div>
                        <h3 className="text-lg sm:text-xl font-bold font-display text-text-primary">
                          {isLogin ? 'Acesse sua conta' : 'Comece sua jornada no Evolux'}
                        </h3>
                        <p className="text-xs sm:text-sm text-text-secondary mt-1">
                          {isLogin
                            ? 'Entre com seu e-mail ou nome de usuário cadastrado.'
                            : 'Crie seu perfil em segundos e configure sua rotina personalizada.'}
                        </p>
                      </div>

                      <form onSubmit={handleAuth} className="space-y-4">
                        {!isLogin && (
                          <div className="grid sm:grid-cols-2 gap-4">
                            <div>
                              <label
                                htmlFor="signup-name"
                                className="text-xs sm:text-sm font-medium text-text-secondary block mb-1.5"
                              >
                                Nome
                              </label>
                              <input
                                id="signup-name"
                                ref={signupNameInputRef}
                                type="text"
                                autoComplete="name"
                                maxLength={100}
                                placeholder="Seu nome ou apelido"
                                value={displayName}
                                onChange={(e) => setDisplayName(e.target.value)}
                                className="w-full h-12 sm:h-11 bg-background border border-surface-light rounded-xl px-3.5 text-base sm:text-sm text-text-primary placeholder:text-text-secondary/50 focus:outline-none focus:border-neon-blue transition-colors"
                                required
                              />
                            </div>

                            <div>
                              <label
                                htmlFor="signup-phone"
                                className="text-xs sm:text-sm font-medium text-text-secondary block mb-1.5"
                              >
                                WhatsApp <span className="text-text-secondary/60">(opcional)</span>
                              </label>
                              <input
                                id="signup-phone"
                                type="tel"
                                autoComplete="tel"
                                maxLength={32}
                                placeholder="(11) 99999-9999"
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                className="w-full h-12 sm:h-11 bg-background border border-surface-light rounded-xl px-3.5 text-base sm:text-sm font-mono text-text-primary placeholder:text-text-secondary/50 focus:outline-none focus:border-neon-blue transition-colors"
                              />
                            </div>
                          </div>
                        )}

                        <div>
                          <label
                            htmlFor="auth-identifier"
                            className="text-xs sm:text-sm font-medium text-text-secondary block mb-1.5"
                          >
                            {isLogin ? 'E-mail ou usuário' : 'E-mail (ou usuário único)'}
                          </label>
                          <input
                            id="auth-identifier"
                            ref={identifierInputRef}
                            type="text"
                            autoComplete="username"
                            autoCapitalize="none"
                            autoCorrect="off"
                            spellCheck={false}
                            maxLength={150}
                            placeholder={isLogin ? 'voce@email.com ou usuario' : 'voce@email.com'}
                            value={identifier}
                            onChange={(e) => setIdentifier(e.target.value)}
                            className="w-full h-12 sm:h-11 bg-background border border-surface-light rounded-xl px-3.5 text-base sm:text-sm text-text-primary placeholder:text-text-secondary/50 focus:outline-none focus:border-neon-blue transition-colors"
                            required
                          />
                          {!isLogin && (
                            <p className="text-xs text-text-secondary mt-1.5 leading-relaxed">
                              {isSyntheticCodename
                                ? 'Sem @, o acesso será criado como codinome interno (@evolux.app), sem recuperação automática por e-mail.'
                                : 'Use um e-mail real para poder redefinir sua senha quando precisar.'}
                            </p>
                          )}
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <label
                              htmlFor="auth-password"
                              className="text-xs sm:text-sm font-medium text-text-secondary"
                            >
                              Senha
                            </label>
                            {isLogin && (
                              <button
                                type="button"
                                onClick={openResetView}
                                className="text-xs sm:text-sm font-semibold text-neon-blue hover:underline py-0.5 cursor-pointer"
                              >
                                Esqueci minha senha
                              </button>
                            )}
                          </div>
                          <div className="relative">
                            <input
                              id="auth-password"
                              type={showPassword ? 'text' : 'password'}
                              autoComplete={isLogin ? 'current-password' : 'new-password'}
                              placeholder="••••••••"
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              className="w-full h-12 sm:h-11 bg-background border border-surface-light rounded-xl pl-3.5 pr-12 text-base sm:text-sm text-text-primary placeholder:text-text-secondary/50 focus:outline-none focus:border-neon-blue transition-colors"
                              required
                              minLength={6}
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((prev) => !prev)}
                              aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                              className="absolute right-0 top-0 h-12 sm:h-11 w-12 flex items-center justify-center text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
                            >
                              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                          </div>
                          {!isLogin && (
                            <p
                              className={`text-xs mt-1.5 ${
                                password.length >= 6 ? 'text-emerald-400' : 'text-text-secondary'
                              }`}
                            >
                              {password.length >= 6 ? 'Comprimento mínimo atendido.' : 'Mínimo de 6 caracteres.'}
                            </p>
                          )}
                        </div>

                        {errorMsg && (
                          <div
                            role="alert"
                            className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs sm:text-sm flex items-start gap-2 leading-relaxed"
                          >
                            <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-400" />
                            <span>{errorMsg}</span>
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={isLoading}
                          className="w-full min-h-[48px] bg-neon-blue text-black font-bold text-sm sm:text-base rounded-xl flex items-center justify-center gap-2 hover:bg-neon-blue/90 transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          {isLoading ? (
                            <Loader2 size={18} className="animate-spin" />
                          ) : (
                            <>
                              <span>
                                {isLogin
                                  ? activePlanInfo && activePlanInfo.id !== 'base'
                                    ? `Entrar e assinar ${activePlanInfo.name}`
                                    : 'Entrar na minha conta'
                                  : activePlanInfo && activePlanInfo.id !== 'base'
                                    ? `Criar conta e ativar ${activePlanInfo.name}`
                                    : 'Criar conta gratuita'}
                              </span>
                              <ArrowRight size={16} />
                            </>
                          )}
                        </button>
                      </form>
                    </>
                  ) : (
                    <div className="space-y-4">
                      <button
                        type="button"
                        onClick={() => {
                          setShowResetBox(false);
                          setResetFeedback(null);
                        }}
                        className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-text-secondary hover:text-text-primary py-1 transition-colors cursor-pointer"
                      >
                        <ArrowLeft size={15} /> Voltar para entrar
                      </button>

                      <div>
                        <h3 className="text-lg sm:text-xl font-bold font-display text-text-primary flex items-center gap-2">
                          <Mail size={18} className="text-neon-blue" /> Recuperar senha
                        </h3>
                        <p className="text-xs sm:text-sm text-text-secondary mt-1 leading-relaxed">
                          Informe o e-mail da sua conta para receber o link de redefinição de senha.
                        </p>
                      </div>

                      <form onSubmit={handlePasswordReset} className="space-y-4">
                        <div>
                          <label
                            htmlFor="reset-email-input"
                            className="text-xs sm:text-sm font-medium text-text-secondary block mb-1.5"
                          >
                            E-mail ou usuário cadastrado
                          </label>
                          <input
                            id="reset-email-input"
                            type="text"
                            autoComplete="username"
                            autoCapitalize="none"
                            autoCorrect="off"
                            spellCheck={false}
                            value={resetEmail}
                            onChange={(e) => setResetEmail(e.target.value)}
                            placeholder="seu@email.com ou usuario"
                            className="w-full h-12 sm:h-11 bg-background border border-surface-light rounded-xl px-3.5 text-base sm:text-sm text-text-primary placeholder:text-text-secondary/50 focus:outline-none focus:border-neon-blue transition-colors"
                            required
                          />
                        </div>

                        {resetFeedback && (
                          <div
                            role="status"
                            className={`p-3.5 rounded-xl text-xs sm:text-sm leading-relaxed border flex items-start gap-2 ${
                              resetFeedback.type === 'success'
                                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                                : 'bg-red-500/10 border-red-500/30 text-red-300'
                            }`}
                          >
                            {resetFeedback.type === 'success' ? (
                              <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-emerald-400" />
                            ) : (
                              <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-400" />
                            )}
                            <span>{resetFeedback.text}</span>
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={resetSending}
                          className="w-full min-h-[48px] rounded-xl bg-neon-blue text-black font-bold text-sm sm:text-base hover:bg-neon-blue/90 transition-colors disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                        >
                          {resetSending ? <Loader2 size={16} className="animate-spin" /> : 'Enviar link de redefinição'}
                        </button>
                      </form>
                    </div>
                  )}

                  <div className="pt-4 border-t border-surface-light flex items-center justify-center gap-2 text-xs text-text-secondary">
                    <Shield size={14} className="text-neon-blue shrink-0" />
                    <span>Acesso protegido</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-surface-light py-6 px-4 sm:px-6 relative z-10">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs sm:text-sm text-text-secondary">
          <span>Evolux · Sistema pessoal de treino, hábitos e finanças</span>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <button
              type="button"
              onClick={() => scrollToSection('telas')}
              className="py-1 hover:text-text-primary transition-colors cursor-pointer"
            >
              Telas reais
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('recursos')}
              className="py-1 hover:text-text-primary transition-colors cursor-pointer"
            >
              Como funciona
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('planos')}
              className="py-1 hover:text-text-primary transition-colors cursor-pointer"
            >
              Planos
            </button>
            <button
              type="button"
              onClick={() => focusAuthCard(true)}
              className="py-1 hover:text-text-primary transition-colors cursor-pointer"
            >
              Criar conta
            </button>
            <button
              type="button"
              onClick={() => focusAuthCard(false)}
              className="py-1 hover:text-text-primary transition-colors cursor-pointer"
            >
              Entrar
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

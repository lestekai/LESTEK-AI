'use client';

import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { usePWA } from '@/lib/pwa';
import { FIRST_LOGIN_TUTORIAL_STEPS, shouldShowNotificationPrompt } from '@/lib/tutorialSteps';

interface HighlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const TOUR_ELIGIBLE_ROUTES = new Set(['/dashboard', '/workouts', '/finance', '/ranking', '/tasks']);

function findFirstVisibleElement(selectors: string[]): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  for (const selector of selectors) {
    const el = document.querySelector(selector);
    if (el instanceof HTMLElement) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        return el;
      }
    }
  }
  return null;
}

function readSafeInsets(): { top: number; bottom: number } {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return { top: 0, bottom: 0 };
  }
  const probe = document.createElement('div');
  probe.style.cssText =
    'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);';
  document.body.appendChild(probe);
  const computed = window.getComputedStyle(probe);
  const top = Number.parseFloat(computed.paddingTop) || 0;
  const bottom = Number.parseFloat(computed.paddingBottom) || 0;
  probe.remove();
  return { top, bottom };
}

function scrollTargetIntoSafeView(el: HTMLElement, safeTop = 0, safeBottom = 0) {
  if (typeof window === 'undefined') return;
  const rect = el.getBoundingClientRect();
  const vh = window.innerHeight || 720;
  const headerBuffer = 92 + safeTop;
  const bottomNavBuffer = 96 + safeBottom;
  const usableHeight = Math.max(180, vh - headerBuffer - bottomNavBuffer);

  // Skip auto-scroll for fixed bars like header/bottom-nav
  const style = window.getComputedStyle(el);
  if (style.position === 'fixed') return;

  if (rect.height > usableHeight * 0.72) {
    const desiredTop = headerBuffer + 8;
    const delta = rect.top - desiredTop;
    if (Math.abs(delta) > 12) {
      window.scrollBy({ top: delta, behavior: 'smooth' });
    }
  } else {
    const targetCenter = rect.top + rect.height / 2;
    const safeCenter = headerBuffer + usableHeight / 2;
    const delta = targetCenter - safeCenter;
    if (Math.abs(delta) > 24 || rect.top < headerBuffer || rect.bottom > vh - bottomNavBuffer) {
      window.scrollBy({ top: delta, behavior: 'smooth' });
    }
  }
}

export function FirstLoginTutorial() {
  const location = useLocation();
  const navigate = useNavigate();
  const maskId = useId().replace(/:/g, '_');

  const { profile, markTutorialSeen, notificationPromptResolved } = useAppStore();
  const { postOnboardingPending, isInstalled, postOnboardingCelebration } = usePWA();

  const [isOpen, setIsOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [targetMatch, setTargetMatch] = useState<{ stepId: string; rect: HighlightRect } | null>(null);
  const [viewport, setViewport] = useState<{ w: number; h: number; safeTop: number; safeBottom: number }>(() => {
    const insets = readSafeInsets();
    return {
      w: typeof window !== 'undefined' ? window.innerWidth : 390,
      h: typeof window !== 'undefined' ? window.innerHeight : 844,
      safeTop: insets.top,
      safeBottom: insets.bottom,
    };
  });

  const activeElRef = useRef<HTMLElement | null>(null);
  const triggeredUserIdRef = useRef<string | null>(null);

  const isInstallModalBlocking =
    location.pathname === '/dashboard' &&
    ((postOnboardingPending && !isInstalled) || postOnboardingCelebration);

  const isNotificationPromptBlocking = shouldShowNotificationPrompt({
    pathname: location.pathname,
    profile,
    isInstallModalBlocking,
    notificationPromptResolved,
  });

  const isAccountActive =
    Boolean(profile?.id) &&
    profile?.isOnboarded !== false &&
    (!profile?.status || profile.status === 'active');

  const canRenderTour =
    isOpen &&
    isAccountActive &&
    !profile?.hasSeenTutorial &&
    TOUR_ELIGIBLE_ROUTES.has(location.pathname);

  // Reset trigger tracker on logout
  useEffect(() => {
    if (!profile?.id) {
      triggeredUserIdRef.current = null;
    }
  }, [profile?.id]);

  // Auto-start ONCE on the user's very first arrival at /dashboard after install & notification permission steps
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!profile?.id) return;
    if (isOpen || triggeredUserIdRef.current === profile.id) return;
    if (!isAccountActive) return;
    if (profile.hasSeenTutorial) return;
    if (location.pathname !== '/dashboard') return;
    if (isInstallModalBlocking || isNotificationPromptBlocking) return;

    const targetUid = profile.id;
    const timer = window.setTimeout(() => {
      const latestState = useAppStore.getState();
      const latestProfile = latestState.profile;
      if (
        !latestProfile?.id ||
        latestProfile.id !== targetUid ||
        latestProfile.hasSeenTutorial ||
        latestProfile.isOnboarded === false
      ) {
        return;
      }
      if (
        shouldShowNotificationPrompt({
          pathname: window.location.pathname,
          profile: latestProfile,
          isInstallModalBlocking: false,
          notificationPromptResolved: latestState.notificationPromptResolved,
        })
      ) {
        return;
      }
      triggeredUserIdRef.current = targetUid;
      setStepIndex(0);
      setIsOpen(true);
    }, 520);

    return () => window.clearTimeout(timer);
  }, [
    isOpen,
    isAccountActive,
    profile?.id,
    profile?.hasSeenTutorial,
    location.pathname,
    isInstallModalBlocking,
    isNotificationPromptBlocking,
  ]);

  const currentStep = FIRST_LOGIN_TUTORIAL_STEPS[stepIndex] || FIRST_LOGIN_TUTORIAL_STEPS[0];
  const totalSteps = FIRST_LOGIN_TUTORIAL_STEPS.length;
  const isFirstStep = stepIndex === 0;
  const isLastStep = stepIndex === totalSteps - 1;

  const finishOrSkip = useCallback(
    (returnToDashboard = false) => {
      triggeredUserIdRef.current = profile?.id || '__dismissed__';
      markTutorialSeen();
      setIsOpen(false);
      setTargetMatch(null);
      activeElRef.current = null;
      if (returnToDashboard && location.pathname !== '/dashboard') {
        navigate('/dashboard');
      }
    },
    [profile?.id, markTutorialSeen, location.pathname, navigate]
  );

  const handleNext = useCallback(() => {
    if (isLastStep) {
      finishOrSkip(true);
      return;
    }
    setStepIndex((prev) => Math.min(totalSteps - 1, prev + 1));
  }, [isLastStep, finishOrSkip, totalSteps]);

  const handleBack = useCallback(() => {
    setStepIndex((prev) => Math.max(0, prev - 1));
  }, []);

  // Keyboard navigation (Escape = skip, Arrows = step)
  useEffect(() => {
    if (!canRenderTour) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        finishOrSkip(false);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft' && !isFirstStep) {
        e.preventDefault();
        handleBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canRenderTour, finishOrSkip, handleNext, handleBack, isFirstStep]);

  const syncMeasurements = useCallback(() => {
    if (typeof window === 'undefined') return;
    const insets = readSafeInsets();
    setViewport({
      w: window.innerWidth,
      h: window.innerHeight,
      safeTop: insets.top,
      safeBottom: insets.bottom,
    });

    const el = activeElRef.current;
    if (!el || !document.body.contains(el)) {
      const refound = findFirstVisibleElement(currentStep.selectors);
      if (!refound) {
        setTargetMatch(null);
        return;
      }
      activeElRef.current = refound;
    }

    const node = activeElRef.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      setTargetMatch(null);
      return;
    }

    setTargetMatch({
      stepId: currentStep.id,
      rect: {
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
      },
    });
  }, [currentStep.id, currentStep.selectors]);

  // Navigate to step's tab and locate target DOM anchor
  useEffect(() => {
    if (!canRenderTour) return;

    let cancelled = false;
    activeElRef.current = null;

    if (location.pathname !== currentStep.route) {
      navigate(currentStep.route);
    }

    let attempts = 0;
    const maxAttempts = 28; // ~2.1s for lazy route + PageTransition
    let pollTimer: number | null = null;
    const settleTimers: number[] = [];

    const tryLocate = () => {
      if (cancelled) return;
      attempts += 1;

      if (window.location.pathname === currentStep.route || location.pathname === currentStep.route) {
        const el = findFirstVisibleElement(currentStep.selectors);
        if (el) {
          activeElRef.current = el;
          const insets = readSafeInsets();
          scrollTargetIntoSafeView(el, insets.top, insets.bottom);
          syncMeasurements();

          // Re-measure as smooth scroll & route transition settle
          [90, 220, 420, 680].forEach((ms) => {
            settleTimers.push(
              window.setTimeout(() => {
                if (!cancelled) syncMeasurements();
              }, ms)
            );
          });
          return;
        }
      }

      if (attempts >= maxAttempts) {
        setTargetMatch(null);
        return;
      }

      pollTimer = window.setTimeout(tryLocate, 75);
    };

    pollTimer = window.setTimeout(tryLocate, location.pathname === currentStep.route ? 60 : 180);

    return () => {
      cancelled = true;
      if (pollTimer !== null) window.clearTimeout(pollTimer);
      settleTimers.forEach((t) => window.clearTimeout(t));
    };
  }, [canRenderTour, stepIndex, currentStep.route, currentStep.selectors, location.pathname, navigate, syncMeasurements]);

  const targetRect = targetMatch && targetMatch.stepId === currentStep.id ? targetMatch.rect : null;
  const hasTargetRect = targetRect !== null;

  // Keep spotlight aligned during scroll, resize, or target resize
  useLayoutEffect(() => {
    if (!canRenderTour) return;

    const handleReposition = () => {
      syncMeasurements();
    };

    window.addEventListener('scroll', handleReposition, { passive: true, capture: true });
    window.addEventListener('resize', handleReposition, { passive: true });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && activeElRef.current) {
      resizeObserver = new ResizeObserver(handleReposition);
      resizeObserver.observe(activeElRef.current);
    }

    return () => {
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
      resizeObserver?.disconnect();
    };
  }, [canRenderTour, currentStep.id, hasTargetRect, syncMeasurements]);

  // Padded spotlight frame clipped inside viewport
  const paddedRect = useMemo(() => {
    if (!targetRect) return null;
    const pad = 8;
    const rawTop = Math.max(viewport.safeTop + 6, targetRect.top - pad);
    const rawLeft = Math.max(6, targetRect.left - pad);
    const rawBottom = Math.min(viewport.h - viewport.safeBottom - 6, targetRect.top + targetRect.height + pad);
    const rawRight = Math.min(viewport.w - 6, targetRect.left + targetRect.width + pad);
    const width = Math.max(24, rawRight - rawLeft);
    const height = Math.max(24, rawBottom - rawTop);
    return { top: rawTop, left: rawLeft, width, height };
  }, [targetRect, viewport.h, viewport.w, viewport.safeTop, viewport.safeBottom]);

  // Smart floating card geometry so it never overlaps the highlighted target when space allows
  const cardPositionStyle = useMemo<React.CSSProperties>(() => {
    const isNarrow = viewport.w < 640;
    const margin = 12;
    const topMargin = margin + viewport.safeTop;
    const bottomMargin = margin + viewport.safeBottom;
    const cardWidth = Math.min(viewport.w - margin * 2, 400);

    if (!paddedRect) {
      return {
        width: `${cardWidth}px`,
        left: '50%',
        top: '50%',
        transform: 'translate(-50%, -50%)',
      };
    }

    const left = isNarrow
      ? (viewport.w - cardWidth) / 2
      : Math.max(
          margin,
          Math.min(viewport.w - cardWidth - margin, paddedRect.left + paddedRect.width / 2 - cardWidth / 2)
        );

    const spaceBelow = viewport.h - (paddedRect.top + paddedRect.height) - bottomMargin;
    const spaceAbove = paddedRect.top - topMargin;
    const estimatedCardHeight = 250;

    if (currentStep.id === 'bottom-nav-wrapup' || (spaceAbove >= estimatedCardHeight && spaceBelow < estimatedCardHeight)) {
      const bottom = Math.max(bottomMargin, viewport.h - paddedRect.top + 14);
      return {
        width: `${cardWidth}px`,
        left: `${left}px`,
        bottom: `${Math.min(bottom, Math.max(bottomMargin, viewport.h - topMargin - 140))}px`,
      };
    }

    if (spaceBelow >= estimatedCardHeight) {
      const top = Math.min(viewport.h - estimatedCardHeight - bottomMargin, paddedRect.top + paddedRect.height + 14);
      return {
        width: `${cardWidth}px`,
        left: `${left}px`,
        top: `${Math.max(topMargin, top)}px`,
      };
    }

    // Tall target occupying most of viewport height: dock cleanly in whichever half leaves more context visible
    if (spaceBelow >= spaceAbove) {
      return {
        width: `${cardWidth}px`,
        left: `${left}px`,
        bottom: `${bottomMargin}px`,
      };
    }

    return {
      width: `${cardWidth}px`,
      left: `${left}px`,
      top: `${topMargin}px`,
    };
  }, [paddedRect, viewport.h, viewport.w, viewport.safeTop, viewport.safeBottom, currentStep.id]);

  if (typeof document === 'undefined' || !canRenderTour) {
    return null;
  }

  const progressPct = Math.round(((stepIndex + 1) / totalSteps) * 100);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Tutorial guiado: ${currentStep.title}`}
      className="fixed inset-0 z-[130]"
    >
      {/* Interactive blocker preventing stray taps behind the spotlight */}
      <div className="fixed inset-0" aria-hidden="true" />

      {/* SVG Spotlight Dim Mask */}
      <svg className="fixed inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <defs>
          <mask id={maskId} maskUnits="userSpaceOnUse">
            <rect x="0" y="0" width={viewport.w} height={viewport.h} fill="white" />
            {paddedRect && (
              <rect
                x={paddedRect.left}
                y={paddedRect.top}
                width={paddedRect.width}
                height={paddedRect.height}
                rx={16}
                ry={16}
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width={viewport.w}
          height={viewport.h}
          fill="rgba(2, 4, 10, 0.78)"
          mask={`url(#${maskId})`}
        />
      </svg>

      {/* Luminous Highlight Ring around Real UI Element */}
      {paddedRect && (
        <div
          aria-hidden="true"
          style={{
            top: paddedRect.top,
            left: paddedRect.left,
            width: paddedRect.width,
            height: paddedRect.height,
          }}
          className="fixed rounded-2xl border-2 border-neon-blue shadow-[0_0_26px_rgba(0,240,255,0.45)] pointer-events-none transition-[top,left,width,height] duration-200 ease-out"
        />
      )}

      {/* Floating Tour Card */}
      <AnimatePresence mode="wait">
        <motion.div
          key={currentStep.id}
          initial={{ opacity: 0, y: 8, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6, scale: 0.98 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          style={cardPositionStyle}
          className="fixed z-[131] bg-surface border border-surface-light rounded-2xl p-4 sm:p-5 shadow-[0_24px_70px_rgba(0,0,0,0.72)] space-y-3.5"
        >
          {/* Header Row: Clean Typographic Context + Always-Visible Skip Button */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 text-xs min-w-0">
              <span className="font-bold text-neon-blue truncate">{currentStep.tabLabel}</span>
              <span aria-hidden="true" className="text-text-secondary/50">
                ·
              </span>
              <span className="font-mono tabular-nums text-text-secondary shrink-0">
                Etapa {stepIndex + 1} de {totalSteps}
              </span>
            </div>

            <button
              type="button"
              onClick={() => finishOrSkip(false)}
              className="min-h-[40px] px-2.5 -mr-1.5 rounded-xl text-xs font-semibold text-text-secondary hover:text-text-primary hover:bg-background/80 transition-colors inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <span>Pular</span>
              <X size={14} />
            </button>
          </div>

          {/* Step Title & Clear Functional Explanation */}
          <div className="space-y-1.5">
            <h3
              className="font-display font-bold text-base sm:text-lg text-text-primary leading-snug"
              style={{ textWrap: 'balance' }}
            >
              {currentStep.title}
            </h3>
            <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
              {currentStep.description}
            </p>
          </div>

          {/* Unboxed Feature Highlights */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-medium text-text-primary/85 pt-0.5">
            {currentStep.highlights.map((item, idx) => (
              <React.Fragment key={item}>
                {idx > 0 && (
                  <span aria-hidden="true" className="text-neon-blue">
                    ·
                  </span>
                )}
                <span>{item}</span>
              </React.Fragment>
            ))}
          </div>

          {/* Continuous Progress Line */}
          <div className="h-1 bg-background rounded-full overflow-hidden border border-surface-light">
            <motion.div
              initial={false}
              animate={{ width: `${progressPct}%` }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              className="h-full bg-neon-blue rounded-full"
            />
          </div>

          {/* Ergonomic Touch Controls (min 44px height) */}
          <div className="flex items-center justify-between gap-2.5 pt-0.5">
            <button
              type="button"
              onClick={handleBack}
              disabled={isFirstStep}
              className="min-h-[44px] px-4 rounded-xl bg-background border border-surface-light text-xs font-semibold text-text-primary hover:border-text-primary/25 disabled:opacity-35 disabled:pointer-events-none transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft size={14} />
              <span>Voltar</span>
            </button>

            <button
              type="button"
              onClick={handleNext}
              className="flex-1 min-h-[44px] px-4 rounded-xl bg-neon-blue text-black font-bold text-xs sm:text-sm hover:bg-neon-blue/90 transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>{isLastStep ? 'Começar agora' : 'Próximo'}</span>
              {isLastStep ? <Check size={15} /> : <ArrowRight size={15} />}
            </button>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>,
    document.body
  );
}

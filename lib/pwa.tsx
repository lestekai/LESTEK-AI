'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const POST_ONBOARDING_INSTALL_KEY = 'evolux_install_after_onboarding';

interface PWAContextValue {
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  isInIframe: boolean;
  isOnline: boolean;
  postOnboardingPending: boolean;
  postOnboardingCelebration: boolean;
  install: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  markPostOnboardingPending: () => void;
  dismissPostOnboardingPending: () => void;
  triggerPostOnboardingCelebration: () => void;
}

const PWAContext = createContext<PWAContextValue>({
  isInstallable: false,
  isInstalled: false,
  isIOS: false,
  isAndroid: false,
  isInIframe: false,
  isOnline: true,
  postOnboardingPending: false,
  postOnboardingCelebration: false,
  install: async () => 'unavailable',
  markPostOnboardingPending: () => {},
  dismissPostOnboardingPending: () => {},
  triggerPostOnboardingCelebration: () => {},
});

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function detectIOS(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent.toLowerCase();
  const isIPadOS =
    ua.includes('macintosh') &&
    typeof window.navigator.maxTouchPoints === 'number' &&
    window.navigator.maxTouchPoints > 1;
  return /iphone|ipad|ipod/.test(ua) || isIPadOS;
}

function detectAndroid(): boolean {
  if (typeof window === 'undefined') return false;
  return /android/.test(window.navigator.userAgent.toLowerCase());
}

function detectInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function PWAProvider({ children }: { children: React.ReactNode }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => detectStandalone());
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isIOS] = useState<boolean>(() => detectIOS());
  const [isAndroid] = useState<boolean>(() => detectAndroid());
  const [isInIframe] = useState<boolean>(() => detectInIframe());
  const [postOnboardingPending, setPostOnboardingPending] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem(POST_ONBOARDING_INSTALL_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [postOnboardingCelebration, setPostOnboardingCelebration] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Register Service Worker safely
    try {
      registerSW({
        immediate: true,
        onRegisterError(error) {
          console.warn('[PWA] Service Worker registration skipped:', error);
        },
      });
    } catch {
      // Ignore in restricted environments
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setPostOnboardingPending(false);
      try {
        localStorage.removeItem(POST_ONBOARDING_INSTALL_KEY);
      } catch {
        // Ignore storage issues
      }
    };

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const markPostOnboardingPending = useCallback(() => {
    if (detectStandalone()) return;
    setPostOnboardingPending(true);
    try {
      localStorage.setItem(POST_ONBOARDING_INSTALL_KEY, '1');
    } catch {
      // Ignore storage issues
    }
  }, []);

  const dismissPostOnboardingPending = useCallback(() => {
    setPostOnboardingPending(false);
    try {
      localStorage.removeItem(POST_ONBOARDING_INSTALL_KEY);
    } catch {
      // Ignore storage issues
    }
  }, []);

  const triggerPostOnboardingCelebration = useCallback(() => {
    setPostOnboardingCelebration(true);
    window.setTimeout(() => {
      setPostOnboardingCelebration(false);
    }, 2400);
  }, []);

  const install = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setDeferredPrompt(null);
        dismissPostOnboardingPending();
        return 'accepted';
      }
      setDeferredPrompt(null);
      return 'dismissed';
    } catch {
      return 'unavailable';
    }
  }, [deferredPrompt, dismissPostOnboardingPending]);

  return (
    <PWAContext.Provider
      value={{
        isInstallable: Boolean(deferredPrompt),
        isInstalled,
        isIOS,
        isAndroid,
        isInIframe,
        isOnline,
        postOnboardingPending,
        postOnboardingCelebration,
        install,
        markPostOnboardingPending,
        dismissPostOnboardingPending,
        triggerPostOnboardingCelebration,
      }}
    >
      {children}
    </PWAContext.Provider>
  );
}

export function usePWA() {
  return useContext(PWAContext);
}

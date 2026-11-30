'use client';

import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { BellRing, CheckCircle2, Clock, ShieldCheck, X } from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { usePWA } from '@/lib/pwa';
import { dispatchBrowserNotification } from '@/components/ReminderScheduler';
import { shouldShowNotificationPrompt } from '@/lib/tutorialSteps';

export function NotificationPermissionModal() {
  const location = useLocation();
  const {
    profile,
    notificationPromptResolved,
    resolveNotificationPrompt,
    updateNotificationPreferences,
  } = useAppStore();
  const { postOnboardingPending, isInstalled, postOnboardingCelebration } = usePWA();

  const [requesting, setRequesting] = useState(false);

  const isInstallModalBlocking =
    location.pathname === '/dashboard' &&
    ((postOnboardingPending && !isInstalled) || postOnboardingCelebration);

  const visible = shouldShowNotificationPrompt({
    pathname: location.pathname,
    profile,
    isInstallModalBlocking,
    notificationPromptResolved,
  });

  if (!visible) return null;

  const morningTime = profile?.notificationPreferences?.morningTime || '07:30';
  const workoutTime = profile?.notificationPreferences?.focusOrWorkoutTime || '09:30';
  const sleepTime = profile?.notificationPreferences?.sleepTime || '22:00';

  const handleEnableNotifications = async () => {
    setRequesting(true);
    try {
      const permission = await Notification.requestPermission();
      const granted = permission === 'granted';
      updateNotificationPreferences({
        enabled: true,
        browserPermissionGranted: granted,
      });

      if (granted) {
        await dispatchBrowserNotification(
          'Notificações do Evolux ativadas',
          `Seus lembretes diários (${morningTime}) serão entregues neste dispositivo.`
        );
      }
    } catch {
      updateNotificationPreferences({
        enabled: true,
        browserPermissionGranted: false,
      });
    } finally {
      setRequesting(false);
      resolveNotificationPrompt();
    }
  };

  const handleDismiss = () => {
    updateNotificationPreferences({
      enabled: true,
      browserPermissionGranted: false,
    });
    resolveNotificationPrompt();
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm px-safe-4 pt-safe-3 pb-safe-3 sm:p-4"
      >
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Ativar notificações do dispositivo"
          initial={{ opacity: 0, y: 20, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.98 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="w-full max-w-md bg-surface border border-surface-light rounded-2xl p-5 sm:p-6 shadow-[0_24px_80px_rgba(0,0,0,0.75)] space-y-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-neon-blue/12 border border-neon-blue/35 text-neon-blue flex items-center justify-center shrink-0">
                <BellRing size={20} />
              </div>
              <div>
                <div className="text-xs font-semibold text-neon-blue">
                  Lembretes no dispositivo
                </div>
                <h2
                  className="text-lg font-display font-bold text-text-primary leading-tight mt-0.5"
                  style={{ textWrap: 'balance' }}
                >
                  Ative suas notificações diárias
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Fechar convite de notificações"
              className="p-2 -mr-1 text-text-secondary hover:text-text-primary shrink-0 cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>

          <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
            Receba alertas no horário certo para proteger sua ofensiva, lembrar do treino e manter sua rotina em dia antes de iniciar o tour do aplicativo.
          </p>

          <div className="bg-background border border-surface-light rounded-xl p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between text-text-secondary">
              <span className="inline-flex items-center gap-1.5 text-text-primary font-medium">
                <Clock size={13} className="text-neon-blue" />
                Check-in matinal
              </span>
              <span className="font-mono tabular-nums font-semibold text-text-primary">
                {morningTime}
              </span>
            </div>
            <div className="flex items-center justify-between text-text-secondary">
              <span className="inline-flex items-center gap-1.5 text-text-primary font-medium">
                <CheckCircle2 size={13} className="text-emerald-400" />
                Treino &amp; Bloco de Foco
              </span>
              <span className="font-mono tabular-nums font-semibold text-text-primary">
                {workoutTime}
              </span>
            </div>
            <div className="flex items-center justify-between text-text-secondary">
              <span className="inline-flex items-center gap-1.5 text-text-primary font-medium">
                <ShieldCheck size={13} className="text-neon-purple" />
                Encerramento do dia
              </span>
              <span className="font-mono tabular-nums font-semibold text-text-primary">
                {sleepTime}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={handleEnableNotifications}
              disabled={requesting}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-neon-blue text-black font-bold text-sm flex items-center justify-center gap-2 hover:bg-neon-blue/90 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <BellRing size={17} />
              <span>{requesting ? 'Solicitando permissão...' : 'Ativar notificações'}</span>
            </button>

            <button
              type="button"
              onClick={handleDismiss}
              disabled={requesting}
              className="w-full min-h-[44px] rounded-xl text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
            >
              Agora não · manter apenas avisos internos
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

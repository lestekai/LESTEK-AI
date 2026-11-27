'use client';

import { useEffect } from 'react';
import { useAppStore, getLocalDateStr } from '@/lib/store';

export async function dispatchBrowserNotification(title: string, body: string): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: `evolux-${Date.now()}`,
        });
        return true;
      }
    }
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
    });
    return true;
  } catch {
    return false;
  }
}

function parseMinutesOfDay(timeStr: string): number | null {
  const parts = (timeStr || '').split(':');
  if (parts.length !== 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

export function ReminderScheduler() {
  useEffect(() => {
    const checkReminders = async () => {
      const state = useAppStore.getState();
      const profile = state.profile;
      const prefs = profile?.notificationPreferences;

      if (!profile?.id || !profile.isOnboarded || !prefs?.enabled) return;

      const now = new Date();
      const todayStr = getLocalDateStr(now);
      const nowMinutes = now.getHours() * 60 + now.getMinutes();
      const lastMap = prefs.lastTriggeredMap || {};

      const pendingCount = state.tasks.filter(
        (t) => !t.completed && (t.isRecurring || t.date === todayStr)
      ).length;

      const slots: {
        key: string;
        enabled: boolean;
        time: string;
        title: string;
        message: string;
      }[] = [
        {
          key: 'morning',
          enabled: prefs.morningEnabled,
          time: prefs.morningTime,
          title: 'Bom dia — Missões Evolux prontas',
          message:
            pendingCount > 0
              ? `Você tem ${pendingCount} missões aguardando hoje. Comece pela prioridade principal para proteger sua ofensiva.`
              : 'Revise sua agenda do dia e defina seu primeiro bloco de foco.',
        },
        {
          key: 'workout',
          enabled: prefs.focusOrWorkoutEnabled,
          time: prefs.focusOrWorkoutTime,
          title: 'Janela de Treino & Foco Profundo',
          message:
            'Chegou o horário configurado para sua rotina principal. Execute agora e garanta XP no seu dia.',
        },
        {
          key: 'sleep',
          enabled: prefs.sleepEnabled,
          time: prefs.sleepTime,
          title: 'Encerramento & Higiene do Sono',
          message:
            'Hora de desacelerar telas, revisar pendências concluídas e preparar sua recuperação para amanhã.',
        },
      ];

      const updates: Record<string, string> = {};

      for (const slot of slots) {
        if (!slot.enabled) continue;
        const targetMinutes = parseMinutesOfDay(slot.time);
        if (targetMinutes === null) continue;

        const diff = nowMinutes - targetMinutes;
        const triggerKey = `${todayStr}_${slot.key}`;
        if (diff >= 0 && diff <= 2 && lastMap[slot.key] !== triggerKey) {
          updates[slot.key] = triggerKey;
          state.addLocalNotification({
            title: slot.title,
            message: slot.message,
            category: 'reminder',
          });
          await dispatchBrowserNotification(slot.title, slot.message);
        }
      }

      if (Object.keys(updates).length > 0) {
        state.updateNotificationPreferences({
          lastTriggeredMap: {
            ...lastMap,
            ...updates,
          },
        });
      }
    };

    checkReminders();
    const interval = setInterval(checkReminders, 30_000);
    return () => clearInterval(interval);
  }, []);

  return null;
}

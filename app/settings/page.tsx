'use client';

import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '@/lib/store';
import { Header } from '@/components/Header';
import { BottomNav } from '@/components/BottomNav';
import { User, Bell, Shield, Smartphone, LogOut, Sun, Moon, Clock, Send } from 'lucide-react';
import { useTheme } from 'next-themes';
import { PWAInstallButton } from '@/components/PWAInstallUI';
import { dispatchBrowserNotification } from '@/components/ReminderScheduler';
import { getDefaultNotificationPreferences } from '@/lib/onboarding';

export default function SettingsPage() {
  const {
    profile,
    logout,
    zoomLevel,
    setZoomLevel,
    updateProfile,
    updateNotificationPreferences,
    addLocalNotification,
  } = useAppStore();
  const navigate = useNavigate();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const activeTheme = resolvedTheme || theme || 'dark';
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);
  const [isEditingName, setIsEditingName] = useState(false);
  const [newName, setNewName] = useState(profile?.name || '');

  if (!profile) return null;

  const notifPrefs =
    profile.notificationPreferences ||
    getDefaultNotificationPreferences(profile.onboardingProfile?.preferredShift || 'morning');

  const handleToggleNotifications = async () => {
    const nextEnabled = !notifPrefs.enabled;
    let granted = notifPrefs.browserPermissionGranted;
    if (nextEnabled && typeof window !== 'undefined' && 'Notification' in window) {
      try {
        const res = await Notification.requestPermission();
        granted = res === 'granted';
      } catch {
        // Ignore restricted iframe
      }
    }
    updateNotificationPreferences({
      enabled: nextEnabled,
      browserPermissionGranted: granted,
    });
    setNotifFeedback(
      nextEnabled
        ? 'Lembretes ativados nos horários configurados.'
        : 'Lembretes pausados.'
    );
  };

  const handleTestReminder = async () => {
    addLocalNotification({
      title: 'Teste de Lembrete Evolux',
      message: 'Seus alertas na Central de Avisos e horários estão funcionando corretamente.',
      category: 'system',
    });
    const sentNative = await dispatchBrowserNotification(
      'Teste de Lembrete Evolux',
      'Notificações do dispositivo funcionando corretamente.'
    );
    setNotifFeedback(
      sentNative
        ? 'Notificação enviada ao dispositivo e registrada na Central de Avisos.'
        : 'Aviso registrado na Central de Avisos do app.'
    );
  };

  const handleSaveName = async () => {
    const cleanName = newName.trim();
    if (cleanName) {
      updateProfile({ name: cleanName });
      if (profile?.id) {
        const { db } = await import('@/lib/firebase');
        const { doc, updateDoc } = await import('firebase/firestore');
        await updateDoc(doc(db, 'profiles', profile.id), { name: cleanName });
      }
      setIsEditingName(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-background pb-safe-nav overflow-x-clip">
      <Header title="Configurações" subtitle="Ajustes do seu perfil" />
      
      <main className="p-5 space-y-6">
        <section className="bg-surface p-5 rounded-3xl border border-surface-light relative">
          <div className="flex items-center gap-4 mb-6">
            <div className="w-16 h-16 rounded-full bg-gradient-to-br from-neon-blue to-neon-purple p-[2px]">
              <div className="w-full h-full bg-background rounded-full flex items-center justify-center overflow-hidden">
                <User size={24} className="text-text-primary relative z-10" />
              </div>
            </div>
            <div className="flex-1">
               {isEditingName ? (
                 <div className="flex items-center gap-2">
                    <input 
                       className="bg-background border border-text-primary/10 rounded-lg px-2 py-1 text-sm text-text-primary focus:border-neon-blue w-full"
                       value={newName}
                       onChange={e => setNewName(e.target.value)}
                       autoFocus
                    />
                    <button onClick={handleSaveName} className="text-xs bg-neon-blue text-black font-bold px-2 py-1 rounded">OK</button>
                    <button onClick={() => setIsEditingName(false)} className="text-xs bg-surface-light text-text-primary px-2 py-1 rounded">X</button>
                 </div>
               ) : (
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-text-primary truncate max-w-[150px]">{profile.name}</h2>
                  <button onClick={() => setIsEditingName(true)} className="text-[10px] text-text-secondary hover:text-text-primary uppercase tracking-widest bg-text-primary/5 px-2 py-1 rounded-full">Renomear</button>
                </div>
               )}
              <p className="text-sm text-text-secondary mt-1">Plano: <span className="text-neon-purple uppercase font-bold text-[10px] tracking-widest">{profile.plan}</span></p>
            </div>
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-bold text-text-secondary uppercase tracking-widest px-2 mb-2">Preferências de Interface</h3>
          <div className="bg-surface rounded-2xl border border-surface-light overflow-hidden p-4 space-y-4">
            
            <div>
               <div className="flex items-center justify-between mb-2 gap-2">
                 <span className="text-sm font-bold text-text-primary">Zoom do App</span>
                 <div className="flex items-center gap-2">
                   {zoomLevel !== 90 && (
                     <button
                       type="button"
                       onClick={() => setZoomLevel(90)}
                       className="text-[11px] font-semibold text-text-secondary hover:text-neon-blue cursor-pointer"
                     >
                       Restaurar 90%
                     </button>
                   )}
                   <span className="text-xs font-bold font-mono tabular-nums text-neon-blue">{zoomLevel}%</span>
                 </div>
               </div>
               <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Diminuir zoom"
                    onClick={() => setZoomLevel(Math.max(65, zoomLevel - 5))}
                    className="w-10 h-10 rounded-full bg-background border border-surface-light flex items-center justify-center font-bold text-text-primary hover:border-neon-blue/40 cursor-pointer shrink-0"
                  >
                    -
                  </button>
                  <input type="range" min="65" max="135" step="5" value={zoomLevel} onChange={e => setZoomLevel(Number(e.target.value))} className="flex-1 accent-neon-blue" />
                  <button
                    type="button"
                    aria-label="Aumentar zoom"
                    onClick={() => setZoomLevel(Math.min(135, zoomLevel + 5))}
                    className="w-10 h-10 rounded-full bg-background border border-surface-light flex items-center justify-center font-bold text-text-primary hover:border-neon-blue/40 cursor-pointer shrink-0"
                  >
                    +
                  </button>
               </div>
               <p className="text-[11px] text-text-secondary mt-2">Personalize o tamanho dos elementos da tela (padrão: 90%).</p>
            </div>

            <div className="pt-4 border-t border-surface-light flex flex-col gap-3">
              <span className="text-sm font-bold text-text-primary">Tema do App</span>
              <div className="flex items-center gap-2">
                {mounted && (
                  <>
                    <button
                      type="button"
                      onClick={() => setTheme('light')} 
                      className={`flex-1 flex items-center justify-center gap-2 p-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${activeTheme === 'light' ? 'bg-neon-blue/15 border-neon-blue text-neon-blue' : 'bg-background border-surface-light text-text-secondary hover:text-text-primary'}`}
                    >
                      <Sun size={16} /> Claro
                    </button>
                    <button
                      type="button"
                      onClick={() => setTheme('dark')} 
                      className={`flex-1 flex items-center justify-center gap-2 p-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${activeTheme === 'dark' ? 'bg-neon-purple/15 border-neon-purple text-neon-purple' : 'bg-background border-surface-light text-text-secondary hover:text-text-primary'}`}
                    >
                      <Moon size={16} /> Escuro
                    </button>
                  </>
                )}
              </div>
            </div>

          </div>
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-bold text-text-secondary uppercase tracking-widest px-2 mb-2">Aplicativo no Dispositivo</h3>
          <div className="bg-surface rounded-2xl border border-surface-light p-4 space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-neon-blue/10 border border-neon-blue/30 text-neon-blue flex items-center justify-center shrink-0">
                <Smartphone size={18} />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-text-primary">Evolux na Tela Inicial</div>
                <p className="text-xs text-text-secondary leading-relaxed mt-0.5">
                  Instale gratuitamente no Android, iPhone ou computador para abrir em tela cheia.
                </p>
              </div>
            </div>
            <PWAInstallButton variant="card" />
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-bold text-text-secondary uppercase tracking-widest px-2 mb-2">Privacidade & Alertas</h3>
          
          <div className="bg-surface rounded-2xl border border-surface-light overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-surface-light">
              <div className="flex items-center gap-3">
                <Bell size={18} className="text-neon-blue" />
                <span className="text-sm font-bold text-text-primary">Lembretes & Notificações</span>
              </div>
              <button
                type="button"
                aria-label="Alternar lembretes"
                onClick={handleToggleNotifications}
                className={`w-10 h-6 rounded-full relative transition-colors cursor-pointer ${notifPrefs.enabled ? 'bg-neon-blue' : 'bg-surface-light'}`}
              >
                <div className={`w-4 h-4 bg-white rounded-full absolute top-1 transition-transform ${notifPrefs.enabled ? 'left-5' : 'left-1'}`} />
              </button>
            </div>

            {notifPrefs.enabled && (
              <div className="p-4 border-b border-surface-light space-y-3 bg-background/40">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-text-secondary flex items-center gap-1.5">
                    <Clock size={13} /> Check-in matinal
                  </span>
                  <input
                    type="time"
                    value={notifPrefs.morningTime}
                    onChange={(e) => updateNotificationPreferences({ morningTime: e.target.value })}
                    className="bg-background border border-surface-light rounded-lg px-2 py-1 text-xs font-mono tabular-nums text-text-primary"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-text-secondary flex items-center gap-1.5">
                    <Clock size={13} /> Treino & Bloco de foco
                  </span>
                  <input
                    type="time"
                    value={notifPrefs.focusOrWorkoutTime}
                    onChange={(e) => updateNotificationPreferences({ focusOrWorkoutTime: e.target.value })}
                    className="bg-background border border-surface-light rounded-lg px-2 py-1 text-xs font-mono tabular-nums text-text-primary"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-text-secondary flex items-center gap-1.5">
                    <Clock size={13} /> Higiene do sono
                  </span>
                  <input
                    type="time"
                    value={notifPrefs.sleepTime}
                    onChange={(e) => updateNotificationPreferences({ sleepTime: e.target.value })}
                    className="bg-background border border-surface-light rounded-lg px-2 py-1 text-xs font-mono tabular-nums text-text-primary"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleTestReminder}
                  className="w-full py-2 rounded-xl bg-neon-blue/10 border border-neon-blue/30 text-neon-blue text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-neon-blue/15 transition-colors cursor-pointer"
                >
                  <Send size={13} /> Testar lembrete agora
                </button>
                {notifFeedback && (
                  <p className="text-[11px] text-text-secondary leading-snug">{notifFeedback}</p>
                )}
              </div>
            )}

            <div className="flex items-center justify-between p-4 cursor-pointer hover:bg-text-primary/5 transition-colors">
              <div className="flex items-center gap-3">
                <Shield size={18} className="text-emerald-500" />
                <span className="text-sm font-bold text-text-primary">Dados Criptografados</span>
              </div>
              <span className="text-[10px] text-emerald-500 bg-emerald-500/10 px-2 py-1 rounded uppercase font-bold tracking-widest">Ativo</span>
            </div>
          </div>
        </section>

        <section className="space-y-4 pt-4">
          <button 
            onClick={async () => {
              const { auth } = await import('@/lib/firebase');
              await auth.signOut();
              const { useWorkoutStore } = await import('@/lib/workoutStore');
              useWorkoutStore.getState().resetWorkoutSystem();
              logout();
                  localStorage.removeItem('workout_q_step');
    localStorage.removeItem('workout_q_data');
    localStorage.removeItem('onboarding_step');
    localStorage.removeItem('onboarding_answers');
    localStorage.removeItem('evolux_onboarding_draft');
    localStorage.removeItem('evolux_finance');
    navigate('/login');
            }}
            className="w-full flex items-center justify-center gap-2 py-4 bg-surface border border-surface-light text-text-primary rounded-2xl text-sm font-bold hover:bg-text-primary/5 transition-colors"
          >
            <LogOut size={18} /> Sair da Conta
          </button>
        </section>
      </main>
    </div>
  );
}

'use client';

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { useAppStore } from '@/lib/store';
import { useWorkoutStore } from '@/lib/workoutStore';
import { auth } from '@/lib/firebase';
import { calculateAvatarLevel } from '@/lib/evolux';

import { User, LogOut, Settings, CreditCard, BarChart3, Star, Flame, ZoomIn, Minus, Plus } from 'lucide-react';

export function ProfileMenu() {
  const { profile, logout, zoomLevel, setZoomLevel } = useAppStore();
  const [isOpen, setIsOpen] = useState(false);
  const navigate = useNavigate();

  if (!profile) return null;

  const handleLogout = async () => {
    await auth.signOut();
    logout();
    useWorkoutStore.getState().resetWorkoutSystem();
        localStorage.removeItem('workout_q_step');
    localStorage.removeItem('workout_q_data');
    localStorage.removeItem('onboarding_step');
    localStorage.removeItem('onboarding_answers');
    localStorage.removeItem('evolux_onboarding_draft');
    localStorage.removeItem('evolux_finance');
    navigate('/login');
  };

  const menuItems = [
    { icon: User, label: 'Detalhes da Conta', onClick: () => { setIsOpen(false); navigate('/settings'); } },
    { icon: CreditCard, label: 'Meu Plano', onClick: () => { setIsOpen(false); navigate('/plans'); } },
    { icon: BarChart3, label: 'Dados de Evolução', onClick: () => { setIsOpen(false); navigate('/avatar'); } },
    { icon: Settings, label: 'Configurações', onClick: () => { setIsOpen(false); navigate('/settings'); } },
    // Only admins have access to the Admin Panel
    ...( (profile.role === 'admin' || profile.email === 'lestek.sup@gmail.com') ? [{ icon: Flame, label: 'Painel Admin', onClick: () => { setIsOpen(false); navigate('/admin'); } }] : [])
  ];

  const planLabels = {
    base: 'Evolux Base',
    orbit: 'Evolux Orbit',
    nova: 'Evolux Nova',
    infinite: 'Evolux Infinite',
  };

  const planColors = {
    base: 'text-text-secondary',
    orbit: 'text-neon-blue',
    nova: 'text-neon-purple',
    infinite: 'text-neon-pink',
  };

  return (
    <div className="relative">
      {/* Profile Icon Button */}
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="w-10 h-10 rounded-full bg-surface-light border border-neon-blue/20 flex items-center justify-center overflow-hidden hover:border-neon-blue/60 transition-colors focus:outline-none"
      >
        <div className="w-full h-full bg-gradient-to-br from-neon-blue/10 to-neon-purple/10 flex items-center justify-center text-neon-blue font-bold tracking-widest text-sm uppercase">
          {(profile?.name || profile?.email || 'U').charAt(0)}
        </div>
      </button>

      {/* Mini Profile Popover */}
      <AnimatePresence>
        {isOpen && (
          <>
            <div className="fixed inset-0 z-[90]" onClick={() => setIsOpen(false)} />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: -5 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: -5 }}
              transition={{ duration: 0.15 }}
              className="absolute top-full right-0 mt-2 w-64 max-w-[calc(100vw-24px)] max-h-[82dvh] overflow-y-auto bg-surface/95 backdrop-blur-xl border border-surface-light rounded-2xl z-[100] shadow-2xl"
            >
              <div className="p-4 border-b border-surface-light flex items-center gap-3 bg-gradient-to-br from-neon-blue/[0.04] to-transparent">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-neon-blue to-neon-purple p-[1px] shrink-0">
                  <div className="w-full h-full bg-background rounded-full flex items-center justify-center">
                    <User size={16} className="text-text-primary" />
                  </div>
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-sm font-bold font-display text-text-primary truncate">{profile.name}</h3>
                  <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                     <span className={`text-[9px] font-bold uppercase tracking-widest ${planColors[profile.plan]}`}>
                      {planLabels[profile.plan]}
                     </span>
                     {profile.plan === 'infinite' && (
                       <span className="text-[9px] font-bold uppercase tracking-wider text-neon-pink border border-neon-pink/30 bg-neon-pink/10 px-1.5 py-0.5 rounded">
                         Fundador
                       </span>
                     )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 text-center border-b border-surface-light divide-x divide-surface-light">
                <button onClick={() => { setIsOpen(false); navigate('/avatar'); }} className="px-2 py-3 hover:bg-text-primary/[0.04] transition-colors w-full flex flex-col items-center cursor-pointer">
                  <div className="text-[9px] text-text-secondary uppercase tracking-widest font-bold mb-1">Nível</div>
                  <div className="font-bold text-neon-blue text-sm flex items-center justify-center gap-1"><Star size={12} className="fill-neon-blue"/> {profile.avatarLevel}</div>
                </button>
                <button onClick={() => { setIsOpen(false); navigate('/tasks'); }} className="px-2 py-3 hover:bg-text-primary/[0.04] transition-colors w-full flex flex-col items-center cursor-pointer">
                  <div className="text-[9px] text-text-secondary uppercase tracking-widest font-bold mb-1">Streak</div>
                  <div className="font-bold text-neon-purple text-sm flex items-center justify-center gap-1"><Flame size={12} className="text-neon-purple"/> {profile.streak}</div>
                </button>
              </div>

              <div className="p-2 space-y-0.5">
                {menuItems.map((item, i) => {
                  const Icon = item.icon;
                  return (
                    <button 
                      key={i}
                      onClick={item.onClick}
                      className="w-full flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-text-primary/5 transition-colors group cursor-pointer"
                    >
                      <Icon size={14} className="text-text-secondary group-hover:text-text-primary transition-colors" />
                      <span className="text-xs font-semibold text-text-secondary group-hover:text-text-primary transition-colors">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <div
                className="mx-2 mb-2 p-2.5 rounded-xl bg-background/80 border border-surface-light space-y-2"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-text-secondary flex items-center gap-1.5">
                    <ZoomIn size={13} className="text-neon-blue" />
                    Zoom do App
                  </span>
                  <span className="text-[11px] font-mono font-bold tabular-nums text-neon-blue">
                    {zoomLevel}%
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    aria-label="Diminuir zoom do app"
                    onClick={() => setZoomLevel(Math.max(65, zoomLevel - 5))}
                    disabled={zoomLevel <= 65}
                    className="h-9 rounded-lg bg-surface border border-surface-light hover:border-neon-blue/50 text-text-primary flex items-center justify-center transition-colors disabled:opacity-40 cursor-pointer"
                  >
                    <Minus size={14} />
                  </button>
                  <button
                    type="button"
                    aria-label="Restaurar zoom padrão para 90%"
                    onClick={() => setZoomLevel(90)}
                    className={`h-9 rounded-lg border text-[11px] font-mono font-bold transition-colors cursor-pointer ${
                      zoomLevel === 90
                        ? 'bg-neon-blue/15 border-neon-blue/40 text-neon-blue'
                        : 'bg-surface border-surface-light text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    90%
                  </button>
                  <button
                    type="button"
                    aria-label="Aumentar zoom do app"
                    onClick={() => setZoomLevel(Math.min(135, zoomLevel + 5))}
                    disabled={zoomLevel >= 135}
                    className="h-9 rounded-lg bg-surface border border-surface-light hover:border-neon-blue/50 text-text-primary flex items-center justify-center transition-colors disabled:opacity-40 cursor-pointer"
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </div>

              <div className="px-2 pb-2">
                <button 
                  onClick={handleLogout}
                  className="w-full flex items-center justify-center gap-2 py-2.5 bg-red-500/10 text-red-500 rounded-lg text-[11px] uppercase tracking-widest hover:bg-red-500/15 hover:text-red-400 transition-colors font-bold cursor-pointer"
                >
                  <LogOut size={14} /> Sair
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

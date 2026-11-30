'use client';

import { Link, useLocation } from 'react-router-dom';
import { Home, CheckSquare, Target, Dumbbell, Wallet, Trophy, User } from 'lucide-react';

export function BottomNav() {
  const location = useLocation();

  const navItems = [
    { href: '/workouts', icon: Dumbbell, label: 'Treino' },
    { href: '/finance', icon: Wallet, label: 'Finanças' },
    { href: '/dashboard', icon: Home, label: 'Início' },
    { href: '/ranking', icon: Trophy, label: 'Ranking' },
    { href: '/tasks', icon: CheckSquare, label: 'Tarefas' },
  ];

  return (
    <div data-tour="bottom-nav" className="fixed bottom-0 left-0 right-0 bg-surface/95 backdrop-blur-md border-t border-surface-light pb-safe-3 pt-2 px-safe-4 z-50">
      <div className="flex justify-between items-center max-w-md mx-auto">
        {navItems.map((item) => {
          const isActive = location.pathname === item.href;
          const Icon = item.icon;
          return (
            <Link key={item.href} 
              to={item.href}
              className={`flex flex-col items-center p-2 rounded-xl transition-all duration-300 ${
                isActive ? 'text-neon-blue' : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              <Icon size={24} className={isActive ? 'drop-shadow-[0_0_8px_rgba(0,240,255,0.8)]' : ''} />
              <span className="text-[10px] mt-1 font-medium">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

'use client';

import { useNavigate } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';

interface FeatureDisabledStateProps {
  title: string;
  description: string;
  backPath?: string;
  backLabel?: string;
}

export function FeatureDisabledState({
  title,
  description,
  backPath = '/dashboard',
  backLabel = 'Voltar ao Painel',
}: FeatureDisabledStateProps) {
  const navigate = useNavigate();

  return (
    <div className="min-h-[70vh] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-surface border border-surface-light rounded-2xl p-6 text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
          <ShieldAlert size={22} />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-bold font-display text-text-primary">{title}</h2>
          <p className="text-xs text-text-secondary leading-relaxed">{description}</p>
        </div>
        <button
          onClick={() => navigate(backPath)}
          className="w-full py-3 px-4 rounded-xl bg-neon-blue text-black font-bold text-xs uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-neon-blue/90 transition-colors"
        >
          <ArrowLeft size={15} /> {backLabel}
        </button>
      </div>
    </div>
  );
}

'use client';

import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Copy,
  ArrowLeft,
  Send,
  Check,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { useSystemStore } from '@/lib/systemStore';
import { FeatureDisabledState } from '@/components/FeatureDisabledState';
import { getPlanDefinition } from '@/lib/plans';

export default function CheckoutPage() {
  const [searchParams] = useSearchParams();
  const planParam = searchParams.get('plan') || 'orbit';
  const fromOnboarding = searchParams.get('from') === 'onboarding';
  const planDef = getPlanDefinition(planParam);
  const plan = planDef.id === 'base' ? 'orbit' : planDef.id;
  const activePlan = getPlanDefinition(plan);

  const navigate = useNavigate();
  const { profile } = useAppStore();
  const { features, loaded: systemLoaded } = useSystemStore();
  const [copied, setCopied] = useState(false);
  const [requestStatus, setRequestStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (systemLoaded && !features.store) {
    return (
      <div className="min-h-[100dvh] bg-background">
        <header className="px-safe-6 pt-safe-5 pb-4 flex items-center">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="p-2 -ml-2 text-text-secondary hover:text-text-primary cursor-pointer"
          >
            <ArrowLeft size={24} />
          </button>
          <h1 className="text-xl font-bold ml-2">Finalizar Assinatura</h1>
        </header>
        <FeatureDisabledState
          title="Checkout Temporariamente Indisponível"
          description="A loja e novas assinaturas estão pausadas nas configurações globais."
        />
      </div>
    );
  }

  const PIX_KEY = '77999587570';
  const PIX_NAME = 'Luis Eduardo Santos Correia';
  const formattedPlanTitle = `${activePlan.name} (${activePlan.priceDisplay}${activePlan.cadence})`;

  const handleCopyPix = async () => {
    try {
      await navigator.clipboard.writeText(PIX_KEY);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setRequestStatus({
        type: 'error',
        message: 'Não foi possível copiar automaticamente. Chave PIX: ' + PIX_KEY,
      });
    }
  };

  const handleSendWhatsApp = async () => {
    setSubmitting(true);
    setRequestStatus(null);
    const displayUser = profile?.name || profile?.username || 'Usuário';
    const text = `Olá! Sou o usuário ${displayUser} (${
      profile?.email || ''
    }), acabei de solicitar a ativação anual do plano *${formattedPlanTitle}*.\n\nSegue o comprovante PIX abaixo:`;
    const wppUrl = `https://wa.me/5577999587570?text=${encodeURIComponent(text)}`;

    try {
      // Register pending plan_request for admin approval in AdminPlans (never auto-activate paid plan)
      if (profile?.id) {
        const { db } = await import('@/lib/firebase');
        const { doc, getDoc, updateDoc } = await import('firebase/firestore');
        const docSnap = await getDoc(doc(db, 'profiles', profile.id));
        const data = docSnap.exists() ? docSnap.data() : null;

        await updateDoc(doc(db, 'profiles', profile.id), {
          equipped_cosmetics: {
            ...(data?.equipped_cosmetics || {}),
            plan_request: plan,
            plan_request_date: new Date().toISOString(),
          },
        });
      }
      setRequestStatus({
        type: 'success',
        message:
          'Solicitação anual registrada! Envie o comprovante para liberar seu acesso de 365 dias.',
      });
      window.open(wppUrl, '_blank', 'noopener,noreferrer');
    } catch (err: any) {
      setRequestStatus({
        type: 'error',
        message:
          'Erro ao registrar solicitação: ' + (err?.message || 'tente novamente'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-background flex flex-col px-safe-6 pt-safe-5 pb-safe-6">
      <header className="mb-8 flex items-center">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="p-2 -ml-2 text-text-secondary hover:text-text-primary cursor-pointer"
        >
          <ArrowLeft size={24} />
        </button>
        <h1 className="text-xl font-bold ml-2">Finalizar Assinatura Anual</h1>
      </header>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-md w-full mx-auto bg-surface border border-surface-light rounded-3xl p-6 space-y-5"
      >
        {fromOnboarding && (
          <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-start gap-2.5">
            <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-emerald-400" />
            <span>
              Seu diagnóstico, metas e missões diárias já estão prontos! Envie o PIX abaixo para liberar seu plano <strong>{activePlan.name}</strong> ou entre no painel gratuito enquanto aguarda.
            </span>
          </div>
        )}

        <div className="text-center">
          <h2 className="text-xs font-bold uppercase tracking-widest text-neon-blue mb-2">
            Acesso Anual (365 dias) via PIX
          </h2>
          <p className="text-sm text-text-secondary leading-relaxed">
            Você selecionou o plano{' '}
            <strong className="text-text-primary">{formattedPlanTitle}</strong>.
            <br />
            <span className="text-xs font-mono text-text-secondary">
              {activePlan.monthlyEquivalent}
            </span>
          </p>
        </div>

        {/* Summary of real perks included */}
        <div className="bg-background/60 border border-surface-light rounded-2xl p-4 space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-text-secondary">
            O que será liberado na sua conta:
          </p>
          <ul className="space-y-1.5">
            {activePlan.features.map((feat) => (
              <li
                key={feat}
                className="flex items-start gap-2 text-xs text-text-primary/90 leading-snug"
              >
                <Check size={13} className="text-emerald-400 shrink-0 mt-0.5" />
                <span>{feat}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-background rounded-2xl p-4 border border-text-primary/5 text-center">
          <p className="text-xs text-text-secondary mb-1">
            Chave PIX (Celular) · Valor único {activePlan.priceDisplay}
          </p>
          <div className="text-2xl font-bold font-mono tracking-widest text-text-primary mb-2">
            {PIX_KEY}
          </div>
          <p className="text-xs text-text-secondary mb-4">
            Favorecido: {PIX_NAME}
          </p>

          <button
            type="button"
            onClick={handleCopyPix}
            className="flex items-center justify-center gap-2 w-full py-2.5 bg-text-primary/5 hover:bg-text-primary/10 rounded-xl transition-colors text-sm font-bold cursor-pointer"
          >
            {copied ? (
              <>
                <Check size={16} className="text-emerald-400" /> Chave PIX
                copiada!
              </>
            ) : (
              <>
                <Copy size={16} /> Copiar Chave PIX
              </>
            )}
          </button>
        </div>

        {requestStatus && (
          <div
            className={`p-3 rounded-xl border text-xs font-medium flex items-center gap-2 ${
              requestStatus.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-red-500/10 border-red-500/30 text-red-300'
            }`}
          >
            {requestStatus.type === 'success' ? (
              <CheckCircle2 size={15} className="shrink-0" />
            ) : (
              <AlertTriangle size={15} className="shrink-0" />
            )}
            <span>{requestStatus.message}</span>
          </div>
        )}

        <div className="border-t border-surface-light pt-5">
          <h3 className="text-sm font-bold mb-2 flex items-center gap-2">
            <Send size={16} className="text-emerald-400" />
            Envie o Comprovante
          </h3>
          <p className="text-xs text-text-secondary mb-4 leading-relaxed">
            Após realizar o PIX único anual, envie o comprovante no WhatsApp.
            Sua solicitação entra na fila de aprovação imediata para liberar 1
            ano inteiro.
          </p>

          <button
            type="button"
            onClick={handleSendWhatsApp}
            disabled={submitting}
            className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 text-text-primary rounded-xl font-bold transition-colors flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(16,185,129,0.3)] mb-3 disabled:opacity-50 cursor-pointer"
          >
            {submitting
              ? 'Registrando solicitação...'
              : 'Registrar Pedido e Enviar Comprovante'}
          </button>

          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="w-full py-3 bg-surface-light border border-text-primary/5 hover:bg-text-primary/10 text-text-secondary hover:text-text-primary rounded-xl font-bold text-xs sm:text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            Entrar no Painel (Plano Base) enquanto aguardo
          </button>
        </div>
      </motion.div>
    </div>
  );
}

'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  CheckCircle2,
  Download,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { usePWA } from '@/lib/pwa';

function DeviceInstallInstructions({
  isIOS,
  isAndroid,
  isInIframe,
}: {
  isIOS: boolean;
  isAndroid: boolean;
  isInIframe: boolean;
}) {
  if (isIOS) {
    return (
      <div className="space-y-3 text-left">
        <div className="p-3.5 rounded-xl bg-background border border-surface-light flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-neon-blue/10 border border-neon-blue/30 text-neon-blue flex items-center justify-center shrink-0">
            <Share size={17} />
          </div>
          <div>
            <div className="text-xs sm:text-sm font-bold text-text-primary">
              1. Toque em Compartilhar
            </div>
            <p className="text-xs text-text-secondary leading-relaxed mt-0.5">
              Na barra inferior ou superior do Safari, toque no ícone de compartilhar.
            </p>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-background border border-surface-light flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-neon-purple/10 border border-neon-purple/30 text-neon-purple flex items-center justify-center shrink-0">
            <PlusSquare size={17} />
          </div>
          <div>
            <div className="text-xs sm:text-sm font-bold text-text-primary">
              2. Adicionar à Tela de Início
            </div>
            <p className="text-xs text-text-secondary leading-relaxed mt-0.5">
              Role a lista, toque em <strong className="text-text-primary">&quot;Adicionar à Tela de Início&quot;</strong> e confirme em <strong className="text-text-primary">&quot;Adicionar&quot;</strong>.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3 text-left">
      <div className="p-3.5 rounded-xl bg-background border border-surface-light flex items-start gap-3">
        <div className="w-9 h-9 rounded-lg bg-neon-blue/10 border border-neon-blue/30 text-neon-blue flex items-center justify-center shrink-0">
          <MoreVertical size={17} />
        </div>
        <div>
          <div className="text-xs sm:text-sm font-bold text-text-primary">
            1. Abra o menu do navegador
          </div>
          <p className="text-xs text-text-secondary leading-relaxed mt-0.5">
            {isAndroid
              ? 'Toque nos 3 pontinhos (⋮) no canto superior direito do Chrome ou Samsung Internet.'
              : 'Clique no ícone de instalar na barra de endereço ou abra o menu do navegador.'}
          </p>
        </div>
      </div>

      <div className="p-3.5 rounded-xl bg-background border border-surface-light flex items-start gap-3">
        <div className="w-9 h-9 rounded-lg bg-neon-purple/10 border border-neon-purple/30 text-neon-purple flex items-center justify-center shrink-0">
          <Smartphone size={17} />
        </div>
        <div>
          <div className="text-xs sm:text-sm font-bold text-text-primary">
            2. Instalar aplicativo / Adicionar à tela inicial
          </div>
          <p className="text-xs text-text-secondary leading-relaxed mt-0.5">
            Toque em <strong className="text-text-primary">&quot;Instalar aplicativo&quot;</strong> ou <strong className="text-text-primary">&quot;Adicionar à tela inicial&quot;</strong> para criar o atalho em tela cheia.
          </p>
        </div>
      </div>

      {isInIframe && (
        <p className="text-[11px] text-amber-300/90 leading-relaxed px-1">
          Dica: se estiver visualizando dentro de uma prévia incorporada, abra o link diretamente no Chrome ou Safari para instalar no dispositivo.
        </p>
      )}
    </div>
  );
}

export function PostOnboardingInstallModal({ active }: { active: boolean }) {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isAndroid,
    isInIframe,
    postOnboardingPending,
    postOnboardingCelebration,
    install,
    dismissPostOnboardingPending,
    triggerPostOnboardingCelebration,
  } = usePWA();
  const [installing, setInstalling] = useState(false);

  const visible = active && postOnboardingPending && !isInstalled;
  const installedJustNow = active && postOnboardingCelebration;
  if (!visible && !installedJustNow) return null;

  const handleInstallClick = async () => {
    setInstalling(true);
    const result = await install();
    setInstalling(false);
    if (result === 'accepted') {
      triggerPostOnboardingCelebration();
    }
  };

  return (
    <AnimatePresence>
      {(visible || installedJustNow) && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm px-safe-4 pt-safe-3 pb-safe-3 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="w-full max-w-md bg-surface border border-surface-light rounded-2xl p-5 sm:p-6 shadow-[0_24px_80px_rgba(0,0,0,0.75)] space-y-5"
          >
            {installedJustNow ? (
              <div className="py-4 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto">
                  <CheckCircle2 size={24} />
                </div>
                <h3 className="text-lg font-display font-bold text-text-primary">
                  Evolux instalado com sucesso
                </h3>
                <p className="text-xs sm:text-sm text-text-secondary">
                  O ícone já foi adicionado à tela inicial do seu dispositivo.
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <img
                      src="/pwa-192x192.png"
                      alt="Ícone Evolux"
                      width={48}
                      height={48}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-xl border border-surface-light shrink-0"
                    />
                    <div>
                      <div className="text-xs font-semibold text-neon-blue">
                        App pronto para instalar
                      </div>
                      <h3 className="text-lg font-display font-bold text-text-primary leading-tight">
                        Adicione o Evolux ao seu celular
                      </h3>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={dismissPostOnboardingPending}
                    aria-label="Fechar aviso de instalação"
                    className="p-2 text-text-secondary hover:text-text-primary shrink-0 cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>

                <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                  Abra o Evolux direto da tela inicial em tela cheia, sem precisar passar por loja de aplicativos e totalmente gratuito.
                </p>

                {isInstallable ? (
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={handleInstallClick}
                      disabled={installing}
                      className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-neon-blue text-black font-bold text-sm flex items-center justify-center gap-2 hover:bg-neon-blue/90 transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      <Download size={17} />
                      <span>
                        {installing ? 'Abrindo instalação...' : 'Instalar aplicativo em 1 toque'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={dismissPostOnboardingPending}
                      className="w-full min-h-[42px] rounded-xl text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
                    >
                      Continuar no navegador por enquanto
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <DeviceInstallInstructions
                      isIOS={isIOS}
                      isAndroid={isAndroid}
                      isInIframe={isInIframe}
                    />
                    <button
                      type="button"
                      onClick={dismissPostOnboardingPending}
                      className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-neon-blue text-black font-bold text-sm hover:bg-neon-blue/90 transition-colors cursor-pointer"
                    >
                      Entendi, ir para meu painel
                    </button>
                  </div>
                )}
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function PWAInstallButton({
  variant = 'card',
  onInstallAttempt,
  onInstalled,
  inOnboarding = false,
}: {
  variant?: 'card' | 'compact';
  onInstallAttempt?: () => void;
  onInstalled?: () => void;
  inOnboarding?: boolean;
}) {
  const { isInstallable, isInstalled, isIOS, isAndroid, isInIframe, install } = usePWA();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  if (isInstalled) {
    if (variant === 'compact') return null;
    return (
      <div className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30">
        <div className="flex items-center gap-3 min-w-0">
          <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />
          <div className="min-w-0">
            <div className="text-sm font-bold text-text-primary">App instalado neste dispositivo</div>
            <p className="text-xs text-text-secondary">
              {inOnboarding
                ? 'Você já está executando o Evolux em modo aplicativo e seu progresso foi preservado.'
                : 'Você já está executando o Evolux em modo aplicativo.'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const handleAction = async () => {
    setStatusMessage(null);
    onInstallAttempt?.();
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'accepted') {
        setStatusMessage('Evolux adicionado à sua tela inicial.');
        onInstalled?.();
        return;
      }
      if (outcome === 'dismissed') {
        return;
      }
    }
    setShowGuideModal(true);
  };

  return (
    <>
      {variant === 'compact' ? (
        <button
          type="button"
          onClick={handleAction}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-surface border border-neon-blue/40 hover:border-neon-blue text-xs sm:text-sm font-bold text-neon-blue flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download size={15} />
          <span>{isInstallable ? 'Instalar app' : 'Adicionar à tela inicial'}</span>
        </button>
      ) : (
        <div className="space-y-3">
          <button
            type="button"
            onClick={handleAction}
            className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-neon-blue text-black font-bold text-sm flex items-center justify-center gap-2 hover:bg-neon-blue/90 transition-colors cursor-pointer"
          >
            <Download size={17} />
            <span>
              {isInstallable
                ? 'Instalar Evolux no Celular (1 toque)'
                : isIOS
                  ? 'Instalar no iPhone / iPad (ver passos)'
                  : 'Instalar Evolux como Aplicativo'}
            </span>
          </button>

          {statusMessage && (
            <p className="text-xs text-emerald-400 font-medium text-center">{statusMessage}</p>
          )}
        </div>
      )}

      {showGuideModal && (
        <div className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm px-safe-4 pt-safe-3 pb-safe-3 sm:p-4">
          <div className="w-full max-w-md max-h-[85dvh] overflow-y-auto bg-surface border border-surface-light rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-neon-blue">
                  {isIOS ? 'iPhone & iPad (Safari)' : 'Instalação no dispositivo'}
                </div>
                <h3 className="text-lg font-display font-bold text-text-primary mt-0.5">
                  Como instalar o Evolux
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="Fechar instruções"
                className="p-2 text-text-secondary hover:text-text-primary cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <DeviceInstallInstructions
              isIOS={isIOS}
              isAndroid={isAndroid}
              isInIframe={isInIframe}
            />

            {inOnboarding && (
              <p className="text-xs text-neon-blue/90 bg-neon-blue/10 border border-neon-blue/25 rounded-xl px-3.5 py-2.5 leading-relaxed">
                Seu progresso até esta etapa já foi salvo na sua conta. Ao abrir o app instalado, entre com seu usuário e você continuará exatamente daqui.
              </p>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full min-h-[46px] rounded-xl bg-neon-blue text-black font-bold text-sm hover:bg-neon-blue/90 transition-colors cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const { isOnline } = usePWA();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed top-safe-3 left-1/2 -translate-x-1/2 z-[95] px-4 py-2 rounded-xl bg-amber-500 text-black text-xs font-bold shadow-lg flex items-center gap-2 whitespace-nowrap"
    >
      <WifiOff size={14} />
      <span>Sem internet — modo offline em cache ativo</span>
    </div>
  );
}

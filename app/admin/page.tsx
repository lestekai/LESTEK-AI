'use client';

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { auth, db } from '@/lib/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { ADMIN_EMAIL } from '@/lib/admin';
import { useSystemStore } from '@/lib/systemStore';
import { Shield, Loader2, ArrowLeft, Menu, X, AlertTriangle } from 'lucide-react';
import { ADMIN_TABS } from '@/components/admin/AdminConfig';

import AdminOverview from '@/components/admin/AdminOverview';
import AdminUsers from '@/components/admin/AdminUsers';
import AdminFeedbacks from '@/components/admin/AdminFeedbacks';
import AdminDatabase from '@/components/admin/AdminDatabase';
import AdminPlans from '@/components/admin/AdminPlans';
import AdminAI from '@/components/admin/AdminAI';
import AdminNotifications from '@/components/admin/AdminNotifications';
import AdminLogs from '@/components/admin/AdminLogs';
import AdminSettings from '@/components/admin/AdminSettings';

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { maintenance } = useSystemStore();
  const [isAdmin, setIsAdmin] = useState(false);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(async (user) => {
      if (!user) {
        navigate('/login');
        return;
      }

      try {
        const docSnap = await getDoc(doc(db, 'profiles', user.uid));
        const data = docSnap.exists() ? docSnap.data() : null;

        if (user.email === ADMIN_EMAIL || data?.role === 'admin') {
          setIsAdmin(true);
          setLoading(false);
        } else {
          navigate('/dashboard');
        }
      } catch (error) {
        console.error('Error checking admin status:', error);
        navigate('/dashboard');
      }
    });

    return () => unsubscribe();
  }, [navigate]);

  if (loading) {
    return (
      <div className="min-h-[100dvh] bg-background flex flex-col items-center justify-center px-safe-6 pt-safe-6 pb-safe-6 text-text-primary gap-3">
        <Loader2 className="animate-spin text-neon-blue" size={28} />
        <p className="text-text-secondary text-xs font-medium">Verificando acesso administrativo...</p>
      </div>
    );
  }

  if (!isAdmin) return null;

  const currentTabInfo = ADMIN_TABS.find((t) => t.id === activeTab);

  const renderContent = () => {
    switch (activeTab) {
      case 'dashboard':
        return <AdminOverview />;
      case 'users':
        return <AdminUsers />;
      case 'plans':
        return <AdminPlans />;
      case 'feedback':
        return <AdminFeedbacks />;
      case 'database':
        return <AdminDatabase />;
      case 'ai':
        return <AdminAI />;
      case 'notifications':
        return <AdminNotifications />;
      case 'logs':
        return <AdminLogs />;
      case 'settings':
        return <AdminSettings />;
      default:
        return (
          <div className="p-10 text-center border border-surface-light rounded-xl bg-surface">
            <p className="text-text-secondary text-sm">Módulo indisponível.</p>
          </div>
        );
    }
  };

  const handleSelectTab = (tabId: string) => {
    setActiveTab(tabId);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-[100dvh] bg-background text-text-primary flex flex-col md:flex-row">
      {/* Mobile Header */}
      <header className="md:hidden sticky top-0 z-40 pt-safe bg-surface border-b border-surface-light px-safe-4 min-h-[calc(3.5rem+var(--safe-top))] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-background transition-colors shrink-0"
            aria-label="Abrir menu admin"
          >
            {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
          <span className="text-sm font-bold text-text-primary truncate">
            {currentTabInfo?.label || 'Admin'}
          </span>
        </div>
        <button
          onClick={() => navigate('/dashboard')}
          className="px-3 py-1.5 rounded-lg border border-surface-light text-xs font-semibold text-text-secondary hover:text-text-primary flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <ArrowLeft size={14} /> App
        </button>
      </header>

      {/* Mobile Drawer Nav */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-black/70 flex">
          <div className="w-64 max-w-[82vw] bg-surface border-r border-surface-light flex flex-col h-full pb-safe">
            <div className="pt-safe min-h-[calc(3.5rem+var(--safe-top))] px-4 border-b border-surface-light flex items-center justify-between">
              <span className="font-bold font-display text-sm flex items-center gap-2 whitespace-nowrap">
                <Shield className="text-neon-blue" size={16} /> Evolux Admin
              </span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-text-secondary hover:text-text-primary"
                aria-label="Fechar menu"
              >
                <X size={18} />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {ADMIN_TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => handleSelectTab(tab.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-neon-blue/10 text-neon-blue font-semibold'
                        : 'text-text-secondary hover:bg-text-primary/5 hover:text-text-primary'
                    }`}
                  >
                    <Icon size={16} className="shrink-0" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Desktop Sidebar (240px) */}
      <aside className="hidden md:flex w-60 bg-surface border-r border-surface-light flex-shrink-0 flex-col md:h-screen md:sticky md:top-0">
        <div className="h-14 px-5 border-b border-surface-light flex items-center gap-2.5">
          <Shield className="text-neon-blue shrink-0" size={18} />
          <span className="font-bold font-display text-sm tracking-tight text-text-primary whitespace-nowrap">
            Evolux Admin
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-3 space-y-0.5">
          {ADMIN_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-neon-blue/10 text-neon-blue font-semibold'
                    : 'text-text-secondary hover:bg-text-primary/5 hover:text-text-primary font-medium'
                }`}
              >
                <Icon size={16} className="shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-surface-light">
          <button
            onClick={() => navigate('/dashboard')}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg border border-surface-light text-xs font-semibold text-text-secondary hover:text-text-primary hover:bg-background transition-colors whitespace-nowrap"
          >
            <ArrowLeft size={14} /> Voltar ao App
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col bg-background">
        <div className="hidden md:flex h-14 border-b border-surface-light px-8 items-center justify-between gap-4 bg-background">
          <div className="flex items-center gap-2 text-xs text-text-secondary">
            <span>Admin</span>
            <span aria-hidden="true">/</span>
            <span className="font-semibold text-text-primary">{currentTabInfo?.label || 'Painel'}</span>
          </div>
          {maintenance && (
            <button
              onClick={() => setActiveTab('settings')}
              className="flex items-center gap-1.5 text-xs font-semibold text-amber-400 hover:text-amber-300 transition-colors whitespace-nowrap"
            >
              <AlertTriangle size={14} /> Modo manutenção ativo
            </button>
          )}
        </div>

        <main className="flex-1 p-4 md:p-8 pb-20">
          <div className="max-w-6xl mx-auto space-y-6">
            {maintenance && (
              <div className="md:hidden flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
                <span className="flex items-center gap-2">
                  <AlertTriangle size={14} className="shrink-0" />
                  Modo manutenção ativo
                </span>
                {activeTab !== 'settings' && (
                  <button onClick={() => setActiveTab('settings')} className="underline font-semibold whitespace-nowrap">
                    Configurar
                  </button>
                )}
              </div>
            )}
            {renderContent()}
          </div>
        </main>
      </div>
    </div>
  );
}

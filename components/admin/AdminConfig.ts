import {
  Shield,
  Users,
  Database,
  LayoutDashboard,
  MessageSquare,
  BrainCircuit,
  Send,
  FileText,
  CreditCard,
} from 'lucide-react';

export const ADMIN_TABS = [
  { id: 'dashboard', label: 'Visão Geral', icon: LayoutDashboard },
  { id: 'users', label: 'Usuários', icon: Users },
  { id: 'plans', label: 'Planos', icon: CreditCard },
  { id: 'feedback', label: 'Feedbacks', icon: MessageSquare },
  { id: 'database', label: 'Banco de Dados', icon: Database },
  { id: 'ai', label: 'Coach IA', icon: BrainCircuit },
  { id: 'notifications', label: 'Notificações', icon: Send },
  { id: 'logs', label: 'Auditoria', icon: FileText },
  { id: 'settings', label: 'Sistema', icon: Shield },
];

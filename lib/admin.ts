import { db } from './firebase';
import { collection, addDoc } from 'firebase/firestore';

export const ADMIN_EMAIL = 'lestek.sup@gmail.com';

export const isAdminProfile = (profile?: { role?: string; email?: string } | null): boolean => {
  if (!profile) return false;
  return profile.role === 'admin' || profile.email === ADMIN_EMAIL;
};

export const parseTimestampMs = (val: any): number => {
  if (!val) return 0;
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  if (typeof val?.toMillis === 'function') return val.toMillis();
  if (typeof val?.seconds === 'number') return val.seconds * 1000;
  const parsed = new Date(val).getTime();
  return isNaN(parsed) ? 0 : parsed;
};

export const formatLocalDateYYYYMMDD = (date: Date = new Date()): string => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

export const parseLocalExpirationEndMs = (expiresAt?: string | null): number | null => {
  if (!expiresAt) return null;
  const trimmed = expiresAt.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split('-').map(Number);
    return new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
  }
  const ms = new Date(trimmed).getTime();
  return isNaN(ms) ? null : ms;
};

export const logAdminAction = async (
  adminId: string,
  actionType: string,
  targetId: string,
  details?: any
) => {
  try {
    await addDoc(collection(db, 'admin_logs'), {
      user_id: adminId,
      action_type: actionType,
      target_id: targetId,
      details: details || {},
      created_at: new Date().toISOString()
    });
  } catch (e) {
    console.warn('[AdminLog] Falha ao registrar log de auditoria:', e);
  }
};

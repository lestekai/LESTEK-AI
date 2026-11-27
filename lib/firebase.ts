import { initializeApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = !getApps().length ? initializeApp(firebaseConfig) : getApps()[0];
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId || '(default)');
export const auth = getAuth(app);

export type OperationType = 'create' | 'read' | 'update' | 'delete' | 'list';

export function handleFirestoreError(error: any, operation: OperationType, path: string) {
  const errMessage = error?.message || String(error);
  const errCode = error?.code || 'unknown';
  const info = {
    operation,
    path,
    code: errCode,
    message: errMessage,
    timestamp: new Date().toISOString()
  };
  console.error(`[Firestore Error] ${operation.toUpperCase()} at ${path}:`, info);
  return info;
}

// Coordination lock so AuthProvider does not race with LoginPage during new account registration
let activeRegistrationLock = false;

export function setRegistrationLock(locked: boolean) {
  activeRegistrationLock = locked;
}

export function isRegistrationLocked(): boolean {
  return activeRegistrationLock;
}

export const getSecondaryAuth = () => {
  const apps = getApps();
  let secondaryApp = apps.find(a => a.name === 'SecondaryApp');
  if (!secondaryApp) {
    secondaryApp = initializeApp(firebaseConfig, 'SecondaryApp');
  }
  return getAuth(secondaryApp);
};

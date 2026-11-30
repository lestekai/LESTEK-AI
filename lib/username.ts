import { db } from '@/lib/firebase';
import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';

export const USERNAME_LOOKUP_COLLECTION = 'username_lookup';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Returns true when the user typed something intended as an email address
 * (contains '@' after the first character). Leading '@handle' is treated as a username.
 */
export function looksLikeEmailInput(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('@')) return false;
  return trimmed.includes('@');
}

export function isValidEmailAddress(raw: string): boolean {
  return EMAIL_PATTERN.test(raw.trim());
}

/**
 * Normalizes any username, handle ('@user'), or display-style username into a canonical
 * Firestore-safe document key matching ^[a-z0-9_.-]+$.
 */
export function normalizeUsernameKey(raw: string): string {
  const normalized = String(raw || '')
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '')
    .replace(/[^a-z0-9_.-]/g, '')
    .slice(0, 100);

  if (!normalized || normalized === '.' || normalized === '..') {
    return '';
  }
  return normalized;
}

export function deriveUsernameFromEmail(email: string): string {
  const localPart = String(email || '').split('@')[0] || '';
  return normalizeUsernameKey(localPart) || 'explorador';
}

export interface ResolvedLoginIdentifier {
  kind: 'email' | 'username';
  email: string;
  usernameKey: string;
  fromLookup: boolean;
  invalidEmail?: boolean;
}

/**
 * Resolves either an email address or a username (with or without leading '@')
 * into the actual Firebase Auth email needed for signInWithEmailAndPassword / password reset.
 */
export async function resolveLoginIdentifier(rawIdentifier: string): Promise<ResolvedLoginIdentifier> {
  const trimmed = rawIdentifier.trim();

  if (looksLikeEmailInput(trimmed)) {
    const cleanEmail = trimmed.toLowerCase().slice(0, 150);
    if (!isValidEmailAddress(cleanEmail)) {
      return {
        kind: 'email',
        email: '',
        usernameKey: '',
        fromLookup: false,
        invalidEmail: true,
      };
    }
    return {
      kind: 'email',
      email: cleanEmail,
      usernameKey: deriveUsernameFromEmail(cleanEmail),
      fromLookup: false,
    };
  }

  const usernameKey = normalizeUsernameKey(trimmed);
  if (!usernameKey) {
    return {
      kind: 'username',
      email: '',
      usernameKey: '',
      fromLookup: false,
    };
  }

  try {
    const lookupSnap = await getDoc(doc(db, USERNAME_LOOKUP_COLLECTION, usernameKey));
    if (lookupSnap.exists()) {
      const data = lookupSnap.data() as { email?: unknown };
      if (typeof data?.email === 'string' && isValidEmailAddress(data.email)) {
        return {
          kind: 'username',
          email: data.email.trim().toLowerCase().slice(0, 150),
          usernameKey,
          fromLookup: true,
        };
      }
    }
  } catch (err) {
    console.warn('Username lookup failed, falling back to @evolux.app:', err);
  }

  return {
    kind: 'username',
    email: `${usernameKey}@evolux.app`.slice(0, 150),
    usernameKey,
    fromLookup: false,
  };
}

export async function isUsernameAvailable(
  usernameKey: string,
  currentUid?: string
): Promise<boolean> {
  const cleanKey = normalizeUsernameKey(usernameKey);
  if (!cleanKey) return false;
  try {
    const snap = await getDoc(doc(db, USERNAME_LOOKUP_COLLECTION, cleanKey));
    if (!snap.exists()) return true;
    const ownerUid = snap.data()?.uid;
    return Boolean(currentUid && ownerUid === currentUid);
  } catch {
    return true;
  }
}

export async function syncUsernameLookup(params: {
  uid: string;
  username?: string | null;
  email?: string | null;
  previousUsername?: string | null;
}): Promise<string | null> {
  const { uid, username, email, previousUsername } = params;
  const cleanEmail = String(email || '').trim().toLowerCase().slice(0, 150);
  if (!uid || !isValidEmailAddress(cleanEmail)) return null;

  const cleanKey = normalizeUsernameKey(username || '') || deriveUsernameFromEmail(cleanEmail);
  if (!cleanKey) return null;

  try {
    const targetRef = doc(db, USERNAME_LOOKUP_COLLECTION, cleanKey);
    const existingSnap = await getDoc(targetRef);

    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as { uid?: string; email?: string; username?: string };
      if (existingData.uid && existingData.uid !== uid) {
        // Username key already claimed by another user; do not overwrite.
        return null;
      }
      if (existingData.email === cleanEmail && existingData.username === cleanKey && existingData.uid === uid) {
        return cleanKey;
      }
    }

    await setDoc(targetRef, {
      uid,
      username: cleanKey,
      email: cleanEmail,
      updated_at: new Date().toISOString(),
    });

    if (previousUsername) {
      const prevKey = normalizeUsernameKey(previousUsername);
      if (prevKey && prevKey !== cleanKey) {
        await deleteUsernameLookupIfOwned(prevKey, uid);
      }
    }

    return cleanKey;
  } catch (err) {
    console.warn('Could not sync username_lookup:', err);
    return null;
  }
}

export async function deleteUsernameLookupIfOwned(
  username: string | null | undefined,
  uid: string
): Promise<void> {
  const cleanKey = normalizeUsernameKey(username || '');
  if (!cleanKey || !uid) return;
  try {
    const ref = doc(db, USERNAME_LOOKUP_COLLECTION, cleanKey);
    const snap = await getDoc(ref);
    if (snap.exists() && snap.data()?.uid === uid) {
      await deleteDoc(ref);
    }
  } catch (err) {
    console.warn('Could not delete stale username_lookup:', err);
  }
}

export async function backfillUsernameLookups(
  profilesList: Array<{ id?: string; username?: string; email?: string }>
): Promise<number> {
  let syncedCount = 0;
  for (const item of profilesList) {
    const uid = String(item?.id || '').trim();
    const email = String(item?.email || '').trim().toLowerCase();
    if (!uid || !isValidEmailAddress(email)) continue;

    const candidateKey = normalizeUsernameKey(item?.username || '') || deriveUsernameFromEmail(email);
    if (!candidateKey) continue;

    try {
      const ref = doc(db, USERNAME_LOOKUP_COLLECTION, candidateKey);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          uid,
          username: candidateKey,
          email,
          updated_at: new Date().toISOString(),
        });
        syncedCount += 1;
      } else {
        const data = snap.data() as { uid?: string; email?: string; username?: string };
        if (data?.uid === uid && (data?.email !== email || data?.username !== candidateKey)) {
          await setDoc(ref, {
            uid,
            username: candidateKey,
            email,
            updated_at: new Date().toISOString(),
          });
          syncedCount += 1;
        }
      }
    } catch {
      // Skip individual entry errors during background backfill
    }
  }
  return syncedCount;
}

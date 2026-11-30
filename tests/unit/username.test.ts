import { describe, expect, it, vi, beforeEach } from 'vitest';

const mockGetDoc = vi.fn();
const mockSetDoc = vi.fn();
const mockDeleteDoc = vi.fn();
const mockDoc = vi.fn((_db, col, id) => ({ col, id }));

vi.mock('@/lib/firebase', () => ({
  db: { __mockDb: true },
}));

vi.mock('firebase/firestore', () => ({
  doc: (...args: any[]) => mockDoc(...args),
  getDoc: (...args: any[]) => mockGetDoc(...args),
  setDoc: (...args: any[]) => mockSetDoc(...args),
  deleteDoc: (...args: any[]) => mockDeleteDoc(...args),
}));

import {
  deriveUsernameFromEmail,
  isValidEmailAddress,
  looksLikeEmailInput,
  normalizeUsernameKey,
  resolveLoginIdentifier,
} from '@/lib/username';

describe('username & login identifier resolution', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('distinguishes email inputs from @handle and plain usernames', () => {
    expect(looksLikeEmailInput('usuario@gmail.com')).toBe(true);
    expect(looksLikeEmailInput('usuario@gmail')).toBe(true);
    expect(looksLikeEmailInput('@usuario')).toBe(false);
    expect(looksLikeEmailInput('usuario')).toBe(false);
    expect(looksLikeEmailInput('joao.silva')).toBe(false);

    expect(isValidEmailAddress('usuario@gmail.com')).toBe(true);
    expect(isValidEmailAddress('usuario@gmail')).toBe(false);
  });

  it('normalizes usernames, handles, accents, and spaces consistently', () => {
    expect(normalizeUsernameKey('@Lestek.Sup')).toBe('lestek.sup');
    expect(normalizeUsernameKey('  João Silva  ')).toBe('joaosilva');
    expect(normalizeUsernameKey('..')).toBe('');
    expect(deriveUsernameFromEmail('Maria.Oliveira@gmail.com')).toBe('maria.oliveira');
  });

  it('resolves username backed by real email via username_lookup', async () => {
    mockGetDoc.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({ uid: 'u1', username: 'joao', email: 'joao@gmail.com' }),
    });

    const resolved = await resolveLoginIdentifier('@Joao');
    expect(resolved).toEqual({
      kind: 'username',
      email: 'joao@gmail.com',
      usernameKey: 'joao',
      fromLookup: true,
    });
  });

  it('falls back to @evolux.app when username is not in lookup yet', async () => {
    mockGetDoc.mockResolvedValueOnce({
      exists: () => false,
    });

    const resolved = await resolveLoginIdentifier('codinome_1');
    expect(resolved).toEqual({
      kind: 'username',
      email: 'codinome_1@evolux.app',
      usernameKey: 'codinome_1',
      fromLookup: false,
    });
  });

  it('validates real email inputs directly without querying username_lookup', async () => {
    const resolved = await resolveLoginIdentifier('Cliente@Empresa.com');
    expect(mockGetDoc).not.toHaveBeenCalled();
    expect(resolved).toEqual({
      kind: 'email',
      email: 'cliente@empresa.com',
      usernameKey: 'cliente',
      fromLookup: false,
    });
  });
});

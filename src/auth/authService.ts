export type AuthProviderType = 'local' | 'google';
export type AuthRole = 'admin' | 'usuario';

export interface AuthUserRecord {
  id: string;
  name: string;
  email: string;
  provider: AuthProviderType;
  role: AuthRole;
  saltHex?: string;
  passwordHashHex?: string;
  iterations?: number;
  needsPasswordSetup?: boolean; // True for pre-registered Google account until local password is set
  createdAt: string;
  lastLoginAt?: string;
}

export interface AuthSession {
  userId: string;
  name: string;
  email: string;
  provider: AuthProviderType;
  role: AuthRole;
  token: string;
  issuedAt: number;
  expiresAt: number;
  rememberMe: boolean;
}

export interface AuthSettings {
  inactivityMinutes: number; // 0 = disabled
}

interface LockoutState {
  failedAttempts: number;
  lockedUntil: number; // epoch ms
}

const STORAGE_USERS_KEY = 'cronograma_auth_users_v2';
const STORAGE_LEGACY_USER_KEY = 'cronograma_auth_user_v1';
const STORAGE_SESSION_LOCAL_KEY = 'cronograma_auth_session_local_v1';
const STORAGE_SESSION_TAB_KEY = 'cronograma_auth_session_tab_v1';
const STORAGE_LOCKOUT_KEY = 'cronograma_auth_lockout_v1';
const STORAGE_SETTINGS_KEY = 'cronograma_auth_settings_v1';

const PBKDF2_ITERATIONS = 100_000;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 60_000; // 60 seconds
const SESSION_TAB_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours
const SESSION_REMEMBER_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

/**
 * Pre-registered Google account reference from the project profile.
 * Never stores a hardcoded password: on first local sign-in, the user
 * sets a dedicated local password for this app (until real Google OAuth is added).
 */
const DEFAULT_GOOGLE_ACCOUNT: AuthUserRecord = {
  id: 'usr-google-primary',
  name: 'Roberto Salas',
  email: 'rsalasglp@gmail.com',
  provider: 'google',
  role: 'admin',
  needsPasswordSetup: true,
  createdAt: '2026-04-15T00:00:00.000Z',
};

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : `0${hex}`;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function isWebCryptoAvailable(): boolean {
  return typeof window !== 'undefined' && !!window.crypto?.subtle;
}

async function derivePasswordHash(
  password: string,
  salt: Uint8Array,
  iterations: number
): Promise<string> {
  if (!isWebCryptoAvailable()) {
    throw new Error(
      'Este navegador no ofrece Web Crypto seguro (usa HTTPS o localhost).'
    );
  }
  const encoder = new TextEncoder();
  const baseKey = await window.crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derivedBits = await window.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    256
  );
  return bytesToHex(new Uint8Array(derivedBits));
}

function generateRandomHex(byteLength: number): string {
  const arr = new Uint8Array(byteLength);
  window.crypto.getRandomValues(arr);
  return bytesToHex(arr);
}

export function evaluatePasswordStrength(password: string): {
  score: number; // 0..4
  label: 'Muy débil' | 'Débil' | 'Media' | 'Fuerte' | 'Excelente';
  colorClass: string;
} {
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score++;

  if (score <= 0) return { score: 0, label: 'Muy débil', colorClass: 'bg-red-500' };
  if (score === 1) return { score: 1, label: 'Débil', colorClass: 'bg-orange-500' };
  if (score === 2) return { score: 2, label: 'Media', colorClass: 'bg-amber-500' };
  if (score === 3) return { score: 3, label: 'Fuerte', colorClass: 'bg-emerald-500' };
  return { score: 4, label: 'Excelente', colorClass: 'bg-emerald-700' };
}

export function getUserInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'US';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function persistUsers(users: AuthUserRecord[]): void {
  localStorage.setItem(STORAGE_USERS_KEY, JSON.stringify(users));
}

export function getRegisteredUsers(): AuthUserRecord[] {
  try {
    let users: AuthUserRecord[] = [];
    const rawV2 = localStorage.getItem(STORAGE_USERS_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      if (Array.isArray(parsed)) {
        users = parsed.map((u: Partial<AuthUserRecord>) => ({
          ...(u as AuthUserRecord),
          role:
            u.email?.toLowerCase() === DEFAULT_GOOGLE_ACCOUNT.email.toLowerCase()
              ? 'admin'
              : u.role === 'admin'
              ? 'admin'
              : 'usuario',
        }));
      }
    } else {
      // Migrate legacy single-user record if present
      const rawLegacy = localStorage.getItem(STORAGE_LEGACY_USER_KEY);
      if (rawLegacy) {
        const legacy = JSON.parse(rawLegacy) as AuthUserRecord;
        if (legacy?.email && legacy?.passwordHashHex) {
          users = [
            {
              ...legacy,
              provider: legacy.provider || 'local',
              role: 'admin',
              needsPasswordSetup: false,
            },
          ];
        }
      }
    }

    // Ensure pre-registered Google account exists in registry
    const hasGoogle = users.some(
      (u) => u.email.toLowerCase() === DEFAULT_GOOGLE_ACCOUNT.email.toLowerCase()
    );
    if (!hasGoogle) {
      users = [DEFAULT_GOOGLE_ACCOUNT, ...users];
    }

    return users;
  } catch {
    return [DEFAULT_GOOGLE_ACCOUNT];
  }
}

export function getStoredUser(email?: string): AuthUserRecord | null {
  const users = getRegisteredUsers();
  if (email) {
    return (
      users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase()) || null
    );
  }
  return users[0] || null;
}

export function hasRegisteredUser(): boolean {
  return getRegisteredUsers().length > 0;
}

export function getAuthSettings(): AuthSettings {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (!raw) return { inactivityMinutes: 15 };
    const parsed = JSON.parse(raw) as Partial<AuthSettings>;
    const mins = typeof parsed.inactivityMinutes === 'number' ? parsed.inactivityMinutes : 15;
    return { inactivityMinutes: Math.max(0, Math.min(120, mins)) };
  } catch {
    return { inactivityMinutes: 15 };
  }
}

export function saveAuthSettings(settings: AuthSettings): void {
  localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
}

export function getLockoutState(): LockoutState {
  try {
    const raw = localStorage.getItem(STORAGE_LOCKOUT_KEY);
    if (!raw) return { failedAttempts: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw) as LockoutState;
    if (parsed.lockedUntil && Date.now() >= parsed.lockedUntil) {
      localStorage.removeItem(STORAGE_LOCKOUT_KEY);
      return { failedAttempts: 0, lockedUntil: 0 };
    }
    return {
      failedAttempts: parsed.failedAttempts || 0,
      lockedUntil: parsed.lockedUntil || 0,
    };
  } catch {
    return { failedAttempts: 0, lockedUntil: 0 };
  }
}

export function getRemainingLockoutSeconds(): number {
  const lock = getLockoutState();
  if (!lock.lockedUntil || Date.now() >= lock.lockedUntil) return 0;
  return Math.ceil((lock.lockedUntil - Date.now()) / 1000);
}

function recordFailedAttempt(): { remainingAttempts: number; lockedSeconds: number } {
  const current = getLockoutState();
  const nextAttempts = current.failedAttempts + 1;
  if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
    const lockedUntil = Date.now() + LOCKOUT_DURATION_MS;
    localStorage.setItem(
      STORAGE_LOCKOUT_KEY,
      JSON.stringify({ failedAttempts: 0, lockedUntil })
    );
    return { remainingAttempts: 0, lockedSeconds: Math.ceil(LOCKOUT_DURATION_MS / 1000) };
  }
  localStorage.setItem(
    STORAGE_LOCKOUT_KEY,
    JSON.stringify({ failedAttempts: nextAttempts, lockedUntil: 0 })
  );
  return { remainingAttempts: MAX_FAILED_ATTEMPTS - nextAttempts, lockedSeconds: 0 };
}

function clearLockout(): void {
  localStorage.removeItem(STORAGE_LOCKOUT_KEY);
}

function saveSession(session: AuthSession): void {
  sessionStorage.removeItem(STORAGE_SESSION_TAB_KEY);
  localStorage.removeItem(STORAGE_SESSION_LOCAL_KEY);
  if (session.rememberMe) {
    localStorage.setItem(STORAGE_SESSION_LOCAL_KEY, JSON.stringify(session));
  } else {
    sessionStorage.setItem(STORAGE_SESSION_TAB_KEY, JSON.stringify(session));
  }
}

function createSessionForUser(user: AuthUserRecord, rememberMe: boolean): AuthSession {
  const nowMs = Date.now();
  const session: AuthSession = {
    userId: user.id,
    name: user.name,
    email: user.email,
    provider: user.provider,
    role: user.role || 'usuario',
    token: generateRandomHex(24),
    issuedAt: nowMs,
    expiresAt: nowMs + (rememberMe ? SESSION_REMEMBER_TTL_MS : SESSION_TAB_TTL_MS),
    rememberMe,
  };
  saveSession(session);
  return session;
}

export function getActiveSession(): AuthSession | null {
  try {
    const raw =
      sessionStorage.getItem(STORAGE_SESSION_TAB_KEY) ||
      localStorage.getItem(STORAGE_SESSION_LOCAL_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as AuthSession;
    if (!session?.token || !session?.expiresAt || Date.now() >= session.expiresAt) {
      clearSession();
      return null;
    }
    return {
      ...session,
      role:
        session.email?.toLowerCase() === DEFAULT_GOOGLE_ACCOUNT.email.toLowerCase()
          ? 'admin'
          : session.role || 'usuario',
    };
  } catch {
    clearSession();
    return null;
  }
}

export function updateUserRole(
  targetUserId: string,
  newRole: AuthRole,
  actorSession: AuthSession
): AuthUserRecord[] {
  if (actorSession.role !== 'admin') {
    throw new Error('Solo un administrador puede modificar roles.');
  }
  const users = getRegisteredUsers();
  const target = users.find((u) => u.id === targetUserId);
  if (!target) {
    throw new Error('Usuario no encontrado.');
  }
  if (target.id === actorSession.userId && newRole !== 'admin') {
    throw new Error('No puedes quitarte tu propio acceso de administrador.');
  }
  if (target.email.toLowerCase() === DEFAULT_GOOGLE_ACCOUNT.email.toLowerCase() && newRole !== 'admin') {
    throw new Error('La cuenta administradora principal debe conservar rol ADMIN.');
  }
  const updated = users.map((u) =>
    u.id === targetUserId ? { ...u, role: newRole } : u
  );
  persistUsers(updated);
  return updated;
}

export function clearSession(): void {
  sessionStorage.removeItem(STORAGE_SESSION_TAB_KEY);
  localStorage.removeItem(STORAGE_SESSION_LOCAL_KEY);
}

export async function registerUser(params: {
  name: string;
  email: string;
  password: string;
  rememberMe: boolean;
}): Promise<AuthSession> {
  const cleanName = params.name.trim();
  const cleanEmail = params.email.trim().toLowerCase();

  if (cleanName.length < 2) {
    throw new Error('Ingresa tu nombre completo.');
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Ingresa un correo electrónico válido.');
  }
  if (params.password.length < 8) {
    throw new Error('La contraseña debe tener al menos 8 caracteres.');
  }

  const users = getRegisteredUsers();
  const existing = users.find((u) => u.email.toLowerCase() === cleanEmail);
  if (existing && !existing.needsPasswordSetup) {
    throw new Error('Este correo ya está registrado. Usa "Iniciar Sesión".');
  }

  const salt = new Uint8Array(16);
  window.crypto.getRandomValues(salt);
  const passwordHashHex = await derivePasswordHash(
    params.password,
    salt,
    PBKDF2_ITERATIONS
  );

  const nowIso = new Date().toISOString();
  let finalUser: AuthUserRecord;

  if (existing && existing.needsPasswordSetup) {
    finalUser = {
      ...existing,
      name: cleanName || existing.name,
      saltHex: bytesToHex(salt),
      passwordHashHex,
      iterations: PBKDF2_ITERATIONS,
      needsPasswordSetup: false,
      lastLoginAt: nowIso,
    };
    persistUsers(users.map((u) => (u.id === existing.id ? finalUser : u)));
  } else {
    finalUser = {
      id: `usr-${Date.now()}`,
      name: cleanName,
      email: cleanEmail,
      provider: 'local',
      role: 'usuario',
      saltHex: bytesToHex(salt),
      passwordHashHex,
      iterations: PBKDF2_ITERATIONS,
      needsPasswordSetup: false,
      createdAt: nowIso,
      lastLoginAt: nowIso,
    };
    persistUsers([...users, finalUser]);
  }

  clearLockout();
  return createSessionForUser(finalUser, params.rememberMe);
}

/**
 * Sets a dedicated local app password for a pre-registered Google account
 * on first sign-in (so real Google password is never stored or needed).
 */
export async function activateGoogleAccountLocalPassword(params: {
  email: string;
  password: string;
  rememberMe: boolean;
}): Promise<AuthSession> {
  const cleanEmail = params.email.trim().toLowerCase();
  const users = getRegisteredUsers();
  const target = users.find(
    (u) => u.email.toLowerCase() === cleanEmail && u.needsPasswordSetup
  );
  if (!target) {
    throw new Error('Esta cuenta no está pendiente de activación.');
  }
  if (params.password.length < 8) {
    throw new Error('La contraseña debe tener al menos 8 caracteres.');
  }

  const salt = new Uint8Array(16);
  window.crypto.getRandomValues(salt);
  const passwordHashHex = await derivePasswordHash(
    params.password,
    salt,
    PBKDF2_ITERATIONS
  );

  const nowIso = new Date().toISOString();
  const updated: AuthUserRecord = {
    ...target,
    saltHex: bytesToHex(salt),
    passwordHashHex,
    iterations: PBKDF2_ITERATIONS,
    needsPasswordSetup: false,
    lastLoginAt: nowIso,
  };
  persistUsers(users.map((u) => (u.id === target.id ? updated : u)));
  clearLockout();
  return createSessionForUser(updated, params.rememberMe);
}

export async function loginWithCredentials(params: {
  email: string;
  password: string;
  rememberMe: boolean;
}): Promise<AuthSession> {
  const lockSeconds = getRemainingLockoutSeconds();
  if (lockSeconds > 0) {
    throw new Error(`Demasiados intentos fallidos. Espera ${lockSeconds}s para reintentar.`);
  }

  const cleanEmail = params.email.trim().toLowerCase();
  const users = getRegisteredUsers();
  const user = users.find((u) => u.email.toLowerCase() === cleanEmail);

  if (!user) {
    const { remainingAttempts, lockedSeconds } = recordFailedAttempt();
    if (lockedSeconds > 0) {
      throw new Error(
        `Acceso bloqueado temporalmente por seguridad (${lockedSeconds}s).`
      );
    }
    throw new Error(
      `Usuario no registrado o credenciales incorrectas. Te quedan ${remainingAttempts} intento${
        remainingAttempts === 1 ? '' : 's'
      }.`
    );
  }

  if (user.needsPasswordSetup || !user.saltHex || !user.passwordHashHex) {
    throw new Error('GOOGLE_NEEDS_SETUP');
  }

  const candidateHash = await derivePasswordHash(
    params.password,
    hexToBytes(user.saltHex),
    user.iterations || PBKDF2_ITERATIONS
  );

  const passwordMatches = constantTimeEqualHex(candidateHash, user.passwordHashHex);
  if (!passwordMatches) {
    const { remainingAttempts, lockedSeconds } = recordFailedAttempt();
    if (lockedSeconds > 0) {
      throw new Error(
        `Acceso bloqueado temporalmente por seguridad (${lockedSeconds}s).`
      );
    }
    throw new Error(
      `Credenciales incorrectas. Te quedan ${remainingAttempts} intento${
        remainingAttempts === 1 ? '' : 's'
      }.`
    );
  }

  clearLockout();
  const updatedUser: AuthUserRecord = {
    ...user,
    lastLoginAt: new Date().toISOString(),
  };
  persistUsers(users.map((u) => (u.id === user.id ? updatedUser : u)));
  return createSessionForUser(updatedUser, params.rememberMe);
}

export async function changeUserPassword(params: {
  email: string;
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  const users = getRegisteredUsers();
  const user = users.find(
    (u) => u.email.toLowerCase() === params.email.trim().toLowerCase()
  );
  if (!user || !user.saltHex || !user.passwordHashHex) {
    throw new Error('No se encontró la cuenta activa.');
  }
  if (params.newPassword.length < 8) {
    throw new Error('La nueva contraseña debe tener al menos 8 caracteres.');
  }
  if (params.newPassword === params.currentPassword) {
    throw new Error('La nueva contraseña debe ser diferente a la actual.');
  }

  const currentHash = await derivePasswordHash(
    params.currentPassword,
    hexToBytes(user.saltHex),
    user.iterations || PBKDF2_ITERATIONS
  );
  if (!constantTimeEqualHex(currentHash, user.passwordHashHex)) {
    throw new Error('La contraseña actual es incorrecta.');
  }

  const newSalt = new Uint8Array(16);
  window.crypto.getRandomValues(newSalt);
  const newHash = await derivePasswordHash(params.newPassword, newSalt, PBKDF2_ITERATIONS);

  const updated: AuthUserRecord = {
    ...user,
    saltHex: bytesToHex(newSalt),
    passwordHashHex: newHash,
    iterations: PBKDF2_ITERATIONS,
    needsPasswordSetup: false,
  };
  persistUsers(users.map((u) => (u.id === user.id ? updated : u)));
}

// Backwards-compatible alias
export const registerInitialUser = registerUser;

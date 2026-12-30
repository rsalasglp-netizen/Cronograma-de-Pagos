import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';

export type AuthProviderType = 'local' | 'google' | 'email';
export type AuthRole = 'admin' | 'usuario';

export interface AuthUserRecord {
  id: string;
  name: string;
  email: string;
  provider: AuthProviderType;
  role: AuthRole;
  isActive: boolean;
  createdAt: string;
  lastLoginAt?: string;
}

export interface AuthAuditLogEntry {
  id: string;
  userId: string | null;
  userEmail: string;
  userName: string | null;
  action:
    | 'SIGN_UP'
    | 'SIGN_IN'
    | 'SIGN_OUT'
    | 'ROLE_CHANGED'
    | 'USER_STATUS_CHANGED'
    | 'PROFILE_UPDATED'
    | 'USER_DELETED'
    | 'LOAN_CREATED'
    | 'LOAN_UPDATED'
    | 'LOAN_REVERSED'
    | 'PAYMENT_RECORDED'
    | 'SIMULATION_SAVED';
  details: Record<string, unknown>;
  deviceInfo: string | null;
  createdAt: string;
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

const STORAGE_SETTINGS_KEY = 'cronograma_auth_settings_v1';
const STORAGE_LOCKOUT_KEY = 'cronograma_auth_lockout_v1';

const DEFAULT_PUBLIC_APP_URL =
  'https://rsalasglp-netizen.github.io/Cronograma-de-Pagos/';

function getEmailRedirectUrl(): string {
  const configured = (import.meta.env.VITE_PUBLIC_APP_URL as string | undefined)?.trim();
  if (configured) return configured;
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      return `${window.location.origin}${window.location.pathname}`;
    }
  }
  return DEFAULT_PUBLIC_APP_URL;
}
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 60_000;

export { isSupabaseConfigured };

function getDeviceInfo(): string {
  if (typeof navigator === 'undefined') return 'Desconocido';
  return navigator.userAgent.slice(0, 140);
}

export function isWebCryptoAvailable(): boolean {
  return typeof window !== 'undefined' && !!window.crypto?.subtle;
}

export function evaluatePasswordStrength(password: string): {
  score: number;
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

export function getRemainingLockoutSeconds(): number {
  try {
    const raw = localStorage.getItem(STORAGE_LOCKOUT_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { failedAttempts: number; lockedUntil: number };
    if (!parsed.lockedUntil || Date.now() >= parsed.lockedUntil) {
      localStorage.removeItem(STORAGE_LOCKOUT_KEY);
      return 0;
    }
    return Math.ceil((parsed.lockedUntil - Date.now()) / 1000);
  } catch {
    return 0;
  }
}

function recordFailedAttempt(): { remainingAttempts: number; lockedSeconds: number } {
  try {
    const raw = localStorage.getItem(STORAGE_LOCKOUT_KEY);
    const current = raw ? (JSON.parse(raw) as { failedAttempts: number }) : { failedAttempts: 0 };
    const nextAttempts = (current.failedAttempts || 0) + 1;
    if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
      localStorage.setItem(
        STORAGE_LOCKOUT_KEY,
        JSON.stringify({ failedAttempts: 0, lockedUntil: Date.now() + LOCKOUT_DURATION_MS })
      );
      return { remainingAttempts: 0, lockedSeconds: Math.ceil(LOCKOUT_DURATION_MS / 1000) };
    }
    localStorage.setItem(
      STORAGE_LOCKOUT_KEY,
      JSON.stringify({ failedAttempts: nextAttempts, lockedUntil: 0 })
    );
    return { remainingAttempts: MAX_FAILED_ATTEMPTS - nextAttempts, lockedSeconds: 0 };
  } catch {
    return { remainingAttempts: MAX_FAILED_ATTEMPTS - 1, lockedSeconds: 0 };
  }
}

function clearLockout(): void {
  localStorage.removeItem(STORAGE_LOCKOUT_KEY);
}

interface ProfileRow {
  id: string;
  email: string;
  full_name: string;
  role: AuthRole;
  is_active?: boolean;
  provider: string;
  created_at: string;
  last_sign_in_at: string | null;
}

function mapProfileRow(row: ProfileRow): AuthUserRecord {
  const provider: AuthProviderType =
    row.provider === 'google' ? 'google' : row.provider === 'local' ? 'local' : 'email';
  return {
    id: row.id,
    name: row.full_name || row.email,
    email: row.email,
    provider,
    role: row.role === 'admin' ? 'admin' : 'usuario',
    isActive: row.is_active !== false,
    createdAt: row.created_at,
    lastLoginAt: row.last_sign_in_at || undefined,
  };
}

export async function logAuditEvent(
  session: AuthSession,
  action: AuthAuditLogEntry['action'],
  details: Record<string, unknown> = {}
): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.from('auth_audit_logs').insert({
      user_id: session.userId,
      user_email: session.email,
      user_name: session.name,
      action,
      details,
      device_info: getDeviceInfo(),
    });
  } catch {
    // Non-blocking audit log write
  }
}

async function buildSessionFromSupabaseUser(
  userId: string,
  fallbackEmail: string,
  fallbackName: string,
  accessToken: string,
  expiresAtSec: number | undefined,
  rememberMe: boolean
): Promise<AuthSession> {
  let role: AuthRole = 'usuario';
  let name = fallbackName;
  let email = fallbackEmail;
  let provider: AuthProviderType = 'email';

  if (supabase) {
    const { data } = await supabase
      .from('profiles')
      .select('id, email, full_name, role, is_active, provider, created_at, last_sign_in_at')
      .eq('id', userId)
      .single();

    if (data) {
      const row = data as ProfileRow;
      if (row.is_active === false) {
        await supabase.auth.signOut();
        throw new Error('Tu cuenta ha sido suspendida por un administrador.');
      }
      role = row.role === 'admin' ? 'admin' : 'usuario';
      name = row.full_name || name;
      email = row.email || email;
      provider = row.provider === 'google' ? 'google' : 'email';
    }
  }

  return {
    userId,
    name,
    email,
    provider,
    role,
    token: accessToken,
    issuedAt: Date.now(),
    expiresAt: expiresAtSec ? expiresAtSec * 1000 : Date.now() + 3600_000,
    rememberMe,
  };
}

export async function restoreSupabaseSession(): Promise<AuthSession | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.user) return null;

  const u = data.session.user;
  const metaName =
    (u.user_metadata?.full_name as string | undefined) ||
    (u.user_metadata?.name as string | undefined) ||
    (u.email?.split('@')[0] || 'Usuario');

  try {
    return await buildSessionFromSupabaseUser(
      u.id,
      u.email || '',
      metaName,
      data.session.access_token,
      data.session.expires_at,
      true
    );
  } catch {
    return null;
  }
}

export async function registerUser(params: {
  name: string;
  email: string;
  password: string;
  rememberMe: boolean;
}): Promise<{ session: AuthSession | null; needsEmailConfirmation: boolean }> {
  if (!supabase) {
    throw new Error('Base de datos Supabase no configurada.');
  }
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

  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password: params.password,
    options: {
      data: {
        full_name: cleanName,
      },
      emailRedirectTo: getEmailRedirectUrl(),
    },
  });

  if (error) {
    if (error.message.toLowerCase().includes('already registered')) {
      throw new Error('Este correo ya está registrado. Usa "Iniciar sesión".');
    }
    throw new Error(error.message);
  }

  if (!data.session?.user) {
    return { session: null, needsEmailConfirmation: true };
  }

  clearLockout();
  const session = await buildSessionFromSupabaseUser(
    data.session.user.id,
    data.session.user.email || cleanEmail,
    cleanName,
    data.session.access_token,
    data.session.expires_at,
    params.rememberMe
  );
  return { session, needsEmailConfirmation: false };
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
  if (!supabase) {
    throw new Error('Base de datos Supabase no configurada.');
  }

  const cleanEmail = params.email.trim().toLowerCase();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: cleanEmail,
    password: params.password,
  });

  if (error || !data.session?.user) {
    const lower = (error?.message || '').toLowerCase();
    if (lower.includes('email not confirmed')) {
      throw new Error(
        'Tu correo aún no está confirmado. Revisa tu bandeja de entrada o spam.'
      );
    }
    const { remainingAttempts, lockedSeconds } = recordFailedAttempt();
    if (lockedSeconds > 0) {
      throw new Error(`Acceso bloqueado temporalmente por seguridad (${lockedSeconds}s).`);
    }
    throw new Error(
      `Credenciales incorrectas. Te quedan ${remainingAttempts} intento${
        remainingAttempts === 1 ? '' : 's'
      }.`
    );
  }

  clearLockout();
  const u = data.session.user;
  const metaName =
    (u.user_metadata?.full_name as string | undefined) ||
    (u.user_metadata?.name as string | undefined) ||
    (u.email?.split('@')[0] || 'Usuario');

  // Update last_sign_in_at timestamp in public.profiles
  await supabase
    .from('profiles')
    .update({
      last_sign_in_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', u.id);

  const session = await buildSessionFromSupabaseUser(
    u.id,
    u.email || cleanEmail,
    metaName,
    data.session.access_token,
    data.session.expires_at,
    params.rememberMe
  );

  await logAuditEvent(session, 'SIGN_IN', { provider: session.provider });
  return session;
}

export async function signOutUser(session?: AuthSession | null): Promise<void> {
  if (session) {
    await logAuditEvent(session, 'SIGN_OUT');
  }
  if (supabase) {
    await supabase.auth.signOut();
  }
}

export async function changeUserPassword(params: {
  email: string;
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  if (!supabase) {
    throw new Error('Base de datos Supabase no configurada.');
  }
  if (params.newPassword.length < 8) {
    throw new Error('La nueva contraseña debe tener al menos 8 caracteres.');
  }
  if (params.newPassword === params.currentPassword) {
    throw new Error('La nueva contraseña debe ser diferente a la actual.');
  }

  // Re-authenticate with current password before changing
  const { error: checkError } = await supabase.auth.signInWithPassword({
    email: params.email.trim().toLowerCase(),
    password: params.currentPassword,
  });
  if (checkError) {
    throw new Error('La contraseña actual es incorrecta.');
  }

  const { error } = await supabase.auth.updateUser({
    password: params.newPassword,
  });
  if (error) {
    throw new Error(error.message);
  }
}

export async function fetchAllProfiles(): Promise<AuthUserRecord[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, full_name, role, is_active, provider, created_at, last_sign_in_at')
    .order('created_at', { ascending: false });

  if (error || !data) return [];
  return (data as ProfileRow[]).map(mapProfileRow);
}

export async function fetchAuditLogs(limit = 100): Promise<AuthAuditLogEntry[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('auth_audit_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error || !data) return [];
  return (
    data as Array<{
      id: string;
      user_id: string | null;
      user_email: string;
      user_name: string | null;
      action: AuthAuditLogEntry['action'];
      details: Record<string, unknown> | null;
      device_info: string | null;
      created_at: string;
    }>
  ).map((row) => ({
    id: row.id,
    userId: row.user_id,
    userEmail: row.user_email,
    userName: row.user_name,
    action: row.action,
    details: row.details || {},
    deviceInfo: row.device_info,
    createdAt: row.created_at,
  }));
}

export async function updateUserRole(
  targetUserId: string,
  newRole: AuthRole,
  actorSession: AuthSession
): Promise<AuthUserRecord[]> {
  if (!supabase) {
    throw new Error('Base de datos Supabase no configurada.');
  }
  if (actorSession.role !== 'admin') {
    throw new Error('Solo un administrador puede modificar roles.');
  }
  if (targetUserId === actorSession.userId && newRole !== 'admin') {
    throw new Error('No puedes quitarte tu propio acceso de administrador.');
  }

  const { error } = await supabase
    .from('profiles')
    .update({ role: newRole, updated_at: new Date().toISOString() })
    .eq('id', targetUserId);

  if (error) {
    throw new Error(error.message);
  }

  await logAuditEvent(actorSession, 'ROLE_CHANGED', {
    target_user_id: targetUserId,
    new_role: newRole,
  });

  return fetchAllProfiles();
}

export async function updateUserActiveStatus(
  targetUserId: string,
  isActive: boolean,
  actorSession: AuthSession
): Promise<AuthUserRecord[]> {
  if (!supabase) throw new Error('Base de datos Supabase no configurada.');
  if (actorSession.role !== 'admin') {
    throw new Error('Solo un administrador puede suspender o reactivar cuentas.');
  }
  if (targetUserId === actorSession.userId && !isActive) {
    throw new Error('No puedes suspender tu propia cuenta de administrador.');
  }
  const { error } = await supabase
    .from('profiles')
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq('id', targetUserId);
  if (error) throw new Error(error.message);

  await logAuditEvent(actorSession, 'USER_STATUS_CHANGED', {
    target_user_id: targetUserId,
    is_active: isActive,
  });
  return fetchAllProfiles();
}

export async function updateUserFullName(
  targetUserId: string,
  fullName: string,
  actorSession: AuthSession
): Promise<AuthUserRecord[]> {
  if (!supabase) throw new Error('Base de datos Supabase no configurada.');
  const cleanName = fullName.trim();
  if (cleanName.length < 2) {
    throw new Error('El nombre debe tener al menos 2 caracteres.');
  }
  if (actorSession.role !== 'admin' && actorSession.userId !== targetUserId) {
    throw new Error('No tienes permiso para editar este perfil.');
  }
  const { error } = await supabase
    .from('profiles')
    .update({ full_name: cleanName, updated_at: new Date().toISOString() })
    .eq('id', targetUserId);
  if (error) throw new Error(error.message);

  await logAuditEvent(actorSession, 'PROFILE_UPDATED', {
    target_user_id: targetUserId,
    new_name: cleanName,
  });
  return fetchAllProfiles();
}

export async function deleteUserAsAdmin(
  targetUserId: string,
  reason: string,
  actorSession: AuthSession
): Promise<AuthUserRecord[]> {
  if (!supabase) throw new Error('Base de datos Supabase no configurada.');
  if (actorSession.role !== 'admin') {
    throw new Error('Solo un administrador puede eliminar usuarios.');
  }
  if (targetUserId === actorSession.userId) {
    throw new Error('No puedes eliminar tu propia cuenta de administrador.');
  }

  const { data, error } = await supabase.functions.invoke('admin-delete-user', {
    body: {
      userId: targetUserId,
      reason: reason.trim() || 'Eliminado por administrador',
    },
  });

  if (error) {
    throw new Error(error.message || 'Error al eliminar el usuario en el servidor.');
  }
  if ((data as { error?: string } | null)?.error) {
    throw new Error((data as { error: string }).error);
  }

  return fetchAllProfiles();
}

export async function fetchCurrentProfile(userId: string): Promise<AuthUserRecord | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, full_name, role, is_active, provider, created_at, last_sign_in_at')
    .eq('id', userId)
    .single();
  if (error || !data) return null;
  return mapProfileRow(data as ProfileRow);
}

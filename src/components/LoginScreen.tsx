import React, { useEffect, useState } from 'react';
import {
  AuthSession,
  activateGoogleAccountLocalPassword,
  evaluatePasswordStrength,
  getRegisteredUsers,
  getRemainingLockoutSeconds,
  isWebCryptoAvailable,
  loginWithCredentials,
  registerUser,
} from '../auth/authService';

interface LoginScreenProps {
  onAuthenticated: (session: AuthSession) => void;
  lockReason?: 'inactivity' | 'manual' | null;
}

type AuthMode = 'login' | 'register' | 'activate-google';

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onAuthenticated,
  lockReason,
}) => {
  const registeredUsers = getRegisteredUsers();
  const [mode, setMode] = useState<AuthMode>('login');

  const [name, setName] = useState('');
  const [email, setEmail] = useState(registeredUsers[0]?.email || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isExited, setIsExited] = useState(false);
  const [lockoutSeconds, setLockoutSeconds] = useState<number>(() =>
    getRemainingLockoutSeconds()
  );

  const cryptoReady = isWebCryptoAvailable();
  const strength = evaluatePasswordStrength(password);

  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const timer = window.setInterval(() => {
      const rem = getRemainingLockoutSeconds();
      setLockoutSeconds(rem);
      if (rem === 0) {
        setError(null);
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [lockoutSeconds]);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    setPassword('');
    setConfirmPassword('');
  };

  const handleCancelExit = () => {
    setName('');
    setPassword('');
    setConfirmPassword('');
    setRememberMe(false);
    setShowPassword(false);
    setError(null);
    setIsExited(true);
  };

  const handleSelectQuickAccount = (accountEmail: string, needsSetup?: boolean) => {
    setEmail(accountEmail);
    setError(null);
    setPassword('');
    setConfirmPassword('');
    setMode(needsSetup ? 'activate-google' : 'login');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!cryptoReady) {
      setError('Este navegador no dispone de cifrado Web Crypto (usa localhost o HTTPS).');
      return;
    }

    if ((mode === 'register' || mode === 'activate-google') && password !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setIsSubmitting(true);
    try {
      let session: AuthSession;
      if (mode === 'register') {
        session = await registerUser({ name, email, password, rememberMe });
      } else if (mode === 'activate-google') {
        session = await activateGoogleAccountLocalPassword({
          email,
          password,
          rememberMe,
        });
      } else {
        session = await loginWithCredentials({ email, password, rememberMe });
      }
      onAuthenticated(session);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo validar el acceso.';
      if (msg === 'GOOGLE_NEEDS_SETUP') {
        setMode('activate-google');
        setPassword('');
        setConfirmPassword('');
        setError(null);
      } else {
        setError(msg);
        setLockoutSeconds(getRemainingLockoutSeconds());
        setPassword('');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isExited) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4 font-sans">
        <div className="w-full max-w-md bg-white border-2 border-slate-900 shadow-[6px_6px_0px_0px_#0f172a] overflow-hidden text-center">
          <div className="bg-slate-900 text-white p-6 border-b-2 border-slate-900">
            <span className="material-symbols-outlined text-[40px] text-amber-300">
              logout
            </span>
            <h1 className="text-xl font-black uppercase tracking-tight mt-2">
              Acceso Cancelado
            </h1>
            <p className="text-xs font-bold text-slate-300 mt-1">
              Has salido de la pantalla de inicio de sesión. Ya puedes cerrar esta pestaña o volver a ingresar.
            </p>
          </div>
          <div className="p-6">
            <button
              type="button"
              id="btn-auth-reopen"
              onClick={() => {
                setIsExited(false);
                setMode('login');
                setError(null);
              }}
              className="w-full bg-indigo-600 border-2 border-slate-900 text-white py-3 text-xs font-black uppercase tracking-widest hover:bg-indigo-700 transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              <span className="material-symbols-outlined text-[18px]">login</span>
              VOLVER A INGRESAR
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 overflow-y-auto flex items-start sm:items-center justify-center p-3 sm:p-4 font-sans">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-white border-2 border-slate-900 shadow-[6px_6px_0px_0px_#0f172a] flex flex-col max-h-[calc(100vh-1.5rem)] sm:max-h-[calc(100vh-2rem)]"
      >
        {/* Compact Top Security Header */}
        <div className="bg-slate-900 text-white px-5 py-4 border-b-2 border-slate-900 shrink-0">
          <div className="flex items-center justify-between mb-2">
            <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-widest px-2 py-0.5 bg-amber-300 text-slate-900 border border-slate-900">
              <span className="material-symbols-outlined text-[13px]">lock</span>
              Acceso Protegido
            </span>
            <span className="text-[9px] font-mono font-bold text-slate-400">
              PBKDF2 · SHA-256
            </span>
          </div>
          <h1 className="text-xl font-black uppercase tracking-tight leading-none">
            Cronograma de Pagos
          </h1>
          <p className="text-[11px] font-bold text-slate-300 mt-1">
            {mode === 'login'
              ? 'Ingresa con tu usuario y contraseña registrados.'
              : mode === 'activate-google'
              ? 'Define tu clave local para tu cuenta Google.'
              : 'Crea un nuevo usuario para acceder al aplicativo.'}
          </p>
        </div>

        {/* Mode Toggle Tabs */}
        <div className="grid grid-cols-2 border-b-2 border-slate-900 bg-slate-100 shrink-0">
          <button
            type="button"
            id="tab-auth-login"
            onClick={() => switchMode('login')}
            className={`py-2.5 text-[11px] font-black uppercase tracking-widest transition-all cursor-pointer border-r-2 border-slate-900 ${
              mode === 'login' || mode === 'activate-google'
                ? 'bg-white text-slate-900'
                : 'bg-slate-200 text-slate-500 hover:text-slate-900'
            }`}
          >
            Iniciar Sesión
          </button>
          <button
            type="button"
            id="tab-auth-register"
            onClick={() => switchMode('register')}
            className={`py-2.5 text-[11px] font-black uppercase tracking-widest transition-all cursor-pointer ${
              mode === 'register'
                ? 'bg-white text-slate-900'
                : 'bg-slate-200 text-slate-500 hover:text-slate-900'
            }`}
          >
            Crear Cuenta
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-5 space-y-3 overflow-y-auto flex-1">
          {lockReason === 'inactivity' && !error && (
            <div className="bg-amber-50 border-2 border-amber-900 p-2.5 text-[11px] font-bold text-amber-900 flex items-center gap-2">
              <span className="material-symbols-outlined text-[16px]">schedule</span>
              Sesión bloqueada automáticamente por inactividad.
            </div>
          )}

          {/* Registered Accounts Quick Picker */}
          {(mode === 'login' || mode === 'activate-google') && registeredUsers.length > 0 && (
            <div className="space-y-1">
              <p className="text-[9px] font-black uppercase tracking-widest text-slate-500">
                Cuentas registradas
              </p>
              <div className="space-y-1">
                {registeredUsers.map((u) => {
                  const isSelected = email.trim().toLowerCase() === u.email.toLowerCase();
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => handleSelectQuickAccount(u.email, u.needsPasswordSetup)}
                      className={`w-full px-2.5 py-2 border-2 text-left flex items-center justify-between gap-2 transition-all cursor-pointer ${
                        isSelected
                          ? 'border-indigo-700 bg-indigo-50'
                          : 'border-slate-300 bg-slate-50 hover:border-slate-900'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-black text-slate-900 truncate">
                          {u.name}
                        </p>
                        <p className="text-[10px] font-bold text-slate-600 truncate">
                          {u.email}
                        </p>
                      </div>
                      <span
                        className={`text-[9px] font-black uppercase px-2 py-0.5 border shrink-0 ${
                          u.provider === 'google'
                            ? 'bg-amber-200 text-slate-900 border-slate-900'
                            : 'bg-slate-900 text-white border-slate-900'
                        }`}
                      >
                        {u.provider === 'google'
                          ? u.needsPasswordSetup
                            ? 'Google · Activar'
                            : 'Google'
                          : 'Registrado'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {mode === 'activate-google' && (
            <div className="bg-amber-50 border-2 border-amber-900 p-2.5 text-[10px] font-bold text-amber-900 leading-snug">
              <strong>Cuenta Google ({email}).</strong> Crea una contraseña exclusiva para
              esta app (no uses tu clave real de Google). Luego entrarás siempre con tu correo y esa clave.
            </div>
          )}

          {lockoutSeconds > 0 && (
            <div className="bg-red-50 border-2 border-red-900 p-2.5 text-xs font-black text-red-900 flex items-center gap-2">
              <span className="material-symbols-outlined text-[16px]">gpp_maybe</span>
              Acceso bloqueado temporalmente. Espera {lockoutSeconds}s.
            </div>
          )}

          {error && lockoutSeconds === 0 && (
            <div className="bg-red-50 border-2 border-red-900 p-2.5 text-xs font-bold text-red-900 flex items-center gap-2">
              <span className="material-symbols-outlined text-[16px]">error</span>
              {error}
            </div>
          )}

          {mode === 'register' && (
            <div>
              <label
                htmlFor="auth-name"
                className="text-[10px] font-black uppercase tracking-widest text-slate-700 block mb-1"
              >
                Nombre Completo
              </label>
              <input
                id="auth-name"
                type="text"
                required
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Roberto Salas"
                className="w-full text-xs font-bold p-2.5 border-2 border-slate-900 bg-white focus:outline-none focus:bg-slate-50"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="text-[10px] font-black uppercase tracking-widest text-slate-700 block mb-1"
            >
              Usuario / Correo Electrónico
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              readOnly={mode === 'activate-google'}
              placeholder="usuario@correo.com"
              className="w-full text-xs font-bold p-2.5 border-2 border-slate-900 bg-white focus:outline-none focus:bg-slate-50 read-only:bg-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="text-[10px] font-black uppercase tracking-widest text-slate-700 block mb-1"
            >
              {mode === 'activate-google' ? 'Nueva Contraseña Local (App)' : 'Contraseña'}
            </label>
            <div className="relative">
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={mode === 'login' ? 1 : 8}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  mode === 'login' ? 'Ingresa tu contraseña' : 'Mínimo 8 caracteres'
                }
                className="w-full text-xs font-bold p-2.5 pr-10 border-2 border-slate-900 bg-white focus:outline-none focus:bg-slate-50"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-2 text-slate-600 hover:text-slate-900 cursor-pointer"
                title={showPassword ? 'Ocultar' : 'Mostrar'}
              >
                <span className="material-symbols-outlined text-[20px] block">
                  {showPassword ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            </div>

            {mode !== 'login' && password.length > 0 && (
              <div className="mt-1.5 space-y-1">
                <div className="grid grid-cols-4 gap-1">
                  {[1, 2, 3, 4].map((step) => (
                    <div
                      key={step}
                      className={`h-1.5 border border-slate-900 ${
                        strength.score >= step ? strength.colorClass : 'bg-slate-200'
                      }`}
                    />
                  ))}
                </div>
                <p className="text-[9px] font-black uppercase text-slate-600">
                  Seguridad: {strength.label}
                </p>
              </div>
            )}
          </div>

          {(mode === 'register' || mode === 'activate-google') && (
            <div>
              <label
                htmlFor="auth-confirm-password"
                className="text-[10px] font-black uppercase tracking-widest text-slate-700 block mb-1"
              >
                Confirmar Contraseña
              </label>
              <input
                id="auth-confirm-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repite la contraseña"
                className="w-full text-xs font-bold p-2.5 border-2 border-slate-900 bg-white focus:outline-none focus:bg-slate-50"
              />
            </div>
          )}

          <label className="flex items-center gap-2 text-[11px] font-bold text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="w-4 h-4 accent-slate-900 border-2 border-slate-900"
            />
            Mantener sesión iniciada (7 días en este equipo)
          </label>

          <p className="text-[9px] font-bold text-slate-500 leading-snug pt-1">
            Cifrado local <code>PBKDF2-SHA256</code>. En producción conecta Google OAuth
            (Firebase Auth / Supabase Auth).
          </p>
        </div>

        {/* Always-Visible Fixed Action Footer */}
        <div className="shrink-0 bg-white border-t-2 border-slate-900 px-4 sm:px-5 py-3 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={handleCancelExit}
            id="btn-auth-cancel"
            className="w-full bg-white border-2 border-slate-900 text-slate-900 py-3 text-xs font-black uppercase tracking-widest hover:bg-red-600 hover:border-red-900 hover:text-white transition-all cursor-pointer flex items-center justify-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
            CANCELAR
          </button>
          <button
            type="submit"
            disabled={isSubmitting || lockoutSeconds > 0}
            id="btn-auth-submit"
            className="w-full bg-indigo-600 border-2 border-slate-900 text-white py-3 text-xs font-black uppercase tracking-widest hover:bg-indigo-700 transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[18px]">
              {mode === 'register' ? 'person_add' : 'login'}
            </span>
            {isSubmitting
              ? 'Validando...'
              : mode === 'register'
              ? 'CREAR E INGRESAR'
              : mode === 'activate-google'
              ? 'ACTIVAR E INGRESAR'
              : 'INGRESAR'}
          </button>
        </div>
      </form>
    </div>
  );
};

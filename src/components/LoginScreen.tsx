import React, { useEffect, useState } from 'react';
import {
  AuthSession,
  activateGoogleAccountLocalPassword,
  evaluatePasswordStrength,
  getRegisteredUsers,
  getRemainingLockoutSeconds,
  getUserInitials,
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
      <div className="min-h-screen bg-[#f5f7fb] flex items-center justify-center p-4 font-sans">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200/80 shadow-[0_8px_30px_rgba(15,23,42,0.06)] p-8 text-center">
          <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center mx-auto mb-4">
            <span className="material-symbols-outlined text-[28px]">logout</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Sesión cerrada
          </h1>
          <p className="text-sm text-slate-500 mt-2 leading-relaxed">
            Has salido de la pantalla de inicio de sesión. Puedes cerrar esta pestaña o volver a ingresar cuando lo desees.
          </p>
          <button
            type="button"
            id="btn-auth-reopen"
            onClick={() => {
              setIsExited(false);
              setMode('login');
              setError(null);
            }}
            className="mt-6 w-full bg-blue-600 hover:bg-blue-700 text-white py-3 px-4 rounded-xl text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 shadow-sm"
          >
            <span className="material-symbols-outlined text-[18px]">login</span>
            Volver a ingresar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_rgba(37,99,235,0.08),_transparent_55%)] bg-[#f4f6fb] flex items-center justify-center p-4 sm:p-6 font-sans">
      <div className="w-full max-w-5xl bg-white rounded-3xl shadow-[0_24px_60px_-15px_rgba(15,23,42,0.12)] ring-1 ring-slate-900/[0.06] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* Left Brand / Welcome Panel (Desktop) */}
        <div className="hidden lg:flex lg:col-span-5 bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950 text-white p-10 flex-col justify-between">
          <div className="space-y-8">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-blue-600/30">
                <span className="material-symbols-outlined text-[22px]">account_balance_wallet</span>
              </div>
              <span className="text-lg font-bold tracking-tight text-white">
                Cronograma
              </span>
            </div>

            <div className="space-y-3">
              <h2 className="text-3xl font-bold tracking-tight leading-tight text-balance">
                Gestiona préstamos, cuotas y simulaciones con claridad.
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                Un espacio ordenado para proyectar escenarios, registrar pagos parciales o completos y llevar el seguimiento real de cada crédito.
              </p>
            </div>

            <div className="space-y-4 pt-2 border-t border-white/10">
              <div className="flex items-start gap-3">
                <span className="material-symbols-outlined text-blue-400 text-[20px] mt-0.5 shrink-0">
                  calculate
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">Simulador comparativo</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Compara solo interés, sistema francés, alemán y adelantos al instante.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="material-symbols-outlined text-emerald-400 text-[20px] mt-0.5 shrink-0">
                  calendar_month
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">Control real de cuotas</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Registra pagos parciales, intereses diferidos y emisión de comprobantes.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="material-symbols-outlined text-amber-300 text-[20px] mt-0.5 shrink-0">
                  folder_copy
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">Historial por cliente</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Guarda versiones organizadas por persona y exporta reportes en un clic.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-400 pt-8">
            Acceso local protegido · Cifrado PBKDF2-SHA256
          </p>
        </div>

        {/* Right Auth Form Panel */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 flex flex-col justify-between p-6 sm:p-10 max-h-[92vh] overflow-y-auto"
        >
          <div className="space-y-6">
            {/* Mobile Brand Mark */}
            <div className="flex lg:hidden items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center text-white">
                <span className="material-symbols-outlined text-[20px]">account_balance_wallet</span>
              </div>
              <span className="text-base font-bold text-slate-900 tracking-tight">
                Cronograma de Pagos
              </span>
            </div>

            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                {mode === 'login'
                  ? 'Bienvenido de nuevo'
                  : mode === 'activate-google'
                  ? 'Activa tu acceso local'
                  : 'Crea tu cuenta'}
              </h1>
              <p className="text-sm text-slate-500 mt-1">
                {mode === 'login'
                  ? 'Ingresa tus credenciales para acceder a tus cronogramas.'
                  : mode === 'activate-google'
                  ? 'Define una clave local exclusiva para tu cuenta vinculada.'
                  : 'Registra un nuevo usuario para gestionar tus préstamos.'}
              </p>
            </div>

            {/* Segmented Mode Switcher */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                id="tab-auth-login"
                onClick={() => switchMode('login')}
                className={`py-2.5 px-3 rounded-lg text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  mode === 'login' || mode === 'activate-google'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                id="tab-auth-register"
                onClick={() => switchMode('register')}
                className={`py-2.5 px-3 rounded-lg text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Crear cuenta
              </button>
            </div>

            {/* Notices & Alerts */}
            {lockReason === 'inactivity' && !error && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs font-medium text-amber-900 flex items-center gap-2.5">
                <span className="material-symbols-outlined text-amber-600 text-[18px] shrink-0">
                  schedule
                </span>
                Sesión bloqueada automáticamente por inactividad.
              </div>
            )}

            {/* Quick Account Picker */}
            {(mode === 'login' || mode === 'activate-google') && registeredUsers.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-500">Cuentas guardadas</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {registeredUsers.map((u) => {
                    const isSelected = email.trim().toLowerCase() === u.email.toLowerCase();
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => handleSelectQuickAccount(u.email, u.needsPasswordSetup)}
                        className={`w-full px-3 py-2.5 rounded-xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                          isSelected
                            ? 'border-blue-500 bg-blue-50/70 ring-1 ring-blue-500/20'
                            : 'border-slate-200 bg-slate-50/60 hover:bg-slate-50 hover:border-slate-300'
                        }`}
                      >
                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                            isSelected
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {getUserInitials(u.name)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {u.name}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">{u.email}</p>
                          <p className="text-[11px] font-medium text-blue-600 mt-0.5">
                            {u.provider === 'google'
                              ? u.needsPasswordSetup
                                ? 'Google · Activar clave'
                                : 'Google'
                              : 'Cuenta local'}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {mode === 'activate-google' && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900 leading-relaxed">
                <strong className="font-semibold">Cuenta Google ({email}):</strong> crea una contraseña exclusiva para esta app (no uses tu clave real de Google). Luego ingresarás con tu correo y esa clave.
              </div>
            )}

            {lockoutSeconds > 0 && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-800 flex items-center gap-2">
                <span className="material-symbols-outlined text-rose-600 text-[18px]">gpp_maybe</span>
                Acceso bloqueado temporalmente. Espera {lockoutSeconds}s.
              </div>
            )}

            {error && lockoutSeconds === 0 && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-800 flex items-center gap-2">
                <span className="material-symbols-outlined text-rose-600 text-[18px]">error</span>
                {error}
              </div>
            )}

            {/* Form Fields */}
            <div className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="auth-name"
                    className="text-xs font-semibold text-slate-700 block mb-1.5"
                  >
                    Nombre completo
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ej. Roberto Salas"
                    className="w-full text-sm text-slate-900 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none transition-all"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="text-xs font-semibold text-slate-700 block mb-1.5"
                >
                  Correo electrónico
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
                  className="w-full text-sm text-slate-900 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none read-only:bg-slate-50 read-only:text-slate-500 transition-all"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="text-xs font-semibold text-slate-700 block mb-1.5"
                >
                  {mode === 'activate-google' ? 'Nueva contraseña local' : 'Contraseña'}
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
                    className="w-full text-sm text-slate-900 px-3.5 py-2.5 pr-11 rounded-xl border border-slate-200 bg-white placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                    title={showPassword ? 'Ocultar' : 'Mostrar'}
                  >
                    <span className="material-symbols-outlined text-[19px] block">
                      {showPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>

                {mode !== 'login' && password.length > 0 && (
                  <div className="mt-2 space-y-1.5">
                    <div className="grid grid-cols-4 gap-1.5">
                      {[1, 2, 3, 4].map((step) => (
                        <div
                          key={step}
                          className={`h-1.5 rounded-full transition-colors ${
                            strength.score >= step ? strength.colorClass : 'bg-slate-200'
                          }`}
                        />
                      ))}
                    </div>
                    <p className="text-xs text-slate-500">
                      Seguridad: <span className="font-semibold text-slate-700">{strength.label}</span>
                    </p>
                  </div>
                )}
              </div>

              {(mode === 'register' || mode === 'activate-google') && (
                <div>
                  <label
                    htmlFor="auth-confirm-password"
                    className="text-xs font-semibold text-slate-700 block mb-1.5"
                  >
                    Confirmar contraseña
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
                    className="w-full text-sm text-slate-900 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none transition-all"
                  />
                </div>
              )}

              <label className="flex items-center gap-2.5 text-xs font-medium text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-blue-600 accent-blue-600 cursor-pointer"
                />
                Mantener sesión iniciada durante 7 días en este equipo
              </label>
            </div>
          </div>

          {/* Action Footer */}
          <div className="pt-6 mt-6 border-t border-slate-100 flex flex-col-reverse sm:flex-row items-center gap-3">
            <button
              type="button"
              onClick={handleCancelExit}
              id="btn-auth-cancel"
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting || lockoutSeconds > 0}
              id="btn-auth-submit"
              className="w-full sm:flex-1 bg-blue-600 hover:bg-blue-700 text-white py-2.5 px-5 rounded-xl text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2 shadow-xs whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[18px]">
                {mode === 'register' ? 'person_add' : 'login'}
              </span>
              {isSubmitting
                ? 'Validando...'
                : mode === 'register'
                ? 'Crear cuenta e ingresar'
                : mode === 'activate-google'
                ? 'Activar e ingresar'
                : 'Ingresar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import {
  AuthSession,
  AuthUserRecord,
  changeUserPassword,
  evaluatePasswordStrength,
  fetchCurrentProfile,
  getAuthSettings,
  getUserInitials,
  saveAuthSettings,
} from '../auth/authService';

interface ProfileModalProps {
  session: AuthSession;
  onClose: () => void;
  onLogout: () => void;
  onSettingsChanged: (inactivityMinutes: number) => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  session,
  onClose,
  onLogout,
  onSettingsChanged,
}) => {
  const [profileRecord, setProfileRecord] = useState<AuthUserRecord | null>(null);
  const [inactivityMinutes, setInactivityMinutes] = useState<number>(
    () => getAuthSettings().inactivityMinutes
  );

  useEffect(() => {
    let active = true;
    fetchCurrentProfile(session.userId).then((rec) => {
      if (active) setProfileRecord(rec);
    });
    return () => {
      active = false;
    };
  }, [session.userId]);

  const [showChangePassword, setShowChangePassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);
  const [isSavingPw, setIsSavingPw] = useState(false);

  const initials = getUserInitials(session.name);
  const strength = evaluatePasswordStrength(newPassword);

  const lastLoginLabel = profileRecord?.lastLoginAt
    ? new Date(profileRecord.lastLoginAt).toLocaleString('es-PE', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Sesión actual';

  const handleInactivityChange = (mins: number) => {
    setInactivityMinutes(mins);
    saveAuthSettings({ inactivityMinutes: mins });
    onSettingsChanged(mins);
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    setPwSuccess(null);

    if (newPassword !== confirmNewPassword) {
      setPwError('Las nuevas contraseñas no coinciden.');
      return;
    }

    setIsSavingPw(true);
    try {
      await changeUserPassword({
        email: session.email,
        currentPassword,
        newPassword,
      });
      setPwSuccess('Contraseña actualizada correctamente.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'No se pudo cambiar la contraseña.');
    } finally {
      setIsSavingPw(false);
    }
  };

  const inputBase =
    'w-full text-sm text-slate-900 px-3 py-2 rounded-xl border border-slate-200 bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none';

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 relative max-h-[92vh] overflow-y-auto">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-xl text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[20px] block">close</span>
        </button>

        {/* User Avatar & Info */}
        <div className="text-center pb-5 border-b border-slate-100">
          <div className="w-16 h-16 rounded-2xl bg-blue-600 text-white flex items-center justify-center mx-auto mb-3 text-2xl font-bold shadow-sm">
            {initials}
          </div>
          <h3 className="text-lg font-bold text-slate-900">{session.name}</h3>
          <p className="text-xs text-slate-500 mt-0.5">{session.email}</p>
          <p className="text-xs font-medium text-slate-500 mt-2">
            <span className="text-blue-600 font-semibold">
              {session.role === 'admin' ? 'Administrador' : 'Usuario'}
            </span>{' '}
            ·{' '}
            <span className="text-emerald-700">
              {session.provider === 'google' ? 'Google (clave local)' : 'Sesión protegida'}
            </span>
          </p>
        </div>

        {/* Settings */}
        <div className="space-y-3 py-5 text-xs">
          <div className="flex justify-between items-center p-3 rounded-xl bg-slate-50/80 border border-slate-100">
            <div className="flex items-center gap-2.5 text-slate-600 font-medium">
              <span className="material-symbols-outlined text-slate-400 text-[19px]">history</span>
              <span>Último acceso</span>
            </div>
            <span className="font-semibold text-slate-900">{lastLoginLabel}</span>
          </div>

          <div className="flex justify-between items-center p-3 rounded-xl bg-slate-50/80 border border-slate-100 gap-2">
            <div className="flex items-center gap-2.5 text-slate-600 font-medium">
              <span className="material-symbols-outlined text-slate-400 text-[19px]">timer</span>
              <span>Bloqueo automático</span>
            </div>
            <select
              value={inactivityMinutes}
              onChange={(e) => handleInactivityChange(Number(e.target.value))}
              className="text-xs font-semibold text-slate-800 border border-slate-200 rounded-lg bg-white px-2.5 py-1.5 focus:border-blue-500 focus:outline-none"
            >
              <option value={5}>5 min</option>
              <option value={15}>15 min</option>
              <option value={30}>30 min</option>
              <option value={0}>Desactivado</option>
            </select>
          </div>

          {/* Toggle change password */}
          <div className="rounded-xl border border-slate-200/80 p-3.5 bg-white">
            <button
              type="button"
              onClick={() => {
                setShowChangePassword((v) => !v);
                setPwError(null);
                setPwSuccess(null);
              }}
              className="w-full flex items-center justify-between text-xs font-semibold text-slate-800 cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-slate-400 text-[19px]">
                  password
                </span>
                Cambiar contraseña
              </span>
              <span className="material-symbols-outlined text-slate-400 text-[19px]">
                {showChangePassword ? 'expand_less' : 'expand_more'}
              </span>
            </button>

            {showChangePassword && (
              <form
                onSubmit={handlePasswordSubmit}
                className="space-y-2.5 mt-3.5 pt-3.5 border-t border-slate-100"
              >
                {pwError && (
                  <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-2.5">
                    {pwError}
                  </p>
                )}
                {pwSuccess && (
                  <p className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl p-2.5">
                    {pwSuccess}
                  </p>
                )}
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Contraseña actual"
                  className={inputBase}
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Nueva contraseña (mín. 8 caracteres)"
                  className={inputBase}
                />
                {newPassword.length > 0 && (
                  <p className="text-xs text-slate-500">
                    Seguridad: <span className="font-semibold text-slate-800">{strength.label}</span>
                  </p>
                )}
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Confirmar nueva contraseña"
                  className={inputBase}
                />
                <button
                  type="submit"
                  disabled={isSavingPw}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isSavingPw ? 'Guardando...' : 'Actualizar contraseña'}
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex gap-2.5">
          <button
            onClick={() => {
              onClose();
              onLogout();
            }}
            className="flex-1 bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 hover:border-rose-600 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px]">logout</span>
            Cerrar sesión
          </button>
          <button
            onClick={onClose}
            className="flex-1 bg-slate-900 hover:bg-slate-800 text-white py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import {
  AuthSession,
  changeUserPassword,
  evaluatePasswordStrength,
  getAuthSettings,
  getStoredUser,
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
  const storedUser = getStoredUser(session.email);
  const [inactivityMinutes, setInactivityMinutes] = useState<number>(
    () => getAuthSettings().inactivityMinutes
  );

  // Change password state
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);
  const [isSavingPw, setIsSavingPw] = useState(false);

  const initials = getUserInitials(session.name);
  const strength = evaluatePasswordStrength(newPassword);

  const lastLoginLabel = storedUser?.lastLoginAt
    ? new Date(storedUser.lastLoginAt).toLocaleString('es-PE', {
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

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border-2 border-slate-900 max-w-md w-full p-6 relative max-h-[92vh] overflow-y-auto">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-900 border-2 border-slate-900 p-1 hover:bg-slate-900 hover:text-white transition-all cursor-pointer font-bold"
        >
          <span className="material-symbols-outlined text-[18px] block">close</span>
        </button>

        <div className="text-center pb-4 border-b-2 border-slate-900">
          <div className="w-20 h-20 bg-slate-900 text-white border-2 border-slate-900 flex items-center justify-center mx-auto mb-2 text-3xl font-black">
            {initials}
          </div>
          <h3 className="text-base font-black text-slate-900 uppercase tracking-tight">
            {session.name}
          </h3>
          <p className="text-xs text-slate-500 font-bold mt-0.5">{session.email}</p>
          <div className="flex flex-wrap justify-center gap-1.5 mt-2">
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-widest border ${
                session.role === 'admin'
                  ? 'bg-slate-900 border-slate-900 text-amber-300'
                  : 'bg-slate-100 border-slate-400 text-slate-700'
              }`}
            >
              <span className="material-symbols-outlined text-[13px]">admin_panel_settings</span>
              {session.role === 'admin' ? 'ADMINISTRADOR' : 'USUARIO'}
            </span>
            <span className="inline-flex items-center gap-1 bg-emerald-100 border border-emerald-600 text-emerald-800 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-widest">
              <span className="material-symbols-outlined text-[13px]">verified_user</span>
              {session.provider === 'google' ? 'Google (Clave Local)' : 'Sesión Protegida'}
            </span>
          </div>
        </div>

        <div className="space-y-3 py-4 text-xs font-bold">
          <div className="flex justify-between items-center p-2.5 bg-slate-50 border border-slate-200">
            <div className="flex items-center gap-2 text-slate-700">
              <span className="material-symbols-outlined text-slate-900 text-[20px]">history</span>
              <span className="uppercase text-[11px] tracking-wider">Último acceso</span>
            </div>
            <span className="font-black text-slate-900 text-[11px]">{lastLoginLabel}</span>
          </div>

          <div className="flex justify-between items-center p-2.5 bg-slate-50 border border-slate-200 gap-2">
            <div className="flex items-center gap-2 text-slate-700">
              <span className="material-symbols-outlined text-slate-900 text-[20px]">timer</span>
              <span className="uppercase text-[11px] tracking-wider">Bloqueo automático</span>
            </div>
            <select
              value={inactivityMinutes}
              onChange={(e) => handleInactivityChange(Number(e.target.value))}
              className="text-[11px] font-black border-2 border-slate-900 bg-white px-2 py-1"
            >
              <option value={5}>5 min</option>
              <option value={15}>15 min</option>
              <option value={30}>30 min</option>
              <option value={0}>Desactivado</option>
            </select>
          </div>

          {/* Toggle change password */}
          <div className="border-2 border-slate-900 p-3 bg-white">
            <button
              type="button"
              onClick={() => {
                setShowChangePassword((v) => !v);
                setPwError(null);
                setPwSuccess(null);
              }}
              className="w-full flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-slate-900 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px]">password</span>
                Cambiar Contraseña
              </span>
              <span className="material-symbols-outlined text-[18px]">
                {showChangePassword ? 'expand_less' : 'expand_more'}
              </span>
            </button>

            {showChangePassword && (
              <form onSubmit={handlePasswordSubmit} className="space-y-2.5 mt-3 pt-3 border-t border-slate-200">
                {pwError && (
                  <p className="text-[11px] font-bold text-red-700 bg-red-50 border border-red-700 p-2">
                    {pwError}
                  </p>
                )}
                {pwSuccess && (
                  <p className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-700 p-2">
                    {pwSuccess}
                  </p>
                )}
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Contraseña actual"
                  className="w-full text-xs p-2 border-2 border-slate-900"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Nueva contraseña (mín. 8 caracteres)"
                  className="w-full text-xs p-2 border-2 border-slate-900"
                />
                {newPassword.length > 0 && (
                  <p className="text-[10px] font-black uppercase text-slate-600">
                    Seguridad: {strength.label}
                  </p>
                )}
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Confirmar nueva contraseña"
                  className="w-full text-xs p-2 border-2 border-slate-900"
                />
                <button
                  type="submit"
                  disabled={isSavingPw}
                  className="w-full bg-indigo-600 border-2 border-slate-900 text-white py-2 text-[10px] font-black uppercase tracking-widest hover:bg-indigo-700 cursor-pointer disabled:opacity-50"
                >
                  {isSavingPw ? 'Guardando...' : 'ACTUALIZAR CONTRASEÑA'}
                </button>
              </form>
            )}
          </div>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => {
              onClose();
              onLogout();
            }}
            className="flex-1 bg-red-600 border-2 border-red-900 text-white py-2.5 text-xs font-black uppercase tracking-widest hover:bg-red-700 transition-all cursor-pointer flex items-center justify-center gap-1"
          >
            <span className="material-symbols-outlined text-[16px]">logout</span>
            SALIR
          </button>
          <button
            onClick={onClose}
            className="flex-1 bg-slate-900 border-2 border-slate-900 text-white py-2.5 text-xs font-black uppercase tracking-widest hover:bg-indigo-600 hover:border-indigo-600 transition-all cursor-pointer"
          >
            CERRAR
          </button>
        </div>
      </div>
    </div>
  );
};

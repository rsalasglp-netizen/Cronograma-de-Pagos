import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AuthAuditLogEntry,
  AuthRole,
  AuthSession,
  AuthUserRecord,
  deleteUserAsAdmin,
  fetchAllProfiles,
  fetchAuditLogs,
  getUserInitials,
  updateUserActiveStatus,
  updateUserFullName,
  updateUserRole,
} from '../auth/authService';
import { Loan } from '../types';
import { formatMoney } from '../domain/loanEngine';
import { subscribeToCloudTable } from '../storage/cloudRepository';

interface AdminUsersViewProps {
  session: AuthSession;
  loans: Loan[];
}

type UserFilter = 'TODOS' | 'ADMIN' | 'USUARIO' | 'SUSPENDIDOS';

const ACTION_LABELS: Record<AuthAuditLogEntry['action'], { label: string; cls: string }> = {
  SIGN_UP: { label: 'Registro', cls: 'text-blue-700 bg-blue-50 border-blue-200' },
  SIGN_IN: { label: 'Ingreso', cls: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
  SIGN_OUT: { label: 'Salida', cls: 'text-slate-600 bg-slate-100 border-slate-200' },
  ROLE_CHANGED: { label: 'Cambio rol', cls: 'text-indigo-700 bg-indigo-50 border-indigo-200' },
  USER_STATUS_CHANGED: { label: 'Estado cuenta', cls: 'text-amber-800 bg-amber-50 border-amber-200' },
  PROFILE_UPDATED: { label: 'Perfil editado', cls: 'text-slate-700 bg-slate-50 border-slate-200' },
  USER_DELETED: { label: 'Usuario eliminado', cls: 'text-rose-800 bg-rose-100 border-rose-300' },
  LOAN_CREATED: { label: 'Crédito creado', cls: 'text-blue-700 bg-blue-50 border-blue-200' },
  LOAN_UPDATED: { label: 'Crédito editado', cls: 'text-sky-700 bg-sky-50 border-sky-200' },
  LOAN_REVERSED: { label: 'Extorno crédito', cls: 'text-rose-700 bg-rose-50 border-rose-200' },
  PAYMENT_RECORDED: { label: 'Pago registrado', cls: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
  SIMULATION_SAVED: { label: 'Simulación', cls: 'text-violet-700 bg-violet-50 border-violet-200' },
};

export const AdminUsersView: React.FC<AdminUsersViewProps> = ({ session, loans }) => {
  const [users, setUsers] = useState<AuthUserRecord[]>([]);
  const [logs, setLogs] = useState<AuthAuditLogEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<UserFilter>('TODOS');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<AuthUserRecord | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [logFilter, setLogFilter] = useState<'TODOS' | 'EXTORNOS' | 'ACCESOS'>('TODOS');

  const isAdmin = session.role === 'admin';

  const loadData = useCallback(async () => {
    if (!isAdmin) return;
    setIsLoading(true);
    try {
      const [remoteUsers, remoteLogs] = await Promise.all([
        fetchAllProfiles(),
        fetchAuditLogs(150),
      ]);
      setUsers(remoteUsers);
      setLogs(remoteLogs);
    } finally {
      setIsLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadData();
    if (!isAdmin) return;
    const unsubProfiles = subscribeToCloudTable('profiles', () => void loadData());
    const unsubLogs = subscribeToCloudTable('auth_audit_logs', () => void loadData());
    return () => {
      unsubProfiles();
      unsubLogs();
    };
  }, [isAdmin, loadData]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (filter === 'ADMIN' && u.role !== 'admin') return false;
      if (filter === 'USUARIO' && u.role !== 'usuario') return false;
      if (filter === 'SUSPENDIDOS' && u.isActive) return false;
      if (q && !`${u.name} ${u.email} ${u.role}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [users, search, filter]);

  const filteredLogs = useMemo(() => {
    if (logFilter === 'EXTORNOS') {
      return logs.filter((l) => l.action === 'LOAN_REVERSED');
    }
    if (logFilter === 'ACCESOS') {
      return logs.filter((l) => l.action === 'SIGN_IN' || l.action === 'SIGN_UP' || l.action === 'SIGN_OUT');
    }
    return logs;
  }, [logs, logFilter]);

  const adminCount = users.filter((u) => u.role === 'admin').length;
  const activeCount = users.filter((u) => u.isActive).length;
  const suspendedCount = users.filter((u) => !u.isActive).length;
  const reversalCount = logs.filter((l) => l.action === 'LOAN_REVERSED').length;

  const handleToggleRole = async (u: AuthUserRecord) => {
    setFeedback(null);
    const nextRole: AuthRole = u.role === 'admin' ? 'usuario' : 'admin';
    try {
      const updated = await updateUserRole(u.id, nextRole, session);
      setUsers(updated);
      setFeedback({ kind: 'ok', text: `Rol de ${u.email} actualizado a ${nextRole}.` });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'No se pudo cambiar el rol.',
      });
    }
  };

  const handleToggleStatus = async (u: AuthUserRecord) => {
    setFeedback(null);
    const nextActive = !u.isActive;
    try {
      const updated = await updateUserActiveStatus(u.id, nextActive, session);
      setUsers(updated);
      setFeedback({
        kind: 'ok',
        text: `Cuenta ${u.email} ${nextActive ? 'reactivada' : 'suspendida'}.`,
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'No se pudo actualizar el estado.',
      });
    }
  };

  const handleSaveName = async (u: AuthUserRecord) => {
    setFeedback(null);
    try {
      const updated = await updateUserFullName(u.id, editingName, session);
      setUsers(updated);
      setEditingId(null);
      setFeedback({ kind: 'ok', text: `Nombre actualizado para ${u.email}.` });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'No se pudo actualizar el nombre.',
      });
    }
  };

  const handleConfirmDeleteUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteTarget) return;
    setFeedback(null);
    setIsDeleting(true);
    try {
      const updated = await deleteUserAsAdmin(deleteTarget.id, deleteReason, session);
      setUsers(updated);
      const updatedLogs = await fetchAuditLogs(150);
      setLogs(updatedLogs);
      setFeedback({
        kind: 'ok',
        text: `Usuario ${deleteTarget.email} eliminado definitivamente.`,
      });
      setDeleteTarget(null);
      setDeleteReason('');
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'No se pudo eliminar el usuario.',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="surface-card p-8 text-center space-y-2">
        <span className="material-symbols-outlined text-[40px] text-amber-500">lock</span>
        <h2 className="text-lg font-bold text-slate-900">Acceso restringido</h2>
        <p className="text-sm text-slate-500">
          La administración de usuarios y extornos está disponible únicamente para cuentas con rol Administrador.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header Banner */}
      <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950 text-white p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div>
          <p className="text-xs font-semibold text-blue-300 mb-1">
            Administración · Base de datos en vivo
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Gestión de usuarios y extornos
          </h2>
          <p className="text-sm text-slate-300 mt-1">
            Controla cuentas registradas, roles, estado de acceso y auditoría completa de créditos extornados.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={isLoading}
          className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-sm font-semibold transition-colors cursor-pointer flex items-center gap-2 self-start sm:self-auto disabled:opacity-50"
        >
          <span className={`material-symbols-outlined text-[18px] ${isLoading ? 'animate-spin' : ''}`}>
            refresh
          </span>
          Actualizar
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card p-5">
          <p className="text-xs font-medium text-slate-500">Usuarios totales</p>
          <p className="text-2xl font-bold text-slate-900 mt-2 tabular-nums">{users.length}</p>
          <p className="text-xs text-slate-400 mt-1">{adminCount} administrador{adminCount !== 1 ? 'es' : ''}</p>
        </div>
        <div className="surface-card p-5">
          <p className="text-xs font-medium text-slate-500">Cuentas activas</p>
          <p className="text-2xl font-bold text-emerald-700 mt-2 tabular-nums">{activeCount}</p>
          <p className="text-xs text-slate-400 mt-1">Con acceso habilitado</p>
        </div>
        <div className="surface-card p-5">
          <p className="text-xs font-medium text-slate-500">Suspendidas</p>
          <p className={`text-2xl font-bold mt-2 tabular-nums ${suspendedCount > 0 ? 'text-rose-600' : 'text-slate-900'}`}>
            {suspendedCount}
          </p>
          <p className="text-xs text-slate-400 mt-1">Acceso bloqueado</p>
        </div>
        <div className="surface-card p-5">
          <p className="text-xs font-medium text-slate-500">Extornos realizados</p>
          <p className={`text-2xl font-bold mt-2 tabular-nums ${reversalCount > 0 ? 'text-rose-600' : 'text-slate-900'}`}>
            {reversalCount}
          </p>
          <p className="text-xs text-slate-400 mt-1">Créditos anulados con respaldo</p>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-semibold border ${
            feedback.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Users Management Card */}
      <section className="surface-card p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">Usuarios registrados</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Edita nombres, asigna permisos de administrador o suspende el acceso de cualquier cuenta.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[17px]">
                search
              </span>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar nombre o correo..."
                className="pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:border-blue-500 focus:outline-none w-56"
              />
            </div>
            <div className="flex p-1 bg-slate-100 rounded-xl gap-0.5">
              {(['TODOS', 'ADMIN', 'USUARIO', 'SUSPENDIDOS'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                    filter === f
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {f === 'TODOS'
                    ? 'Todos'
                    : f === 'ADMIN'
                    ? 'Admins'
                    : f === 'USUARIO'
                    ? 'Usuarios'
                    : 'Suspendidos'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200/80">
          <table className="w-full text-left border-collapse text-sm min-w-[780px]">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200/80 text-xs font-semibold text-slate-500">
                <th className="py-3 px-4">Usuario</th>
                <th className="py-3 px-4">Rol</th>
                <th className="py-3 px-4">Estado</th>
                <th className="py-3 px-4">Alta / Último ingreso</th>
                <th className="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading && users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                    Cargando usuarios desde Supabase...
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                    No se encontraron usuarios para este filtro.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const isSelf = u.id === session.userId;
                  const isEditing = editingId === u.id;
                  return (
                    <tr
                      key={u.id}
                      className={`transition-colors ${
                        !u.isActive ? 'bg-rose-50/35' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 ${
                              u.isActive
                                ? u.role === 'admin'
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-slate-200 text-slate-700'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {getUserInitials(u.name)}
                          </div>
                          <div className="min-w-0">
                            {isEditing ? (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={editingName}
                                  onChange={(e) => setEditingName(e.target.value)}
                                  className="px-2 py-1 text-xs rounded-lg border border-blue-400 focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => void handleSaveName(u)}
                                  className="px-2 py-1 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                                >
                                  Guardar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingId(null)}
                                  className="px-2 py-1 rounded-lg border border-slate-200 text-xs font-semibold cursor-pointer"
                                >
                                  Cancelar
                                </button>
                              </div>
                            ) : (
                              <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                                {u.name}
                                {isSelf && (
                                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700">
                                    Tú
                                  </span>
                                )}
                              </p>
                            )}
                            <p className="text-xs text-slate-500">{u.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-semibold">
                        <span
                          className={`inline-block px-2.5 py-1 rounded-lg border ${
                            u.role === 'admin'
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {u.role === 'admin' ? 'Administrador' : 'Usuario'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-semibold">
                        <span
                          className={`inline-block px-2.5 py-1 rounded-lg border ${
                            u.isActive
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {u.isActive ? 'Activo' : 'Suspendido'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                        <p>
                          Alta:{' '}
                          {new Date(u.createdAt).toLocaleDateString('es-PE', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Último:{' '}
                          {u.lastLoginAt
                            ? new Date(u.lastLoginAt).toLocaleString('es-PE', {
                                day: '2-digit',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : '—'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(u.id);
                              setEditingName(u.name);
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                            title="Editar nombre"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            disabled={isSelf}
                            onClick={() => void handleToggleRole(u)}
                            className="px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50/70 hover:bg-blue-600 hover:text-white text-xs font-semibold text-blue-700 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            {u.role === 'admin' ? 'Quitar admin' : 'Hacer admin'}
                          </button>
                          <button
                            type="button"
                            disabled={isSelf}
                            onClick={() => void handleToggleStatus(u)}
                            className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                              u.isActive
                                ? 'border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-600 hover:text-white'
                                : 'border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-600 hover:text-white'
                            }`}
                          >
                            {u.isActive ? 'Suspender' : 'Reactivar'}
                          </button>
                          <button
                            type="button"
                            disabled={isSelf}
                            onClick={() => {
                              setDeleteTarget(u);
                              setDeleteReason('');
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white text-xs font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                            title="Eliminar usuario definitivamente"
                          >
                            Eliminar
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Audit Log & Reversals (Extornos) Card */}
      <section className="surface-card p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Bitácora de auditoría y extornos
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Registro permanente de ingresos, cambios de usuario y créditos extornados ({loans.length} activos actualmente).
            </p>
          </div>
          <div className="flex p-1 bg-slate-100 rounded-xl gap-0.5 self-start">
            {(
              [
                { id: 'TODOS', label: 'Todo' },
                { id: 'EXTORNOS', label: `Extornos (${reversalCount})` },
                { id: 'ACCESOS', label: 'Accesos' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setLogFilter(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                  logFilter === t.id
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200/80">
          <table className="w-full text-left border-collapse text-sm min-w-[760px]">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200/80 text-xs font-semibold text-slate-500">
                <th className="py-3 px-4">Fecha</th>
                <th className="py-3 px-4">Usuario</th>
                <th className="py-3 px-4">Evento</th>
                <th className="py-3 px-4">Detalle / Motivo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-sm text-slate-500">
                    No hay eventos registrados para este filtro.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => {
                  const badge = ACTION_LABELS[log.action] || {
                    label: log.action,
                    cls: 'text-slate-700 bg-slate-100 border-slate-200',
                  };
                  const d = log.details || {};
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString('es-PE', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-xs font-semibold text-slate-900">
                          {log.userName || log.userEmail}
                        </p>
                        <p className="text-[11px] text-slate-500">{log.userEmail}</p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-lg border text-[11px] font-semibold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">
                        {log.action === 'LOAN_REVERSED' ? (
                          <div>
                            <p className="font-semibold text-rose-700">
                              {String(d.code_number || '')} · {String(d.title || '')} (
                              {formatMoney(Number(d.total_amount) || 0, String(d.currency || 'S/'))})
                            </p>
                            <p className="text-slate-600">
                              Motivo: <strong>{String(d.reason || '—')}</strong> · Saldo anulado:{' '}
                              <span className="font-mono">
                                {formatMoney(Number(d.remaining_amount) || 0, String(d.currency || 'S/'))}
                              </span>
                            </p>
                          </div>
                        ) : log.action === 'LOAN_UPDATED' ? (
                          <div>
                            <p className="font-semibold text-sky-800">
                              {String(d.code_number || '')} · {String(d.title || '')}
                            </p>
                            <p className="text-slate-600">
                              Monto:{' '}
                              <span className="font-mono">
                                {formatMoney(Number(d.prev_amount) || 0, String(d.prev_currency || 'S/'))}
                              </span>{' '}
                              →{' '}
                              <span className="font-mono font-semibold">
                                {formatMoney(Number(d.next_amount) || 0, String(d.next_currency || 'S/'))}
                              </span>{' '}
                              · Tasa: <strong>{String(d.prev_rate ?? '—')}% → {String(d.next_rate ?? '—')}%</strong> · Inicio:{' '}
                              <strong>{String(d.prev_first_due_date || '—')} → {String(d.next_first_due_date || '—')}</strong>
                              {d.reason ? ` · Motivo: ${String(d.reason)}` : ''}
                            </p>
                          </div>
                        ) : log.action === 'USER_DELETED' ? (
                          <div>
                            <p className="font-semibold text-rose-800">
                              Cuenta eliminada: {String(d.deleted_user_name || '')} ({String(d.deleted_user_email || '')})
                            </p>
                            <p className="text-slate-600">
                              Rol previo: <strong>{String(d.deleted_user_role || 'usuario')}</strong> · Motivo:{' '}
                              <strong>{String(d.reason || '—')}</strong>
                            </p>
                          </div>
                        ) : Object.keys(d).length > 0 ? (
                          <span className="font-mono text-[11px] text-slate-600">
                            {JSON.stringify(d)}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="bg-rose-600 text-white px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-[22px]">person_remove</span>
                <div>
                  <h3 className="text-base font-bold leading-tight">Eliminar usuario</h3>
                  <p className="text-xs text-rose-100">Acción definitiva con registro de auditoría</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={isDeleting}
                className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px] block">close</span>
              </button>
            </div>

            <form onSubmit={handleConfirmDeleteUser} className="p-6 space-y-4">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs space-y-1">
                <p className="font-bold text-slate-900 text-sm">{deleteTarget.name}</p>
                <p className="text-slate-600">{deleteTarget.email}</p>
                <p className="text-slate-500">
                  Rol: <strong className="uppercase">{deleteTarget.role}</strong>
                </p>
              </div>

              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-900 leading-relaxed">
                Esta acción eliminará la cuenta de <strong>Supabase Auth</strong> y todos sus créditos y simulaciones asociadas. Quedará constancia en la bitácora de auditoría.
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                  Motivo (opcional)
                </label>
                <input
                  type="text"
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  placeholder="Ej. Usuario de prueba o cuenta duplicada"
                  className="w-full text-sm px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-rose-500 focus:outline-none"
                />
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  disabled={isDeleting}
                  className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-sm font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isDeleting}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isDeleting ? 'Eliminando...' : 'Confirmar eliminación'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

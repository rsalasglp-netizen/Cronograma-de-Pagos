import React, { useMemo, useState } from 'react';
import { Loan } from '../types';
import {
  AuthRole,
  AuthSession,
  AuthUserRecord,
  getRegisteredUsers,
  updateUserRole,
} from '../auth/authService';
import { formatIsoToDisplay, formatMoney } from '../domain/loanEngine';
import {
  downloadTextFile,
  listSimulationFolders,
} from '../storage/simulationArchive';
import { CreditZoomModal, DashboardCharts } from '../components/DashboardCharts';

interface DashboardViewProps {
  loans: Loan[];
  session: AuthSession;
  onSelectLoanAndNavigate: (loanId: string) => void;
  onOpenCalculator: () => void;
}

type AdminSection = 'creditos' | 'pagos' | 'usuarios' | 'simulaciones';
type StatusFilter = 'TODOS' | 'EN CURSO' | 'EN MORA' | 'FINALIZADO' | 'CON_FALTANTES';

export const DashboardView: React.FC<DashboardViewProps> = ({
  loans,
  session,
  onSelectLoanAndNavigate,
  onOpenCalculator,
}) => {
  const isAdmin = session.role === 'admin';
  const [adminSection, setAdminSection] = useState<AdminSection>('creditos');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('TODOS');
  const [currencyFilter, setCurrencyFilter] = useState<'TODAS' | 'S/' | 'US$'>('TODAS');
  const [users, setUsers] = useState<AuthUserRecord[]>(() => getRegisteredUsers());
  const [adminMessage, setAdminMessage] = useState<string | null>(null);
  const [zoomedLoan, setZoomedLoan] = useState<Loan | null>(null);

  const folders = useMemo(() => listSimulationFolders(), []);

  // Global Portfolio KPIs
  const totalDebt = loans.reduce((acc, l) => acc + l.remainingAmount, 0);
  const totalOriginal = loans.reduce((acc, l) => acc + l.totalAmount, 0);
  const overallProgress =
    totalOriginal > 0 ? Math.round(((totalOriginal - totalDebt) / totalOriginal) * 100) : 0;

  const loansInMora = loans.filter((l) => l.cuotas.some((c) => c.status === 'VENCIDO')).length;
  const overdueCuotasCount = loans.reduce(
    (acc, l) => acc + l.cuotas.filter((c) => c.status === 'VENCIDO').length,
    0
  );
  const pendingCuotasCount = loans.reduce(
    (acc, l) =>
      acc + l.cuotas.filter((c) => c.status === 'PENDIENTE' || c.status === 'PARCIAL').length,
    0
  );
  const totalProjectedInterest = loans.reduce(
    (acc, l) => acc + (l.totalInterest ?? l.cuotas.reduce((s, c) => s + c.interest, 0)),
    0
  );
  const totalLateFees = loans.reduce(
    (acc, l) => acc + (l.totalLateFees ?? l.cuotas.reduce((s, c) => s + (c.lateFee || 0), 0)),
    0
  );
  const totalShortfallAtEnd = loans.reduce(
    (acc, l) => acc + (l.finalSettlement?.totalToPayAtEnd || 0),
    0
  );

  const filteredLoans = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return loans.filter((l) => {
      if (currencyFilter !== 'TODAS' && l.currency !== currencyFilter) return false;
      const hasOverdue = l.cuotas.some((c) => c.status === 'VENCIDO');
      const hasShortfall =
        (l.finalSettlement?.items.length || 0) > 0 ||
        (l.finalSettlement?.pendingItems.length || 0) > 0;
      if (statusFilter === 'EN MORA' && !hasOverdue) return false;
      if (statusFilter === 'EN CURSO' && (hasOverdue || l.status === 'FINALIZADO')) return false;
      if (statusFilter === 'FINALIZADO' && l.status !== 'FINALIZADO') return false;
      if (statusFilter === 'CON_FALTANTES' && !hasShortfall) return false;
      if (q) {
        const hay = `${l.codeNumber} ${l.title} ${l.category} ${l.status}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [loans, searchTerm, statusFilter, currencyFilter]);

  const allPaymentEvents = useMemo(
    () =>
      loans
        .flatMap((loan) =>
          (loan.events || []).map((ev) => ({
            ...ev,
            loanId: loan.id,
            loanCode: loan.codeNumber,
            loanTitle: loan.title,
            currency: loan.currency,
          }))
        )
        .sort((a, b) => b.date.localeCompare(a.date)),
    [loans]
  );

  const handleToggleRole = (target: AuthUserRecord) => {
    setAdminMessage(null);
    const nextRole: AuthRole = target.role === 'admin' ? 'usuario' : 'admin';
    try {
      const updated = updateUserRole(target.id, nextRole, session);
      setUsers(updated);
      setAdminMessage(`Rol de ${target.email} actualizado a ${nextRole.toUpperCase()}.`);
    } catch (err) {
      setAdminMessage(
        err instanceof Error ? err.message : 'No se pudo cambiar el rol.'
      );
    }
  };

  const handleExportGlobalCsv = () => {
    const header =
      'Codigo,Prestamo,Persona/Categoria,Moneda,Tasa,Frecuencia,Capital Inicial,Saldo Restante,Interes Total,Mora,Faltante Cierre,Estado,Proximo Vencimiento';
    const rows = filteredLoans.map((l) => {
      const totalInt = l.totalInterest ?? l.cuotas.reduce((s, c) => s + c.interest, 0);
      const late = l.totalLateFees ?? l.cuotas.reduce((s, c) => s + (c.lateFee || 0), 0);
      const closing = l.finalSettlement?.totalToPayAtEnd || 0;
      return [
        `"${l.codeNumber}"`,
        `"${l.title}"`,
        `"${l.category}"`,
        `"${l.currency}"`,
        `${l.annualRate}%`,
        `"${l.rateType}"`,
        l.totalAmount.toFixed(2),
        l.remainingAmount.toFixed(2),
        totalInt.toFixed(2),
        late.toFixed(2),
        closing.toFixed(2),
        `"${l.status}"`,
        `"${l.nextDueDate}"`,
      ].join(',');
    });
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `Admin_Cartera_Creditos_${stamp}.csv`,
      [header, ...rows].join('\n'),
      'text/csv;charset=utf-8'
    );
    setAdminMessage(`Exportado CSV con ${filteredLoans.length} crédito(s).`);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Top Banner */}
      <div className="bg-slate-900 text-white p-6 border-2 border-slate-900 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="text-[10px] text-amber-300 uppercase font-black tracking-widest">
              {isAdmin ? 'Panel de Administrador · Vista Unificada' : 'Resumen de Préstamos'}
            </span>
            {isAdmin && (
              <span className="text-[9px] font-black uppercase px-2 py-0.5 bg-amber-300 text-slate-900">
                ROL: ADMIN
              </span>
            )}
          </div>
          <h2 className="text-2xl font-black uppercase tracking-tight">
            {isAdmin ? 'Control Global de Créditos' : 'Control de Pagos y Retrasos'}
          </h2>
          <p className="text-xs text-slate-300 mt-1 max-w-xl font-bold">
            {loans.length} créditos activos •{' '}
            <span className="text-emerald-400">{overallProgress}% de capital recuperado</span>
            {loansInMora > 0 && (
              <span className="text-red-400"> • {loansInMora} en mora</span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={handleExportGlobalCsv}
              className="bg-white border-2 border-white text-slate-900 px-4 py-3 text-xs font-black uppercase tracking-widest hover:bg-amber-300 hover:border-amber-300 cursor-pointer flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">download</span>
              CSV Global
            </button>
          )}
          <button
            onClick={onOpenCalculator}
            className="bg-indigo-600 border-2 border-indigo-400 text-white px-5 py-3 text-xs font-black uppercase tracking-widest hover:bg-indigo-700 cursor-pointer whitespace-nowrap"
          >
            + Nuevo / Simulador
          </button>
        </div>
      </div>

      {/* Global Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 border-2 border-slate-900">
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
            Capital Pendiente
          </p>
          <p className="text-xl sm:text-2xl font-black text-slate-900 mt-1 font-mono">
            {formatMoney(totalDebt, 'S/')}
          </p>
          <p className="text-[10px] text-slate-500 font-bold mt-1">
            De {formatMoney(totalOriginal, 'S/')} prestados
          </p>
        </div>

        <div className="bg-white p-4 border-2 border-slate-900">
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
            Mora / Vencimientos
          </p>
          <p
            className={`text-xl sm:text-2xl font-black mt-1 ${
              overdueCuotasCount > 0 ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {overdueCuotasCount > 0
              ? `${overdueCuotasCount} Vencida${overdueCuotasCount !== 1 ? 's' : ''}`
              : 'Al día'}
          </p>
          <p className="text-[10px] text-slate-500 font-bold mt-1">
            {pendingCuotasCount} próximas • Mora: {formatMoney(totalLateFees, 'S/')}
          </p>
        </div>

        <div className="bg-white p-4 border-2 border-slate-900">
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
            Interés Proyectado
          </p>
          <p className="text-xl sm:text-2xl font-black text-emerald-700 mt-1 font-mono">
            {formatMoney(totalProjectedInterest, 'S/')}
          </p>
          <p className="text-[10px] text-slate-500 font-bold mt-1">
            Suma de {loans.length} créditos
          </p>
        </div>

        <div className="bg-white p-4 border-2 border-slate-900">
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
            Faltantes al Cierre
          </p>
          <p className="text-xl sm:text-2xl font-black text-orange-800 mt-1 font-mono">
            {formatMoney(totalShortfallAtEnd, 'S/')}
          </p>
          <p className="text-[10px] text-slate-500 font-bold mt-1">
            Parciales trasladados + interés
          </p>
        </div>
      </div>

      {/* Visual Pie & Stacked Bar Charts with Credit Zoom */}
      <DashboardCharts loans={loans} onZoomLoan={(loan) => setZoomedLoan(loan)} />

      {/* ADMIN COMMAND CENTER */}
      {isAdmin ? (
        <div className="bg-white border-2 border-slate-900">
          {/* Admin Sub-tabs */}
          <div className="flex overflow-x-auto border-b-2 border-slate-900 bg-slate-100 no-scrollbar">
            {(
              [
                { id: 'creditos', label: `Todos los Créditos (${loans.length})`, icon: 'table_view' },
                { id: 'pagos', label: `Auditoría Pagos (${allPaymentEvents.length})`, icon: 'receipt_long' },
                { id: 'usuarios', label: `Usuarios y Roles (${users.length})`, icon: 'admin_panel_settings' },
                { id: 'simulaciones', label: `Carpetas Simulaciones (${folders.length})`, icon: 'folder' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setAdminSection(tab.id);
                  setAdminMessage(null);
                }}
                className={`px-4 py-3 text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 border-r-2 border-slate-900 whitespace-nowrap cursor-pointer transition-all ${
                  adminSection === tab.id
                    ? 'bg-white text-slate-900'
                    : 'bg-slate-200 text-slate-500 hover:text-slate-900'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">{tab.icon}</span>
                {tab.label}
              </button>
            ))}
          </div>

          <div className="p-5 space-y-4">
            {adminMessage && (
              <div className="bg-indigo-50 border-2 border-indigo-900 px-3 py-2 text-xs font-bold text-indigo-950">
                {adminMessage}
              </div>
            )}

            {/* SECTION 1: ALL CREDITS MASTER TABLE */}
            {adminSection === 'creditos' && (
              <div className="space-y-4">
                {/* Search + Filters */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-md">
                    <span className="material-symbols-outlined absolute left-3 top-2.5 text-slate-500 text-[18px]">
                      search
                    </span>
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Buscar por persona, título o código..."
                      className="w-full pl-9 pr-3 py-2 text-xs font-bold border-2 border-slate-900 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'TODOS', label: 'Todos' },
                        { id: 'EN CURSO', label: 'En curso' },
                        { id: 'EN MORA', label: 'En mora' },
                        { id: 'CON_FALTANTES', label: 'Con faltantes' },
                        { id: 'FINALIZADO', label: 'Finalizados' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setStatusFilter(f.id)}
                        className={`px-2.5 py-1.5 border-2 border-slate-900 text-[10px] font-black uppercase cursor-pointer ${
                          statusFilter === f.id
                            ? 'bg-slate-900 text-white'
                            : 'bg-white text-slate-900 hover:bg-slate-100'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                    <select
                      value={currencyFilter}
                      onChange={(e) =>
                        setCurrencyFilter(e.target.value as 'TODAS' | 'S/' | 'US$')
                      }
                      className="px-2 py-1.5 border-2 border-slate-900 text-[10px] font-black uppercase bg-white"
                    >
                      <option value="TODAS">S/ y US$</option>
                      <option value="S/">Solo S/</option>
                      <option value="US$">Solo US$</option>
                    </select>
                  </div>
                </div>

                {/* Master Single-View Table */}
                <div className="overflow-x-auto border-2 border-slate-900">
                  <table className="w-full text-left border-collapse text-xs min-w-[880px]">
                    <thead>
                      <tr className="bg-slate-900 text-white text-[10px] font-black uppercase tracking-widest">
                        <th className="p-3">Crédito / Persona</th>
                        <th className="p-3">Tasa / Frec.</th>
                        <th className="p-3">Capital</th>
                        <th className="p-3">Saldo</th>
                        <th className="p-3">Interés / Mora</th>
                        <th className="p-3">Cuotas</th>
                        <th className="p-3">Estado</th>
                        <th className="p-3 text-right">Acción</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredLoans.length === 0 ? (
                        <tr>
                          <td
                            colSpan={8}
                            className="p-8 text-center text-xs font-bold text-slate-400 uppercase"
                          >
                            No hay créditos que coincidan con el filtro.
                          </td>
                        </tr>
                      ) : (
                        filteredLoans.map((loan) => {
                          const paid = loan.cuotas.filter(
                            (c) => c.status === 'PAGADO' || c.status === 'SOLO_INTERES'
                          ).length;
                          const overdue = loan.cuotas.some((c) => c.status === 'VENCIDO');
                          const hasPartial = loan.cuotas.some((c) => c.status === 'PARCIAL');
                          const totalInt =
                            loan.totalInterest ??
                            loan.cuotas.reduce((s, c) => s + c.interest, 0);
                          const late =
                            loan.totalLateFees ??
                            loan.cuotas.reduce((s, c) => s + (c.lateFee || 0), 0);
                          const closing = loan.finalSettlement?.totalToPayAtEnd || 0;

                          return (
                            <tr
                              key={loan.id}
                              onClick={() => onSelectLoanAndNavigate(loan.id)}
                              className={`cursor-pointer transition-colors ${
                                overdue
                                  ? 'bg-red-50/70 hover:bg-red-100/70'
                                  : hasPartial
                                  ? 'bg-orange-50/50 hover:bg-orange-100/60'
                                  : 'hover:bg-slate-50'
                              }`}
                            >
                              <td className="p-3">
                                <p className="font-black text-slate-900 uppercase">
                                  {loan.codeNumber} — {loan.title}
                                </p>
                                <p className="text-[10px] font-bold text-slate-500 uppercase">
                                  {loan.category} • Próx: {loan.nextDueDate}
                                </p>
                              </td>
                              <td className="p-3 font-bold text-slate-700 whitespace-nowrap">
                                {loan.annualRate}% mes
                                <span className="block text-[10px] uppercase text-indigo-700 font-black">
                                  {loan.rateType}
                                </span>
                              </td>
                              <td className="p-3 font-mono font-bold">
                                {formatMoney(loan.totalAmount, loan.currency)}
                              </td>
                              <td className="p-3 font-mono font-black text-slate-900">
                                {formatMoney(loan.remainingAmount, loan.currency)}
                              </td>
                              <td className="p-3 font-mono">
                                <span className="font-bold text-emerald-700 block">
                                  {formatMoney(totalInt, loan.currency)}
                                </span>
                                {late > 0 && (
                                  <span className="text-[10px] font-black text-red-700 block">
                                    Mora: {formatMoney(late, loan.currency)}
                                  </span>
                                )}
                                {closing > 0 && (
                                  <span className="text-[10px] font-black text-orange-800 block">
                                    Cierre: {formatMoney(closing, loan.currency)}
                                  </span>
                                )}
                              </td>
                              <td className="p-3 font-black whitespace-nowrap">
                                {paid} / {loan.cuotas.length}
                              </td>
                              <td className="p-3 whitespace-nowrap">
                                <span
                                  className={`inline-block border-2 px-2 py-0.5 text-[9px] font-black uppercase ${
                                    overdue
                                      ? 'bg-red-100 text-red-900 border-red-900'
                                      : loan.status === 'FINALIZADO'
                                      ? 'bg-emerald-100 text-emerald-900 border-emerald-900'
                                      : hasPartial
                                      ? 'bg-orange-100 text-orange-900 border-orange-900'
                                      : 'bg-slate-900 text-white border-slate-900'
                                  }`}
                                >
                                  {overdue ? 'EN MORA' : hasPartial ? 'PARCIAL' : loan.status}
                                </span>
                              </td>
                              <td
                                className="p-3 text-right whitespace-nowrap"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="inline-flex gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setZoomedLoan(loan)}
                                    className="px-2 py-1 border-2 border-indigo-900 bg-indigo-50 text-indigo-900 hover:bg-indigo-600 hover:text-white text-[10px] font-black uppercase cursor-pointer inline-flex items-center gap-1"
                                    title="Hacer zoom en gráficos de este crédito"
                                  >
                                    <span className="material-symbols-outlined text-[13px]">zoom_in</span>
                                    Zoom
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onSelectLoanAndNavigate(loan.id)}
                                    className="px-2.5 py-1 border-2 border-slate-900 bg-white hover:bg-slate-900 hover:text-white text-[10px] font-black uppercase cursor-pointer"
                                  >
                                    Revisar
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
              </div>
            )}

            {/* SECTION 2: CONSOLIDATED PAYMENT AUDIT LOG */}
            {adminSection === 'pagos' && (
              <div className="overflow-x-auto border-2 border-slate-900">
                <table className="w-full text-left border-collapse text-xs min-w-[720px]">
                  <thead>
                    <tr className="bg-slate-900 text-white text-[10px] font-black uppercase tracking-widest">
                      <th className="p-3">Fecha</th>
                      <th className="p-3">Crédito</th>
                      <th className="p-3">Cuota</th>
                      <th className="p-3">Tipo</th>
                      <th className="p-3">Recibo / Método</th>
                      <th className="p-3 text-right">Monto</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {allPaymentEvents.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="p-8 text-center text-xs font-bold text-slate-400 uppercase"
                        >
                          Aún no se han registrado pagos en la cartera.
                        </td>
                      </tr>
                    ) : (
                      allPaymentEvents.map((ev) => (
                        <tr key={ev.id} className="hover:bg-slate-50">
                          <td className="p-3 font-bold text-slate-700">
                            {formatIsoToDisplay(ev.date)}
                          </td>
                          <td className="p-3 font-black text-slate-900">
                            {ev.loanCode} {ev.loanTitle}
                          </td>
                          <td className="p-3 font-bold">#{ev.cuotaNumber || '—'}</td>
                          <td className="p-3">
                            <span className="px-2 py-0.5 border border-slate-900 bg-slate-100 text-[9px] font-black uppercase">
                              {ev.type.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="p-3 font-bold text-slate-600">
                            {ev.receiptNumber} • {ev.paymentMethod}
                          </td>
                          <td className="p-3 text-right font-mono font-black text-emerald-700">
                            {formatMoney(ev.amountPaid, ev.currency)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* SECTION 3: USERS & ROLES */}
            {adminSection === 'usuarios' && (
              <div className="overflow-x-auto border-2 border-slate-900">
                <table className="w-full text-left border-collapse text-xs min-w-[660px]">
                  <thead>
                    <tr className="bg-slate-900 text-white text-[10px] font-black uppercase tracking-widest">
                      <th className="p-3">Usuario</th>
                      <th className="p-3">Correo</th>
                      <th className="p-3">Proveedor</th>
                      <th className="p-3">Último Acceso</th>
                      <th className="p-3">Rol</th>
                      <th className="p-3 text-right">Permisos</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {users.map((u) => {
                      const isPrimary =
                        u.email.toLowerCase() === 'rsalasglp@gmail.com' ||
                        u.id === session.userId;
                      return (
                        <tr key={u.id} className="hover:bg-slate-50">
                          <td className="p-3 font-black text-slate-900">{u.name}</td>
                          <td className="p-3 font-bold text-slate-700">{u.email}</td>
                          <td className="p-3 uppercase text-[10px] font-black">
                            {u.provider === 'google' ? 'Google' : 'Local'}
                          </td>
                          <td className="p-3 font-bold text-slate-500">
                            {u.lastLoginAt
                              ? new Date(u.lastLoginAt).toLocaleString('es-PE', {
                                  day: '2-digit',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : 'Pendiente'}
                          </td>
                          <td className="p-3">
                            <span
                              className={`inline-block border-2 px-2 py-0.5 text-[9px] font-black uppercase ${
                                u.role === 'admin'
                                  ? 'bg-slate-900 text-amber-300 border-slate-900'
                                  : 'bg-slate-100 text-slate-700 border-slate-400'
                              }`}
                            >
                              {u.role}
                            </span>
                          </td>
                          <td className="p-3 text-right">
                            <button
                              type="button"
                              disabled={isPrimary}
                              onClick={() => handleToggleRole(u)}
                              className="px-2.5 py-1 border-2 border-slate-900 bg-white hover:bg-indigo-600 hover:text-white text-[10px] font-black uppercase cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              {isPrimary
                                ? 'Protegido'
                                : u.role === 'admin'
                                ? 'Pasar a Usuario'
                                : 'Hacer Admin'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* SECTION 4: SIMULATION FOLDERS OVERVIEW */}
            {adminSection === 'simulaciones' && (
              <div>
                {folders.length === 0 ? (
                  <div className="border-2 border-dashed border-slate-300 py-8 text-center text-xs font-bold text-slate-500 uppercase">
                    Aún no hay carpetas de simulaciones guardadas.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {folders.map((folder) => {
                      const latest = folder.versions[0];
                      return (
                        <div
                          key={folder.folderKey}
                          className="border-2 border-slate-900 bg-slate-50 p-4 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-black text-slate-900 uppercase text-xs flex items-center gap-1.5">
                              <span className="material-symbols-outlined text-amber-600 text-[18px]">
                                folder
                              </span>
                              {folder.personName}
                            </p>
                            <span className="text-[9px] font-black bg-slate-900 text-amber-300 px-2 py-0.5 uppercase">
                              {folder.versions.length} ver.
                            </span>
                          </div>
                          {latest && (
                            <p className="text-[11px] font-bold text-slate-600">
                              Última ({latest.versionLabel}): {latest.title} —{' '}
                              <span className="font-mono font-black text-slate-900">
                                {formatMoney(latest.summary.totalToPay, latest.summary.currency)}
                              </span>
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-amber-50 border-2 border-amber-900 p-3 text-xs font-bold text-amber-950 flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px]">lock</span>
            La vista consolidada de administración y gestión de roles está reservada para cuentas con rol <strong>ADMIN</strong>.
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {loans.map((loan) => {
              const paid = loan.cuotas.filter((c) => c.status === 'PAGADO').length;
              const total = loan.cuotas.length;
              const overdue = loan.cuotas.some((c) => c.status === 'VENCIDO');
              return (
                <div
                  key={loan.id}
                  onClick={() => onSelectLoanAndNavigate(loan.id)}
                  className={`bg-white p-5 border-2 border-slate-900 hover:bg-slate-50 transition-all cursor-pointer flex flex-col justify-between ${
                    overdue ? 'ring-2 ring-red-600' : ''
                  }`}
                >
                  <div>
                    <div className="flex justify-between items-start gap-2 mb-2">
                      <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">
                        {loan.codeNumber} • {loan.category}
                      </span>
                      <span
                        className={`text-[9px] font-black px-2 py-0.5 uppercase border ${
                          overdue
                            ? 'bg-red-100 text-red-900 border-red-900'
                            : 'bg-slate-900 text-white border-slate-900'
                        }`}
                      >
                        {overdue ? 'EN MORA' : `${paid}/${total} PAG`}
                      </span>
                    </div>
                    <h4 className="text-base font-black text-slate-900 uppercase leading-tight">
                      {loan.title}
                    </h4>
                    <p className="text-xl font-black text-slate-900 mt-2 font-mono">
                      {formatMoney(loan.remainingAmount, loan.currency)}
                    </p>
                    <p className="text-[11px] font-bold text-slate-500">
                      {loan.annualRate}% mes • {loan.rateType} • Próx: {loan.nextDueDate}
                    </p>
                  </div>
                  <div className="mt-4 pt-3 border-t-2 border-slate-900 flex items-center justify-between text-[11px] font-black uppercase text-slate-900">
                    <span>Ver Cronograma</span>
                    <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {zoomedLoan && (
        <CreditZoomModal
          loan={zoomedLoan}
          onClose={() => setZoomedLoan(null)}
          onOpenSchedule={(loanId) => onSelectLoanAndNavigate(loanId)}
        />
      )}
    </div>
  );
};

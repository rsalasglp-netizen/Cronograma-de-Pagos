import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Loan } from '../types';
import {
  AuthAuditLogEntry,
  AuthRole,
  AuthSession,
  AuthUserRecord,
  fetchAllProfiles,
  fetchAuditLogs,
  updateUserRole,
} from '../auth/authService';
import { formatIsoToDisplay, formatMoney } from '../domain/loanEngine';
import {
  SimulationFolder,
  downloadTextFile,
  listSimulationFolders,
} from '../storage/simulationArchive';
import {
  fetchCloudSimulationFolders,
  subscribeToCloudTable,
} from '../storage/cloudRepository';
import { CreditZoomModal, DashboardCharts } from '../components/DashboardCharts';

interface DashboardViewProps {
  loans: Loan[];
  session: AuthSession;
  onSelectLoanAndNavigate: (loanId: string) => void;
  onOpenCalculator: () => void;
  onRefreshCloud?: () => Promise<void>;
  onRequestExtorno?: (loan: Loan) => void;
  onRequestEdit?: (loan: Loan) => void;
}

type AdminSection = 'creditos' | 'ingresos' | 'pagos' | 'usuarios' | 'simulaciones';
type StatusFilter = 'TODOS' | 'EN CURSO' | 'EN MORA' | 'FINALIZADO' | 'CON_FALTANTES';

export const DashboardView: React.FC<DashboardViewProps> = ({
  loans,
  session,
  onSelectLoanAndNavigate,
  onOpenCalculator,
  onRefreshCloud,
  onRequestExtorno,
  onRequestEdit,
}) => {
  const isAdmin = session.role === 'admin';
  const [adminSection, setAdminSection] = useState<AdminSection>('creditos');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('TODOS');
  const [currencyFilter, setCurrencyFilter] = useState<'TODAS' | 'S/' | 'US$'>('TODAS');
  const [users, setUsers] = useState<AuthUserRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuthAuditLogEntry[]>([]);
  const [cloudFolders, setCloudFolders] = useState<SimulationFolder[]>(() =>
    listSimulationFolders()
  );
  const [isLoadingAdmin, setIsLoadingAdmin] = useState(false);
  const [adminMessage, setAdminMessage] = useState<string | null>(null);
  const [zoomedLoan, setZoomedLoan] = useState<Loan | null>(null);

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setIsLoadingAdmin(true);
    try {
      const [remoteUsers, remoteLogs, remoteFoldersRes] = await Promise.all([
        fetchAllProfiles(),
        fetchAuditLogs(100),
        fetchCloudSimulationFolders(),
      ]);
      setUsers(remoteUsers);
      setAuditLogs(remoteLogs);
      if (remoteFoldersRes.ok && remoteFoldersRes.data) {
        setCloudFolders(remoteFoldersRes.data);
      }
      if (onRefreshCloud) {
        await onRefreshCloud();
      }
    } finally {
      setIsLoadingAdmin(false);
    }
  }, [isAdmin, onRefreshCloud]);

  useEffect(() => {
    void loadAdminData();
    if (!isAdmin) return;
    const unsubProfiles = subscribeToCloudTable('profiles', () => void loadAdminData());
    const unsubLogs = subscribeToCloudTable('auth_audit_logs', () => void loadAdminData());
    const unsubSims = subscribeToCloudTable('simulation_versions', () => void loadAdminData());
    return () => {
      unsubProfiles();
      unsubLogs();
      unsubSims();
    };
  }, [isAdmin, loadAdminData]);

  const folders = cloudFolders;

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

  const handleToggleRole = async (target: AuthUserRecord) => {
    setAdminMessage(null);
    const nextRole: AuthRole = target.role === 'admin' ? 'usuario' : 'admin';
    try {
      const updated = await updateUserRole(target.id, nextRole, session);
      setUsers(updated);
      const latestLogs = await fetchAuditLogs(100);
      setAuditLogs(latestLogs);
      setAdminMessage(`Rol de ${target.email} actualizado a ${nextRole}.`);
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
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-blue-600 mb-1">
            {isAdmin ? 'Panel de administración · Vista unificada' : 'Resumen de cartera'}
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
            {isAdmin ? 'Control global de créditos' : 'Control de pagos y retrasos'}
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            {loans.length} créditos activos ·{' '}
            <span className="text-emerald-700 font-semibold">{overallProgress}% de capital recuperado</span>
            {loansInMora > 0 && (
              <span className="text-rose-600 font-semibold"> · {loansInMora} en mora</span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {isAdmin && (
            <button
              type="button"
              onClick={handleExportGlobalCsv}
              className="bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 hover:text-slate-900 px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[17px]">download</span>
              Exportar CSV
            </button>
          )}
          <button
            onClick={onOpenCalculator}
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[17px]">add</span>
            Nuevo simulador
          </button>
        </div>
      </div>

      {/* Global Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Capital pendiente</p>
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">account_balance</span>
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-3 font-mono tabular-nums tracking-tight">
            {formatMoney(totalDebt, 'S/')}
          </p>
          <p className="text-xs text-slate-400 mt-1.5 tabular-nums">
            De {formatMoney(totalOriginal, 'S/')} prestados
          </p>
        </div>

        <div className="surface-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Estado de pagos</p>
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                overdueCuotasCount > 0
                  ? 'bg-rose-50 text-rose-600'
                  : 'bg-emerald-50 text-emerald-600'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">
                {overdueCuotasCount > 0 ? 'warning' : 'verified'}
              </span>
            </div>
          </div>
          <p
            className={`text-2xl font-bold mt-3 tracking-tight ${
              overdueCuotasCount > 0 ? 'text-rose-600' : 'text-emerald-700'
            }`}
          >
            {overdueCuotasCount > 0
              ? `${overdueCuotasCount} vencida${overdueCuotasCount !== 1 ? 's' : ''}`
              : 'Al día'}
          </p>
          <p className="text-xs text-slate-400 mt-1.5 tabular-nums">
            {pendingCuotasCount} próximas · Mora {formatMoney(totalLateFees, 'S/')}
          </p>
        </div>

        <div className="surface-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Interés proyectado</p>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">trending_up</span>
            </div>
          </div>
          <p className="text-2xl font-bold text-emerald-700 mt-3 font-mono tabular-nums tracking-tight">
            {formatMoney(totalProjectedInterest, 'S/')}
          </p>
          <p className="text-xs text-slate-400 mt-1.5">
            Total en {loans.length} créditos
          </p>
        </div>

        <div className="surface-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Faltantes al cierre</p>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">schedule</span>
            </div>
          </div>
          <p className="text-2xl font-bold text-amber-700 mt-3 font-mono tabular-nums tracking-tight">
            {formatMoney(totalShortfallAtEnd, 'S/')}
          </p>
          <p className="text-xs text-slate-400 mt-1.5">
            Parciales trasladados + interés
          </p>
        </div>
      </div>

      {/* Visual Charts with Credit Zoom */}
      <DashboardCharts loans={loans} onZoomLoan={(loan) => setZoomedLoan(loan)} />

      {/* Admin Command Center */}
      {isAdmin ? (
        <section className="surface-card overflow-hidden">
          {/* Sub-navigation Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-4 pt-3 bg-slate-50/50">
            <div className="flex overflow-x-auto gap-1 no-scrollbar">
              {(
                [
                  { id: 'creditos', label: `Créditos (${loans.length})`, icon: 'table_view' },
                  { id: 'ingresos', label: `Ingresos (${auditLogs.length})`, icon: 'history' },
                  { id: 'pagos', label: `Pagos (${allPaymentEvents.length})`, icon: 'receipt_long' },
                  { id: 'usuarios', label: `Usuarios (${users.length})`, icon: 'admin_panel_settings' },
                  { id: 'simulaciones', label: `Carpetas (${folders.length})`, icon: 'folder' },
                ] as const
              ).map((tab) => {
                const active = adminSection === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setAdminSection(tab.id);
                      setAdminMessage(null);
                    }}
                    className={`px-3.5 py-2.5 text-xs font-semibold flex items-center gap-1.5 border-b-2 whitespace-nowrap cursor-pointer transition-colors ${
                      active
                        ? 'border-blue-600 text-blue-600 bg-white rounded-t-xl'
                        : 'border-transparent text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[17px]">{tab.icon}</span>
                    {tab.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={loadAdminData}
              disabled={isLoadingAdmin}
              className="mb-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
            >
              <span className={`material-symbols-outlined text-[15px] ${isLoadingAdmin ? 'animate-spin' : ''}`}>
                refresh
              </span>
              {isLoadingAdmin ? 'Sincronizando...' : 'Actualizar'}
            </button>
          </div>

          <div className="p-6 space-y-5">
            {adminMessage && (
              <div className="rounded-xl bg-blue-50 border border-blue-200 px-4 py-2.5 text-xs font-medium text-blue-900">
                {adminMessage}
              </div>
            )}

            {/* SECTION 1: ALL CREDITS MASTER TABLE */}
            {adminSection === 'creditos' && (
              <div className="space-y-4">
                {/* Search + Segmented Filters */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-md">
                    <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]">
                      search
                    </span>
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Buscar por persona, título o código..."
                      className="w-full pl-10 pr-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-xl placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                      {(
                        [
                          { id: 'TODOS', label: 'Todos' },
                          { id: 'EN CURSO', label: 'En curso' },
                          { id: 'EN MORA', label: 'En mora' },
                          { id: 'CON_FALTANTES', label: 'Faltantes' },
                          { id: 'FINALIZADO', label: 'Finalizados' },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setStatusFilter(f.id)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                            statusFilter === f.id
                              ? 'bg-white text-slate-900 shadow-2xs'
                              : 'text-slate-500 hover:text-slate-900'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>

                    <select
                      value={currencyFilter}
                      onChange={(e) =>
                        setCurrencyFilter(e.target.value as 'TODAS' | 'S/' | 'US$')
                      }
                      aria-label="Filtrar por moneda"
                      className="px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 bg-white focus:border-blue-500 focus:outline-none"
                    >
                      <option value="TODAS">Todas las monedas</option>
                      <option value="S/">Solo S/</option>
                      <option value="US$">Solo US$</option>
                    </select>
                  </div>
                </div>

                {/* Master Credits Table */}
                <div className="overflow-x-auto rounded-xl border border-slate-200/80">
                  <table className="w-full text-left border-collapse text-sm min-w-[880px]">
                    <thead>
                      <tr className="bg-slate-50/80 border-b border-slate-200/80 text-xs font-semibold text-slate-500">
                        <th className="py-3 px-4">Crédito y persona</th>
                        <th className="py-3 px-4">Tasa</th>
                        <th className="py-3 px-4 text-right">Capital</th>
                        <th className="py-3 px-4 text-right">Saldo</th>
                        <th className="py-3 px-4 text-right">Interés y mora</th>
                        <th className="py-3 px-4 text-center">Cuotas</th>
                        <th className="py-3 px-4">Estado</th>
                        <th className="py-3 px-4 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredLoans.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                            No hay créditos que coincidan con los filtros actuales.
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
                                  ? 'bg-rose-50/40 hover:bg-rose-50/80'
                                  : hasPartial
                                  ? 'bg-amber-50/30 hover:bg-amber-50/60'
                                  : 'hover:bg-slate-50/80'
                              }`}
                            >
                              <td className="py-3.5 px-4">
                                <p className="font-semibold text-slate-900">
                                  {loan.title}
                                </p>
                                <p className="text-xs text-slate-500 mt-0.5">
                                  {loan.codeNumber} · {loan.category} · Próx: {loan.nextDueDate}
                                </p>
                              </td>
                              <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                                <span className="font-semibold">{loan.annualRate}% mes</span>
                                <span className="block text-[11px] text-slate-500">
                                  {loan.rateType.toLowerCase()}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-600 tabular-nums">
                                {formatMoney(loan.totalAmount, loan.currency)}
                              </td>
                              <td className="py-3.5 px-4 text-right font-mono text-xs font-bold text-slate-900 tabular-nums">
                                {formatMoney(loan.remainingAmount, loan.currency)}
                              </td>
                              <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums">
                                <span className="font-semibold text-emerald-700 block">
                                  {formatMoney(totalInt, loan.currency)}
                                </span>
                                {late > 0 && (
                                  <span className="font-sans text-[11px] font-medium text-rose-600 block">
                                    Mora: {formatMoney(late, loan.currency)}
                                  </span>
                                )}
                                {closing > 0 && (
                                  <span className="font-sans text-[11px] font-medium text-amber-700 block">
                                    Cierre: {formatMoney(closing, loan.currency)}
                                  </span>
                                )}
                              </td>
                              <td className="py-3.5 px-4 text-center text-xs font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                                {paid} / {loan.cuotas.length}
                              </td>
                              <td className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap">
                                {overdue ? (
                                  <span className="text-rose-600">En mora</span>
                                ) : loan.status === 'FINALIZADO' ? (
                                  <span className="text-emerald-700">Finalizado</span>
                                ) : hasPartial ? (
                                  <span className="text-amber-700">Parcial</span>
                                ) : (
                                  <span className="text-blue-600">En curso</span>
                                )}
                              </td>
                              <td
                                className="py-3.5 px-4 text-right whitespace-nowrap"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setZoomedLoan(loan)}
                                    className="px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50/60 text-blue-700 hover:bg-blue-600 hover:text-white text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1"
                                    title="Ver gráficos en detalle"
                                  >
                                    <span className="material-symbols-outlined text-[15px]">zoom_in</span>
                                    Zoom
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onSelectLoanAndNavigate(loan.id)}
                                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-900 hover:text-white hover:border-slate-900 text-xs font-semibold transition-colors cursor-pointer"
                                  >
                                    Revisar
                                  </button>
                                  {loan.terms && onRequestEdit && (
                                    <button
                                      type="button"
                                      onClick={() => onRequestEdit(loan)}
                                      className="px-2.5 py-1.5 rounded-lg border border-sky-200 bg-sky-50/70 text-sky-700 hover:bg-sky-600 hover:text-white text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1"
                                      title="Modificar fecha, monto o porcentaje"
                                    >
                                      <span className="material-symbols-outlined text-[15px]">edit</span>
                                      Editar
                                    </button>
                                  )}
                                  {loan.id !== 'loan-excel-base' && onRequestExtorno && (
                                    <button
                                      type="button"
                                      onClick={() => onRequestExtorno(loan)}
                                      className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-600 hover:text-white text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1"
                                      title="Extornar / anular crédito con respaldo"
                                    >
                                      <span className="material-symbols-outlined text-[15px]">undo</span>
                                      Extornar
                                    </button>
                                  )}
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

            {/* SECTION: CLOUD LOGIN & ACTIVITY AUDIT LOGS */}
            {adminSection === 'ingresos' && (
              <div className="overflow-x-auto rounded-xl border border-slate-200/80">
                <table className="w-full text-left border-collapse text-sm min-w-[720px]">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200/80 text-xs font-semibold text-slate-500">
                      <th className="py-3 px-4">Fecha y hora</th>
                      <th className="py-3 px-4">Usuario</th>
                      <th className="py-3 px-4">Acción</th>
                      <th className="py-3 px-4">Detalle</th>
                      <th className="py-3 px-4">Dispositivo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {auditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                          Aún no hay registros de ingresos en la base de datos.
                        </td>
                      </tr>
                    ) : (
                      auditLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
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
                          <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                            <span
                              className={
                                log.action === 'SIGN_IN'
                                  ? 'text-emerald-700'
                                  : log.action === 'SIGN_UP'
                                  ? 'text-blue-700'
                                  : log.action === 'ROLE_CHANGED'
                                  ? 'text-amber-700'
                                  : 'text-slate-700'
                              }
                            >
                              {log.action}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600 font-mono max-w-[220px] truncate">
                            {Object.keys(log.details || {}).length > 0
                              ? JSON.stringify(log.details)
                              : '—'}
                          </td>
                          <td className="py-3 px-4 text-[11px] text-slate-500 max-w-[220px] truncate">
                            {log.deviceInfo || '—'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* SECTION 2: CONSOLIDATED PAYMENT AUDIT LOG */}
            {adminSection === 'pagos' && (
              <div className="overflow-x-auto rounded-xl border border-slate-200/80">
                <table className="w-full text-left border-collapse text-sm min-w-[720px]">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200/80 text-xs font-semibold text-slate-500">
                      <th className="py-3 px-4">Fecha</th>
                      <th className="py-3 px-4">Crédito</th>
                      <th className="py-3 px-4">Cuota</th>
                      <th className="py-3 px-4">Tipo</th>
                      <th className="py-3 px-4">Recibo y método</th>
                      <th className="py-3 px-4 text-right">Monto</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {allPaymentEvents.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                          Aún no se han registrado pagos en la cartera.
                        </td>
                      </tr>
                    ) : (
                      allPaymentEvents.map((ev) => (
                        <tr key={ev.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3.5 px-4 text-xs text-slate-700">
                            {formatIsoToDisplay(ev.date)}
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-slate-900">
                            {ev.loanCode} · {ev.loanTitle}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-600">
                            #{ev.cuotaNumber || '—'}
                          </td>
                          <td className="py-3.5 px-4 text-xs font-medium text-slate-700">
                            {ev.type.replace('_', ' ')}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-500">
                            {ev.receiptNumber} · {ev.paymentMethod}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono text-xs font-bold text-emerald-700 tabular-nums">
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
              <div className="overflow-x-auto rounded-xl border border-slate-200/80">
                <table className="w-full text-left border-collapse text-sm min-w-[660px]">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200/80 text-xs font-semibold text-slate-500">
                      <th className="py-3 px-4">Usuario</th>
                      <th className="py-3 px-4">Correo</th>
                      <th className="py-3 px-4">Proveedor</th>
                      <th className="py-3 px-4">Último acceso</th>
                      <th className="py-3 px-4">Rol</th>
                      <th className="py-3 px-4 text-right">Permisos</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {users.map((u) => {
                      const isPrimary = u.id === session.userId;
                      return (
                        <tr key={u.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3.5 px-4 font-semibold text-slate-900">{u.name}</td>
                          <td className="py-3.5 px-4 text-xs text-slate-600">{u.email}</td>
                          <td className="py-3.5 px-4 text-xs text-slate-600">
                            {u.provider === 'google' ? 'Google' : 'Local'}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-500">
                            {u.lastLoginAt
                              ? new Date(u.lastLoginAt).toLocaleString('es-PE', {
                                  day: '2-digit',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : 'Pendiente'}
                          </td>
                          <td className="py-3.5 px-4 text-xs font-semibold">
                            <span
                              className={
                                u.role === 'admin' ? 'text-blue-700' : 'text-slate-600'
                              }
                            >
                              {u.role === 'admin' ? 'Administrador' : 'Usuario'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <button
                              type="button"
                              disabled={isPrimary}
                              onClick={() => handleToggleRole(u)}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-blue-600 hover:text-white hover:border-blue-600 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                            >
                              {isPrimary
                                ? 'Protegido'
                                : u.role === 'admin'
                                ? 'Pasar a usuario'
                                : 'Hacer admin'}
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
                  <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
                    Aún no hay carpetas de simulaciones guardadas.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {folders.map((folder) => {
                      const latest = folder.versions[0];
                      return (
                        <div
                          key={folder.folderKey}
                          className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-semibold text-slate-900 text-sm flex items-center gap-2 truncate">
                              <span className="material-symbols-outlined text-amber-500 text-[19px]">
                                folder
                              </span>
                              <span className="truncate">{folder.personName}</span>
                            </p>
                            <span className="text-xs font-medium text-slate-500 shrink-0">
                              {folder.versions.length} ver.
                            </span>
                          </div>
                          {latest && (
                            <p className="text-xs text-slate-600 leading-relaxed">
                              Última ({latest.versionLabel}): {latest.title} ·{' '}
                              <span className="font-mono font-semibold text-slate-900 tabular-nums">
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
        </section>
      ) : (
        <div className="space-y-4">
          <div className="rounded-2xl bg-amber-50/80 border border-amber-200 px-4 py-3 text-xs text-amber-900 flex items-center gap-2.5">
            <span className="material-symbols-outlined text-amber-600 text-[18px]">lock</span>
            <span>
              La vista consolidada de administración y gestión de roles está reservada para cuentas con rol <strong>Administrador</strong>.
            </span>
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
                  className={`bg-white rounded-2xl p-5 border transition-all cursor-pointer flex flex-col justify-between shadow-[0_1px_3px_rgba(15,23,42,0.04)] hover:shadow-md ${
                    overdue
                      ? 'border-rose-200 hover:border-rose-300'
                      : 'border-slate-200/80 hover:border-blue-300'
                  }`}
                >
                  <div>
                    <div className="flex justify-between items-center gap-2 text-xs mb-2">
                      <span className="text-slate-500 truncate">
                        {loan.codeNumber} · {loan.category}
                      </span>
                      <span
                        className={`font-semibold shrink-0 ${
                          overdue ? 'text-rose-600' : 'text-blue-600'
                        }`}
                      >
                        {overdue ? 'En mora' : `${paid}/${total} pagadas`}
                      </span>
                    </div>
                    <h4 className="text-base font-bold text-slate-900 leading-snug">
                      {loan.title}
                    </h4>
                    <p className="text-2xl font-bold text-slate-900 mt-3 font-mono tabular-nums">
                      {formatMoney(loan.remainingAmount, loan.currency)}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      {loan.annualRate}% mes · {loan.rateType.toLowerCase()} · Próx: {loan.nextDueDate}
                    </p>
                  </div>

                  <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-blue-600">
                    <span>Ver cronograma</span>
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

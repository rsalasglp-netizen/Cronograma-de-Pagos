import React, { useState } from 'react';
import { Cuota, Loan } from '../types';
import { formatIsoToDisplay, formatMoney } from '../domain/loanEngine';

interface CuotasTableProps {
  loan: Loan;
  onPayCuota: (cuota: Cuota) => void;
  onViewReceipt: (cuota: Cuota) => void;
  onDownloadPdf: () => void;
}

export const CuotasTable: React.FC<CuotasTableProps> = ({
  loan,
  onPayCuota,
  onViewReceipt,
  onDownloadPdf,
}) => {
  const [filter, setFilter] = useState<
    'TODAS' | 'PAGADAS' | 'PARCIALES' | 'PENDIENTES' | 'VENCIDAS' | 'FUTURAS'
  >('TODAS');
  const [expandedCuota, setExpandedCuota] = useState<number | null>(null);

  const filteredCuotas = loan.cuotas.filter((c) => {
    if (filter === 'PAGADAS') return c.status === 'PAGADO' || c.status === 'SOLO_INTERES';
    if (filter === 'PARCIALES') return c.status === 'PARCIAL' || c.isFinalSettlement;
    if (filter === 'PENDIENTES') return c.status === 'PENDIENTE';
    if (filter === 'VENCIDAS') return c.status === 'VENCIDO';
    if (filter === 'FUTURAS') return c.status === 'FUTURO';
    return true;
  });

  const toggleExpand = (num: number) => {
    setExpandedCuota(expandedCuota === num ? null : num);
  };

  return (
    <section className="mt-8">
      {/* Table Header & Download PDF button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="text-xl font-black text-slate-900 uppercase tracking-tight">
            Detalle de Cuotas
          </h3>
          <p className="text-xs font-bold text-slate-400 mt-0.5">
            Haz clic en una cuota para ver saldo, registro de pagos parciales e interés diferido.
          </p>
        </div>

        <button
          onClick={onDownloadPdf}
          id="btn-download-pdf-table"
          className="flex items-center gap-2 text-slate-900 text-xs font-black uppercase tracking-wider bg-white hover:bg-slate-900 hover:text-white px-4 py-2 border-2 border-slate-900 transition-all cursor-pointer self-end sm:self-auto"
        >
          <span className="material-symbols-outlined text-[18px]">download</span>
          DESCARGAR PDF
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex gap-2 mb-4 overflow-x-auto pb-1 no-scrollbar">
        {(['TODAS', 'PAGADAS', 'PARCIALES', 'PENDIENTES', 'VENCIDAS', 'FUTURAS'] as const).map(
          (f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-4 py-1.5 border-2 border-slate-900 text-[10px] font-black tracking-widest uppercase transition-all cursor-pointer whitespace-nowrap ${
                filter === f
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-900 hover:bg-slate-100'
              }`}
            >
              {f}
            </button>
          )
        )}
      </div>

      {/* Table Container */}
      <div className="overflow-x-auto bg-white border-2 border-slate-900">
        <table className="w-full text-left border-collapse min-w-[700px]">
          <thead>
            <tr className="bg-slate-900 text-white border-b-2 border-slate-900">
              <th className="px-4 py-3 text-[10px] font-black uppercase tracking-widest">N°</th>
              <th className="px-4 py-3 text-[10px] font-black uppercase tracking-widest">Vencimiento</th>
              <th className="px-4 py-3 text-[10px] font-black uppercase tracking-widest">Interés</th>
              <th className="px-4 py-3 text-[10px] font-black uppercase tracking-widest">Capital</th>
              <th className="px-4 py-3 text-[10px] font-black uppercase tracking-widest">Total Cuota</th>
              <th className="px-4 py-3 text-[10px] font-black uppercase tracking-widest">Estado</th>
              <th className="px-4 py-3 text-[10px] font-black uppercase tracking-widest text-right">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y-2 divide-slate-100">
            {filteredCuotas.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center py-8 text-slate-400 font-bold text-xs uppercase">
                  No se encontraron cuotas para este filtro.
                </td>
              </tr>
            ) : (
              filteredCuotas.map((cuota) => {
                const isPaid = cuota.status === 'PAGADO';
                const isSoloInteres = cuota.status === 'SOLO_INTERES';
                const isOverdue = cuota.status === 'VENCIDO';
                const isPartial = cuota.status === 'PARCIAL';
                const isPending = cuota.status === 'PENDIENTE';
                const isFuture = cuota.status === 'FUTURO';
                const isFinal = !!cuota.isFinalSettlement;
                const isExpanded = expandedCuota === cuota.number;

                const canPay = !isFinal && (isPending || isOverdue || isPartial);
                const formattedNumber = isFinal
                  ? 'FINAL'
                  : `${String(cuota.number).padStart(2, '0')} / ${cuota.totalCuotas}`;

                return (
                  <React.Fragment key={cuota.number}>
                    <tr
                      onClick={() => toggleExpand(cuota.number)}
                      className={`hover:bg-slate-50 transition-colors cursor-pointer ${
                        isFinal
                          ? 'bg-orange-100/80 border-t-2 border-slate-900'
                          : isOverdue
                          ? 'bg-red-50/70'
                          : isPartial
                          ? 'bg-orange-50/60'
                          : isPending
                          ? 'bg-amber-50/50'
                          : isSoloInteres
                          ? 'bg-indigo-50/40'
                          : ''
                      }`}
                    >
                      <td className="px-4 py-3.5 text-xs font-black text-slate-900">
                        {formattedNumber}
                        {cuota.isExtension && (
                          <span className="block text-[9px] font-black text-indigo-700 uppercase">
                            Extensión
                          </span>
                        )}
                        {isFinal && (
                          <span className="block text-[9px] font-black text-orange-900 uppercase">
                            Faltantes
                          </span>
                        )}
                      </td>

                      <td
                        className={`px-4 py-3.5 text-xs font-bold ${
                          isFuture && !isFinal ? 'text-slate-400' : 'text-slate-900'
                        }`}
                      >
                        {cuota.dueDate}
                        {cuota.daysLate ? (
                          <span className="block text-[9px] font-black text-red-700 uppercase">
                            +{cuota.daysLate} días atraso
                          </span>
                        ) : null}
                      </td>

                      <td className="px-4 py-3.5 text-xs font-mono font-bold text-emerald-700">
                        {formatMoney(cuota.interest, loan.currency)}
                        {cuota.shortfallInterest ? (
                          <span className="block text-[9px] font-black text-red-700">
                            {cuota.shortfallPassedMonth ? 'trasladado' : 'si pasa mes'}: +
                            {formatMoney(cuota.shortfallInterest, loan.currency)} ({cuota.shortfallRatePercent}%/m)
                          </span>
                        ) : null}
                      </td>

                      <td className="px-4 py-3.5 text-xs font-mono font-bold text-slate-800">
                        {formatMoney(cuota.capital, loan.currency)}
                        {cuota.prepayment ? (
                          <span className="block text-[9px] font-black text-indigo-700">
                            incl. adelanto {formatMoney(cuota.prepayment, loan.currency)}
                          </span>
                        ) : null}
                      </td>

                      <td className="px-4 py-3.5 text-xs font-mono font-black text-slate-900">
                        {formatMoney(cuota.amount, loan.currency)}
                        {cuota.paidAmount && isPartial ? (
                          <span className="block text-[9px] font-black text-orange-900">
                            pagado: {formatMoney(cuota.paidAmount, loan.currency)}
                          </span>
                        ) : null}
                        {cuota.lateFee ? (
                          <span className="block text-[9px] font-black text-red-700">
                            incl. mora {formatMoney(cuota.lateFee, loan.currency)}
                          </span>
                        ) : null}
                      </td>

                      <td className="px-4 py-3.5">
                        {isFinal && (
                          <span className="inline-block border-2 border-orange-950 bg-orange-300 text-orange-950 font-black text-[10px] tracking-widest px-2 py-0.5 uppercase">
                            CIERRE
                          </span>
                        )}
                        {!isFinal && isPaid && (
                          <span className="inline-block border-2 border-emerald-900 bg-emerald-100 text-emerald-900 font-black text-[10px] tracking-widest px-2 py-0.5 uppercase">
                            PAGADO
                          </span>
                        )}
                        {!isFinal && isSoloInteres && (
                          <span className="inline-block border-2 border-indigo-900 bg-indigo-100 text-indigo-900 font-black text-[10px] tracking-widest px-2 py-0.5 uppercase">
                            SOLO INT.
                          </span>
                        )}
                        {!isFinal && isOverdue && (
                          <span className="inline-block border-2 border-red-900 bg-red-100 text-red-900 font-black text-[10px] tracking-widest px-2 py-0.5 uppercase">
                            VENCIDO
                          </span>
                        )}
                        {!isFinal && isPartial && (
                          <span
                            className={`inline-block border-2 font-black text-[10px] tracking-widest px-2 py-0.5 uppercase ${
                              cuota.shortfallPassedMonth
                                ? 'border-red-900 bg-orange-200 text-red-950'
                                : 'border-orange-900 bg-orange-100 text-orange-900'
                            }`}
                          >
                            {cuota.shortfallPassedMonth ? 'TRASLADADO' : 'PARCIAL'}
                          </span>
                        )}
                        {!isFinal && isPending && (
                          <span className="inline-block border-2 border-amber-900 bg-amber-100 text-amber-900 font-black text-[10px] tracking-widest px-2 py-0.5 uppercase">
                            PENDIENTE
                          </span>
                        )}
                        {!isFinal && isFuture && (
                          <span className="inline-block border-2 border-slate-300 bg-slate-100 text-slate-500 font-black text-[10px] tracking-widest px-2 py-0.5 uppercase">
                            FUTURO
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                        {(isPaid || isSoloInteres) && (
                          <button
                            onClick={() => onViewReceipt(cuota)}
                            id={`btn-receipt-${cuota.number}`}
                            className="text-slate-900 border-2 border-slate-900 p-1.5 hover:bg-slate-900 hover:text-white transition-all cursor-pointer"
                            title="Ver Recibo de Pago"
                          >
                            <span className="material-symbols-outlined text-[18px] block">
                              receipt
                            </span>
                          </button>
                        )}

                        {canPay && (
                          <button
                            onClick={() => onPayCuota(cuota)}
                            id={`btn-pay-row-${cuota.number}`}
                            className={`border-2 text-white px-3 py-1 text-[10px] font-black tracking-widest uppercase transition-all cursor-pointer ${
                              isOverdue
                                ? 'bg-red-600 border-red-600 hover:bg-red-700'
                                : isPartial
                                ? 'bg-orange-600 border-orange-800 hover:bg-orange-700'
                                : 'bg-indigo-600 border-indigo-600 hover:bg-indigo-700'
                            }`}
                          >
                            {isPartial ? 'ABONAR' : 'PAGAR'}
                          </button>
                        )}
                      </td>
                    </tr>

                    {/* Expandable Breakdown Drawer */}
                    {isExpanded && (
                      <tr className="bg-slate-100 border-t-2 border-b-2 border-slate-900">
                        <td colSpan={7} className="px-5 py-4 space-y-3">
                          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
                            <div className="bg-white p-3 border-2 border-slate-900">
                              <span className="text-slate-400 block text-[9px] uppercase font-bold tracking-widest">
                                Saldo Antes
                              </span>
                              <span className="font-mono font-black text-slate-900 text-xs mt-0.5 block">
                                {formatMoney(cuota.balanceBefore ?? loan.remainingAmount, loan.currency)}
                              </span>
                            </div>
                            <div className="bg-white p-3 border-2 border-slate-900">
                              <span className="text-slate-400 block text-[9px] uppercase font-bold tracking-widest">
                                Interés
                              </span>
                              <span className="font-mono font-black text-emerald-700 text-xs mt-0.5 block">
                                {formatMoney(cuota.interest, loan.currency)}
                              </span>
                            </div>
                            <div className="bg-white p-3 border-2 border-slate-900">
                              <span className="text-slate-400 block text-[9px] uppercase font-bold tracking-widest">
                                Capital
                              </span>
                              <span className="font-mono font-black text-slate-900 text-xs mt-0.5 block">
                                {formatMoney(cuota.capital, loan.currency)}
                              </span>
                            </div>
                            <div className="bg-white p-3 border-2 border-slate-900">
                              <span className="text-slate-400 block text-[9px] uppercase font-bold tracking-widest">
                                Mora / Seguro
                              </span>
                              <span className="font-mono font-black text-red-700 text-xs mt-0.5 block">
                                {formatMoney(
                                  (cuota.lateFee || 0) + (cuota.insurance || 0),
                                  loan.currency
                                )}
                              </span>
                            </div>
                            <div className="bg-white p-3 border-2 border-slate-900">
                              <span className="text-slate-400 block text-[9px] uppercase font-bold tracking-widest">
                                Saldo Después
                              </span>
                              <span className="font-mono font-black text-indigo-700 text-xs mt-0.5 block">
                                {formatMoney(cuota.balanceAfter ?? 0, loan.currency)}
                              </span>
                            </div>
                          </div>

                          {/* Shortfall Deferred Interest Callout */}
                          {cuota.shortfallAmount ? (
                            <div className="bg-orange-50 border-2 border-orange-900 p-3 text-xs font-bold text-orange-950 flex flex-wrap justify-between gap-2">
                              <span>
                                Diferencia faltante:{' '}
                                <strong className="font-mono">
                                  {formatMoney(cuota.shortfallAmount, loan.currency)}
                                </strong>{' '}
                                ({cuota.shortfallPassedMonth
                                  ? `trasladada al cierre tras ${cuota.shortfallTransferDate}`
                                  : `en plazo hasta ${cuota.shortfallTransferDate}`})
                              </span>
                              <span>
                                Interés tasa faltante ({cuota.shortfallRatePercent}%/mes ×{' '}
                                {cuota.shortfallMonths}m):{' '}
                                <strong className="font-mono text-red-700">
                                  +{formatMoney(cuota.shortfallInterest || 0, loan.currency)}
                                </strong>
                              </span>
                            </div>
                          ) : null}

                          {/* Full Registry of Partial / Complete Payments on this Cuota */}
                          {cuota.paymentEvents && cuota.paymentEvents.length > 0 && (
                            <div className="bg-white border-2 border-slate-900 p-3 space-y-1.5">
                              <p className="text-[10px] font-black uppercase tracking-widest text-slate-700">
                                Registro de Pagos ({cuota.paymentEvents.length})
                              </p>
                              <div className="divide-y divide-slate-200 text-[11px]">
                                {cuota.paymentEvents.map((ev) => (
                                  <div
                                    key={ev.id}
                                    className="py-1.5 flex flex-wrap items-center justify-between gap-2"
                                  >
                                    <div>
                                      <span className="font-black text-slate-900">
                                        {formatIsoToDisplay(ev.date)}
                                      </span>
                                      <span className="ml-2 text-slate-500 font-bold">
                                        {ev.paymentMethod} • {ev.receiptNumber}
                                      </span>
                                    </div>
                                    <span className="font-mono font-black text-emerald-700">
                                      {formatMoney(ev.amountPaid, loan.currency)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {cuota.note && (
                            <p className="text-[11px] font-bold text-slate-700">{cuota.note}</p>
                          )}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};

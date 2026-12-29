import React, { useState } from 'react';
import { Cuota, Loan } from '../types';
import { formatIsoToDisplay, formatMoney } from '../domain/loanEngine';

interface CuotasTableProps {
  loan: Loan;
  onPayCuota: (cuota: Cuota) => void;
  onViewReceipt: (cuota: Cuota) => void;
  onDownloadPdf: () => void;
}

const FILTER_OPTIONS: {
  id: 'TODAS' | 'PAGADAS' | 'PARCIALES' | 'PENDIENTES' | 'VENCIDAS' | 'FUTURAS';
  label: string;
}[] = [
  { id: 'TODAS', label: 'Todas' },
  { id: 'PAGADAS', label: 'Pagadas' },
  { id: 'PARCIALES', label: 'Parciales' },
  { id: 'PENDIENTES', label: 'Pendientes' },
  { id: 'VENCIDAS', label: 'Vencidas' },
  { id: 'FUTURAS', label: 'Futuras' },
];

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
    <section className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
      {/* Header & Actions */}
      <div className="px-6 py-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-slate-900">Detalle de cuotas</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Haz clic en cualquier fila para ver el desglose de saldo, pagos parciales e interés diferido.
          </p>
        </div>

        <button
          onClick={onDownloadPdf}
          id="btn-download-pdf-table"
          className="self-start sm:self-auto flex items-center gap-2 text-slate-700 hover:text-slate-900 text-xs font-semibold bg-white hover:bg-slate-50 px-3.5 py-2 rounded-xl border border-slate-200 transition-colors cursor-pointer whitespace-nowrap shadow-2xs"
        >
          <span className="material-symbols-outlined text-[17px]">download</span>
          Descargar PDF
        </button>
      </div>

      {/* Segmented Filter Bar */}
      <div className="px-6 py-3 bg-slate-50/50 border-b border-slate-100 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
          {FILTER_OPTIONS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                filter === f.id
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[720px] text-sm">
          <thead>
            <tr className="bg-slate-50/80 border-b border-slate-200/80 text-xs font-semibold text-slate-500">
              <th className="px-5 py-3">N°</th>
              <th className="px-4 py-3">Vencimiento</th>
              <th className="px-4 py-3 text-right">Interés</th>
              <th className="px-4 py-3 text-right">Capital</th>
              <th className="px-4 py-3 text-right">Total cuota</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-5 py-3 text-right">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredCuotas.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center py-12 text-slate-500 text-sm">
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
                  ? 'Cierre'
                  : `${String(cuota.number).padStart(2, '0')} / ${cuota.totalCuotas}`;

                return (
                  <React.Fragment key={cuota.number}>
                    <tr
                      onClick={() => toggleExpand(cuota.number)}
                      className={`transition-colors cursor-pointer ${
                        isFinal
                          ? 'bg-orange-50/80 hover:bg-orange-50'
                          : isOverdue
                          ? 'bg-rose-50/50 hover:bg-rose-50/80'
                          : isPartial
                          ? 'bg-amber-50/40 hover:bg-amber-50/70'
                          : isExpanded
                          ? 'bg-blue-50/40'
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="px-5 py-3.5 text-xs font-semibold text-slate-900 tabular-nums">
                        <div className="flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-[16px] text-slate-400">
                            {isExpanded ? 'expand_less' : 'expand_more'}
                          </span>
                          <div>
                            <span>{formattedNumber}</span>
                            {cuota.isExtension && (
                              <span className="block text-[11px] font-medium text-blue-600">
                                Extensión
                              </span>
                            )}
                            {isFinal && (
                              <span className="block text-[11px] font-medium text-orange-700">
                                Faltantes
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td
                        className={`px-4 py-3.5 text-xs font-medium ${
                          isFuture && !isFinal ? 'text-slate-400' : 'text-slate-800'
                        }`}
                      >
                        {cuota.dueDate}
                        {cuota.daysLate ? (
                          <span className="block text-[11px] font-semibold text-rose-600">
                            +{cuota.daysLate} días atraso
                          </span>
                        ) : null}
                      </td>

                      <td className="px-4 py-3.5 text-right text-xs font-mono font-semibold text-emerald-700 tabular-nums">
                        {formatMoney(cuota.interest, loan.currency)}
                        {cuota.shortfallInterest ? (
                          <span className="block font-sans text-[11px] font-medium text-rose-600">
                            {cuota.shortfallPassedMonth ? 'trasladado' : 'si pasa mes'}: +
                            {formatMoney(cuota.shortfallInterest, loan.currency)} ({cuota.shortfallRatePercent}%/m)
                          </span>
                        ) : null}
                      </td>

                      <td className="px-4 py-3.5 text-right text-xs font-mono font-medium text-slate-700 tabular-nums">
                        {formatMoney(cuota.capital, loan.currency)}
                        {cuota.prepayment ? (
                          <span className="block font-sans text-[11px] font-medium text-blue-600">
                            incl. adelanto {formatMoney(cuota.prepayment, loan.currency)}
                          </span>
                        ) : null}
                      </td>

                      <td className="px-4 py-3.5 text-right text-xs font-mono font-bold text-slate-900 tabular-nums">
                        {formatMoney(cuota.amount, loan.currency)}
                        {cuota.paidAmount && isPartial ? (
                          <span className="block font-sans text-[11px] font-medium text-amber-700">
                            pagado: {formatMoney(cuota.paidAmount, loan.currency)}
                          </span>
                        ) : null}
                        {cuota.lateFee ? (
                          <span className="block font-sans text-[11px] font-medium text-rose-600">
                            incl. mora {formatMoney(cuota.lateFee, loan.currency)}
                          </span>
                        ) : null}
                      </td>

                      <td className="px-4 py-3.5 text-xs font-semibold whitespace-nowrap">
                        {isFinal && <span className="text-orange-700">Liquidación final</span>}
                        {!isFinal && isPaid && <span className="text-emerald-700">Pagado</span>}
                        {!isFinal && isSoloInteres && (
                          <span className="text-blue-700">Solo interés</span>
                        )}
                        {!isFinal && isOverdue && <span className="text-rose-700">Vencido</span>}
                        {!isFinal && isPartial && (
                          <span
                            className={
                              cuota.shortfallPassedMonth ? 'text-rose-700' : 'text-amber-700'
                            }
                          >
                            {cuota.shortfallPassedMonth ? 'Trasladado' : 'Pago parcial'}
                          </span>
                        )}
                        {!isFinal && isPending && <span className="text-amber-700">Pendiente</span>}
                        {!isFinal && isFuture && <span className="text-slate-400">Programada</span>}
                      </td>

                      <td className="px-5 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                        {(isPaid || isSoloInteres) && (
                          <button
                            onClick={() => onViewReceipt(cuota)}
                            id={`btn-receipt-${cuota.number}`}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-blue-600 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:border-blue-200 hover:bg-blue-50/60 transition-colors cursor-pointer whitespace-nowrap"
                            title="Ver recibo de pago"
                          >
                            <span className="material-symbols-outlined text-[16px]">receipt</span>
                            Recibo
                          </button>
                        )}

                        {canPay && (
                          <button
                            onClick={() => onPayCuota(cuota)}
                            id={`btn-pay-row-${cuota.number}`}
                            className={`text-white px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                              isOverdue
                                ? 'bg-rose-600 hover:bg-rose-700'
                                : isPartial
                                ? 'bg-amber-600 hover:bg-amber-700'
                                : 'bg-blue-600 hover:bg-blue-700'
                            }`}
                          >
                            {isPartial ? 'Abonar' : 'Pagar'}
                          </button>
                        )}
                      </td>
                    </tr>

                    {/* Expandable Breakdown Drawer (clean surface, no nested card cages) */}
                    {isExpanded && (
                      <tr className="bg-slate-50/80">
                        <td colSpan={7} className="px-6 py-4 space-y-4">
                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pb-3 border-b border-slate-200/70">
                            <div>
                              <span className="text-[11px] font-medium text-slate-500 block">
                                Saldo antes
                              </span>
                              <span className="font-mono font-semibold text-slate-900 text-xs mt-0.5 block tabular-nums">
                                {formatMoney(cuota.balanceBefore ?? loan.remainingAmount, loan.currency)}
                              </span>
                            </div>
                            <div>
                              <span className="text-[11px] font-medium text-slate-500 block">
                                Interés
                              </span>
                              <span className="font-mono font-semibold text-emerald-700 text-xs mt-0.5 block tabular-nums">
                                {formatMoney(cuota.interest, loan.currency)}
                              </span>
                            </div>
                            <div>
                              <span className="text-[11px] font-medium text-slate-500 block">
                                Capital
                              </span>
                              <span className="font-mono font-semibold text-slate-900 text-xs mt-0.5 block tabular-nums">
                                {formatMoney(cuota.capital, loan.currency)}
                              </span>
                            </div>
                            <div>
                              <span className="text-[11px] font-medium text-slate-500 block">
                                Mora y seguro
                              </span>
                              <span className="font-mono font-semibold text-rose-700 text-xs mt-0.5 block tabular-nums">
                                {formatMoney(
                                  (cuota.lateFee || 0) + (cuota.insurance || 0),
                                  loan.currency
                                )}
                              </span>
                            </div>
                            <div>
                              <span className="text-[11px] font-medium text-slate-500 block">
                                Saldo después
                              </span>
                              <span className="font-mono font-semibold text-blue-700 text-xs mt-0.5 block tabular-nums">
                                {formatMoney(cuota.balanceAfter ?? 0, loan.currency)}
                              </span>
                            </div>
                          </div>

                          {cuota.shortfallAmount ? (
                            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-950 flex flex-wrap justify-between gap-2">
                              <span>
                                Diferencia faltante:{' '}
                                <strong className="font-mono tabular-nums">
                                  {formatMoney(cuota.shortfallAmount, loan.currency)}
                                </strong>{' '}
                                ({cuota.shortfallPassedMonth
                                  ? `trasladada al cierre tras ${cuota.shortfallTransferDate}`
                                  : `en plazo hasta ${cuota.shortfallTransferDate}`})
                              </span>
                              <span>
                                Interés faltante ({cuota.shortfallRatePercent}%/mes ×{' '}
                                {cuota.shortfallMonths}m):{' '}
                                <strong className="font-mono text-rose-700 tabular-nums">
                                  +{formatMoney(cuota.shortfallInterest || 0, loan.currency)}
                                </strong>
                              </span>
                            </div>
                          ) : null}

                          {cuota.paymentEvents && cuota.paymentEvents.length > 0 && (
                            <div className="space-y-1.5">
                              <p className="text-xs font-semibold text-slate-700">
                                Registro de pagos ({cuota.paymentEvents.length})
                              </p>
                              <div className="divide-y divide-slate-200/70 text-xs">
                                {cuota.paymentEvents.map((ev) => (
                                  <div
                                    key={ev.id}
                                    className="py-2 flex flex-wrap items-center justify-between gap-2"
                                  >
                                    <div>
                                      <span className="font-semibold text-slate-900">
                                        {formatIsoToDisplay(ev.date)}
                                      </span>
                                      <span className="ml-2 text-slate-500">
                                        {ev.paymentMethod} · {ev.receiptNumber}
                                      </span>
                                    </div>
                                    <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                                      {formatMoney(ev.amountPaid, loan.currency)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {cuota.note && (
                            <p className="text-xs text-slate-600">{cuota.note}</p>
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

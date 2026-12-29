import React, { useState } from 'react';
import { Cuota, Loan } from '../types';
import { formatIsoToDisplay, formatMoney } from '../domain/loanEngine';

interface HistoryViewProps {
  loans: Loan[];
  onViewReceipt: (cuota: Cuota, loan: Loan) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({ loans, onViewReceipt }) => {
  const [searchTerm, setSearchTerm] = useState('');

  const paymentRows = loans.flatMap((loan) =>
    (loan.events || []).map((ev) => {
      const cuota = loan.cuotas.find((c) => c.number === ev.cuotaNumber);
      return {
        id: ev.id,
        receiptNumber: ev.receiptNumber,
        transactionId: ev.transactionId,
        dateLabel: formatIsoToDisplay(ev.date),
        type: ev.type,
        amountPaid: ev.amountPaid,
        paymentMethod: ev.paymentMethod,
        cuotaNumber: ev.cuotaNumber,
        loan,
        cuota,
      };
    })
  );

  const filtered = paymentRows.filter(
    (item) =>
      item.loan.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.receiptNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.transactionId.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.type.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const typeLabel = (type: string) => {
    switch (type) {
      case 'PAGO_PARCIAL':
        return { text: 'Pago parcial', color: 'text-amber-700' };
      case 'SOLO_INTERES':
        return { text: 'Solo interés', color: 'text-blue-700' };
      case 'ADELANTO_CAPITAL':
        return { text: 'Adelanto de capital', color: 'text-indigo-700' };
      case 'CANCELACION_TOTAL':
        return { text: 'Cancelación total', color: 'text-emerald-700' };
      default:
        return { text: 'Cuota completa', color: 'text-emerald-700' };
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-blue-600 mb-1">Comprobantes y abonos</p>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Historial de pagos
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Consulta cada pago completo, abono parcial, solo interés y adelanto registrado.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]">
            search
          </span>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar recibo, crédito o tipo..."
            className="w-full pl-10 pr-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-200 rounded-xl placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none transition-all"
          />
        </div>
      </div>

      <section className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="text-center py-16 px-4 space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
              <span className="material-symbols-outlined text-[24px]">history</span>
            </div>
            <p className="text-sm font-semibold text-slate-800">
              No hay pagos registrados
            </p>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Los pagos completos y abonos parciales que registres en tus cronogramas aparecerán automáticamente aquí.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm min-w-[720px]">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-xs font-semibold text-slate-500">
                  <th className="px-5 py-3">Comprobante</th>
                  <th className="px-4 py-3">Préstamo</th>
                  <th className="px-4 py-3">Cuota</th>
                  <th className="px-4 py-3">Tipo</th>
                  <th className="px-4 py-3">Fecha</th>
                  <th className="px-4 py-3 text-right">Monto pagado</th>
                  <th className="px-5 py-3 text-right">Recibo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((row) => {
                  const badge = typeLabel(row.type);
                  return (
                    <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-5 py-3.5 font-mono text-xs font-semibold text-slate-900">
                        {row.receiptNumber}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-slate-800">
                        {row.loan.title}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        {row.cuotaNumber ? `Cuota #${row.cuotaNumber}` : 'General'}
                      </td>
                      <td className={`px-4 py-3.5 text-xs font-semibold ${badge.color}`}>
                        {badge.text}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">{row.dateLabel}</td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs font-bold text-emerald-700 tabular-nums">
                        {formatMoney(row.amountPaid, row.loan.currency)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {row.cuota && (
                          <button
                            onClick={() => onViewReceipt(row.cuota!, row.loan)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-blue-600 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:border-blue-200 hover:bg-blue-50/60 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <span className="material-symbols-outlined text-[15px]">receipt</span>
                            Ver
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

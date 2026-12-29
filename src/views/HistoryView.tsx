import React, { useState } from 'react';
import { Cuota, Loan } from '../types';
import { formatIsoToDisplay, formatMoney } from '../domain/loanEngine';

interface HistoryViewProps {
  loans: Loan[];
  onViewReceipt: (cuota: Cuota, loan: Loan) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({ loans, onViewReceipt }) => {
  const [searchTerm, setSearchTerm] = useState('');

  // Collect every individual PaymentEvent across all loans (preserves multiple partial payments!)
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

  const typeBadge = (type: string) => {
    switch (type) {
      case 'PAGO_PARCIAL':
        return 'bg-orange-100 text-orange-900 border-orange-900';
      case 'SOLO_INTERES':
        return 'bg-indigo-100 text-indigo-900 border-indigo-900';
      case 'ADELANTO_CAPITAL':
        return 'bg-amber-100 text-amber-900 border-amber-900';
      default:
        return 'bg-emerald-100 text-emerald-900 border-emerald-900';
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="bg-white p-6 border-2 border-slate-900">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-xl font-black text-slate-900 uppercase tracking-tight">
              Registro de Pagos y Abonos Parciales
            </h2>
            <p className="text-xs font-bold text-slate-500">
              Historial completo de cada movimiento registrado (completos, parciales, solo interés y adelantos).
            </p>
          </div>

          <div className="relative min-w-[240px]">
            <span className="material-symbols-outlined absolute left-3 top-2.5 text-slate-500 text-[18px]">
              search
            </span>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar recibo, crédito o tipo..."
              className="w-full pl-9 pr-3 py-2 text-xs font-bold border-2 border-slate-900 focus:outline-none"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="text-center py-12 text-slate-500 space-y-2 border-2 border-dashed border-slate-300">
            <span className="material-symbols-outlined text-[48px] text-slate-300">history</span>
            <p className="text-sm font-black text-slate-900 uppercase">No hay pagos registrados</p>
            <p className="text-xs font-bold">
              Los pagos completos y abonos parciales que registres aparecerán aquí.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto border-2 border-slate-900">
            <table className="w-full text-left border-collapse text-xs min-w-[720px]">
              <thead>
                <tr className="bg-slate-900 text-white font-black text-[10px] uppercase tracking-widest">
                  <th className="p-3">Comprobante</th>
                  <th className="p-3">Préstamo</th>
                  <th className="p-3">Cuota</th>
                  <th className="p-3">Tipo</th>
                  <th className="p-3">Fecha</th>
                  <th className="p-3">Monto Pagado</th>
                  <th className="p-3 text-right">Recibo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50 transition-colors">
                    <td className="p-3 font-mono font-black text-slate-900">
                      {row.receiptNumber}
                    </td>
                    <td className="p-3 font-bold text-slate-900">{row.loan.title}</td>
                    <td className="p-3 font-bold text-slate-700">
                      {row.cuotaNumber ? `Cuota #${row.cuotaNumber}` : 'General'}
                    </td>
                    <td className="p-3">
                      <span
                        className={`inline-block border px-2 py-0.5 text-[9px] font-black uppercase ${typeBadge(
                          row.type
                        )}`}
                      >
                        {row.type.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="p-3 font-bold text-slate-700">{row.dateLabel}</td>
                    <td className="p-3 font-mono font-black text-emerald-700">
                      {formatMoney(row.amountPaid, row.loan.currency)}
                    </td>
                    <td className="p-3 text-right">
                      {row.cuota && (
                        <button
                          onClick={() => onViewReceipt(row.cuota!, row.loan)}
                          className="border-2 border-slate-900 bg-white hover:bg-slate-900 hover:text-white px-2.5 py-1 text-[10px] font-black uppercase cursor-pointer inline-flex items-center gap-1"
                        >
                          <span className="material-symbols-outlined text-[14px]">receipt</span>
                          Ver
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

import React from 'react';
import { Loan } from '../types';

interface PdfModalProps {
  loan: Loan;
  onClose: () => void;
}

export const PdfModal: React.FC<PdfModalProps> = ({ loan, onClose }) => {
  const handleDownload = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full p-6 relative max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center pb-4 mb-5 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]">description</span>
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Cronograma oficial · {loan.codeNumber}
              </h3>
              <p className="text-xs text-slate-500">Vista previa lista para imprimir o guardar en PDF</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px] block">close</span>
          </button>
        </div>

        {/* Printable Preview Sheet */}
        <div className="rounded-xl border border-slate-200/80 p-5 bg-white space-y-5 text-xs">
          {/* Header */}
          <div className="flex justify-between items-start border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Cronograma de Pagos</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Reporte de cronograma de pagos y amortizaciones
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-slate-400">Fecha de emisión</p>
              <p className="text-xs font-semibold text-slate-900 mt-0.5">
                {new Date().toLocaleDateString('es-PE', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                })}
              </p>
            </div>
          </div>

          {/* Loan Metadata Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-slate-50/80 p-3.5 rounded-xl border border-slate-100">
            <div>
              <span className="text-slate-400 text-[11px] block">Producto</span>
              <span className="font-semibold text-slate-900">{loan.title}</span>
            </div>
            <div>
              <span className="text-slate-400 text-[11px] block">Moneda</span>
              <span className="font-semibold text-blue-700">
                {loan.currency === 'S/' ? 'Soles (S/)' : 'Dólares (US$)'}
              </span>
            </div>
            <div>
              <span className="text-slate-400 text-[11px] block">Monto total</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {loan.currency} {loan.totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </span>
            </div>
            <div>
              <span className="text-slate-400 text-[11px] block">Tasa</span>
              <span className="font-semibold text-blue-600 tabular-nums">
                {loan.annualRate}% {loan.rateType.toLowerCase()}
              </span>
            </div>
            <div>
              <span className="text-slate-400 text-[11px] block">Saldo restante</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {loan.currency} {loan.remainingAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>

          {/* Detailed Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200/80">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500">
                  <th className="p-2.5">N°</th>
                  <th className="p-2.5">Vencimiento</th>
                  <th className="p-2.5 text-right">Monto</th>
                  <th className="p-2.5 text-right">Capital</th>
                  <th className="p-2.5 text-right">Interés</th>
                  <th className="p-2.5">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loan.cuotas.map((c) => (
                  <tr key={c.number} className="hover:bg-slate-50/70 text-xs">
                    <td className="p-2.5 font-semibold text-slate-900 tabular-nums">{c.number}</td>
                    <td className="p-2.5 text-slate-700">{c.dueDate}</td>
                    <td className="p-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {loan.currency} {c.amount.toFixed(2)}
                    </td>
                    <td className="p-2.5 text-right font-mono text-slate-600 tabular-nums">
                      {loan.currency} {c.capital.toFixed(2)}
                    </td>
                    <td className="p-2.5 text-right font-mono text-slate-600 tabular-nums">
                      {loan.currency} {c.interest.toFixed(2)}
                    </td>
                    <td className="p-2.5 font-semibold">
                      {c.isFinalSettlement ? (
                        <span className="text-orange-700">Cierre faltantes</span>
                      ) : c.status === 'PAGADO' ? (
                        <span className="text-emerald-700">Pagado</span>
                      ) : c.status === 'SOLO_INTERES' ? (
                        <span className="text-blue-700">Solo interés</span>
                      ) : c.status === 'VENCIDO' ? (
                        <span className="text-rose-700">Vencido</span>
                      ) : c.status === 'PARCIAL' ? (
                        <span className="text-amber-700">Parcial</span>
                      ) : c.status === 'PENDIENTE' ? (
                        <span className="text-amber-700">Pendiente</span>
                      ) : (
                        <span className="text-slate-400">Programada</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex justify-end gap-2.5 mt-5">
          <button
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            onClick={handleDownload}
            id="btn-print-pdf-modal"
            className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer flex items-center gap-2 shadow-xs"
          >
            <span className="material-symbols-outlined text-[18px]">download</span>
            Descargar PDF / Imprimir
          </button>
        </div>
      </div>
    </div>
  );
};

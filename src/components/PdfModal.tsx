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
    <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border-2 border-slate-900 max-w-2xl w-full p-6 relative max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center border-b-2 border-slate-900 pb-3 mb-4">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-slate-900 text-[24px]">description</span>
            <h3 className="text-base font-black text-slate-900 uppercase tracking-tight">
              Cronograma Oficial - {loan.codeNumber}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="text-slate-900 border-2 border-slate-900 p-1 hover:bg-slate-900 hover:text-white transition-all cursor-pointer font-bold"
          >
            <span className="material-symbols-outlined text-[18px] block">close</span>
          </button>
        </div>

        {/* PDF Preview Sheet */}
        <div className="border-2 border-slate-900 p-6 bg-white space-y-4 text-xs">
          {/* Header */}
          <div className="flex justify-between items-start border-b-2 border-slate-900 pb-3">
            <div>
              <h2 className="text-sm font-black text-slate-900 uppercase tracking-tight">
                LOAN MANAGER FINANCIAL SERVICES
              </h2>
              <p className="text-[10px] text-slate-500 font-bold uppercase mt-0.5">
                Reporte de Cronograma de Pagos y Amortizaciones
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Fecha Emisión:</p>
              <p className="text-xs font-black text-slate-900">24 Jul, 2026</p>
            </div>
          </div>

          {/* Loan Metadata Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-slate-100 p-3 border-2 border-slate-900">
            <div>
              <span className="text-slate-400 text-[9px] block uppercase font-bold tracking-widest">Producto:</span>
              <span className="font-black text-slate-900">{loan.title}</span>
            </div>
            <div>
              <span className="text-slate-400 text-[9px] block uppercase font-bold tracking-widest">Moneda:</span>
              <span className="font-black text-indigo-700 uppercase">{loan.currency === 'S/' ? 'Soles (S/)' : 'Dólares (US$)'}</span>
            </div>
            <div>
              <span className="text-slate-400 text-[9px] block uppercase font-bold tracking-widest">Monto Total:</span>
              <span className="font-black text-slate-900">{loan.currency} {loan.totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
            </div>
            <div>
              <span className="text-slate-400 text-[9px] block uppercase font-bold tracking-widest">Tasa ({loan.rateType}):</span>
              <span className="font-black text-indigo-600">{loan.annualRate}% {loan.rateType}</span>
            </div>
            <div>
              <span className="text-slate-400 text-[9px] block uppercase font-bold tracking-widest">Saldo Restante:</span>
              <span className="font-black text-slate-900">{loan.currency} {loan.remainingAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
            </div>
          </div>

          {/* Detailed Table */}
          <table className="w-full text-left border-collapse border-2 border-slate-900 mt-3">
            <thead>
              <tr className="bg-slate-900 text-white font-black text-[10px] uppercase tracking-widest">
                <th className="p-2 border border-slate-700">N°</th>
                <th className="p-2 border border-slate-700">Vencimiento</th>
                <th className="p-2 border border-slate-700">Monto</th>
                <th className="p-2 border border-slate-700">Capital</th>
                <th className="p-2 border border-slate-700">Interés</th>
                <th className="p-2 border border-slate-700">Estado</th>
              </tr>
            </thead>
            <tbody>
              {loan.cuotas.map((c) => (
                <tr key={c.number} className="hover:bg-slate-50 text-xs border-b border-slate-200">
                  <td className="p-2 font-black border-r border-slate-200">{c.number}</td>
                  <td className="p-2 font-bold border-r border-slate-200">{c.dueDate}</td>
                  <td className="p-2 font-black border-r border-slate-200">{loan.currency} {c.amount.toFixed(2)}</td>
                  <td className="p-2 border-r border-slate-200 font-medium">{loan.currency} {c.capital.toFixed(2)}</td>
                  <td className="p-2 border-r border-slate-200 font-medium">{loan.currency} {c.interest.toFixed(2)}</td>
                  <td className="p-2 font-black">
                    {c.isFinalSettlement ? (
                      <span className="text-orange-800 uppercase">CIERRE FALTANTES</span>
                    ) : c.status === 'PAGADO' ? (
                      <span className="text-emerald-700 uppercase">PAGADO</span>
                    ) : c.status === 'SOLO_INTERES' ? (
                      <span className="text-indigo-700 uppercase">SOLO INT.</span>
                    ) : c.status === 'VENCIDO' ? (
                      <span className="text-red-700 uppercase">VENCIDO</span>
                    ) : c.status === 'PARCIAL' ? (
                      <span className="text-orange-700 uppercase">PARCIAL</span>
                    ) : c.status === 'PENDIENTE' ? (
                      <span className="text-amber-700 uppercase">PENDIENTE</span>
                    ) : (
                      <span className="text-slate-400 uppercase">FUTURO</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Buttons */}
        <div className="flex justify-end gap-3 mt-4">
          <button
            onClick={onClose}
            className="px-4 py-2 border-2 border-slate-900 bg-white text-slate-900 text-xs font-black uppercase tracking-widest hover:bg-slate-100 transition-all cursor-pointer"
          >
            Cancelar
          </button>
          <button
            onClick={handleDownload}
            id="btn-print-pdf-modal"
            className="bg-indigo-600 border-2 border-indigo-600 text-white px-5 py-2.5 text-xs font-black uppercase tracking-widest hover:bg-indigo-700 transition-all cursor-pointer flex items-center gap-2"
          >
            <span className="material-symbols-outlined text-[18px]">download</span>
            DESCARGAR PDF / IMPRIMIR
          </button>
        </div>
      </div>
    </div>
  );
};


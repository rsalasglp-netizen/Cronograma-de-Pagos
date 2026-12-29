import React from 'react';
import { Cuota, Loan } from '../types';

interface ReceiptModalProps {
  loan: Loan;
  cuota: Cuota;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({ loan, cuota, onClose }) => {
  const currencyPrefix = loan.currency.endsWith(' ') ? loan.currency : `${loan.currency} `;

  const formattedAmount = `${currencyPrefix}${cuota.amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

  const formattedCapital = `${currencyPrefix}${cuota.capital.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

  const formattedInterest = `${currencyPrefix}${cuota.interest.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

  const formattedInsurance = `${currencyPrefix}${cuota.insurance.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 relative overflow-hidden">
        {/* Header bar */}
        <div className="flex justify-between items-center pb-4 mb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]">verified</span>
            </div>
            <h3 className="text-base font-bold text-slate-900">Comprobante de pago</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px] block">close</span>
          </button>
        </div>

        {/* Receipt content */}
        <div className="rounded-xl bg-slate-50/80 border border-slate-200/80 p-5 space-y-4">
          <div className="text-center border-b border-dashed border-slate-300 pb-4">
            <p className="text-xs font-bold text-slate-900">Cronograma de Pagos</p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Comprobante digital · Sistema de pagos
            </p>
            <p className="text-xs font-mono font-bold text-blue-600 mt-1.5">
              {cuota.receiptNumber || 'REC-2024-8841'}
            </p>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Préstamo</span>
              <span className="font-semibold text-slate-900 text-right">
                {loan.title} ({loan.codeNumber})
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Cuota abonada</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                #{cuota.number} de {cuota.totalCuotas}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Fecha vencimiento</span>
              <span className="font-medium text-slate-800">{cuota.dueDate}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Fecha de pago</span>
              <span className="font-semibold text-emerald-700">
                {cuota.paidDate || '15 Mar, 2024'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Método</span>
              <span className="font-medium text-slate-800">
                {cuota.paymentMethod || 'Transferencia BCP'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">N° transacción</span>
              <span className="font-mono font-medium text-slate-800">
                {cuota.transactionId || 'TXN-9982301'}
              </span>
            </div>
          </div>

          {/* Breakdown */}
          <div className="border-y border-slate-200 py-3 space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Amortización capital</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {formattedCapital}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Intereses compensatorios</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {formattedInterest}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Seguro desgravamen</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {formattedInsurance}
              </span>
            </div>
          </div>

          {/* Total */}
          <div className="flex justify-between items-center text-sm font-bold text-slate-900 pt-1">
            <span>Total pagado</span>
            <span className="text-blue-600 font-mono text-base tabular-nums">
              {formattedAmount}
            </span>
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-2.5 mt-5">
          <button
            onClick={handlePrint}
            id="btn-print-receipt"
            className="flex-1 border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[17px]">print</span>
            Imprimir / PDF
          </button>
          <button
            onClick={onClose}
            className="flex-1 bg-slate-900 hover:bg-slate-800 text-white py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};

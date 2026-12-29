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
    <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border-2 border-slate-900 max-w-md w-full p-6 relative overflow-hidden">
        {/* Header bar */}
        <div className="flex justify-between items-center border-b-2 border-slate-900 pb-3 mb-4">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-emerald-600 text-[24px]">
              verified
            </span>
            <h3 className="text-base font-black text-slate-900 uppercase tracking-tight">Comprobante de Pago</h3>
          </div>
          <button
            onClick={onClose}
            className="text-slate-900 border-2 border-slate-900 p-1 hover:bg-slate-900 hover:text-white transition-all cursor-pointer font-bold"
          >
            <span className="material-symbols-outlined text-[18px] block">close</span>
          </button>
        </div>

        {/* Receipt content printable */}
        <div className="bg-slate-50 border-2 border-slate-900 p-4 space-y-3 font-sans">
          <div className="text-center border-b-2 border-dashed border-slate-900 pb-3">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-900">
              FINANCIERA LOAN MANAGER
            </p>
            <p className="text-[9px] text-slate-500 font-bold uppercase mt-0.5">RUC: 20549201923 • Sistema de Pagos</p>
            <p className="text-xs font-mono font-black text-slate-900 mt-1">
              {cuota.receiptNumber || 'REC-2024-8841'}
            </p>
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-600">
              <span className="font-bold uppercase text-[10px] tracking-wider text-slate-400">Préstamo:</span>
              <span className="font-black text-slate-900">{loan.title} ({loan.codeNumber})</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span className="font-bold uppercase text-[10px] tracking-wider text-slate-400">Cuota Abonada:</span>
              <span className="font-black text-slate-900">#{cuota.number} de {cuota.totalCuotas}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span className="font-bold uppercase text-[10px] tracking-wider text-slate-400">Fecha Vencimiento:</span>
              <span className="font-bold text-slate-900">{cuota.dueDate}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span className="font-bold uppercase text-[10px] tracking-wider text-slate-400">Fecha Pago Real:</span>
              <span className="font-black text-emerald-700">{cuota.paidDate || '15 Mar, 2024'}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span className="font-bold uppercase text-[10px] tracking-wider text-slate-400">Método de Pago:</span>
              <span className="font-bold text-slate-900">{cuota.paymentMethod || 'Transferencia BCP'}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span className="font-bold uppercase text-[10px] tracking-wider text-slate-400">N° Transacción:</span>
              <span className="font-mono font-bold text-slate-900">{cuota.transactionId || 'TXN-9982301'}</span>
            </div>
          </div>

          {/* Breakdown */}
          <div className="border-t-2 border-b-2 border-slate-900 py-2.5 my-2 space-y-1 text-xs">
            <div className="flex justify-between text-slate-500">
              <span className="font-bold uppercase text-[10px] tracking-wider">Amortización Capital:</span>
              <span className="font-bold text-slate-900">{formattedCapital}</span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span className="font-bold uppercase text-[10px] tracking-wider">Intereses Compensatorios:</span>
              <span className="font-bold text-slate-900">{formattedInterest}</span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span className="font-bold uppercase text-[10px] tracking-wider">Seguro Desgravamen:</span>
              <span className="font-bold text-slate-900">{formattedInsurance}</span>
            </div>
          </div>

          {/* Total */}
          <div className="flex justify-between items-center text-sm font-black text-slate-900 pt-1 uppercase tracking-tight">
            <span>TOTAL PAGADO</span>
            <span className="text-indigo-600 text-base">{formattedAmount}</span>
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-2 mt-4">
          <button
            onClick={handlePrint}
            id="btn-print-receipt"
            className="flex-1 border-2 border-slate-900 bg-white text-slate-900 py-2.5 text-xs font-black uppercase tracking-widest hover:bg-slate-900 hover:text-white transition-all cursor-pointer flex items-center justify-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[18px]">print</span>
            IMPRIMIR / PDF
          </button>
          <button
            onClick={onClose}
            className="flex-1 bg-slate-900 border-2 border-slate-900 text-white py-2.5 text-xs font-black uppercase tracking-widest hover:bg-indigo-600 hover:border-indigo-600 transition-all cursor-pointer"
          >
            CERRAR
          </button>
        </div>
      </div>
    </div>
  );
};


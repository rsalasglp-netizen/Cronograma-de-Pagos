import React from 'react';
import { Cuota, Loan } from '../types';
import { formatMoney } from '../domain/loanEngine';

interface NextPaymentCardProps {
  loan: Loan;
  onPayNow: (cuota: Cuota) => void;
}

export const NextPaymentCard: React.FC<NextPaymentCardProps> = ({ loan, onPayNow }) => {
  const nextPending = loan.cuotas.find(
    (c) => c.status === 'VENCIDO' || c.status === 'PARCIAL' || c.status === 'PENDIENTE'
  );

  if (!nextPending) {
    return (
      <div className="bg-slate-900 text-white border-2 border-slate-900 p-6 flex flex-col justify-between h-full">
        <div>
          <span className="material-symbols-outlined text-emerald-400 mb-2 text-[28px]">
            check_circle
          </span>
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
            Estado de Crédito
          </p>
          <p className="text-2xl font-black uppercase tracking-tight mt-1">¡Al día / Finalizado!</p>
          <p className="text-xs text-slate-300 mt-2">
            No tienes cuotas pendientes por abonar en este momento.
          </p>
        </div>
      </div>
    );
  }

  const isOverdue = nextPending.status === 'VENCIDO';
  const remainingDue = Math.max(0, nextPending.amount - (nextPending.paidAmount || 0));

  return (
    <div
      className={`text-white border-2 border-slate-900 p-6 flex flex-col justify-between h-full ${
        isOverdue ? 'bg-red-950' : 'bg-slate-900'
      }`}
    >
      <div>
        <div className="flex items-center justify-between">
          <span
            className={`material-symbols-outlined text-[28px] ${
              isOverdue ? 'text-red-400' : 'text-indigo-400'
            }`}
          >
            {isOverdue ? 'warning' : 'event_upcoming'}
          </span>
          <span className="text-[10px] font-black uppercase tracking-widest border border-slate-600 bg-slate-800 px-2.5 py-1 text-slate-200">
            Cuota {nextPending.number} / {nextPending.totalCuotas}
          </span>
        </div>

        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-4">
          {isOverdue ? `Vencida (${nextPending.daysLate} días)` : 'Próximo Vencimiento'}
        </p>
        <p className="text-2xl font-black uppercase tracking-tight mt-1 text-white">
          {nextPending.dueDate}
        </p>

        <p className="text-xs font-bold text-slate-300 mt-2">
          Saldo cuota:{' '}
          <span className="text-indigo-300 font-black text-sm ml-1 font-mono">
            {formatMoney(remainingDue, loan.currency)}
          </span>
        </p>

        <p className="text-[10px] text-slate-400 mt-1">
          Interés: {formatMoney(nextPending.interest, loan.currency)} • Capital:{' '}
          {formatMoney(nextPending.capital, loan.currency)}
          {nextPending.lateFee ? (
            <span className="text-red-300 font-black">
              {' '}• Mora: {formatMoney(nextPending.lateFee, loan.currency)}
            </span>
          ) : null}
        </p>
      </div>

      <button
        id="btn-pay-now-hero"
        onClick={() => onPayNow(nextPending)}
        className={`mt-6 w-full border-2 text-white py-3 text-xs font-black tracking-widest uppercase transition-all cursor-pointer flex items-center justify-center gap-2 ${
          isOverdue
            ? 'bg-red-600 border-red-500 hover:bg-red-700'
            : 'bg-indigo-600 border-indigo-600 hover:bg-indigo-700'
        }`}
      >
        <span className="material-symbols-outlined text-[18px]">payments</span>
        {isOverdue ? 'REGULARIZAR PAGO' : 'REGISTRAR PAGO'}
      </button>
    </div>
  );
};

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
      <div className="rounded-3xl bg-gradient-to-br from-slate-900 to-emerald-950 text-white p-6 sm:p-7 flex flex-col justify-between h-full shadow-[0_18px_40px_-12px_rgba(15,23,42,0.28)] ring-1 ring-white/10">
        <div className="space-y-4">
          <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center">
            <span className="material-symbols-outlined text-[24px]">check_circle</span>
          </div>
          <div>
            <p className="text-xs font-medium text-emerald-300">Crédito completado</p>
            <p className="text-2xl font-bold tracking-tight mt-1">Todo pagado</p>
            <p className="text-sm text-slate-300 mt-2 leading-relaxed">
              No tienes cuotas pendientes por abonar en este préstamo.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const isOverdue = nextPending.status === 'VENCIDO';
  const remainingDue = Math.max(0, nextPending.amount - (nextPending.paidAmount || 0));

  return (
    <div
      className={`rounded-3xl text-white p-6 sm:p-7 flex flex-col justify-between h-full shadow-[0_18px_40px_-12px_rgba(15,23,42,0.28)] ring-1 ring-white/10 ${
        isOverdue
          ? 'bg-gradient-to-br from-rose-950 via-slate-900 to-slate-900'
          : 'bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950'
      }`}
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <span
            className={`text-xs font-semibold ${
              isOverdue ? 'text-rose-300' : 'text-blue-300'
            }`}
          >
            {isOverdue ? `Vencida hace ${nextPending.daysLate} días` : 'Próximo pago'}
          </span>
          <span className="text-xs font-medium text-slate-400 tabular-nums">
            Cuota {nextPending.number}/{nextPending.totalCuotas}
          </span>
        </div>

        <p className="text-3xl font-mono font-bold tracking-tight text-white mt-3 tabular-nums">
          {formatMoney(remainingDue, loan.currency)}
        </p>
        <p className="text-sm font-medium text-slate-300 mt-1">
          Vence el {nextPending.dueDate}
        </p>

        <div className="mt-4 pt-4 border-t border-white/10 text-xs text-slate-400 space-y-1 tabular-nums">
          <p>
            Interés {formatMoney(nextPending.interest, loan.currency)} · Capital{' '}
            {formatMoney(nextPending.capital, loan.currency)}
          </p>
          {nextPending.lateFee ? (
            <p className="text-rose-300 font-semibold">
              Incluye mora: {formatMoney(nextPending.lateFee, loan.currency)}
            </p>
          ) : null}
        </div>
      </div>

      <button
        id="btn-pay-now-hero"
        onClick={() => onPayNow(nextPending)}
        className={`mt-6 w-full text-white py-3.5 px-4 rounded-xl text-sm font-semibold active:scale-[0.99] transition-all cursor-pointer flex items-center justify-center gap-2 shadow-lg ${
          isOverdue
            ? 'bg-rose-600 hover:bg-rose-500 shadow-rose-600/25'
            : 'bg-blue-600 hover:bg-blue-500 shadow-blue-600/25'
        }`}
      >
        <span className="material-symbols-outlined text-[19px]">payments</span>
        {isOverdue ? 'Regularizar ahora' : 'Registrar pago'}
      </button>
    </div>
  );
};

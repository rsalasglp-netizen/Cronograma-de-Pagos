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
      <div className="bg-slate-900 text-white rounded-2xl p-6 flex flex-col justify-between h-full shadow-[0_8px_24px_rgba(15,23,42,0.12)]">
        <div className="space-y-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
            <span className="material-symbols-outlined text-[24px]">check_circle</span>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-400">Estado de crédito</p>
            <p className="text-2xl font-bold tracking-tight mt-1">Al día y finalizado</p>
            <p className="text-sm text-slate-300 mt-2 leading-relaxed">
              No tienes cuotas pendientes por abonar en este crédito.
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
      className={`text-white rounded-2xl p-6 flex flex-col justify-between h-full shadow-[0_8px_24px_rgba(15,23,42,0.14)] ${
        isOverdue
          ? 'bg-gradient-to-br from-rose-950 to-slate-900'
          : 'bg-gradient-to-br from-slate-900 to-slate-800'
      }`}
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center ${
              isOverdue ? 'bg-rose-500/20 text-rose-300' : 'bg-blue-500/20 text-blue-300'
            }`}
          >
            <span className="material-symbols-outlined text-[22px]">
              {isOverdue ? 'warning' : 'event_upcoming'}
            </span>
          </div>
          <span className="text-xs font-medium text-slate-300 tabular-nums">
            Cuota {nextPending.number} de {nextPending.totalCuotas}
          </span>
        </div>

        <p className="text-xs font-medium text-slate-400 mt-5">
          {isOverdue ? `Vencida hace ${nextPending.daysLate} días` : 'Próximo vencimiento'}
        </p>
        <p className="text-2xl font-bold tracking-tight mt-0.5 text-white">
          {nextPending.dueDate}
        </p>

        <div className="mt-4 pt-4 border-t border-white/10">
          <p className="text-xs text-slate-400">Saldo de cuota</p>
          <p className="text-2xl font-mono font-bold text-white mt-0.5 tabular-nums">
            {formatMoney(remainingDue, loan.currency)}
          </p>
          <p className="text-xs text-slate-400 mt-1.5 tabular-nums">
            Interés: {formatMoney(nextPending.interest, loan.currency)} · Capital:{' '}
            {formatMoney(nextPending.capital, loan.currency)}
            {nextPending.lateFee ? (
              <span className="text-rose-300 font-semibold">
                {' '}· Mora: {formatMoney(nextPending.lateFee, loan.currency)}
              </span>
            ) : null}
          </p>
        </div>
      </div>

      <button
        id="btn-pay-now-hero"
        onClick={() => onPayNow(nextPending)}
        className={`mt-6 w-full text-white py-3 px-4 rounded-xl text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 shadow-sm ${
          isOverdue
            ? 'bg-rose-600 hover:bg-rose-500'
            : 'bg-blue-600 hover:bg-blue-500'
        }`}
      >
        <span className="material-symbols-outlined text-[18px]">payments</span>
        {isOverdue ? 'Regularizar pago' : 'Registrar pago'}
      </button>
    </div>
  );
};

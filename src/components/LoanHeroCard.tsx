import React from 'react';
import { Loan } from '../types';
import { formatMoney, getPaymentModeLabel } from '../domain/loanEngine';

interface LoanHeroCardProps {
  loan: Loan;
}

export const LoanHeroCard: React.FC<LoanHeroCardProps> = ({ loan }) => {
  const paidCount = loan.cuotas.filter((c) => c.status === 'PAGADO').length;
  const totalCount = loan.cuotas.length;
  const capitalProgress =
    loan.totalAmount > 0
      ? Math.min(100, Math.round(((loan.totalAmount - loan.remainingAmount) / loan.totalAmount) * 100))
      : 0;

  const totalInterest =
    loan.totalInterest ?? loan.cuotas.reduce((s, c) => s + c.interest, 0);
  const totalLateFees =
    loan.totalLateFees ?? loan.cuotas.reduce((s, c) => s + (c.lateFee || 0), 0);

  const statusTone =
    loan.status === 'EN MORA'
      ? 'text-rose-700 bg-rose-50'
      : loan.status === 'FINALIZADO'
      ? 'text-emerald-700 bg-emerald-50'
      : 'text-blue-700 bg-blue-50';

  const statusLabel =
    loan.status === 'EN MORA'
      ? 'En mora'
      : loan.status === 'FINALIZADO'
      ? 'Finalizado'
      : 'En curso';

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-6 flex flex-col justify-between h-full">
      {/* Header Info */}
      <div className="flex justify-between items-start gap-4 mb-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 mb-1.5">
            <span className="font-medium text-slate-600">{loan.category}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{loan.codeNumber}</span>
            <span aria-hidden="true">·</span>
            <span>{loan.currency === 'S/' ? 'Soles (S/)' : 'Dólares (US$)'}</span>
            {loan.terms && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-blue-600 font-medium">{getPaymentModeLabel(loan.terms)}</span>
              </>
            )}
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight leading-tight text-balance">
            {loan.title}
          </h2>
        </div>

        <span
          className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 ${statusTone}`}
        >
          {statusLabel}
        </span>
      </div>

      {/* Key Financial Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-5 border-t border-slate-100 pt-5">
        <div>
          <p className="text-xs font-medium text-slate-500">Capital inicial</p>
          <p className="text-lg font-bold text-slate-900 mt-1 font-mono tabular-nums">
            {formatMoney(loan.totalAmount, loan.currency)}
          </p>
        </div>

        <div>
          <p className="text-xs font-medium text-slate-500">Capital restante</p>
          <p className="text-lg font-bold text-slate-900 mt-1 font-mono tabular-nums">
            {formatMoney(loan.remainingAmount, loan.currency)}
          </p>
        </div>

        <div>
          <p className="text-xs font-medium text-slate-500">Tasa y frecuencia</p>
          <p className="text-lg font-bold text-blue-600 mt-1 tabular-nums">
            {loan.annualRate}%{' '}
            <span className="text-xs font-medium text-slate-500">
              mes · {loan.rateType.toLowerCase()}
            </span>
          </p>
        </div>

        <div>
          <p className="text-xs font-medium text-slate-500">Interés total</p>
          <p className="text-lg font-bold text-emerald-700 mt-1 font-mono tabular-nums">
            {formatMoney(totalInterest, loan.currency)}
          </p>
          {totalLateFees > 0 && (
            <p className="text-xs font-semibold text-rose-600 mt-0.5 tabular-nums">
              + Mora: {formatMoney(totalLateFees, loan.currency)}
            </p>
          )}
          {(loan.totalShortfallInterest || 0) > 0 && (
            <p className="text-xs font-semibold text-amber-700 mt-0.5 tabular-nums">
              + Int. faltante: {formatMoney(loan.totalShortfallInterest || 0, loan.currency)}
            </p>
          )}
        </div>
      </div>

      {/* Payoff Progress Bar */}
      <div className="mt-6 pt-5 border-t border-slate-100">
        <div className="flex justify-between items-baseline mb-2">
          <p className="text-xs font-medium text-slate-600">
            Progreso de capital · {paidCount} de {totalCount} cuotas cerradas
          </p>
          <p className="text-base font-bold text-slate-900 font-mono tabular-nums">
            {capitalProgress}%
          </p>
        </div>
        <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
          <div
            className="bg-blue-600 h-full rounded-full transition-all duration-500 ease-out"
            style={{ width: `${capitalProgress}%` }}
          />
        </div>
      </div>
    </div>
  );
};

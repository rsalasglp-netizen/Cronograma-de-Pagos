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

  const badgeColors =
    loan.status === 'EN MORA'
      ? 'bg-red-600 text-white border-red-900'
      : loan.status === 'FINALIZADO'
      ? 'bg-emerald-600 text-white border-emerald-900'
      : 'bg-slate-900 text-white border-slate-900';

  return (
    <div className="bg-white border-2 border-slate-900 p-6 flex flex-col justify-between h-full">
      {/* Header Info & Badge */}
      <div className="flex justify-between items-start gap-3 mb-5">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="text-[10px] font-bold tracking-widest uppercase text-slate-400">
              {loan.category} {loan.codeNumber}
            </span>
            <span className="text-[9px] font-black uppercase px-2 py-0.5 bg-amber-300 text-slate-900 border border-slate-900">
              {loan.currency === 'S/' ? 'Soles (S/)' : 'Dólares (US$)'}
            </span>
            {loan.terms && (
              <span className="text-[9px] font-black uppercase px-2 py-0.5 bg-indigo-50 text-indigo-800 border border-indigo-800">
                {getPaymentModeLabel(loan.terms)}
              </span>
            )}
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 uppercase tracking-tighter leading-none">
            {loan.title}
          </h2>
        </div>
        <div className={`border-2 px-3 py-1 text-[10px] font-black tracking-widest uppercase whitespace-nowrap ${badgeColors}`}>
          {loan.status}
        </div>
      </div>

      {/* Grid of Key Amounts */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-t-2 border-slate-900 pt-5">
        <div>
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
            Capital Inicial
          </p>
          <p className="text-lg font-black text-slate-900 mt-1 font-mono">
            {formatMoney(loan.totalAmount, loan.currency)}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
            Capital Restante
          </p>
          <p className="text-lg font-black text-slate-900 mt-1 font-mono">
            {formatMoney(loan.remainingAmount, loan.currency)}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
            Tasa / Frecuencia
          </p>
          <p className="text-lg font-black text-indigo-600 mt-1">
            {loan.annualRate}% mes · {loan.rateType}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
            Interés Total
          </p>
          <p className="text-lg font-black text-emerald-700 mt-1 font-mono">
            {formatMoney(totalInterest, loan.currency)}
          </p>
          {totalLateFees > 0 && (
            <p className="text-[10px] font-black text-red-600">
              + Mora: {formatMoney(totalLateFees, loan.currency)}
            </p>
          )}
          {(loan.totalShortfallInterest || 0) > 0 && (
            <p className="text-[10px] font-black text-orange-800">
              + Int. faltante: {formatMoney(loan.totalShortfallInterest || 0, loan.currency)}
            </p>
          )}
        </div>
      </div>

      {/* Payoff Tracker */}
      <div className="mt-6">
        <div className="flex justify-between items-end mb-2">
          <p className="text-[10px] font-bold text-slate-900 uppercase tracking-widest">
            Progreso Capital ({paidCount} / {totalCount} cuotas cerradas)
          </p>
          <p className="text-xl font-black text-slate-900">{capitalProgress}%</p>
        </div>
        <div className="w-full bg-slate-100 h-3 border-2 border-slate-900 overflow-hidden p-0.5">
          <div
            className="bg-indigo-600 h-full transition-all duration-700 ease-out"
            style={{ width: `${capitalProgress}%` }}
          ></div>
        </div>
      </div>
    </div>
  );
};

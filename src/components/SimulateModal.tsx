import React, { useMemo, useState } from 'react';
import { Loan } from '../types';
import { formatMoney, generateSchedule, round2 } from '../domain/loanEngine';

interface SimulateModalProps {
  loan: Loan;
  onClose: () => void;
  onApplyExtraPayment: (extraAmount: number, month: number, strategy: 'plazo' | 'cuota') => void;
}

export const SimulateModal: React.FC<SimulateModalProps> = ({
  loan,
  onClose,
  onApplyExtraPayment,
}) => {
  const maxMonths = loan.terms?.termMonths || loan.cuotas.length || 6;
  const [extraAmount, setExtraAmount] = useState<number>(
    Math.min(1000, Math.max(100, loan.remainingAmount))
  );
  const [month, setMonth] = useState<number>(Math.min(2, maxMonths));
  const [strategy, setStrategy] = useState<'plazo' | 'cuota'>('cuota');

  const validExtra = Math.min(Math.max(extraAmount || 0, 1), loan.remainingAmount);
  const newPrincipal = round2(Math.max(0, loan.remainingAmount - validExtra));

  const simulation = useMemo(() => {
    if (!loan.terms) {
      return {
        interestBefore: 0,
        interestAfter: 0,
        interestSavings: 0,
        totalBefore: 0,
        totalAfter: 0,
      };
    }

    const before = generateSchedule(loan.terms, { includePrepayments: true });
    const after = generateSchedule(
      {
        ...loan.terms,
        prepayments: [
          ...(loan.terms.prepayments || []),
          { id: 'sim-tmp', month, amount: validExtra },
        ],
      },
      { includePrepayments: true }
    );

    const interestBefore = round2(before.reduce((s, c) => s + c.interest, 0));
    const interestAfter = round2(after.reduce((s, c) => s + c.interest, 0));
    const totalBefore = round2(before.reduce((s, c) => s + c.amount, 0));
    const totalAfter = round2(after.reduce((s, c) => s + c.amount, 0));

    return {
      interestBefore,
      interestAfter,
      interestSavings: round2(Math.max(0, interestBefore - interestAfter)),
      totalBefore,
      totalAfter,
    };
  }, [loan.terms, month, validExtra]);

  const handleApply = () => {
    onApplyExtraPayment(validExtra, month, strategy);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-xl text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[20px] block">close</span>
        </button>

        <div className="flex items-center gap-3 mb-2 pr-8">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]">calculate</span>
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">Adelanto de capital</h3>
            <p className="text-xs text-slate-500">
              Calcula el ahorro exacto al aportar capital extra a{' '}
              <span className="font-semibold text-slate-800">{loan.title}</span>.
            </p>
          </div>
        </div>

        <div className="space-y-4 mt-5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                Monto adelanto ({loan.currency})
              </label>
              <input
                type="number"
                value={extraAmount}
                onChange={(e) => setExtraAmount(Number(e.target.value))}
                min={1}
                max={loan.remainingAmount}
                className="w-full px-3.5 py-2.5 text-sm font-mono font-bold text-slate-900 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none tabular-nums"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                ¿En qué mes? (1 - {maxMonths})
              </label>
              <input
                type="number"
                value={month}
                onChange={(e) =>
                  setMonth(Math.max(1, Math.min(maxMonths, Number(e.target.value) || 1)))
                }
                min={1}
                max={maxMonths}
                className="w-full px-3.5 py-2.5 text-sm font-mono font-bold text-slate-900 bg-white border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setStrategy('cuota')}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                strategy === 'cuota'
                  ? 'border-blue-600 bg-blue-50/80 text-blue-950 ring-1 ring-blue-600/20'
                  : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
              }`}
            >
              <p className="text-xs font-bold">Reducir interés / cuota</p>
              <p className={`text-[11px] mt-0.5 ${strategy === 'cuota' ? 'text-blue-700' : 'text-slate-500'}`}>
                Baja el pago mensual
              </p>
            </button>
            <button
              type="button"
              onClick={() => setStrategy('plazo')}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                strategy === 'plazo'
                  ? 'border-blue-600 bg-blue-50/80 text-blue-950 ring-1 ring-blue-600/20'
                  : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
              }`}
            >
              <p className="text-xs font-bold">Mantener ritmo</p>
              <p className={`text-[11px] mt-0.5 ${strategy === 'plazo' ? 'text-blue-700' : 'text-slate-500'}`}>
                Liquida capital antes
              </p>
            </button>
          </div>

          <div className="rounded-xl bg-slate-900 text-white p-4 space-y-2.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">Interés sin adelanto</span>
              <span className="font-mono font-semibold tabular-nums">
                {formatMoney(simulation.interestBefore, loan.currency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Interés con adelanto</span>
              <span className="font-mono font-semibold text-blue-300 tabular-nums">
                {formatMoney(simulation.interestAfter, loan.currency)}
              </span>
            </div>
            <div className="flex justify-between border-t border-white/10 pt-2.5">
              <span className="text-slate-200 font-medium">Ahorro exacto</span>
              <span className="font-mono font-bold text-emerald-400 text-sm tabular-nums">
                {formatMoney(simulation.interestSavings, loan.currency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Nuevo saldo capital</span>
              <span className="font-mono font-bold text-amber-300 tabular-nums">
                {formatMoney(newPrincipal, loan.currency)}
              </span>
            </div>
          </div>
        </div>

        <div className="flex gap-2.5 mt-5">
          <button
            onClick={onClose}
            className="flex-1 border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
          >
            Cerrar
          </button>
          <button
            onClick={handleApply}
            id="btn-apply-extra-payment"
            className="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
          >
            <span className="material-symbols-outlined text-[18px]">add_task</span>
            Aplicar adelanto
          </button>
        </div>
      </div>
    </div>
  );
};

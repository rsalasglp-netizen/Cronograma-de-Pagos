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
    <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border-2 border-slate-900 max-w-lg w-full p-6 relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-900 border-2 border-slate-900 p-1 hover:bg-slate-900 hover:text-white transition-all cursor-pointer font-bold"
        >
          <span className="material-symbols-outlined text-[18px] block">close</span>
        </button>

        <div className="flex items-center gap-2 mb-2">
          <span className="material-symbols-outlined text-slate-900 text-[26px]">calculate</span>
          <h3 className="text-base font-black text-slate-900 uppercase tracking-tight">
            Adelanto de Capital
          </h3>
        </div>
        <p className="text-xs font-bold text-slate-500 mb-4">
          Calcula el ahorro exacto al aportar capital extra a{' '}
          <span className="font-black text-slate-900">{loan.title}</span>.
        </p>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-900 block mb-1">
                Monto Adelanto ({loan.currency})
              </label>
              <input
                type="number"
                value={extraAmount}
                onChange={(e) => setExtraAmount(Number(e.target.value))}
                min={1}
                max={loan.remainingAmount}
                className="w-full px-3 py-2 text-sm font-black text-slate-900 bg-white border-2 border-slate-900 font-mono"
              />
            </div>

            <div>
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-900 block mb-1">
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
                className="w-full px-3 py-2 text-sm font-black text-slate-900 bg-white border-2 border-slate-900 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setStrategy('cuota')}
              className={`p-3 border-2 border-slate-900 text-left cursor-pointer ${
                strategy === 'cuota' ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'
              }`}
            >
              <p className="text-xs font-black uppercase">Reducir Interés/Cuota</p>
              <p className={`text-[10px] font-bold ${strategy === 'cuota' ? 'text-slate-300' : 'text-slate-500'}`}>
                Baja el pago mensual
              </p>
            </button>
            <button
              type="button"
              onClick={() => setStrategy('plazo')}
              className={`p-3 border-2 border-slate-900 text-left cursor-pointer ${
                strategy === 'plazo' ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'
              }`}
            >
              <p className="text-xs font-black uppercase">Mantener Ritmo</p>
              <p className={`text-[10px] font-bold ${strategy === 'plazo' ? 'text-slate-300' : 'text-slate-500'}`}>
                Liquida capital antes
              </p>
            </button>
          </div>

          <div className="bg-slate-900 text-white p-4 border-2 border-slate-900 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400 font-bold uppercase text-[10px]">Interés Sin Adelanto:</span>
              <span className="font-mono font-bold">{formatMoney(simulation.interestBefore, loan.currency)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400 font-bold uppercase text-[10px]">Interés Con Adelanto:</span>
              <span className="font-mono font-bold text-indigo-300">{formatMoney(simulation.interestAfter, loan.currency)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-700 pt-2">
              <span className="text-slate-300 font-bold uppercase text-[10px]">Ahorro Exacto:</span>
              <span className="font-mono font-black text-emerald-400 text-sm">
                {formatMoney(simulation.interestSavings, loan.currency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400 font-bold uppercase text-[10px]">Nuevo Saldo Capital:</span>
              <span className="font-mono font-black text-amber-300">
                {formatMoney(newPrincipal, loan.currency)}
              </span>
            </div>
          </div>
        </div>

        <div className="flex gap-2 mt-5">
          <button
            onClick={onClose}
            className="flex-1 border-2 border-slate-900 bg-white text-slate-900 py-2.5 text-xs font-black uppercase tracking-widest hover:bg-slate-100 cursor-pointer"
          >
            Cerrar
          </button>
          <button
            onClick={handleApply}
            id="btn-apply-extra-payment"
            className="flex-1 bg-indigo-600 border-2 border-indigo-600 text-white py-2.5 text-xs font-black uppercase tracking-widest hover:bg-indigo-700 cursor-pointer flex items-center justify-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[18px]">add_task</span>
            APLICAR ADELANTO
          </button>
        </div>
      </div>
    </div>
  );
};

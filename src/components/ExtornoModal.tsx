import React, { useState } from 'react';
import { Loan } from '../types';
import { formatMoney } from '../domain/loanEngine';

interface ExtornoModalProps {
  loan: Loan;
  onClose: () => void;
  onConfirm: (loan: Loan, reason: string) => Promise<void> | void;
}

export const ExtornoModal: React.FC<ExtornoModalProps> = ({
  loan,
  onClose,
  onConfirm,
}) => {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const paymentsCount = loan.events?.length || 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanReason = reason.trim();
    if (cleanReason.length < 5) {
      setError('Indica un motivo válido del extorno (mínimo 5 caracteres).');
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      await onConfirm(loan, cleanReason);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo completar el extorno.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
        <div className="bg-rose-600 text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-[24px]">undo</span>
            <div>
              <h3 className="text-base font-bold leading-tight">Extornar crédito</h3>
              <p className="text-xs text-rose-100">Anulación con registro de auditoría</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="p-1.5 rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px] block">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-1.5 text-xs">
            <p className="font-bold text-slate-900 text-sm">
              {loan.codeNumber} · {loan.title}
            </p>
            <p className="text-slate-500">{loan.category}</p>
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/80">
              <div>
                <span className="text-slate-400 block text-[11px]">Capital</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatMoney(loan.totalAmount, loan.currency)}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Saldo</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatMoney(loan.remainingAmount, loan.currency)}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Pagos reg.</span>
                <span className="font-semibold text-slate-900">{paymentsCount}</span>
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900 leading-relaxed">
            El crédito se retirará del listado activo, gráficos y saldos, y se conservará un respaldo completo del <strong>extorno</strong> en la bitácora de auditoría en Supabase.
          </div>

          <div>
            <label
              htmlFor="extorno-reason"
              className="text-xs font-semibold text-slate-700 block mb-1.5"
            >
              Motivo del extorno <span className="text-rose-600">*</span>
            </label>
            <textarea
              id="extorno-reason"
              rows={3}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ej. Error de digitación, préstamo duplicado o cliente desistió..."
              className="w-full text-sm text-slate-900 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white placeholder:text-slate-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15 focus:outline-none resize-none"
            />
          </div>

          {error && (
            <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-sm font-semibold transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              id="btn-confirm-extorno"
              className="flex-1 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[18px]">delete_forever</span>
              {isSubmitting ? 'Extornando...' : 'Confirmar extorno'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { Loan, LoanTerms, RatePeriod } from '../types';
import {
  formatIsoToDisplay,
  formatMoney,
  recalculateLoanFromEvents,
} from '../domain/loanEngine';

interface EditLoanModalProps {
  loan: Loan;
  onClose: () => void;
  onSave: (
    updatedTerms: LoanTerms,
    meta: { title: string; category: string; reason: string }
  ) => Promise<void> | void;
}

const RATE_PERIOD_OPTIONS: { value: RatePeriod; label: string }[] = [
  { value: 'MENSUAL', label: 'Mensual' },
  { value: 'TRIMESTRAL', label: 'Trimestral' },
  { value: 'SEMESTRAL', label: 'Semestral' },
  { value: 'ANUAL', label: 'Anual' },
];

function sanitizeDecimalInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  const parts = cleaned.split('.');
  const intPart = (parts[0] || '').replace(/^0+(?=\d)/, '');
  if (parts.length > 1) {
    return `${intPart || '0'}.${parts.slice(1).join('').slice(0, 2)}`;
  }
  return intPart;
}

export const EditLoanModal: React.FC<EditLoanModalProps> = ({
  loan,
  onClose,
  onSave,
}) => {
  const baseTerms = loan.terms;
  const [title, setTitle] = useState<string>(loan.title);
  const [category, setCategory] = useState<string>(loan.category);
  const [currency, setCurrency] = useState<'S/' | 'US$'>(
    baseTerms?.currency === 'US$' || loan.currency === 'US$' ? 'US$' : 'S/'
  );
  const [principalInput, setPrincipalInput] = useState<string>(
    String(baseTerms?.principal ?? loan.totalAmount)
  );
  const [rateInput, setRateInput] = useState<string>(
    String(baseTerms?.rate ?? loan.annualRate)
  );
  const [ratePeriod, setRatePeriod] = useState<RatePeriod>(
    baseTerms?.ratePeriod || 'MENSUAL'
  );
  const [firstDueDate, setFirstDueDate] = useState<string>(
    baseTerms?.firstDueDate || new Date().toISOString().slice(0, 10)
  );
  const [termMonthsInput, setTermMonthsInput] = useState<string>(
    String(baseTerms?.termMonths ?? Math.max(1, loan.cuotas.length))
  );
  const [shortfallRateInput, setShortfallRateInput] = useState<string>(
    String(baseTerms?.shortfallRateMonthly ?? baseTerms?.rate ?? loan.annualRate)
  );
  const [reason, setReason] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const parsedPrincipal = Number(principalInput);
  const parsedRate = Number(rateInput);
  const parsedTerm = Math.round(Number(termMonthsInput));
  const parsedShortfallRate = Number(shortfallRateInput);

  const candidateTerms: LoanTerms | null = useMemo(() => {
    if (!baseTerms) return null;
    if (!Number.isFinite(parsedPrincipal) || parsedPrincipal <= 0) return null;
    if (!Number.isFinite(parsedRate) || parsedRate < 0) return null;
    if (!Number.isFinite(parsedTerm) || parsedTerm < 1 || parsedTerm > 120) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(firstDueDate)) return null;

    return {
      ...baseTerms,
      currency,
      principal: parsedPrincipal,
      rate: parsedRate,
      ratePeriod,
      firstDueDate,
      termMonths: parsedTerm,
      shortfallRateMonthly:
        shortfallRateInput.trim() === '' || !Number.isFinite(parsedShortfallRate)
          ? baseTerms.shortfallRateMonthly
          : Math.max(0, parsedShortfallRate),
    };
  }, [
    baseTerms,
    currency,
    parsedPrincipal,
    parsedRate,
    ratePeriod,
    firstDueDate,
    parsedTerm,
    shortfallRateInput,
    parsedShortfallRate,
  ]);

  const previewLoan = useMemo(() => {
    if (!candidateTerms) return null;
    const draft: Loan = {
      ...loan,
      title: title.trim() || loan.title,
      category: category.trim() || loan.category,
      currency: candidateTerms.currency,
      totalAmount: candidateTerms.principal,
      startDate: formatIsoToDisplay(candidateTerms.firstDueDate),
      terms: candidateTerms,
    };
    return recalculateLoanFromEvents(draft, loan.asOfDate);
  }, [loan, candidateTerms, title, category]);

  const paymentsCount = loan.events?.length || 0;
  const currentFirst = loan.cuotas[0];
  const currentLast = loan.cuotas[loan.cuotas.length - 1];
  const nextFirst = previewLoan?.cuotas[0];
  const nextLast = previewLoan?.cuotas[previewLoan.cuotas.length - 1];
  const currentInterest =
    loan.totalInterest ?? loan.cuotas.reduce((s, c) => s + c.interest, 0);
  const nextInterest =
    previewLoan?.totalInterest ??
    previewLoan?.cuotas.reduce((s, c) => s + c.interest, 0) ??
    0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!baseTerms) {
      setError('Este préstamo no tiene condiciones editables.');
      return;
    }
    const cleanTitle = title.trim();
    if (cleanTitle.length < 2) {
      setError('Ingresa un nombre válido para el préstamo.');
      return;
    }
    if (!Number.isFinite(parsedPrincipal) || parsedPrincipal <= 0) {
      setError('El monto del préstamo debe ser mayor a 0.');
      return;
    }
    if (!Number.isFinite(parsedRate) || parsedRate < 0) {
      setError('El porcentaje de tasa debe ser 0 o mayor.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(firstDueDate)) {
      setError('Selecciona una fecha de inicio de pago válida.');
      return;
    }
    if (!Number.isFinite(parsedTerm) || parsedTerm < 1 || parsedTerm > 120) {
      setError('El plazo debe estar entre 1 y 120 meses.');
      return;
    }
    if (!candidateTerms) {
      setError('Revisa los datos ingresados antes de guardar.');
      return;
    }

    setError(null);
    setIsSaving(true);
    try {
      await onSave(candidateTerms, {
        title: cleanTitle,
        category: category.trim() || loan.category,
        reason: reason.trim(),
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudieron guardar los cambios.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-blue-600 text-white px-6 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-[24px]">edit</span>
            <div>
              <h3 className="text-base font-bold leading-tight">
                Modificar préstamo
              </h3>
              <p className="text-xs text-blue-100">
                {loan.codeNumber} · Recalcula automáticamente el cronograma
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="p-1.5 rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px] block">close</span>
          </button>
        </div>

        {/* Scrollable Form */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-5">
          {paymentsCount > 0 && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900 leading-relaxed flex items-start gap-2">
              <span className="material-symbols-outlined text-[18px] text-amber-600 shrink-0 mt-0.5">
                info
              </span>
              <span>
                Este crédito tiene <strong>{paymentsCount} pago(s) registrado(s)</strong>. Se conservarán y volverán a aplicarse sobre el nuevo cronograma.
              </span>
            </div>
          )}

          {/* Name & Category */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="edit-loan-title"
                className="text-xs font-semibold text-slate-700 block mb-1.5"
              >
                Nombre del préstamo
              </label>
              <input
                id="edit-loan-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full text-sm text-slate-900 px-3.5 py-2 rounded-xl border border-slate-200 bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="edit-loan-category"
                className="text-xs font-semibold text-slate-700 block mb-1.5"
              >
                Persona / categoría
              </label>
              <input
                id="edit-loan-category"
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full text-sm text-slate-900 px-3.5 py-2 rounded-xl border border-slate-200 bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none"
              />
            </div>
          </div>

          {/* Principal & Currency */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2">
              <label
                htmlFor="edit-loan-principal"
                className="text-xs font-semibold text-slate-700 block mb-1.5"
              >
                Monto del préstamo <span className="text-rose-600">*</span>
              </label>
              <input
                id="edit-loan-principal"
                type="text"
                inputMode="decimal"
                required
                value={principalInput}
                onChange={(e) => setPrincipalInput(sanitizeDecimalInput(e.target.value))}
                placeholder="Ej. 2100"
                className="w-full text-sm font-mono font-semibold text-slate-900 px-3.5 py-2 rounded-xl border border-slate-200 bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none tabular-nums"
              />
            </div>
            <div>
              <label
                htmlFor="edit-loan-currency"
                className="text-xs font-semibold text-slate-700 block mb-1.5"
              >
                Moneda
              </label>
              <select
                id="edit-loan-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value === 'US$' ? 'US$' : 'S/')}
                className="w-full text-sm font-semibold text-slate-900 px-3 py-2 rounded-xl border border-slate-200 bg-white focus:border-blue-500 focus:outline-none"
              >
                <option value="S/">Soles (S/)</option>
                <option value="US$">Dólares (US$)</option>
              </select>
            </div>
          </div>

          {/* Interest Rate & Period */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label
                htmlFor="edit-loan-rate"
                className="text-xs font-semibold text-slate-700 block mb-1.5"
              >
                Porcentaje / tasa (%) <span className="text-rose-600">*</span>
              </label>
              <input
                id="edit-loan-rate"
                type="text"
                inputMode="decimal"
                required
                value={rateInput}
                onChange={(e) => setRateInput(sanitizeDecimalInput(e.target.value))}
                placeholder="Ej. 10"
                className="w-full text-sm font-mono font-semibold text-slate-900 px-3.5 py-2 rounded-xl border border-slate-200 bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none tabular-nums"
              />
            </div>
            <div>
              <label
                htmlFor="edit-loan-rate-period"
                className="text-xs font-semibold text-slate-700 block mb-1.5"
              >
                Tipo de tasa
              </label>
              <select
                id="edit-loan-rate-period"
                value={ratePeriod}
                onChange={(e) => setRatePeriod(e.target.value as RatePeriod)}
                className="w-full text-sm font-semibold text-slate-900 px-3 py-2 rounded-xl border border-slate-200 bg-white focus:border-blue-500 focus:outline-none"
              >
                {RATE_PERIOD_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="edit-loan-shortfall"
                className="text-xs font-semibold text-slate-700 block mb-1.5"
              >
                Int. faltante (%/mes)
              </label>
              <input
                id="edit-loan-shortfall"
                type="text"
                inputMode="decimal"
                value={shortfallRateInput}
                onChange={(e) => setShortfallRateInput(sanitizeDecimalInput(e.target.value))}
                placeholder="Opcional"
                className="w-full text-sm font-mono font-semibold text-amber-800 px-3.5 py-2 rounded-xl border border-slate-200 bg-white focus:border-blue-500 focus:outline-none tabular-nums"
              />
            </div>
          </div>

          {/* Start Date & Term */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="edit-loan-first-date"
                className="text-xs font-semibold text-slate-700 block mb-1.5"
              >
                Fecha de inicio de pago (1ra cuota) <span className="text-rose-600">*</span>
              </label>
              <input
                id="edit-loan-first-date"
                type="date"
                required
                value={firstDueDate}
                onChange={(e) => setFirstDueDate(e.target.value)}
                className="w-full text-sm font-medium text-slate-900 px-3.5 py-2 rounded-xl border border-slate-200 bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="edit-loan-term"
                className="text-xs font-semibold text-slate-700 block mb-1.5"
              >
                Plazo (meses) <span className="text-rose-600">*</span>
              </label>
              <input
                id="edit-loan-term"
                type="number"
                min={1}
                max={120}
                required
                value={termMonthsInput}
                onChange={(e) => setTermMonthsInput(e.target.value)}
                className="w-full text-sm font-mono font-semibold text-slate-900 px-3.5 py-2 rounded-xl border border-slate-200 bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none tabular-nums"
              />
            </div>
          </div>

          {/* Live Preview Card */}
          {previewLoan && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
              <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-blue-600">
                  preview
                </span>
                Vista previa del recálculo
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="bg-white rounded-lg border border-slate-200/80 p-2.5">
                  <span className="text-slate-400 block text-[11px]">1ra cuota</span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums block mt-0.5">
                    {nextFirst ? formatMoney(nextFirst.amount, currency) : '—'}
                  </span>
                  <span className="text-[11px] text-slate-500 block">
                    {nextFirst?.dueDate || '—'}
                  </span>
                  {currentFirst && (
                    <span className="text-[10px] text-slate-400 line-through block mt-0.5 tabular-nums">
                      Antes: {formatMoney(currentFirst.amount, loan.currency)} · {currentFirst.dueDate}
                    </span>
                  )}
                </div>

                <div className="bg-white rounded-lg border border-slate-200/80 p-2.5">
                  <span className="text-slate-400 block text-[11px]">Interés total</span>
                  <span className="font-mono font-bold text-emerald-700 tabular-nums block mt-0.5">
                    {formatMoney(nextInterest, currency)}
                  </span>
                  <span className="text-[11px] text-slate-500 block">
                    {previewLoan.cuotas.length} cuota(s)
                  </span>
                  <span className="text-[10px] text-slate-400 line-through block mt-0.5 tabular-nums">
                    Antes: {formatMoney(currentInterest, loan.currency)}
                  </span>
                </div>

                <div className="bg-white rounded-lg border border-slate-200/80 p-2.5">
                  <span className="text-slate-400 block text-[11px]">Última fecha</span>
                  <span className="font-bold text-slate-900 block mt-0.5">
                    {nextLast?.dueDate || '—'}
                  </span>
                  <span className="text-[11px] text-slate-500 tabular-nums block">
                    Saldo: {formatMoney(previewLoan.remainingAmount, currency)}
                  </span>
                  {currentLast && (
                    <span className="text-[10px] text-slate-400 line-through block mt-0.5">
                      Antes: {currentLast.dueDate}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Optional Reason */}
          <div>
            <label
              htmlFor="edit-loan-reason"
              className="text-xs font-semibold text-slate-700 block mb-1.5"
            >
              Motivo de modificación (opcional)
            </label>
            <input
              id="edit-loan-reason"
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ej. Acuerdo de cambio de fecha o ajuste de tasa"
              className="w-full text-sm text-slate-900 px-3.5 py-2 rounded-xl border border-slate-200 bg-white placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
            />
          </div>

          {error && (
            <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          {/* Actions */}
          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-sm font-semibold transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving}
              id="btn-confirm-edit-loan"
              className="flex-1 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[18px]">save</span>
              {isSaving ? 'Guardando...' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { Cuota, Loan, PaymentEventType } from '../types';
import {
  allocatePayment,
  calculateLateFee,
  computeDueDateIso,
  diffDaysIso,
  formatIsoToDisplay,
  formatMoney,
  getMonthlyRate,
  getTodayIso,
  round2,
} from '../domain/loanEngine';

interface PaymentModalProps {
  loan: Loan;
  cuota: Cuota;
  onClose: () => void;
  onSuccess: (paymentDetails: {
    cuotaNumber: number;
    paymentMethod: string;
    transactionId: string;
    receiptNumber: string;
    dateIso: string;
    amountPaid: number;
    paymentType: PaymentEventType;
    note?: string;
  }) => void;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  loan,
  cuota,
  onClose,
  onSuccess,
}) => {
  const defaultDateIso = loan.asOfDate || cuota.dueDateIso || getTodayIso();
  const [dateIso, setDateIso] = useState<string>(defaultDateIso);
  const [paymentType, setPaymentType] = useState<PaymentEventType>(
    cuota.status === 'PARCIAL' ? 'PAGO_PARCIAL' : 'PAGO_CUOTA'
  );
  const [method, setMethod] = useState<'transfer' | 'yape' | 'card' | 'cash'>('yape');
  const alreadyPaid = round2(cuota.paidAmount || 0);
  const [customAmount, setCustomAmount] = useState<number>(
    round2(Math.max(0, (cuota.amount - alreadyPaid) / 2))
  );
  const [note, setNote] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [txDetails, setTxDetails] = useState<{
    txId: string;
    receiptNo: string;
    amountPaid: number;
    typeLabel: string;
  } | null>(null);

  const dynamicDaysLate = useMemo(() => {
    if (!cuota.dueDateIso) return 0;
    return Math.max(0, diffDaysIso(dateIso, cuota.dueDateIso));
  }, [dateIso, cuota.dueDateIso]);

  const baseDue = round2(cuota.capital + cuota.interest + cuota.insurance);
  const dynamicLateFee = useMemo(() => {
    if (!loan.terms) return cuota.lateFee || 0;
    return calculateLateFee(baseDue, dynamicDaysLate, loan.terms);
  }, [loan.terms, baseDue, dynamicDaysLate, cuota.lateFee]);

  const fullCuotaDue = round2(Math.max(0, baseDue + dynamicLateFee - alreadyPaid));
  const soloInteresDue = round2(
    Math.max(0, cuota.interest + cuota.insurance + dynamicLateFee - alreadyPaid)
  );
  const cancelacionDue = round2((cuota.balanceBefore ?? loan.remainingAmount) + soloInteresDue);

  const effectiveAmount =
    paymentType === 'PAGO_CUOTA'
      ? fullCuotaDue
      : paymentType === 'SOLO_INTERES'
      ? soloInteresDue
      : paymentType === 'CANCELACION_TOTAL'
      ? cancelacionDue
      : Math.max(0, Number(customAmount) || 0);

  const regularCuotas = loan.cuotas.filter((c) => !c.isFinalSettlement);
  const lastRegularNumber =
    regularCuotas[regularCuotas.length - 1]?.number || loan.terms?.termMonths || cuota.totalCuotas;
  const monthsUntilEnd = Math.max(0, lastRegularNumber - cuota.number);
  const originalMonthlyRate = loan.terms
    ? getMonthlyRate(loan.terms.rate, loan.terms.ratePeriod)
    : 0;
  const monthlyRate = loan.terms
    ? typeof loan.terms.shortfallRateMonthly === 'number'
      ? loan.terms.shortfallRateMonthly / 100
      : originalMonthlyRate
    : 0;
  const nextMonthDueDate = loan.terms
    ? formatIsoToDisplay(
        computeDueDateIso(loan.terms.firstDueDate, cuota.number, loan.terms.dateRule)
      )
    : '';

  const projectedShortfall =
    paymentType === 'PAGO_PARCIAL'
      ? round2(Math.max(0, fullCuotaDue - effectiveAmount))
      : 0;
  const projectedDeferredInterest = round2(
    projectedShortfall * monthlyRate * monthsUntilEnd
  );

  const previewAllocation = useMemo(
    () =>
      allocatePayment(
        effectiveAmount,
        {
          lateFee: dynamicLateFee,
          interest: cuota.interest,
          insurance: cuota.insurance,
          capital:
            paymentType === 'CANCELACION_TOTAL'
              ? cuota.balanceBefore ?? loan.remainingAmount
              : cuota.capital,
        },
        paymentType
      ),
    [effectiveAmount, dynamicLateFee, cuota, loan.remainingAmount, paymentType]
  );

  const handleSelectType = (nextType: PaymentEventType) => {
    setPaymentType(nextType);
    if (nextType === 'PAGO_PARCIAL') {
      setCustomAmount(round2(Math.max(1, fullCuotaDue / 2)));
    }
  };

  const handleProcessPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (effectiveAmount <= 0) return;
    setIsProcessing(true);

    setTimeout(() => {
      const txId = `TXN-${Math.floor(1000000 + Math.random() * 9000000)}`;
      const receiptNo = `REC-2026-${Math.floor(100 + Math.random() * 900)}`;

      const methodMap: Record<typeof method, string> = {
        transfer: 'Transferencia Bancaria BCP',
        yape: 'Yape / Plin Digital',
        card: 'Tarjeta Débito/Crédito',
        cash: 'Efectivo / Agente',
      };

      const typeLabelMap: Record<PaymentEventType, string> = {
        PAGO_CUOTA: 'Cuota completa',
        SOLO_INTERES: 'Solo interés',
        PAGO_PARCIAL: 'Pago parcial',
        ADELANTO_CAPITAL: 'Adelanto de capital',
        CANCELACION_TOTAL: 'Cancelación total',
      };

      onSuccess({
        cuotaNumber: cuota.number,
        paymentMethod: methodMap[method],
        transactionId: txId,
        receiptNumber: receiptNo,
        dateIso,
        amountPaid: round2(effectiveAmount),
        paymentType,
        note: note.trim() || undefined,
      });

      setTxDetails({
        txId,
        receiptNo,
        amountPaid: round2(effectiveAmount),
        typeLabel: typeLabelMap[paymentType],
      });
      setIsProcessing(false);
      setIsSuccess(true);
    }, 300);
  };

  const inputBase =
    'w-full text-sm text-slate-900 px-3 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none transition-all';

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 relative max-h-[92vh] overflow-y-auto">
        <button
          onClick={onClose}
          disabled={isProcessing}
          className="absolute top-4 right-4 p-2 rounded-xl text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[20px] block">close</span>
        </button>

        {!isSuccess ? (
          <form onSubmit={handleProcessPayment} className="space-y-5">
            <div className="border-b border-slate-100 pb-4 pr-8">
              <p className="text-xs font-semibold text-blue-600">
                Registrar pago · Cuota #{cuota.number} de {cuota.totalCuotas}
              </p>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight mt-0.5">
                {loan.title}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Vencimiento pactado:{' '}
                <span className="text-slate-800 font-semibold">{cuota.dueDate}</span>
                {dynamicDaysLate > 0 && (
                  <span className="ml-2 text-rose-600 font-semibold">
                    (+{dynamicDaysLate} días de atraso)
                  </span>
                )}
              </p>
              {alreadyPaid > 0 && (
                <p className="text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 mt-2.5 tabular-nums">
                  Ya abonado: {formatMoney(alreadyPaid, loan.currency)} · Saldo faltante:{' '}
                  <strong>{formatMoney(fullCuotaDue, loan.currency)}</strong>
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                  Fecha real de pago
                </label>
                <input
                  type="date"
                  value={dateIso}
                  onChange={(e) => setDateIso(e.target.value)}
                  className={inputBase}
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                  Método de pago
                </label>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value as 'transfer' | 'yape' | 'card' | 'cash')}
                  className={inputBase}
                >
                  <option value="yape">Yape / Plin</option>
                  <option value="transfer">Transferencia BCP</option>
                  <option value="cash">Efectivo / Agente</option>
                  <option value="card">Tarjeta débito/crédito</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-2">
                ¿Qué está pagando el cliente?
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  {
                    id: 'PAGO_CUOTA',
                    label: alreadyPaid > 0 ? 'Completar saldo' : 'Cuota completa',
                    sub: formatMoney(fullCuotaDue, loan.currency),
                  },
                  {
                    id: 'PAGO_PARCIAL',
                    label: 'Pago parcial',
                    sub: 'Faltante al final + int.',
                  },
                  {
                    id: 'SOLO_INTERES',
                    label: 'Solo interés',
                    sub: formatMoney(soloInteresDue, loan.currency),
                  },
                  {
                    id: 'CANCELACION_TOTAL',
                    label: 'Liquidar todo',
                    sub: formatMoney(cancelacionDue, loan.currency),
                  },
                ].map((opt) => {
                  const selected = paymentType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectType(opt.id as PaymentEventType)}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        selected
                          ? 'border-blue-600 bg-blue-50/80 text-blue-950 ring-1 ring-blue-600/20'
                          : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <p className="text-xs font-bold">{opt.label}</p>
                      <p
                        className={`text-xs font-mono mt-0.5 tabular-nums ${
                          selected ? 'text-blue-700 font-semibold' : 'text-slate-500'
                        }`}
                      >
                        {opt.sub}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {paymentType === 'SOLO_INTERES' && loan.terms && (
              <div className="rounded-xl bg-blue-50 border border-blue-200 p-3 text-xs text-blue-900">
                <strong className="font-semibold">Política activa:</strong>{' '}
                {loan.terms.delayPolicy === 'EXTENDER_PLAZO'
                  ? 'El capital se mantiene intacto y se extiende el plazo +1 mes automáticamente.'
                  : 'El capital no amortizado se redistribuye dentro del plazo original.'}
              </div>
            )}

            {paymentType === 'PAGO_PARCIAL' && (
              <div className="space-y-3 rounded-xl bg-amber-50/80 border border-amber-200 p-4">
                <div>
                  <label className="text-xs font-semibold text-amber-900 block mb-1.5">
                    Monto del abono parcial ({loan.currency})
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={fullCuotaDue}
                    step={0.01}
                    value={customAmount}
                    onChange={(e) => setCustomAmount(Number(e.target.value))}
                    className={`${inputBase} font-mono font-bold tabular-nums`}
                  />
                </div>
                {projectedShortfall > 0 && (
                  <div className="text-xs text-amber-950 space-y-1.5 border-t border-amber-200 pt-2.5">
                    <p className="flex justify-between">
                      <span>Pago faltante de esta cuota:</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {formatMoney(projectedShortfall, loan.currency)}
                      </span>
                    </p>
                    <p className="flex justify-between">
                      <span>
                        Tasa faltante ({round2(monthlyRate * 100)}%/mes vs {round2(originalMonthlyRate * 100)}%) × {monthsUntilEnd}m:
                      </span>
                      <span className="font-mono font-semibold text-rose-700 tabular-nums">
                        +{formatMoney(projectedDeferredInterest, loan.currency)}
                      </span>
                    </p>
                    <p className="text-[11px] text-amber-800">
                      Si pasa del {nextMonthDueDate || 'siguiente mes'}, la diferencia se traslada al cierre.
                    </p>
                    <p className="flex justify-between border-t border-amber-200 pt-1.5 font-semibold">
                      <span>Total extra al final del crédito:</span>
                      <span className="font-mono text-rose-700 tabular-nums">
                        {formatMoney(
                          round2(projectedShortfall + projectedDeferredInterest),
                          loan.currency
                        )}
                      </span>
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Live Waterfall Allocation Preview */}
            <div className="rounded-xl bg-slate-900 text-white p-4 space-y-3">
              <div className="flex justify-between items-center border-b border-white/10 pb-2.5">
                <span className="text-xs text-slate-400">Total a registrar hoy</span>
                <span className="text-xl font-mono font-bold text-white tabular-nums">
                  {formatMoney(effectiveAmount, loan.currency)}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Distribución automática (Mora → Interés → Seguro → Capital)
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono tabular-nums">
                <div>
                  <span className="text-slate-400 block text-[11px] font-sans">Mora</span>
                  <span className="font-semibold text-rose-400">
                    {formatMoney(previewAllocation.lateFee, loan.currency)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px] font-sans">Interés</span>
                  <span className="font-semibold text-emerald-400">
                    {formatMoney(previewAllocation.interest, loan.currency)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px] font-sans">Seguro</span>
                  <span className="font-semibold text-slate-200">
                    {formatMoney(previewAllocation.insurance, loan.currency)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px] font-sans">Capital</span>
                  <span className="font-semibold text-blue-300">
                    {formatMoney(previewAllocation.capital, loan.currency)}
                  </span>
                </div>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                Observación (opcional)
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ej. Abono parcial, saldo queda para el cierre"
                className={inputBase}
              />
            </div>

            <button
              type="submit"
              disabled={isProcessing || effectiveAmount <= 0}
              id="btn-confirm-payment-modal"
              className="w-full bg-blue-600 hover:bg-blue-700 text-white py-3 px-4 rounded-xl text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shadow-xs"
            >
              <span className="material-symbols-outlined text-[18px]">check_circle</span>
              {isProcessing
                ? 'Registrando...'
                : `Confirmar ${formatMoney(effectiveAmount, loan.currency)}`}
            </button>
          </form>
        ) : (
          <div className="text-center py-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-4">
              <span className="material-symbols-outlined text-[32px]">task_alt</span>
            </div>
            <h3 className="text-xl font-bold text-slate-900">Pago registrado</h3>
            <p className="text-sm text-slate-500 mt-1">
              {txDetails?.typeLabel} · Cuota #{cuota.number} (
              {formatMoney(txDetails?.amountPaid || 0, loan.currency)})
            </p>
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 my-5 text-left text-xs space-y-2">
              <p className="flex justify-between">
                <span className="text-slate-500">Transacción</span>
                <span className="font-mono font-semibold text-slate-900">{txDetails?.txId}</span>
              </p>
              <p className="flex justify-between">
                <span className="text-slate-500">Recibo</span>
                <span className="font-mono font-semibold text-slate-900">{txDetails?.receiptNo}</span>
              </p>
            </div>
            <button
              onClick={onClose}
              id="btn-close-success-modal"
              className="w-full bg-slate-900 hover:bg-slate-800 text-white py-3 rounded-xl text-sm font-semibold transition-colors cursor-pointer"
            >
              Volver al cronograma
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

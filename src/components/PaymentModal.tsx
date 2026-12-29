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

  // Recompute late fee dynamically based on chosen actual payment date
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
  const soloInteresDue = round2(Math.max(0, cuota.interest + cuota.insurance + dynamicLateFee - alreadyPaid));
  const cancelacionDue = round2((cuota.balanceBefore ?? loan.remainingAmount) + soloInteresDue);

  const effectiveAmount =
    paymentType === 'PAGO_CUOTA'
      ? fullCuotaDue
      : paymentType === 'SOLO_INTERES'
      ? soloInteresDue
      : paymentType === 'CANCELACION_TOTAL'
      ? cancelacionDue
      : Math.max(0, Number(customAmount) || 0);

  // Preview of shortfall & deferred interest generated until end of loan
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
        PAGO_CUOTA: 'Cuota Completa',
        SOLO_INTERES: 'Solo Interés',
        PAGO_PARCIAL: 'Pago Parcial',
        ADELANTO_CAPITAL: 'Adelanto Capital',
        CANCELACION_TOTAL: 'Cancelación Total',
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

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border-2 border-slate-900 max-w-lg w-full p-6 relative max-h-[92vh] overflow-y-auto">
        <button
          onClick={onClose}
          disabled={isProcessing}
          className="absolute top-4 right-4 text-slate-900 border-2 border-slate-900 p-1 hover:bg-slate-900 hover:text-white transition-all cursor-pointer font-bold"
        >
          <span className="material-symbols-outlined text-[18px] block">close</span>
        </button>

        {!isSuccess ? (
          <form onSubmit={handleProcessPayment} className="space-y-4">
            <div className="border-b-2 border-slate-900 pb-3 pr-8">
              <span className="text-[10px] font-black text-slate-900 border-2 border-slate-900 bg-amber-200 px-2 py-0.5 uppercase tracking-widest inline-block">
                Registrar Pago • Cuota #{cuota.number} / {cuota.totalCuotas}
              </span>
              <h3 className="text-lg font-black text-slate-900 uppercase tracking-tight mt-2">
                {loan.title}
              </h3>
              <p className="text-xs font-bold text-slate-500 mt-0.5">
                Vencimiento pactado:{' '}
                <span className="text-slate-900 font-black">{cuota.dueDate}</span>
                {dynamicDaysLate > 0 && (
                  <span className="ml-2 text-red-700 font-black">
                    (+{dynamicDaysLate} días de atraso)
                  </span>
                )}
              </p>
              {alreadyPaid > 0 && (
                <p className="text-[11px] font-black text-orange-800 bg-orange-50 border border-orange-700 px-2 py-1 mt-2 inline-block">
                  Ya abonado en esta cuota: {formatMoney(alreadyPaid, loan.currency)} •
                  Saldo faltante: {formatMoney(fullCuotaDue, loan.currency)}
                </p>
              )}
            </div>

            {/* Fecha real de pago */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-700 block mb-1">
                  Fecha Real de Pago
                </label>
                <input
                  type="date"
                  value={dateIso}
                  onChange={(e) => setDateIso(e.target.value)}
                  className="w-full text-xs font-bold p-2 border-2 border-slate-900 bg-white"
                />
              </div>
              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-700 block mb-1">
                  Método
                </label>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value as any)}
                  className="w-full text-xs font-bold p-2 border-2 border-slate-900 bg-white"
                >
                  <option value="yape">Yape / Plin</option>
                  <option value="transfer">Transferencia BCP</option>
                  <option value="cash">Efectivo / Agente</option>
                  <option value="card">Tarjeta Débito/Crédito</option>
                </select>
              </div>
            </div>

            {/* Payment Type */}
            <div>
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-700 block mb-1.5">
                ¿Qué está pagando el cliente?
              </label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  {
                    id: 'PAGO_CUOTA',
                    label: alreadyPaid > 0 ? 'Completar Saldo' : 'Cuota Completa',
                    sub: formatMoney(fullCuotaDue, loan.currency),
                  },
                  {
                    id: 'PAGO_PARCIAL',
                    label: 'Pago Parcial',
                    sub: 'Faltante al final + int.',
                  },
                  {
                    id: 'SOLO_INTERES',
                    label: 'Solo Interés',
                    sub: formatMoney(soloInteresDue, loan.currency),
                  },
                  {
                    id: 'CANCELACION_TOTAL',
                    label: 'Liquidar Todo',
                    sub: formatMoney(cancelacionDue, loan.currency),
                  },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectType(opt.id as PaymentEventType)}
                    className={`p-2.5 border-2 border-slate-900 text-left transition-all cursor-pointer ${
                      paymentType === opt.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-white text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    <p className="text-[11px] font-black uppercase">{opt.label}</p>
                    <p
                      className={`text-[10px] font-mono font-bold ${
                        paymentType === opt.id ? 'text-amber-300' : 'text-slate-500'
                      }`}
                    >
                      {opt.sub}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {paymentType === 'SOLO_INTERES' && loan.terms && (
              <div className="bg-indigo-50 border-2 border-indigo-900 p-2.5 text-[11px] font-bold text-indigo-900">
                Política activa:{' '}
                {loan.terms.delayPolicy === 'EXTENDER_PLAZO'
                  ? 'El capital se mantiene intacto y se extiende el plazo +1 mes automáticamente.'
                  : 'El capital no amortizado se redistribuye dentro del plazo original.'}
              </div>
            )}

            {paymentType === 'PAGO_PARCIAL' && (
              <div className="space-y-2.5 bg-orange-50 border-2 border-orange-900 p-3">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-orange-900 block mb-1">
                    Monto del Abono Parcial ({loan.currency})
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={fullCuotaDue}
                    step={0.01}
                    value={customAmount}
                    onChange={(e) => setCustomAmount(Number(e.target.value))}
                    className="w-full text-sm font-mono font-black p-2.5 border-2 border-slate-900 bg-white"
                  />
                </div>
                {projectedShortfall > 0 && (
                  <div className="text-[11px] font-bold text-orange-950 space-y-1 border-t border-orange-300 pt-2">
                    <p className="flex justify-between">
                      <span>Pago faltante de esta cuota:</span>
                      <span className="font-mono font-black">
                        {formatMoney(projectedShortfall, loan.currency)}
                      </span>
                    </p>
                    <p className="flex justify-between">
                      <span>
                        Tasa faltante: <strong className="text-red-700">{round2(monthlyRate * 100)}%/mes</strong>{' '}
                        <span className="text-slate-600">(orig. {round2(originalMonthlyRate * 100)}%)</span> × {monthsUntilEnd}m:
                      </span>
                      <span className="font-mono font-black text-red-700">
                        +{formatMoney(projectedDeferredInterest, loan.currency)}
                      </span>
                    </p>
                    <p className="text-[10px] font-bold text-orange-900">
                      Si pasa del {nextMonthDueDate || 'siguiente mes'}, la diferencia pasa al cierre.
                    </p>
                    <p className="flex justify-between border-t border-orange-300 pt-1 font-black">
                      <span>Se paga al final del proceso:</span>
                      <span className="font-mono text-red-800">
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
            <div className="bg-slate-900 text-white p-4 border-2 border-slate-900 space-y-2 text-xs">
              <div className="flex justify-between items-center border-b border-slate-700 pb-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Total a Registrar Hoy
                </span>
                <span className="text-xl font-mono font-black text-white">
                  {formatMoney(effectiveAmount, loan.currency)}
                </span>
              </div>
              <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">
                Distribución automática (Mora → Interés → Seguro → Capital)
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono">
                <div>
                  <span className="text-slate-400 block text-[9px] uppercase font-sans">Mora</span>
                  <span className="font-black text-red-400">
                    {formatMoney(previewAllocation.lateFee, loan.currency)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[9px] uppercase font-sans">Interés</span>
                  <span className="font-black text-emerald-400">
                    {formatMoney(previewAllocation.interest, loan.currency)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[9px] uppercase font-sans">Seguro</span>
                  <span className="font-black text-slate-200">
                    {formatMoney(previewAllocation.insurance, loan.currency)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[9px] uppercase font-sans">Capital</span>
                  <span className="font-black text-indigo-300">
                    {formatMoney(previewAllocation.capital, loan.currency)}
                  </span>
                </div>
              </div>
            </div>

            <div>
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-700 block mb-1">
                Observación (opcional)
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ej. Abono parcial, saldo queda para el cierre"
                className="w-full text-xs font-bold p-2 border-2 border-slate-900 bg-white"
              />
            </div>

            <button
              type="submit"
              disabled={isProcessing || effectiveAmount <= 0}
              id="btn-confirm-payment-modal"
              className="w-full bg-indigo-600 border-2 border-indigo-600 text-white py-3 text-xs font-black tracking-widest uppercase hover:bg-indigo-700 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[18px]">check_circle</span>
              {isProcessing
                ? 'Registrando...'
                : `CONFIRMAR ${formatMoney(effectiveAmount, loan.currency)}`}
            </button>
          </form>
        ) : (
          <div className="text-center py-4">
            <div className="w-16 h-16 bg-emerald-100 border-2 border-emerald-900 text-emerald-900 flex items-center justify-center mx-auto mb-3">
              <span className="material-symbols-outlined text-[36px]">task_alt</span>
            </div>
            <h3 className="text-xl font-black text-slate-900 uppercase tracking-tight">
              ¡Pago Registrado!
            </h3>
            <p className="text-xs font-bold text-slate-500 mt-1">
              {txDetails?.typeLabel} — Cuota #{cuota.number} (
              {formatMoney(txDetails?.amountPaid || 0, loan.currency)})
            </p>
            <div className="bg-slate-100 p-4 border-2 border-slate-900 my-4 text-left text-xs space-y-1.5">
              <p className="flex justify-between">
                <span className="text-slate-500 font-bold uppercase text-[10px]">Transacción:</span>
                <span className="font-mono font-black">{txDetails?.txId}</span>
              </p>
              <p className="flex justify-between">
                <span className="text-slate-500 font-bold uppercase text-[10px]">Recibo:</span>
                <span className="font-mono font-black">{txDetails?.receiptNo}</span>
              </p>
            </div>
            <button
              onClick={onClose}
              id="btn-close-success-modal"
              className="w-full bg-slate-900 border-2 border-slate-900 text-white py-3 text-xs font-black uppercase tracking-widest hover:bg-indigo-600 transition-all cursor-pointer"
            >
              VOLVER AL CRONOGRAMA
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

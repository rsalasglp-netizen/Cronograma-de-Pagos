import React, { useState } from 'react';
import { Cuota, Loan } from '../types';
import { formatMoney } from '../domain/loanEngine';
import { LoanHeroCard } from '../components/LoanHeroCard';
import { NextPaymentCard } from '../components/NextPaymentCard';
import { CuotasTable } from '../components/CuotasTable';
import { AmortizationBanner } from '../components/AmortizationBanner';

interface ScheduleViewProps {
  loan: Loan;
  onPayCuota: (cuota: Cuota) => void;
  onViewReceipt: (cuota: Cuota) => void;
  onDownloadPdf: () => void;
  onMoreInfo: () => void;
  onSimulate: () => void;
  onChangeAsOfDate: (dateIso: string) => void;
  onChangeShortfallRate: (rateMonthly: number) => void;
  onChangeTermMonths: (months: number) => void;
  onResetEvents: () => void;
  isLiveConnected?: boolean;
  onGoToCalculator?: () => void;
  onRequestExtorno?: (loan: Loan) => void;
  onRequestEdit?: (loan: Loan) => void;
}

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  loan,
  onPayCuota,
  onViewReceipt,
  onDownloadPdf,
  onMoreInfo,
  onSimulate,
  onChangeAsOfDate,
  onChangeShortfallRate,
  onChangeTermMonths,
  onResetEvents,
  isLiveConnected,
  onGoToCalculator,
  onRequestExtorno,
  onRequestEdit,
}) => {
  const [showControls, setShowControls] = useState(false);
  const overdueCount = loan.cuotas.filter((c) => c.status === 'VENCIDO').length;
  const extensionCount = loan.cuotas.filter((c) => c.isExtension).length;

  return (
    <div className="space-y-6">
      {/* Hero First: Loan Summary + Next Payment Action */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8">
          <LoanHeroCard loan={loan} />
        </div>
        <div className="lg:col-span-4 flex flex-col">
          <NextPaymentCard loan={loan} onPayNow={onPayCuota} />
        </div>
      </div>

      {/* Compact Utility Bar (Live sync + Collapsible Date/Term/Rate settings) */}
      {(loan.terms || isLiveConnected) && (
        <div className="surface-card overflow-hidden">
          <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              {isLiveConnected && onGoToCalculator && (
                <button
                  type="button"
                  onClick={onGoToCalculator}
                  className="inline-flex items-center gap-1.5 text-emerald-700 hover:text-emerald-800 font-semibold cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">sync</span>
                  Conectado al simulador · Editar
                </button>
              )}

              {loan.terms && (
                <span className="text-slate-500">
                  {isLiveConnected && <span className="mr-3 text-slate-300">|</span>}
                  Corte:{' '}
                  <strong className="text-slate-700 font-medium">
                    {loan.asOfDate || loan.terms.firstDueDate}
                  </strong>{' '}
                  · Plazo <strong className="text-slate-700 font-medium">{loan.terms.termMonths}m</strong>
                  {overdueCount > 0 ? (
                    <span className="ml-2 text-rose-600 font-semibold">
                      · {overdueCount} vencida{overdueCount > 1 ? 's' : ''}
                    </span>
                  ) : (
                    <span className="ml-2 text-emerald-700 font-medium">· Al día</span>
                  )}
                  {extensionCount > 0 && (
                    <span className="ml-2 text-blue-600 font-medium">
                      · +{extensionCount}m ext.
                    </span>
                  )}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {loan.terms && onRequestEdit && (
                <button
                  type="button"
                  onClick={() => onRequestEdit(loan)}
                  className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-xl border border-blue-200 bg-blue-50/70 text-blue-700 hover:bg-blue-600 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[15px]">edit</span>
                  Editar préstamo
                </button>
              )}
              {!isLiveConnected && onRequestExtorno && (
                <button
                  type="button"
                  onClick={() => onRequestExtorno(loan)}
                  className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-600 hover:text-white transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[15px]">undo</span>
                  Extornar crédito
                </button>
              )}
              {(loan.events?.length || 0) > 0 && (
                <button
                  type="button"
                  onClick={onResetEvents}
                  className="text-xs font-semibold px-3 py-1.5 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                >
                  Reiniciar pagos
                </button>
              )}
              {loan.terms && (
                <button
                  type="button"
                  onClick={() => setShowControls((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100/90 hover:bg-slate-200/70 text-slate-700 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[16px]">tune</span>
                  {showControls ? 'Ocultar ajustes' : 'Ajustar fecha / plazo'}
                </button>
              )}
            </div>
          </div>

          {showControls && loan.terms && (
            <div className="px-5 py-4 border-t border-slate-100 bg-slate-50/50 flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-medium text-slate-600">Fecha de corte:</span>
                <input
                  type="date"
                  value={loan.asOfDate || loan.terms.firstDueDate}
                  onChange={(e) => onChangeAsOfDate(e.target.value)}
                  aria-label="Fecha de corte"
                  className="text-xs font-medium text-slate-800 px-3 py-1.5 rounded-xl border border-slate-200 bg-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span className="font-medium text-slate-600">Plazo:</span>
                <div className="flex items-center rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <button
                    type="button"
                    onClick={() => onChangeTermMonths((loan.terms?.termMonths || 1) - 1)}
                    className="px-2.5 py-1 hover:bg-slate-100 font-bold text-slate-600 cursor-pointer"
                    title="Reducir 1 mes"
                  >
                    −
                  </button>
                  <span className="font-mono font-semibold px-2.5 tabular-nums">
                    {loan.terms.termMonths}m
                  </span>
                  <button
                    type="button"
                    onClick={() => onChangeTermMonths((loan.terms?.termMonths || 1) + 1)}
                    className="px-2.5 py-1 hover:bg-slate-100 font-bold text-slate-600 cursor-pointer"
                    title="Aumentar 1 mes"
                  >
                    +
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs">
                <span className="font-medium text-slate-600">Int. faltante (%/mes):</span>
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  value={loan.terms.shortfallRateMonthly ?? loan.terms.rate}
                  onChange={(e) => onChangeShortfallRate(Number(e.target.value))}
                  className="w-16 text-xs font-mono font-semibold bg-white border border-slate-200 rounded-xl px-2 py-1.5 text-center text-amber-800 focus:border-blue-500 focus:outline-none tabular-nums"
                />
              </label>
            </div>
          )}
        </div>
      )}

      {/* Final Settlement Summary for Partial-Payment Shortfalls */}
      {loan.finalSettlement &&
        (loan.finalSettlement.items.length > 0 || loan.finalSettlement.pendingItems.length > 0) && (
          <div className="space-y-4">
            {loan.finalSettlement.items.length > 0 && (
              <div className="rounded-2xl bg-amber-50/80 border border-amber-200 p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-amber-200/80">
                  <div>
                    <p className="text-xs font-semibold text-amber-800">
                      Trasladado al cierre · {loan.finalSettlement.dueDate}
                    </p>
                    <h3 className="text-sm font-bold text-slate-900 mt-0.5">
                      Diferencia de pagos parciales + interés diferenciado
                    </h3>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-xs text-amber-800">Total extra al cierre</p>
                    <p className="text-xl font-mono font-bold text-rose-700 tabular-nums">
                      {formatMoney(loan.finalSettlement.totalToPayAtEnd, loan.currency)}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  {loan.finalSettlement.items.map((item) => (
                    <div
                      key={item.cuotaNumber}
                      className="bg-white/90 rounded-xl border border-amber-200/80 p-3.5 space-y-1"
                    >
                      <p className="text-xs font-medium text-slate-500">
                        Cuota #{item.cuotaNumber} · {item.dueDate}
                      </p>
                      <p className="font-mono font-bold text-slate-900 tabular-nums">
                        Diferencia: {formatMoney(item.shortfallAmount, loan.currency)}
                      </p>
                      <p className="text-xs font-medium text-rose-700 tabular-nums">
                        +{formatMoney(item.generatedInterest, loan.currency)} interés (
                        {item.ratePercentMonthly}%/mes × {item.monthsUntilEnd}m)
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {loan.finalSettlement.pendingItems.length > 0 && (
              <div className="rounded-2xl bg-orange-50/70 border border-orange-200 p-4 space-y-2.5">
                <p className="text-xs font-semibold text-orange-900">
                  Pagos parciales en plazo (vista previa si pasa el mes)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {loan.finalSettlement.pendingItems.map((item) => (
                    <div
                      key={item.cuotaNumber}
                      className="bg-white/90 rounded-xl border border-orange-200/80 p-3 text-slate-700 leading-relaxed"
                    >
                      <span className="font-semibold text-slate-900">Cuota #{item.cuotaNumber}:</span>{' '}
                      falta <strong className="font-mono tabular-nums">{formatMoney(item.shortfallAmount, loan.currency)}</strong>.
                      Si no se completa antes del <strong>{item.transferDate}</strong>, sumará{' '}
                      <strong className="font-mono text-rose-700 tabular-nums">
                        +{formatMoney(item.generatedInterest, loan.currency)}
                      </strong>{' '}
                      ({item.ratePercentMonthly}%/mes × {item.monthsUntilEnd}m).
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

      {/* Cuotas Detail Schedule Table */}
      <CuotasTable
        loan={loan}
        onPayCuota={onPayCuota}
        onViewReceipt={onViewReceipt}
        onDownloadPdf={onDownloadPdf}
      />

      {/* Amortization Guidance Banner */}
      <AmortizationBanner onMoreInfo={onMoreInfo} onSimulate={onSimulate} />
    </div>
  );
};

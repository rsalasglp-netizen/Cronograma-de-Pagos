import React from 'react';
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
}) => {
  const overdueCount = loan.cuotas.filter((c) => c.status === 'VENCIDO').length;
  const extensionCount = loan.cuotas.filter((c) => c.isExtension).length;

  return (
    <div className="space-y-6">
      {/* Live Sync Notice */}
      {isLiveConnected && (
        <div className="rounded-2xl bg-emerald-50/80 border border-emerald-200/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs font-semibold text-emerald-900">
            <span className="material-symbols-outlined text-emerald-600 text-[18px]">
              sync
            </span>
            <span>Sincronizado en vivo con tu calculadora principal</span>
          </div>
          {onGoToCalculator && (
            <button
              type="button"
              onClick={onGoToCalculator}
              className="px-3 py-1.5 rounded-lg border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              Editar en simulador
            </button>
          )}
        </div>
      )}

      {/* Control Bar: Fecha de corte, Plazo, Tasa faltante */}
      {loan.terms && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] px-5 py-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]">event</span>
            </div>
            <div className="text-xs">
              <p className="font-semibold text-slate-900">
                Fecha de corte y prueba de retrasos
              </p>
              <p className="text-slate-500 mt-0.5">
                {overdueCount > 0 ? (
                  <span className="text-rose-600 font-semibold">
                    {overdueCount} {overdueCount === 1 ? 'cuota vencida' : 'cuotas vencidas'}
                  </span>
                ) : (
                  <span className="text-emerald-700 font-medium">Sin cuotas vencidas</span>
                )}
                {extensionCount > 0 && (
                  <span className="ml-2 text-blue-600 font-medium">
                    · +{extensionCount} mes extendido
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Term Stepper */}
            <div className="flex items-center gap-1.5 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
              <span className="font-medium text-slate-500">Plazo:</span>
              <button
                type="button"
                onClick={() => onChangeTermMonths((loan.terms?.termMonths || 1) - 1)}
                className="w-6 h-6 rounded-lg bg-white border border-slate-200 hover:bg-slate-900 hover:text-white hover:border-slate-900 transition-colors cursor-pointer font-semibold flex items-center justify-center"
                title="Reducir 1 mes"
              >
                −
              </button>
              <span className="font-mono font-semibold px-1.5 min-w-[2.4rem] text-center tabular-nums">
                {loan.terms.termMonths}m
              </span>
              <button
                type="button"
                onClick={() => onChangeTermMonths((loan.terms?.termMonths || 1) + 1)}
                className="w-6 h-6 rounded-lg bg-white border border-slate-200 hover:bg-slate-900 hover:text-white hover:border-slate-900 transition-colors cursor-pointer font-semibold flex items-center justify-center"
                title="Aumentar 1 mes"
              >
                +
              </button>
            </div>

            {/* Shortfall rate */}
            <label className="flex items-center gap-2 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
              <span className="font-medium text-slate-500 whitespace-nowrap">
                Int. faltante %/mes:
              </span>
              <input
                type="number"
                min={0}
                step={0.5}
                value={loan.terms.shortfallRateMonthly ?? loan.terms.rate}
                onChange={(e) => onChangeShortfallRate(Number(e.target.value))}
                className="w-14 text-xs font-mono font-semibold bg-white border border-slate-200 rounded-lg px-1.5 py-1 text-center text-amber-800 focus:border-blue-500 focus:outline-none tabular-nums"
              />
            </label>

            {/* As-Of Date */}
            <input
              type="date"
              value={loan.asOfDate || loan.terms.firstDueDate}
              onChange={(e) => onChangeAsOfDate(e.target.value)}
              aria-label="Fecha de corte"
              className="text-xs font-medium text-slate-800 px-3 py-2 rounded-xl border border-slate-200 bg-white focus:border-blue-500 focus:outline-none"
            />

            {(loan.events?.length || 0) > 0 && (
              <button
                type="button"
                onClick={onResetEvents}
                className="text-xs font-semibold px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition-colors cursor-pointer whitespace-nowrap"
                title="Limpiar pagos registrados"
              >
                Reiniciar pagos
              </button>
            )}
          </div>
        </div>
      )}

      {/* Top Grid: Loan Overview + Next Payment Action */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8">
          <LoanHeroCard loan={loan} />
        </div>
        <div className="lg:col-span-4 flex flex-col">
          <NextPaymentCard loan={loan} onPayNow={onPayCuota} />
        </div>
      </div>

      {/* Final Settlement Summary for Partial-Payment Shortfalls */}
      {loan.finalSettlement &&
        (loan.finalSettlement.items.length > 0 || loan.finalSettlement.pendingItems.length > 0) && (
          <div className="space-y-4">
            {loan.finalSettlement.items.length > 0 && (
              <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-amber-200/80">
                  <div>
                    <p className="text-xs font-semibold text-amber-800">
                      Trasladado al cierre · {loan.finalSettlement.dueDate}
                    </p>
                    <h3 className="text-sm font-bold text-slate-900 mt-0.5">
                      Diferencia de pagos parciales que pasaron el mes + interés diferenciado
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
                        {item.ratePercentMonthly}%/mes vs {item.originalRatePercentMonthly}% orig. ×{' '}
                        {item.monthsUntilEnd}m)
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Pasó del mes el {item.transferDate}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {loan.finalSettlement.pendingItems.length > 0 && (
              <div className="rounded-2xl bg-orange-50/70 border border-orange-200 p-4 space-y-2.5">
                <p className="text-xs font-semibold text-orange-900">
                  Pagos parciales aún dentro del mes (vista previa si pasa el mes)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {loan.finalSettlement.pendingItems.map((item) => (
                    <div
                      key={item.cuotaNumber}
                      className="bg-white/90 rounded-xl border border-orange-200/80 p-3 text-slate-700 leading-relaxed"
                    >
                      <span className="font-semibold text-slate-900">Cuota #{item.cuotaNumber}:</span>{' '}
                      falta <strong className="font-mono tabular-nums">{formatMoney(item.shortfallAmount, loan.currency)}</strong>.
                      Si no se completa antes del <strong>{item.transferDate}</strong>, pasará al cierre con tasa{' '}
                      <strong className="text-rose-700">{item.ratePercentMonthly}%/mes</strong>{' '}
                      (original {item.originalRatePercentMonthly}%/mes):{' '}
                      <strong className="font-mono text-rose-700 tabular-nums">
                        +{formatMoney(item.generatedInterest, loan.currency)}
                      </strong>{' '}
                      por {item.monthsUntilEnd}m.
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

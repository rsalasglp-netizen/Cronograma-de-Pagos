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
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Live Sync Banner when viewing the calculator-connected loan */}
      {isLiveConnected && (
        <div className="bg-emerald-50 border-2 border-emerald-900 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-black text-emerald-950 uppercase">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" />
            Sincronizado en vivo con la Calculadora principal
          </div>
          {onGoToCalculator && (
            <button
              type="button"
              onClick={onGoToCalculator}
              className="px-2.5 py-1 border-2 border-emerald-900 bg-white text-emerald-950 hover:bg-emerald-900 hover:text-white text-[10px] font-black uppercase cursor-pointer"
            >
              Modificar en Calculadora
            </button>
          )}
        </div>
      )}

      {/* Delay / As-Of Date Control Bar */}
      {loan.terms && (
        <div className="bg-amber-50 border-2 border-slate-900 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-amber-900 text-[20px]">event</span>
            <div className="text-xs">
              <span className="font-black uppercase text-slate-900">Fecha de Corte (Prueba de Retrasos):</span>
              <span className="ml-2 font-bold text-slate-600">
                {overdueCount > 0 ? (
                  <span className="text-red-700 font-black">
                    {overdueCount} {overdueCount === 1 ? 'cuota vencida' : 'cuotas vencidas'}
                  </span>
                ) : (
                  <span className="text-emerald-800 font-bold">Sin cuotas vencidas</span>
                )}
                {extensionCount > 0 && (
                  <span className="ml-2 text-indigo-700 font-black">
                    (+{extensionCount} mes extendido)
                  </span>
                )}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 text-[10px] font-black uppercase text-indigo-950 bg-indigo-50 border-2 border-slate-900 px-2 py-1">
              <span>Plazo:</span>
              <button
                type="button"
                onClick={() => onChangeTermMonths((loan.terms?.termMonths || 1) - 1)}
                className="px-1.5 bg-white border border-slate-900 hover:bg-slate-900 hover:text-white cursor-pointer"
                title="Reducir 1 mes"
              >
                −
              </button>
              <span className="font-mono font-black px-1 min-w-[2.2rem] text-center">
                {loan.terms.termMonths}m
              </span>
              <button
                type="button"
                onClick={() => onChangeTermMonths((loan.terms?.termMonths || 1) + 1)}
                className="px-1.5 bg-white border border-slate-900 hover:bg-slate-900 hover:text-white cursor-pointer"
                title="Aumentar 1 mes"
              >
                +
              </button>
            </div>
            <label className="flex items-center gap-1.5 text-[10px] font-black uppercase text-orange-950 bg-orange-100 border-2 border-slate-900 px-2 py-1">
              <span>Int. faltante %/mes:</span>
              <input
                type="number"
                min={0}
                step={0.5}
                value={loan.terms.shortfallRateMonthly ?? loan.terms.rate}
                onChange={(e) => onChangeShortfallRate(Number(e.target.value))}
                className="w-14 text-xs font-mono font-black bg-white border border-slate-900 px-1 py-0.5 text-center"
              />
            </label>
            <input
              type="date"
              value={loan.asOfDate || loan.terms.firstDueDate}
              onChange={(e) => onChangeAsOfDate(e.target.value)}
              className="text-xs font-bold p-1.5 border-2 border-slate-900 bg-white"
            />
            {(loan.events?.length || 0) > 0 && (
              <button
                type="button"
                onClick={onResetEvents}
                className="text-[10px] font-black uppercase px-2.5 py-1.5 border-2 border-slate-900 bg-white hover:bg-slate-900 hover:text-white cursor-pointer"
                title="Limpiar pagos registrados"
              >
                Reiniciar pagos
              </button>
            )}
          </div>
        </div>
      )}

      {/* Bento Layout Top Section: Hero Card + Quick Action Card */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        {/* Main Summary Card (8 Cols on MD) */}
        <div className="md:col-span-8">
          <LoanHeroCard loan={loan} />
        </div>

        {/* Next Payment Sidebar Card (4 Cols on MD) */}
        <div className="md:col-span-4 flex flex-col">
          <NextPaymentCard loan={loan} onPayNow={onPayCuota} />
        </div>
      </div>

      {/* Final Settlement Summary for Partial-Payment Shortfalls */}
      {loan.finalSettlement &&
        (loan.finalSettlement.items.length > 0 || loan.finalSettlement.pendingItems.length > 0) && (
          <div className="space-y-3">
            {loan.finalSettlement.items.length > 0 && (
              <div className="bg-orange-50 border-2 border-slate-900 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b-2 border-orange-900/30 pb-2">
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 bg-orange-300 border border-orange-950 text-orange-950">
                      Trasladado al Cierre ({loan.finalSettlement.dueDate})
                    </span>
                    <h3 className="text-sm font-black text-slate-900 uppercase mt-1">
                      Diferencia de Pagos Parciales que Pasaron el Mes + Interés Diferenciado
                    </h3>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-[10px] font-bold uppercase text-orange-900">
                      Total extra a pagar al final
                    </p>
                    <p className="text-xl font-mono font-black text-red-700">
                      {formatMoney(loan.finalSettlement.totalToPayAtEnd, loan.currency)}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  {loan.finalSettlement.items.map((item) => (
                    <div
                      key={item.cuotaNumber}
                      className="bg-white border-2 border-slate-900 p-2.5 space-y-0.5"
                    >
                      <p className="text-[10px] font-black uppercase text-slate-500">
                        Cuota #{item.cuotaNumber} ({item.dueDate})
                      </p>
                      <p className="font-mono font-black text-slate-900">
                        Diferencia: {formatMoney(item.shortfallAmount, loan.currency)}
                      </p>
                      <p className="text-[10px] font-bold text-red-700">
                        +{formatMoney(item.generatedInterest, loan.currency)} interés (
                        {item.ratePercentMonthly}%/mes vs {item.originalRatePercentMonthly}% orig. ×{' '}
                        {item.monthsUntilEnd}m)
                      </p>
                      <p className="text-[9px] font-bold text-slate-500 uppercase">
                        Pasó del mes el {item.transferDate}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {loan.finalSettlement.pendingItems.length > 0 && (
              <div className="bg-amber-50 border-2 border-amber-900 p-3 space-y-2">
                <p className="text-[11px] font-black uppercase text-amber-950">
                  Pagos Parciales Aún Dentro del Mes (Vista Previa si Pasa el Mes)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {loan.finalSettlement.pendingItems.map((item) => (
                    <div
                      key={item.cuotaNumber}
                      className="bg-white border border-amber-900 p-2.5 text-[11px] font-bold text-slate-800"
                    >
                      <span className="font-black text-slate-900">Cuota #{item.cuotaNumber}:</span>{' '}
                      falta <strong className="font-mono">{formatMoney(item.shortfallAmount, loan.currency)}</strong>.
                      Si no se completa antes del <strong>{item.transferDate}</strong>, pasará al cierre con tasa{' '}
                      <strong className="text-red-700">{item.ratePercentMonthly}%/mes</strong>{' '}
                      (original {item.originalRatePercentMonthly}%/mes):{' '}
                      <strong className="font-mono text-red-700">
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

import React from 'react';

interface AmortizationBannerProps {
  onMoreInfo: () => void;
  onSimulate: () => void;
}

export const AmortizationBanner: React.FC<AmortizationBannerProps> = ({
  onMoreInfo,
  onSimulate,
}) => {
  return (
    <section>
      <div className="bg-blue-50/70 border border-blue-200/70 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-start gap-4 flex-1">
          <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[20px]">savings</span>
          </div>
          <div>
            <h4 className="text-base font-bold text-slate-900">
              ¿Sabías que puedes adelantar cuotas?
            </h4>
            <p className="text-sm text-slate-600 mt-1 leading-relaxed">
              Realizar pagos extraordinarios reduce el capital pendiente y disminuye los intereses de las cuotas futuras.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 w-full md:w-auto shrink-0">
          <button
            onClick={onMoreInfo}
            id="btn-more-info-banner"
            className="flex-1 md:flex-none px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:text-slate-900 hover:bg-slate-50 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            Más información
          </button>
          <button
            onClick={onSimulate}
            id="btn-simulate-banner"
            className="flex-1 md:flex-none px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shadow-xs"
          >
            Simular adelanto
          </button>
        </div>
      </div>
    </section>
  );
};

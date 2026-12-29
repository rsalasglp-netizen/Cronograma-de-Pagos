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
    <section className="mt-8 mb-6">
      <div className="bg-white p-6 border-2 border-slate-900 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex-1">
          <h4 className="text-lg font-black text-slate-900 uppercase tracking-tight mb-1">
            ¿Sabías que puedes adelantar cuotas?
          </h4>
          <p className="text-xs font-bold text-slate-400 leading-relaxed">
            Realizar pagos extraordinarios reduce el capital total y los intereses generados en
            las cuotas futuras de tu crédito automotriz.
          </p>
        </div>

        <div className="flex gap-3 w-full md:w-auto">
          <button
            onClick={onMoreInfo}
            id="btn-more-info-banner"
            className="flex-1 md:flex-none border-2 border-slate-900 text-slate-900 px-5 py-3 text-[10px] font-black uppercase tracking-widest hover:bg-slate-900 hover:text-white transition-all cursor-pointer text-center"
          >
            MÁS INFO
          </button>
          <button
            onClick={onSimulate}
            id="btn-simulate-banner"
            className="flex-1 md:flex-none border-2 border-slate-900 bg-slate-900 text-white px-5 py-3 text-[10px] font-black uppercase tracking-widest hover:bg-indigo-600 hover:border-indigo-600 transition-all cursor-pointer text-center"
          >
            SIMULAR PAGO
          </button>
        </div>
      </div>
    </section>
  );
};


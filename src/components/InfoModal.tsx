import React from 'react';

interface InfoModalProps {
  onClose: () => void;
  onOpenSimulate: () => void;
}

export const InfoModal: React.FC<InfoModalProps> = ({ onClose, onOpenSimulate }) => {
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-xl text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[20px] block">close</span>
        </button>

        <div className="flex items-center gap-3 mb-3 pr-8">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]">insights</span>
          </div>
          <h3 className="text-base font-bold text-slate-900">
            Adelanto de cuotas y pagos extraordinarios
          </h3>
        </div>

        <p className="text-sm text-slate-600 leading-relaxed mb-5">
          Realizar un pago por encima del monto mensual obligatorio amortiza directamente el capital principal de tu crédito, reduciendo los intereses futuros. Puedes elegir entre dos modalidades:
        </p>

        <div className="space-y-3 mb-6">
          <div className="rounded-xl bg-slate-50/80 border border-slate-200/80 p-4">
            <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-1">
              <span className="material-symbols-outlined text-[18px] text-emerald-600">
                trending_down
              </span>
              1. Reducción de cuota mensual
            </h4>
            <p className="text-xs text-slate-600 leading-relaxed">
              Mantiene el mismo plazo (número de meses) de tu préstamo, pero disminuye el valor de la cuota a pagar en todos los meses siguientes.
            </p>
          </div>

          <div className="rounded-xl bg-slate-50/80 border border-slate-200/80 p-4">
            <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-1">
              <span className="material-symbols-outlined text-[18px] text-blue-600">
                hourglass_bottom
              </span>
              2. Reducción de plazo
            </h4>
            <p className="text-xs text-slate-600 leading-relaxed">
              Mantienes el monto de cuota mensual actual, pero eliminas las últimas cuotas del cronograma para terminar de pagar tu crédito antes.
            </p>
          </div>
        </div>

        <div className="flex gap-2.5">
          <button
            onClick={onClose}
            className="flex-1 border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
          >
            Entendido
          </button>
          <button
            onClick={() => {
              onClose();
              onOpenSimulate();
            }}
            id="btn-simulate-from-info"
            className="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer shadow-xs"
          >
            Ir al simulador
          </button>
        </div>
      </div>
    </div>
  );
};

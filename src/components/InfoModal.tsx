import React from 'react';

interface InfoModalProps {
  onClose: () => void;
  onOpenSimulate: () => void;
}

export const InfoModal: React.FC<InfoModalProps> = ({ onClose, onOpenSimulate }) => {
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border-2 border-slate-900 max-w-lg w-full p-6 relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-900 border-2 border-slate-900 p-1 hover:bg-slate-900 hover:text-white transition-all cursor-pointer font-bold"
        >
          <span className="material-symbols-outlined text-[18px] block">close</span>
        </button>

        <div className="flex items-center gap-2 mb-3">
          <span className="material-symbols-outlined text-slate-900 text-[28px]">
            insights
          </span>
          <h3 className="text-base font-black text-slate-900 uppercase tracking-tight">
            Adelanto de Cuotas y Pagos Extraordinarios
          </h3>
        </div>

        <p className="text-xs font-bold text-slate-500 leading-relaxed mb-4">
          Realizar un pago por encima del monto mensual obligatorio amortiza directamente el
          capital principal de tu crédito, reduciendo los intereses futuros. Puedes elegir entre dos
          modalidades:
        </p>

        <div className="space-y-3 mb-6">
          <div className="bg-slate-100 p-4 border-2 border-slate-900">
            <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5 mb-1">
              <span className="material-symbols-outlined text-[18px] text-emerald-600">
                trending_down
              </span>
              1. Reducción de Cuota Mensual
            </h4>
            <p className="text-xs font-medium text-slate-500 leading-normal">
              Mantiene el mismo plazo (número de meses) de tu préstamo, pero disminuye el valor
              de la cuota a pagar todos los meses siguientes.
            </p>
          </div>

          <div className="bg-slate-100 p-4 border-2 border-slate-900">
            <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5 mb-1">
              <span className="material-symbols-outlined text-[18px] text-indigo-600">
                hourglass_bottom
              </span>
              2. Reducción de Plazo / Tiempo
            </h4>
            <p className="text-xs font-medium text-slate-500 leading-normal">
              Mantienes el monto de cuota mensual actual, pero eliminas las últimas cuotas del
              cronograma, terminando de pagar tu crédito mucho antes.
            </p>
          </div>
        </div>

        <div className="flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 border-2 border-slate-900 bg-white text-slate-900 py-2.5 text-xs font-black uppercase tracking-widest hover:bg-slate-100 transition-all cursor-pointer"
          >
            Entendido
          </button>
          <button
            onClick={() => {
              onClose();
              onOpenSimulate();
            }}
            id="btn-simulate-from-info"
            className="flex-1 bg-indigo-600 border-2 border-indigo-600 text-white py-2.5 text-xs font-black uppercase tracking-widest hover:bg-indigo-700 transition-all cursor-pointer"
          >
            IR AL SIMULADOR
          </button>
        </div>
      </div>
    </div>
  );
};


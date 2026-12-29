import React, { useMemo, useState } from 'react';
import { Loan } from '../types';
import { formatMoney, round2 } from '../domain/loanEngine';

interface PieSlice {
  id: string;
  label: string;
  value: number;
  color: string;
  sublabel?: string;
  loanId?: string;
}

const PALETTE = ['#4f46e5', '#0f172a', '#059669', '#d97706', '#dc2626', '#0284c7', '#7c3aed'];

function describeArc(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startAngle: number,
  endAngle: number
): string {
  const clampEnd = Math.min(endAngle, startAngle + Math.PI * 1.9999);
  const largeArc = clampEnd - startAngle > Math.PI ? 1 : 0;

  const x1 = cx + outerR * Math.cos(startAngle);
  const y1 = cy + outerR * Math.sin(startAngle);
  const x2 = cx + outerR * Math.cos(clampEnd);
  const y2 = cy + outerR * Math.sin(clampEnd);
  const x3 = cx + innerR * Math.cos(clampEnd);
  const y3 = cy + innerR * Math.sin(clampEnd);
  const x4 = cx + innerR * Math.cos(startAngle);
  const y4 = cy + innerR * Math.sin(startAngle);

  return [
    `M ${x1} ${y1}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${x2} ${y2}`,
    `L ${x3} ${y3}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${x4} ${y4}`,
    'Z',
  ].join(' ');
}

interface DonutChartProps {
  slices: PieSlice[];
  centerLabel: string;
  centerValue: string;
  currency?: string;
  size?: number;
  onSelectSlice?: (slice: PieSlice) => void;
}

export const DonutChart: React.FC<DonutChartProps> = ({
  slices,
  centerLabel,
  centerValue,
  currency = 'S/',
  size = 200,
  onSelectSlice,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const validSlices = slices.filter((s) => s.value > 0.009);
  const total = validSlices.reduce((s, x) => s + x.value, 0);

  const cx = size / 2;
  const cy = size / 2;
  const outerR = size * 0.44;
  const innerR = size * 0.27;

  let currentAngle = -Math.PI / 2;
  const arcs = validSlices.map((s) => {
    const angleSpan = total > 0 ? (s.value / total) * Math.PI * 2 : 0;
    const start = currentAngle;
    const end = currentAngle + angleSpan;
    currentAngle = end;
    return { slice: s, start, end, pct: total > 0 ? round2((s.value / total) * 100) : 0 };
  });

  const active = arcs.find((a) => a.slice.id === hoveredId) || null;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-4">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-full">
          {arcs.length === 0 ? (
            <circle
              cx={cx}
              cy={cy}
              r={(outerR + innerR) / 2}
              fill="none"
              stroke="#e2e8f0"
              strokeWidth={outerR - innerR}
            />
          ) : (
            arcs.map(({ slice, start, end }) => {
              const isHover = hoveredId === slice.id;
              return (
                <path
                  key={slice.id}
                  d={describeArc(
                    cx,
                    cy,
                    isHover ? outerR + 6 : outerR,
                    innerR,
                    start,
                    end
                  )}
                  fill={slice.color}
                  stroke="#0f172a"
                  strokeWidth={isHover ? 2 : 1.2}
                  className={onSelectSlice ? 'cursor-pointer transition-all' : 'transition-all'}
                  onMouseEnter={() => setHoveredId(slice.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => onSelectSlice && onSelectSlice(slice)}
                />
              );
            })
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-4 text-center">
          <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">
            {active ? active.slice.label : centerLabel}
          </span>
          <span className="text-sm font-mono font-black text-slate-900 leading-tight mt-0.5">
            {active ? `${active.pct}%` : centerValue}
          </span>
        </div>
      </div>

      {/* Legend */}
      <div className="flex-1 w-full space-y-1.5 min-w-0">
        {arcs.length === 0 ? (
          <p className="text-xs font-bold text-slate-400">Sin datos para graficar.</p>
        ) : (
          arcs.map(({ slice, pct }) => (
            <button
              key={slice.id}
              type="button"
              onMouseEnter={() => setHoveredId(slice.id)}
              onMouseLeave={() => setHoveredId(null)}
              onClick={() => onSelectSlice && onSelectSlice(slice)}
              className={`w-full text-left px-2.5 py-1.5 border flex items-center justify-between gap-2 text-[11px] transition-all ${
                hoveredId === slice.id
                  ? 'border-slate-900 bg-slate-100'
                  : 'border-slate-200 bg-white hover:border-slate-900'
              } ${onSelectSlice ? 'cursor-pointer' : 'cursor-default'}`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <span
                  className="w-3 h-3 border border-slate-900 shrink-0"
                  style={{ backgroundColor: slice.color }}
                />
                <span className="font-bold text-slate-900 truncate">{slice.label}</span>
              </span>
              <span className="font-mono font-black text-slate-900 shrink-0">
                {formatMoney(slice.value, currency)}{' '}
                <span className="text-[10px] text-slate-500">({pct}%)</span>
              </span>
            </button>
          ))
        )}
      </div>
    </div>
  );
};

interface CreditZoomModalProps {
  loan: Loan;
  onClose: () => void;
  onOpenSchedule: (loanId: string) => void;
}

export const CreditZoomModal: React.FC<CreditZoomModalProps> = ({
  loan,
  onClose,
  onOpenSchedule,
}) => {
  const [selectedCuotaNumber, setSelectedCuotaNumber] = useState<number | null>(null);

  const paidCapital = round2(Math.max(0, loan.totalAmount - loan.remainingAmount));
  const totalInterest = round2(
    loan.totalInterest ?? loan.cuotas.reduce((s, c) => s + c.interest, 0)
  );
  const totalLate = round2(
    loan.totalLateFees ?? loan.cuotas.reduce((s, c) => s + (c.lateFee || 0), 0)
  );
  const totalShortfall = round2(loan.finalSettlement?.totalToPayAtEnd || 0);
  const pctPaid =
    loan.totalAmount > 0 ? Math.round((paidCapital / loan.totalAmount) * 100) : 0;

  const pieSlices: PieSlice[] = [
    { id: 'paid', label: 'Capital Pagado', value: paidCapital, color: '#059669' },
    { id: 'debt', label: 'Capital Pendiente', value: loan.remainingAmount, color: '#0f172a' },
    { id: 'interest', label: 'Interés Total', value: totalInterest, color: '#4f46e5' },
    { id: 'late', label: 'Mora Acumulada', value: totalLate, color: '#dc2626' },
    { id: 'shortfall', label: 'Faltantes Cierre', value: totalShortfall, color: '#ea580c' },
  ];

  const maxCuotaAmount = Math.max(1, ...loan.cuotas.map((c) => c.amount));
  const selectedCuota =
    loan.cuotas.find((c) => c.number === selectedCuotaNumber) || null;

  const statusColor = (status: string, isFinal?: boolean) => {
    if (isFinal) return '#ea580c';
    switch (status) {
      case 'PAGADO':
        return '#059669';
      case 'SOLO_INTERES':
        return '#4f46e5';
      case 'PARCIAL':
        return '#f97316';
      case 'VENCIDO':
        return '#dc2626';
      case 'PENDIENTE':
        return '#d97706';
      default:
        return '#94a3b8';
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border-2 border-slate-900 shadow-[8px_8px_0px_0px_#0f172a] max-w-3xl w-full max-h-[92vh] overflow-y-auto flex flex-col">
        {/* Header */}
        <div className="bg-slate-900 text-white p-5 border-b-2 border-slate-900 flex items-start justify-between gap-3 sticky top-0 z-10">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 bg-amber-300 text-slate-900">
                Zoom de Crédito
              </span>
              <span className="text-[10px] font-black uppercase text-slate-300">
                {loan.codeNumber} • {loan.category}
              </span>
            </div>
            <h3 className="text-xl font-black uppercase tracking-tight">{loan.title}</h3>
            <p className="text-xs font-bold text-slate-300 mt-0.5">
              {loan.annualRate}% mes ({loan.rateType}) • Próx. vencimiento: {loan.nextDueDate}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="border-2 border-white p-1 text-white hover:bg-white hover:text-slate-900 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px] block">close</span>
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Quick KPI strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="border-2 border-slate-900 p-3 bg-slate-50">
              <span className="text-[9px] font-black uppercase text-slate-400">Capital Inicial</span>
              <p className="font-mono font-black text-slate-900 text-sm mt-0.5">
                {formatMoney(loan.totalAmount, loan.currency)}
              </p>
            </div>
            <div className="border-2 border-slate-900 p-3 bg-emerald-50">
              <span className="text-[9px] font-black uppercase text-emerald-800">Pagado</span>
              <p className="font-mono font-black text-emerald-900 text-sm mt-0.5">
                {formatMoney(paidCapital, loan.currency)} ({pctPaid}%)
              </p>
            </div>
            <div className="border-2 border-slate-900 p-3 bg-slate-900 text-white">
              <span className="text-[9px] font-black uppercase text-slate-400">Saldo Deuda</span>
              <p className="font-mono font-black text-amber-300 text-sm mt-0.5">
                {formatMoney(loan.remainingAmount, loan.currency)}
              </p>
            </div>
            <div className="border-2 border-slate-900 p-3 bg-indigo-50">
              <span className="text-[9px] font-black uppercase text-indigo-800">Interés Total</span>
              <p className="font-mono font-black text-indigo-950 text-sm mt-0.5">
                {formatMoney(totalInterest, loan.currency)}
              </p>
            </div>
          </div>

          {/* Donut breakdown of THIS loan */}
          <div className="border-2 border-slate-900 p-4 bg-white">
            <h4 className="text-xs font-black uppercase tracking-widest text-slate-900 mb-3">
              Composición del Crédito (Pagos, Deuda e Intereses)
            </h4>
            <DonutChart
              slices={pieSlices}
              centerLabel="Avance"
              centerValue={`${pctPaid}%`}
              currency={loan.currency}
              size={180}
            />
          </div>

          {/* Vertical Bar Chart of EVERY cuota in THIS loan */}
          <div className="border-2 border-slate-900 p-4 bg-white space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-black uppercase tracking-widest text-slate-900">
                Barras por Cuota ({loan.cuotas.length}) — Haz clic para inspeccionar
              </h4>
              <div className="flex flex-wrap gap-2 text-[9px] font-black uppercase">
                {[
                  { label: 'Pagado', color: '#059669' },
                  { label: 'Solo Int.', color: '#4f46e5' },
                  { label: 'Parcial', color: '#f97316' },
                  { label: 'Vencido', color: '#dc2626' },
                  { label: 'Pendiente', color: '#d97706' },
                  { label: 'Futuro', color: '#94a3b8' },
                ].map((k) => (
                  <span key={k.label} className="inline-flex items-center gap-1 text-slate-700">
                    <span
                      className="w-2.5 h-2.5 border border-slate-900"
                      style={{ backgroundColor: k.color }}
                    />
                    {k.label}
                  </span>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto pb-2">
              <div className="flex items-end gap-2 h-44 min-w-max border-b-2 border-slate-900 px-2 pt-4">
                {loan.cuotas.map((c) => {
                  const pctHeight = Math.max(12, Math.round((c.amount / maxCuotaAmount) * 100));
                  const barColor = statusColor(c.status, c.isFinalSettlement);
                  const isSelected = selectedCuotaNumber === c.number;
                  return (
                    <button
                      key={c.number}
                      type="button"
                      onClick={() =>
                        setSelectedCuotaNumber(isSelected ? null : c.number)
                      }
                      className="flex flex-col items-center justify-end h-full w-12 group cursor-pointer"
                      title={`Cuota ${c.number}: ${formatMoney(c.amount, loan.currency)}`}
                    >
                      <span className="text-[9px] font-mono font-bold text-slate-600 mb-1 truncate max-w-full">
                        {Math.round(c.amount)}
                      </span>
                      <div
                        className={`w-9 border-2 transition-all ${
                          isSelected
                            ? 'border-slate-900 ring-2 ring-amber-400'
                            : 'border-slate-900 group-hover:opacity-85'
                        }`}
                        style={{
                          height: `${pctHeight}%`,
                          backgroundColor: barColor,
                        }}
                      />
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-2 min-w-max px-2 pt-1">
                {loan.cuotas.map((c) => (
                  <span
                    key={c.number}
                    className="w-12 text-center text-[10px] font-black text-slate-700"
                  >
                    {c.isFinalSettlement ? 'FIN' : `#${c.number}`}
                  </span>
                ))}
              </div>
            </div>

            {selectedCuota && (
              <div className="bg-slate-100 border-2 border-slate-900 p-3 text-xs flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-black text-slate-900 uppercase">
                    {selectedCuota.isFinalSettlement
                      ? 'Liquidación Final (Faltantes)'
                      : `Cuota #${selectedCuota.number}`}{' '}
                    — {selectedCuota.dueDate}
                  </p>
                  <p className="text-[11px] font-bold text-slate-600">
                    Estado: <strong className="text-slate-900">{selectedCuota.status}</strong>
                    {selectedCuota.daysLate ? ` • +${selectedCuota.daysLate} días atraso` : ''}
                    {selectedCuota.paidAmount
                      ? ` • Abonado: ${formatMoney(selectedCuota.paidAmount, loan.currency)}`
                      : ''}
                  </p>
                </div>
                <div className="flex gap-3 font-mono text-[11px]">
                  <span>
                    Int: <strong className="text-emerald-700">{formatMoney(selectedCuota.interest, loan.currency)}</strong>
                  </span>
                  <span>
                    Cap: <strong className="text-slate-900">{formatMoney(selectedCuota.capital, loan.currency)}</strong>
                  </span>
                  <span>
                    Total: <strong className="text-indigo-700">{formatMoney(selectedCuota.amount, loan.currency)}</strong>
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="border-t-2 border-slate-900 p-4 bg-slate-50 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 border-2 border-slate-900 bg-white text-slate-900 text-xs font-black uppercase tracking-widest hover:bg-slate-100 cursor-pointer"
          >
            Cerrar
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenSchedule(loan.id);
            }}
            className="px-5 py-2.5 border-2 border-indigo-900 bg-indigo-600 text-white text-xs font-black uppercase tracking-widest hover:bg-indigo-700 cursor-pointer flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px]">open_in_new</span>
            Abrir Cronograma Completo
          </button>
        </div>
      </div>
    </div>
  );
};

interface DashboardChartsProps {
  loans: Loan[];
  onZoomLoan: (loan: Loan) => void;
}

export const DashboardCharts: React.FC<DashboardChartsProps> = ({ loans, onZoomLoan }) => {
  const [pieMode, setPieMode] = useState<'concepto' | 'credito'>('concepto');

  const conceptoSlices: PieSlice[] = useMemo(() => {
    const paid = round2(
      loans.reduce((s, l) => s + Math.max(0, l.totalAmount - l.remainingAmount), 0)
    );
    const debt = round2(loans.reduce((s, l) => s + l.remainingAmount, 0));
    const interest = round2(
      loans.reduce(
        (s, l) => s + (l.totalInterest ?? l.cuotas.reduce((a, c) => a + c.interest, 0)),
        0
      )
    );
    const moraAndClosing = round2(
      loans.reduce(
        (s, l) =>
          s +
          (l.totalLateFees ?? l.cuotas.reduce((a, c) => a + (c.lateFee || 0), 0)) +
          (l.finalSettlement?.totalToPayAtEnd || 0),
        0
      )
    );

    return [
      { id: 'paid', label: 'Capital Pagado', value: paid, color: '#059669' },
      { id: 'debt', label: 'Deuda Pendiente', value: debt, color: '#0f172a' },
      { id: 'interest', label: 'Interés Proyectado', value: interest, color: '#4f46e5' },
      {
        id: 'mora',
        label: 'Mora y Faltantes',
        value: moraAndClosing,
        color: '#dc2626',
      },
    ];
  }, [loans]);

  const creditoSlices: PieSlice[] = useMemo(
    () =>
      loans.map((l, idx) => ({
        id: l.id,
        loanId: l.id,
        label: `${l.codeNumber} ${l.title}`,
        value: round2(Math.max(0, l.remainingAmount)),
        color: PALETTE[idx % PALETTE.length],
      })),
    [loans]
  );

  const totalDebt = round2(loans.reduce((s, l) => s + l.remainingAmount, 0));
  const totalOriginal = round2(loans.reduce((s, l) => s + l.totalAmount, 0));
  const globalPct =
    totalOriginal > 0
      ? Math.round(((totalOriginal - totalDebt) / totalOriginal) * 100)
      : 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Left: Pie / Donut Chart (6 cols) */}
      <div className="lg:col-span-6 bg-white border-2 border-slate-900 p-5 flex flex-col justify-between gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-slate-900 uppercase tracking-tight">
              Gráfico Circular (Pie)
            </h3>
            <p className="text-[11px] font-bold text-slate-500">
              {pieMode === 'concepto'
                ? 'Proporción global de pagos, deudas, intereses y mora.'
                : 'Haz clic en cualquier crédito para hacer zoom.'}
            </p>
          </div>
          <div className="flex border-2 border-slate-900">
            <button
              type="button"
              onClick={() => setPieMode('concepto')}
              className={`px-2.5 py-1 text-[9px] font-black uppercase cursor-pointer ${
                pieMode === 'concepto'
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              Concepto
            </button>
            <button
              type="button"
              onClick={() => setPieMode('credito')}
              className={`px-2.5 py-1 text-[9px] font-black uppercase cursor-pointer border-l-2 border-slate-900 ${
                pieMode === 'credito'
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              Por Crédito
            </button>
          </div>
        </div>

        <DonutChart
          slices={pieMode === 'concepto' ? conceptoSlices : creditoSlices}
          centerLabel={pieMode === 'concepto' ? 'Avance' : 'Deuda Total'}
          centerValue={
            pieMode === 'concepto' ? `${globalPct}%` : formatMoney(totalDebt, 'S/')
          }
          currency="S/"
          size={190}
          onSelectSlice={
            pieMode === 'credito'
              ? (slice) => {
                  const found = loans.find((l) => l.id === slice.loanId);
                  if (found) onZoomLoan(found);
                }
              : undefined
          }
        />
      </div>

      {/* Right: Stacked Horizontal Bars per Loan (6 cols) */}
      <div className="lg:col-span-6 bg-white border-2 border-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-slate-900 uppercase tracking-tight">
              Barras de Avance y Deudas
            </h3>
            <p className="text-[11px] font-bold text-slate-500">
              Pulsa cualquier barra o <strong>Zoom</strong> para revisar el crédito en detalle.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-[9px] font-black uppercase">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 bg-emerald-600 border border-slate-900" />
              Pagado
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 bg-red-600 border border-slate-900" />
              Mora
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 bg-slate-800 border border-slate-900" />
              Deuda
            </span>
          </div>
        </div>

        <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
          {loans.map((loan) => {
            const paid = Math.max(0, loan.totalAmount - loan.remainingAmount);
            const overdueAmount = loan.cuotas
              .filter((c) => c.status === 'VENCIDO')
              .reduce((s, c) => s + c.amount, 0);
            const denom = Math.max(1, loan.totalAmount);
            const paidPct = Math.min(100, Math.round((paid / denom) * 100));
            const moraPct = Math.min(100 - paidPct, Math.round((overdueAmount / denom) * 100));
            const debtPct = Math.max(0, 100 - paidPct - moraPct);

            return (
              <div
                key={loan.id}
                onClick={() => onZoomLoan(loan)}
                className="border-2 border-slate-200 hover:border-slate-900 bg-slate-50 hover:bg-white p-3 transition-all cursor-pointer space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-black text-slate-900 uppercase truncate">
                      {loan.codeNumber} — {loan.title}
                    </p>
                    <p className="text-[10px] font-bold text-slate-500">
                      Pagado: <strong className="text-emerald-700 font-mono">{formatMoney(paid, loan.currency)}</strong> · Deuda: <strong className="text-slate-900 font-mono">{formatMoney(loan.remainingAmount, loan.currency)}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onZoomLoan(loan);
                    }}
                    className="px-2 py-1 border-2 border-slate-900 bg-white hover:bg-slate-900 hover:text-white text-[9px] font-black uppercase flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[13px]">zoom_in</span>
                    Zoom
                  </button>
                </div>

                <div className="w-full h-5 border-2 border-slate-900 bg-slate-200 flex overflow-hidden">
                  {paidPct > 0 && (
                    <div
                      className="h-full bg-emerald-600 flex items-center justify-center text-[9px] font-black text-white"
                      style={{ width: `${paidPct}%` }}
                      title={`Pagado: ${paidPct}%`}
                    >
                      {paidPct >= 14 ? `${paidPct}%` : ''}
                    </div>
                  )}
                  {moraPct > 0 && (
                    <div
                      className="h-full bg-red-600 flex items-center justify-center text-[9px] font-black text-white"
                      style={{ width: `${moraPct}%` }}
                      title={`Vencido/Mora: ${moraPct}%`}
                    >
                      {moraPct >= 14 ? `${moraPct}%` : ''}
                    </div>
                  )}
                  {debtPct > 0 && (
                    <div
                      className="h-full bg-slate-800 flex items-center justify-center text-[9px] font-black text-amber-300"
                      style={{ width: `${debtPct}%` }}
                      title={`Deuda restante: ${debtPct}%`}
                    >
                      {debtPct >= 16 ? `${debtPct}%` : ''}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

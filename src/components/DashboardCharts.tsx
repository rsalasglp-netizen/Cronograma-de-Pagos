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

const PALETTE = ['#2563eb', '#059669', '#0f172a', '#d97706', '#e11d48', '#0284c7', '#6366f1'];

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
  const innerR = size * 0.28;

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
    <div className="flex flex-col sm:flex-row items-center gap-6">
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
                    isHover ? outerR + 5 : outerR,
                    innerR,
                    start,
                    end
                  )}
                  fill={slice.color}
                  stroke="#ffffff"
                  strokeWidth={2}
                  className={onSelectSlice ? 'cursor-pointer transition-all duration-150' : 'transition-all duration-150'}
                  onMouseEnter={() => setHoveredId(slice.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => onSelectSlice && onSelectSlice(slice)}
                />
              );
            })
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-4 text-center">
          <span className="text-[11px] font-medium text-slate-400 truncate max-w-full">
            {active ? active.slice.label : centerLabel}
          </span>
          <span className="text-base font-mono font-bold text-slate-900 leading-tight mt-0.5 tabular-nums">
            {active ? `${active.pct}%` : centerValue}
          </span>
        </div>
      </div>

      {/* Legend */}
      <div className="flex-1 w-full space-y-1.5 min-w-0">
        {arcs.length === 0 ? (
          <p className="text-xs text-slate-400">Sin datos para graficar.</p>
        ) : (
          arcs.map(({ slice, pct }) => (
            <button
              key={slice.id}
              type="button"
              onMouseEnter={() => setHoveredId(slice.id)}
              onMouseLeave={() => setHoveredId(null)}
              onClick={() => onSelectSlice && onSelectSlice(slice)}
              className={`w-full text-left px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs transition-colors ${
                hoveredId === slice.id
                  ? 'bg-slate-100'
                  : 'bg-white hover:bg-slate-50'
              } ${onSelectSlice ? 'cursor-pointer' : 'cursor-default'}`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: slice.color }}
                />
                <span className="font-medium text-slate-700 truncate">{slice.label}</span>
              </span>
              <span className="font-mono font-semibold text-slate-900 shrink-0 tabular-nums">
                {formatMoney(slice.value, currency)}{' '}
                <span className="text-[11px] font-normal text-slate-400">({pct}%)</span>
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
    { id: 'paid', label: 'Capital pagado', value: paidCapital, color: '#059669' },
    { id: 'debt', label: 'Capital pendiente', value: loan.remainingAmount, color: '#0f172a' },
    { id: 'interest', label: 'Interés total', value: totalInterest, color: '#2563eb' },
    { id: 'late', label: 'Mora acumulada', value: totalLate, color: '#e11d48' },
    { id: 'shortfall', label: 'Faltantes cierre', value: totalShortfall, color: '#ea580c' },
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
        return '#2563eb';
      case 'PARCIAL':
        return '#f59e0b';
      case 'VENCIDO':
        return '#e11d48';
      case 'PENDIENTE':
        return '#d97706';
      default:
        return '#cbd5e1';
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto flex flex-col">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 flex items-start justify-between gap-4 sticky top-0 bg-white/95 backdrop-blur-sm z-10">
          <div>
            <p className="text-xs font-medium text-blue-600">
              Detalle visual · {loan.codeNumber} · {loan.category}
            </p>
            <h3 className="text-xl font-bold text-slate-900 tracking-tight mt-0.5">
              {loan.title}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              {loan.annualRate}% mes ({loan.rateType.toLowerCase()}) · Próx. vencimiento: {loan.nextDueDate}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px] block">close</span>
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Quick KPI strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-slate-100">
            <div>
              <span className="text-xs text-slate-500">Capital inicial</span>
              <p className="font-mono font-bold text-slate-900 text-base mt-0.5 tabular-nums">
                {formatMoney(loan.totalAmount, loan.currency)}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Pagado</span>
              <p className="font-mono font-bold text-emerald-700 text-base mt-0.5 tabular-nums">
                {formatMoney(paidCapital, loan.currency)}{' '}
                <span className="text-xs font-sans font-medium">({pctPaid}%)</span>
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Saldo deuda</span>
              <p className="font-mono font-bold text-slate-900 text-base mt-0.5 tabular-nums">
                {formatMoney(loan.remainingAmount, loan.currency)}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Interés total</span>
              <p className="font-mono font-bold text-blue-600 text-base mt-0.5 tabular-nums">
                {formatMoney(totalInterest, loan.currency)}
              </p>
            </div>
          </div>

          {/* Donut breakdown */}
          <div className="space-y-3">
            <h4 className="text-sm font-bold text-slate-900">
              Composición del crédito
            </h4>
            <DonutChart
              slices={pieSlices}
              centerLabel="Avance"
              centerValue={`${pctPaid}%`}
              currency={loan.currency}
              size={180}
            />
          </div>

          <hr className="border-slate-100" />

          {/* Vertical Bar Chart of cuotas */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-slate-900">
                Cuotas ({loan.cuotas.length}) — haz clic en una barra para inspeccionar
              </h4>
              <div className="flex flex-wrap gap-3 text-[11px] font-medium text-slate-500">
                {[
                  { label: 'Pagado', color: '#059669' },
                  { label: 'Solo int.', color: '#2563eb' },
                  { label: 'Parcial', color: '#f59e0b' },
                  { label: 'Vencido', color: '#e11d48' },
                  { label: 'Pendiente', color: '#d97706' },
                  { label: 'Programada', color: '#cbd5e1' },
                ].map((k) => (
                  <span key={k.label} className="inline-flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: k.color }}
                    />
                    {k.label}
                  </span>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto pb-2">
              <div className="flex items-end gap-2.5 h-44 min-w-max border-b border-slate-200 px-2 pt-4">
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
                      className="flex flex-col items-center justify-end h-full w-11 group cursor-pointer"
                      title={`Cuota ${c.number}: ${formatMoney(c.amount, loan.currency)}`}
                    >
                      <span className="text-[10px] font-mono text-slate-500 mb-1 truncate max-w-full tabular-nums">
                        {Math.round(c.amount)}
                      </span>
                      <div
                        className={`w-8 rounded-t-lg transition-all ${
                          isSelected
                            ? 'ring-2 ring-blue-600 ring-offset-2'
                            : 'group-hover:opacity-85'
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
              <div className="flex items-center gap-2.5 min-w-max px-2 pt-2">
                {loan.cuotas.map((c) => (
                  <span
                    key={c.number}
                    className="w-11 text-center text-[11px] font-medium text-slate-500 tabular-nums"
                  >
                    {c.isFinalSettlement ? 'Fin' : `#${c.number}`}
                  </span>
                ))}
              </div>
            </div>

            {selectedCuota && (
              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 text-xs flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900">
                    {selectedCuota.isFinalSettlement
                      ? 'Liquidación final (faltantes)'
                      : `Cuota #${selectedCuota.number}`}{' '}
                    · {selectedCuota.dueDate}
                  </p>
                  <p className="text-slate-500 mt-0.5">
                    Estado: <strong className="text-slate-800">{selectedCuota.status}</strong>
                    {selectedCuota.daysLate ? ` · +${selectedCuota.daysLate} días atraso` : ''}
                    {selectedCuota.paidAmount
                      ? ` · Abonado: ${formatMoney(selectedCuota.paidAmount, loan.currency)}`
                      : ''}
                  </p>
                </div>
                <div className="flex gap-4 font-mono text-xs tabular-nums">
                  <span>
                    Int:{' '}
                    <strong className="text-emerald-700">
                      {formatMoney(selectedCuota.interest, loan.currency)}
                    </strong>
                  </span>
                  <span>
                    Cap:{' '}
                    <strong className="text-slate-900">
                      {formatMoney(selectedCuota.capital, loan.currency)}
                    </strong>
                  </span>
                  <span>
                    Total:{' '}
                    <strong className="text-blue-600">
                      {formatMoney(selectedCuota.amount, loan.currency)}
                    </strong>
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-slate-100 px-6 py-4 bg-slate-50/60 flex flex-wrap justify-end gap-2.5 rounded-b-2xl">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold transition-colors cursor-pointer"
          >
            Cerrar
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenSchedule(loan.id);
            }}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
          >
            <span className="material-symbols-outlined text-[16px]">open_in_new</span>
            Abrir cronograma completo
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
      { id: 'paid', label: 'Capital pagado', value: paid, color: '#059669' },
      { id: 'debt', label: 'Deuda pendiente', value: debt, color: '#0f172a' },
      { id: 'interest', label: 'Interés proyectado', value: interest, color: '#2563eb' },
      {
        id: 'mora',
        label: 'Mora y faltantes',
        value: moraAndClosing,
        color: '#e11d48',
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
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
      {/* Left: Donut Chart */}
      <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-6 flex flex-col justify-between gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">Distribución financiera</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {pieMode === 'concepto'
                ? 'Proporción global de pagos, deuda, intereses y mora.'
                : 'Haz clic en cualquier crédito para abrir el detalle.'}
            </p>
          </div>

          <div className="inline-flex p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setPieMode('concepto')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                pieMode === 'concepto'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Concepto
            </button>
            <button
              type="button"
              onClick={() => setPieMode('credito')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                pieMode === 'credito'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Por crédito
            </button>
          </div>
        </div>

        <DonutChart
          slices={pieMode === 'concepto' ? conceptoSlices : creditoSlices}
          centerLabel={pieMode === 'concepto' ? 'Avance' : 'Deuda total'}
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

      {/* Right: Stacked Horizontal Bars per Loan */}
      <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">Avance por crédito</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Pulsa cualquier fila para abrir el análisis detallado.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 text-[11px] font-medium text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
              Pagado
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-600" />
              Mora
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-800" />
              Deuda
            </span>
          </div>
        </div>

        <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto pr-1">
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
                className="py-3 first:pt-1 last:pb-1 hover:bg-slate-50/70 -mx-2 px-2 rounded-xl transition-colors cursor-pointer space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">
                      {loan.codeNumber} · {loan.title}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                      Pagado:{' '}
                      <strong className="text-emerald-700 font-mono">
                        {formatMoney(paid, loan.currency)}
                      </strong>{' '}
                      · Deuda:{' '}
                      <strong className="text-slate-800 font-mono">
                        {formatMoney(loan.remainingAmount, loan.currency)}
                      </strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onZoomLoan(loan);
                    }}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-blue-600 hover:text-white hover:border-blue-600 text-[11px] font-semibold text-slate-600 flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[14px]">zoom_in</span>
                    Detalle
                  </button>
                </div>

                <div className="w-full h-2.5 rounded-full bg-slate-100 flex overflow-hidden">
                  {paidPct > 0 && (
                    <div
                      className="h-full bg-emerald-600 transition-all"
                      style={{ width: `${paidPct}%` }}
                      title={`Pagado: ${paidPct}%`}
                    />
                  )}
                  {moraPct > 0 && (
                    <div
                      className="h-full bg-rose-600 transition-all"
                      style={{ width: `${moraPct}%` }}
                      title={`Vencido/Mora: ${moraPct}%`}
                    />
                  )}
                  {debtPct > 0 && (
                    <div
                      className="h-full bg-slate-800 transition-all"
                      style={{ width: `${debtPct}%` }}
                      title={`Deuda restante: ${debtPct}%`}
                    />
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

import {
  AmortizationSystem,
  CapitalPrepayment,
  Cuota,
  CuotaStatus,
  DateRule,
  FinalSettlement,
  Loan,
  LoanTerms,
  PaymentAllocation,
  PaymentEvent,
  PaymentEventType,
  RatePeriod,
  ScenarioSummary,
  ShortfallItem,
} from '../types';

const MONTHS_ES = [
  'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
  'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic',
];

export const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoDate(iso: string): { y: number; m: number; d: number } {
  const parts = iso.split('-').map(Number);
  return {
    y: parts[0] || 2026,
    m: parts[1] || 1,
    d: parts[2] || 1,
  };
}

function toIsoDate(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function formatIsoToDisplay(iso: string): string {
  if (!iso) return '';
  const { y, m, d } = parseIsoDate(iso);
  return `${String(d).padStart(2, '0')} ${MONTHS_ES[Math.max(0, Math.min(11, m - 1))]}, ${y}`;
}

export function addMonthsIso(iso: string, monthsToAdd: number, anchorDay?: number): string {
  const { y, m, d } = parseIsoDate(iso);
  const totalMonths = (y * 12 + (m - 1)) + monthsToAdd;
  const newY = Math.floor(totalMonths / 12);
  const newM = (totalMonths % 12) + 1;
  const targetDay = anchorDay ?? d;
  const newD = Math.min(targetDay, daysInMonth(newY, newM));
  return toIsoDate(newY, newM, newD);
}

export function addDaysIso(iso: string, daysToAdd: number): string {
  const { y, m, d } = parseIsoDate(iso);
  const dt = new Date(Date.UTC(y, m - 1, d + daysToAdd));
  return toIsoDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function diffDaysIso(laterIso: string, earlierIso: string): number {
  const a = parseIsoDate(laterIso);
  const b = parseIsoDate(earlierIso);
  const msA = Date.UTC(a.y, a.m - 1, a.d);
  const msB = Date.UTC(b.y, b.m - 1, b.d);
  return Math.round((msA - msB) / 86400000);
}

export function computeDueDateIso(firstDueDate: string, monthIndex: number, dateRule: DateRule): string {
  if (monthIndex === 0) return firstDueDate;
  if (dateRule === 'CADA_30_DIAS') {
    return addDaysIso(firstDueDate, monthIndex * 30);
  }
  const { d } = parseIsoDate(firstDueDate);
  return addMonthsIso(firstDueDate, monthIndex, d);
}

export function getRatePeriodMonths(ratePeriod: RatePeriod): number {
  switch (ratePeriod) {
    case 'MENSUAL':
      return 1;
    case 'TRIMESTRAL':
      return 3;
    case 'SEMESTRAL':
      return 6;
    case 'ANUAL':
      return 12;
  }
}

export function getRatePeriodLabel(ratePeriod: RatePeriod): string {
  switch (ratePeriod) {
    case 'MENSUAL':
      return 'mensual';
    case 'TRIMESTRAL':
      return 'trimestral';
    case 'SEMESTRAL':
      return 'semestral';
    case 'ANUAL':
      return 'anual';
  }
}

export function getMonthlyRate(rate: number, _ratePeriod: RatePeriod): number {
  if (rate <= 0) return 0;
  // The entered interest rate is always monthly; ratePeriod controls how many
  // monthly cuotas are summed into each scheduled payment date.
  return rate / 100;
}

export function getAnnualEquivalentLabel(terms: LoanTerms): string {
  const step = getRatePeriodMonths(terms.ratePeriod);
  const label = getRatePeriodLabel(terms.ratePeriod);
  if (terms.ratePeriod === 'MENSUAL') {
    return `${terms.rate}% mensual · Pago mensual (1 cuota por mes)`;
  }
  return `${terms.rate}% mensual · Pago ${label} (suma cada ${step} meses)`;
}

export function calculateLateFee(
  baseAmount: number,
  daysLate: number,
  terms: Pick<LoanTerms, 'lateFeeType' | 'lateFeeValue' | 'graceDays'>
): number {
  const chargeableDays = Math.max(0, daysLate - (terms.graceDays || 0));
  if (chargeableDays <= 0 || terms.lateFeeType === 'NINGUNA' || terms.lateFeeValue <= 0) {
    return 0;
  }
  switch (terms.lateFeeType) {
    case 'MONTO_FIJO':
      return round2(terms.lateFeeValue);
    case 'PORCENTAJE_DIARIO':
      return round2(baseAmount * (terms.lateFeeValue / 100) * chargeableDays);
    case 'PORCENTAJE_MENSUAL':
      return round2(baseAmount * (terms.lateFeeValue / 100) * (chargeableDays / 30));
    default:
      return 0;
  }
}

export function allocatePayment(
  amountPaid: number,
  due: { lateFee: number; interest: number; insurance: number; capital: number },
  type: PaymentEventType
): PaymentAllocation {
  let remaining = Math.max(0, round2(amountPaid));
  const lateFee = Math.min(remaining, round2(Math.max(0, due.lateFee)));
  remaining = round2(remaining - lateFee);

  const interest = Math.min(remaining, round2(Math.max(0, due.interest)));
  remaining = round2(remaining - interest);

  const insurance = Math.min(remaining, round2(Math.max(0, due.insurance)));
  remaining = round2(remaining - insurance);

  // If SOLO_INTERES, only count capital if user explicitly paid extra beyond interest+insurance+lateFee
  const maxCapital = type === 'SOLO_INTERES' ? 0 : Math.max(0, round2(due.capital));
  const capital =
    type === 'ADELANTO_CAPITAL' || type === 'CANCELACION_TOTAL'
      ? remaining
      : Math.min(remaining, maxCapital);

  return {
    lateFee: round2(lateFee),
    interest: round2(interest),
    insurance: round2(insurance),
    capital: round2(capital),
  };
}

/**
 * Generates a clean amortization schedule from LoanTerms, properly handling:
 * - SOLO_INTERES (Bullet / capital at the end)
 * - LINEAL_SIMPLE (Excel-style fixed interest on remaining base + equal capital slices)
 * - FRANCES (constant PMT on declining balance)
 * - ALEMAN (constant capital slice + declining interest on balance)
 * - Capital prepayments at specific month(s) (fixes the Excel I6/I7/I8/I9 bug!)
 */
export function generateSchedule(
  terms: LoanTerms,
  options?: {
    asOfDate?: string;
    includePrepayments?: boolean;
    extraDelayMonths?: number;
    soloInterestMonths?: number[];
  }
): Cuota[] {
  const principal = Math.max(0, Number(terms.principal) || 0);
  const baseTermMonths = Math.max(1, Math.round(Number(terms.termMonths) || 1));
  const extraDelayMonths = Math.max(0, Math.round(options?.extraDelayMonths || 0));
  const totalMonths = baseTermMonths + extraDelayMonths;
  const soloInterestSet = new Set<number>(options?.soloInterestMonths || []);
  const r = getMonthlyRate(terms.rate, terms.ratePeriod);
  const insuranceMonthly = Math.max(0, Number(terms.insuranceMonthly) || 0);
  const includePrepayments = options?.includePrepayments !== false;
  const asOfDate = options?.asOfDate;

  const prepayMap = new Map<number, number>();
  if (includePrepayments && terms.prepayments) {
    for (const p of terms.prepayments) {
      if (p.amount > 0 && p.month >= 1) {
        const clampedMonth = Math.min(p.month, totalMonths);
        prepayMap.set(clampedMonth, (prepayMap.get(clampedMonth) || 0) + p.amount);
      }
    }
  }

  // Decide effective system
  const system: AmortizationSystem =
    terms.paymentMode === 'SOLO_INTERES' ? 'BULLET' : terms.amortizationSystem === 'BULLET' ? 'LINEAL_SIMPLE' : terms.amortizationSystem;

  const cuotas: Cuota[] = [];
  let balance = round2(principal);
  let flatBase = round2(principal);

  // Track constant PMT for French system (recalculated only after a prepayment)
  const calcPmt = (bal: number, n: number): number => {
    if (n <= 0) return bal;
    if (r <= 0) return bal / n;
    return (bal * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
  };

  let currentPmt = calcPmt(balance, baseTermMonths);
  let remainingBasePrincipal = balance;

  for (let m = 1; m <= totalMonths; m++) {
    const dueDateIso = computeDueDateIso(terms.firstDueDate, m - 1, terms.dateRule);
    const dueDate = formatIsoToDisplay(dueDateIso);
    const balanceBefore = round2(balance);

    if (balanceBefore <= 0.005) {
      break;
    }

    const isExtension = m > baseTermMonths;
    const monthsLeftFromHere = Math.max(1, totalMonths - m + 1);
    const isLastMonth = m === totalMonths;
    const rawPrepay = prepayMap.get(m) || 0;

    // Interest for this month (calculated on balance/base BEFORE any prepayment deposited at end of month m)
    const interest = round2(
      system === 'LINEAL_SIMPLE' && terms.interestMethod === 'SIMPLE_INICIAL'
        ? flatBase * r
        : balanceBefore * r
    );

    let scheduledCapital = 0;
    let appliedPrepay = 0;

    if ((extraDelayMonths > 0 && m <= extraDelayMonths && soloInterestSet.size === 0) || soloInterestSet.has(m)) {
      // Only interest paid in this month; capital stays on balance and shifts to remaining months
      scheduledCapital = 0;
      appliedPrepay = Math.min(balanceBefore, rawPrepay);
    } else if (system === 'BULLET') {
      if (isLastMonth) {
        scheduledCapital = balanceBefore;
        appliedPrepay = 0;
      } else {
        appliedPrepay = Math.min(balanceBefore, rawPrepay);
        scheduledCapital = 0;
      }
    } else if (system === 'LINEAL_SIMPLE' || system === 'ALEMAN') {
      const effectiveRemaining = Math.max(1, totalMonths - m + 1);
      if (isLastMonth) {
        scheduledCapital = balanceBefore;
        appliedPrepay = 0;
      } else {
        const baseSlice = remainingBasePrincipal / effectiveRemaining;
        scheduledCapital = round2(Math.min(balanceBefore, baseSlice));
        appliedPrepay = round2(Math.min(Math.max(0, balanceBefore - scheduledCapital), rawPrepay));
      }
    } else if (system === 'FRANCES') {
      if (isLastMonth) {
        scheduledCapital = balanceBefore;
        appliedPrepay = 0;
      } else {
        const rawCap = Math.max(0, currentPmt - interest);
        scheduledCapital = round2(Math.min(balanceBefore, rawCap));
        appliedPrepay = round2(Math.min(Math.max(0, balanceBefore - scheduledCapital), rawPrepay));
      }
    }

    const totalCapitalThisMonth = round2(Math.min(balanceBefore, scheduledCapital + appliedPrepay));
    const balanceAfter = round2(Math.max(0, balanceBefore - totalCapitalThisMonth));
    const insurance = balanceBefore > 0 ? round2(insuranceMonthly) : 0;

    // Update bases for next month
    balance = balanceAfter;
    if (appliedPrepay > 0 || soloInterestSet.has(m)) {
      if (appliedPrepay > 0) {
        flatBase = round2(Math.max(0, flatBase - appliedPrepay));
      }
      remainingBasePrincipal = balanceAfter;
      currentPmt = calcPmt(balanceAfter, Math.max(1, totalMonths - m));
    } else {
      remainingBasePrincipal = balanceAfter;
    }

    const baseAmount = round2(totalCapitalThisMonth + interest + insurance);
    let daysLate = 0;
    let lateFee = 0;
    let status: CuotaStatus = m === 1 ? 'PENDIENTE' : 'FUTURO';

    if (asOfDate) {
      const diff = diffDaysIso(asOfDate, dueDateIso);
      if (diff > 0) {
        daysLate = diff;
        lateFee = calculateLateFee(baseAmount, daysLate, terms);
        status = 'VENCIDO';
      }
    }

    const amount = round2(baseAmount + lateFee);

    cuotas.push({
      number: m,
      totalCuotas: totalMonths,
      dueDate,
      dueDateIso,
      balanceBefore,
      balanceAfter,
      amount,
      capital: totalCapitalThisMonth,
      interest,
      insurance,
      prepayment: appliedPrepay > 0 ? appliedPrepay : undefined,
      lateFee: lateFee > 0 ? lateFee : undefined,
      daysLate: daysLate > 0 ? daysLate : undefined,
      paidAmount: 0,
      status: extraDelayMonths > 0 && m <= extraDelayMonths ? 'SOLO_INTERES' : status,
      isExtension: isExtension || undefined,
      note:
        appliedPrepay > 0
          ? `Incluye adelanto de capital ${terms.currency} ${appliedPrepay.toFixed(2)}`
          : isExtension
          ? 'Mes extendido por retraso / solo interés'
          : undefined,
    });
  }

  // Normalize totalCuotas if loan ended early due to prepayment
  const actualCount = cuotas.length;
  for (const c of cuotas) {
    c.totalCuotas = actualCount;
  }

  // Ensure first unpaid cuota is PENDIENTE if not overdue
  const firstUnpaid = cuotas.find((c) => c.status === 'FUTURO');
  if (firstUnpaid && !cuotas.some((c) => c.status === 'PENDIENTE' || c.status === 'VENCIDO')) {
    firstUnpaid.status = 'PENDIENTE';
  }

  // Group monthly cuotas into Trimestral (3m), Semestral (6m), or Anual (12m) payments
  // summing exact monthly amounts and moving the payment date to the end of each block.
  const step = getRatePeriodMonths(terms.ratePeriod);
  if (step > 1 && cuotas.length > 0) {
    const grouped: Cuota[] = [];
    for (let i = 0; i < cuotas.length; i += step) {
      const chunk = cuotas.slice(i, i + step);
      const first = chunk[0];
      const last = chunk[chunk.length - 1];
      const interest = round2(chunk.reduce((s, c) => s + c.interest, 0));
      const capital = round2(chunk.reduce((s, c) => s + c.capital, 0));
      const insurance = round2(chunk.reduce((s, c) => s + c.insurance, 0));
      const prepayment = round2(chunk.reduce((s, c) => s + (c.prepayment || 0), 0));
      const baseAmount = round2(interest + capital + insurance);

      let daysLate = 0;
      let lateFee = 0;
      let status: CuotaStatus = grouped.length === 0 ? 'PENDIENTE' : 'FUTURO';

      if (asOfDate && last.dueDateIso) {
        const diff = diffDaysIso(asOfDate, last.dueDateIso);
        if (diff > 0) {
          daysLate = diff;
          lateFee = calculateLateFee(baseAmount, daysLate, terms);
          status = 'VENCIDO';
        }
      }

      const rangeLabel =
        first.number === last.number
          ? `Mes ${first.number}`
          : `Meses ${first.number}–${last.number}`;
      const prepNote =
        prepayment > 0
          ? ` · incl. adelanto ${terms.currency} ${prepayment.toFixed(2)}`
          : '';

      grouped.push({
        number: grouped.length + 1,
        totalCuotas: Math.ceil(cuotas.length / step),
        dueDate: last.dueDate,
        dueDateIso: last.dueDateIso,
        balanceBefore: first.balanceBefore,
        balanceAfter: last.balanceAfter,
        amount: round2(baseAmount + lateFee),
        capital,
        interest,
        insurance,
        prepayment: prepayment > 0 ? prepayment : undefined,
        lateFee: lateFee > 0 ? lateFee : undefined,
        daysLate: daysLate > 0 ? daysLate : undefined,
        paidAmount: 0,
        status: chunk.every((c) => c.status === 'SOLO_INTERES') ? 'SOLO_INTERES' : status,
        isExtension: chunk.some((c) => c.isExtension) || undefined,
        note: `Suma ${chunk.length} ${chunk.length === 1 ? 'cuota mensual' : 'cuotas mensuales'} (${rangeLabel})${prepNote}`,
      });
    }
    return grouped;
  }

  return cuotas;
}

/**
 * Rebuilds a loan's schedule and balances from its LoanTerms + real PaymentEvents.
 * Handles:
 * - On-time payments
 * - Late payments (daysLate & lateFee)
 * - Partial payments (status PARCIAL)
 * - Solo-interest payments with roll-over extension when delayPolicy === 'EXTENDER_PLAZO'
 * - Extraordinary capital prepayments at any time (reduces remaining balance & future interest!)
 */
export function recalculateLoanFromEvents(loan: Loan, overrideAsOfDate?: string): Loan {
  if (!loan.terms) return loan;

  const terms = loan.terms;
  const events = [...(loan.events || [])].sort((a, b) => a.date.localeCompare(b.date));
  const asOfDate = overrideAsOfDate || loan.asOfDate || getTodayIso();

  const soloInterestMonths = events
    .filter((e) => e.type === 'SOLO_INTERES' && e.cuotaNumber)
    .map((e) => e.cuotaNumber as number);

  // Count extension events (SOLO_INTERES extends the loan by +1 month when delayPolicy === 'EXTENDER_PLAZO')
  const soloInteresRollOvers =
    terms.delayPolicy === 'EXTENDER_PLAZO'
      ? events.filter((e) => e.type === 'SOLO_INTERES').length
      : 0;

  // Map extra prepayments from events into virtual prepayments by month
  const virtualPrepayments: CapitalPrepayment[] = [...(terms.prepayments || [])];
  const eventoAdelantos = events.filter((e) => e.type === 'ADELANTO_CAPITAL');
  for (const ev of eventoAdelantos) {
    if (ev.cuotaNumber && ev.allocation.capital > 0) {
      virtualPrepayments.push({
        id: ev.id,
        month: ev.cuotaNumber,
        amount: ev.allocation.capital,
      });
    }
  }

  const effectiveTerms: LoanTerms = {
    ...terms,
    prepayments: virtualPrepayments,
  };

  // Start from the baseline schedule (without marking overdue yet)
  const baseCuotas = generateSchedule(effectiveTerms, {
    extraDelayMonths: soloInteresRollOvers,
    soloInterestMonths,
  });

  // Apply non-extraordinary events to cuotas
  let paidCapitalTotal = 0;
  let totalLateFees = 0;
  let totalInterest = 0;

  const cuotas: Cuota[] = baseCuotas.map((c) => ({
    ...c,
    paidAmount: 0,
    shortfallAmount: 0,
    shortfallInterest: 0,
    shortfallMonths: 0,
    paymentEvents: [],
    status: 'FUTURO' as CuotaStatus,
  }));

  for (const ev of events) {
    paidCapitalTotal = round2(paidCapitalTotal + (ev.allocation?.capital || 0));

    if (ev.type === 'ADELANTO_CAPITAL') {
      continue; // Already reflected in virtualPrepayments
    }

    const target =
      (ev.cuotaNumber ? cuotas.find((c) => c.number === ev.cuotaNumber) : undefined) ||
      cuotas.find((c) => c.status !== 'PAGADO');

    if (!target) continue;

    target.paymentEvents = [...(target.paymentEvents || []), ev];
    target.paidAmount = round2((target.paidAmount || 0) + ev.amountPaid);
    target.paidDateIso = ev.date;
    target.paidDate = formatIsoToDisplay(ev.date);
    target.paymentMethod = ev.paymentMethod;
    target.transactionId = ev.transactionId;
    target.receiptNumber = ev.receiptNumber;
    target.note = ev.note || target.note;

    if (target.dueDateIso) {
      const diff = diffDaysIso(ev.date, target.dueDateIso);
      if (diff > 0) {
        target.daysLate = diff;
        target.lateFee = round2(
          Math.max(target.lateFee || 0, ev.allocation.lateFee || calculateLateFee(target.amount, diff, terms))
        );
      }
    }

    const expectedTotal = round2(target.capital + target.interest + target.insurance + (target.lateFee || 0));
    target.amount = expectedTotal;

    if (ev.type === 'SOLO_INTERES') {
      target.status = 'SOLO_INTERES';
      if (terms.delayPolicy === 'EXTENDER_PLAZO') {
        target.note = ev.note || 'Solo pagó interés — capital extendido +1 mes';
      } else {
        target.note = ev.note || 'Solo pagó interés — capital sigue pendiente';
      }
    } else if (ev.type === 'CANCELACION_TOTAL' || target.paidAmount + 0.01 >= expectedTotal) {
      target.status = 'PAGADO';
    } else {
      target.status = 'PARCIAL';
    }
  }

  // Recompute status / delays for unpaid cuotas against asOfDate
  let hasNextPending = false;
  let hasOverdue = false;

  const finalRegularCuota = cuotas[cuotas.length - 1];
  const lastRegularNumber = finalRegularCuota?.number || terms.termMonths;
  const periodStep = getRatePeriodMonths(terms.ratePeriod);
  const originalMonthlyRate = getMonthlyRate(terms.rate, terms.ratePeriod);
  const shortfallMonthlyRate =
    typeof terms.shortfallRateMonthly === 'number' && terms.shortfallRateMonthly >= 0
      ? terms.shortfallRateMonthly / 100
      : originalMonthlyRate;
  const transferredItems: ShortfallItem[] = [];
  const pendingMonthItems: ShortfallItem[] = [];

  for (const c of cuotas) {
    if (c.status === 'PAGADO') {
      c.shortfallAmount = 0;
      c.shortfallInterest = 0;
      c.shortfallMonths = 0;
      c.shortfallRatePercent = undefined;
      c.shortfallPassedMonth = false;
      c.shortfallTransferDate = undefined;
      totalInterest = round2(totalInterest + c.interest);
      totalLateFees = round2(totalLateFees + (c.lateFee || 0));
      continue;
    }

    if (c.status === 'SOLO_INTERES') {
      c.shortfallAmount = 0;
      c.shortfallInterest = 0;
      c.shortfallMonths = 0;
      c.shortfallRatePercent = undefined;
      c.shortfallPassedMonth = false;
      c.shortfallTransferDate = undefined;
      totalInterest = round2(totalInterest + c.interest);
      totalLateFees = round2(totalLateFees + (c.lateFee || 0));
      continue;
    }

    const baseAmt = round2(c.capital + c.interest + c.insurance);
    const nextDueIso =
      c.dueDateIso
        ? computeDueDateIso(c.dueDateIso, periodStep, terms.dateRule)
        : computeDueDateIso(terms.firstDueDate, c.number * periodStep, terms.dateRule);
    const passedMonth = diffDaysIso(asOfDate, nextDueIso) >= 0;

    if (c.dueDateIso) {
      const diff = diffDaysIso(asOfDate, c.dueDateIso);
      if (c.status === 'PARCIAL') {
        const accruedLate = c.lateFee || 0;
        if (passedMonth) {
          // Once the partial payment crosses into the next month, stop daily mora and let
          // the separate shortfallRateMonthly govern the difference moved to final closing.
          c.daysLate = diff > 0 ? diff : 0;
          c.lateFee = accruedLate;
          c.amount = round2(baseAmt + accruedLate);
        } else if (diff > 0) {
          // Within the same month, calculate mora only on the unpaid remainder (never on paid portion).
          const unpaidRemainder = round2(Math.max(0, baseAmt - (c.paidAmount || 0)));
          c.daysLate = diff;
          c.lateFee = round2(Math.max(accruedLate, calculateLateFee(unpaidRemainder, diff, terms)));
          c.amount = round2(baseAmt + c.lateFee);
        } else {
          c.daysLate = accruedLate > 0 ? c.daysLate || 0 : 0;
          c.lateFee = accruedLate;
          c.amount = round2(baseAmt + accruedLate);
        }
      } else if (diff > 0) {
        c.daysLate = diff;
        c.lateFee = calculateLateFee(baseAmt, diff, terms);
        c.amount = round2(baseAmt + c.lateFee);
        c.status = 'VENCIDO';
        hasOverdue = true;
      } else {
        const accruedLate = c.lateFee || 0;
        c.daysLate = accruedLate > 0 ? c.daysLate || 0 : 0;
        c.lateFee = accruedLate;
        c.amount = round2(baseAmt + accruedLate);
        if (!hasNextPending) {
          c.status = 'PENDIENTE';
          hasNextPending = true;
        } else {
          c.status = 'FUTURO';
        }
      }
    }

    // Calculate deferred interest generated by partial-payment shortfall using its OWN monthly rate.
    // Once asOfDate crosses the next month due date ("pasa el mes"), the difference transfers to final closing.
    if (c.status === 'PARCIAL') {
      const totalDue = round2(c.capital + c.interest + c.insurance + (c.lateFee || 0));
      const paidAmt = round2(c.paidAmount || 0);
      const shortfall = round2(Math.max(0, totalDue - paidAmt));
      if (shortfall > 0.01) {
        const monthsUntilEnd = Math.max(0, (lastRegularNumber - c.number) * periodStep);
        const generatedInterest = round2(shortfall * shortfallMonthlyRate * monthsUntilEnd);
        const item: ShortfallItem = {
          cuotaNumber: c.number,
          dueDateIso: c.dueDateIso || terms.firstDueDate,
          dueDate: c.dueDate,
          transferDateIso: nextDueIso,
          transferDate: formatIsoToDisplay(nextDueIso),
          shortfallAmount: shortfall,
          monthsUntilEnd,
          ratePercentMonthly: round2(shortfallMonthlyRate * 100),
          originalRatePercentMonthly: round2(originalMonthlyRate * 100),
          generatedInterest,
          passedMonth,
        };

        c.shortfallAmount = shortfall;
        c.shortfallMonths = monthsUntilEnd;
        c.shortfallRatePercent = round2(shortfallMonthlyRate * 100);
        c.shortfallPassedMonth = passedMonth;
        c.shortfallTransferDate = formatIsoToDisplay(nextDueIso);
        c.shortfallInterest = generatedInterest;

        if (passedMonth) {
          transferredItems.push(item);
        } else {
          pendingMonthItems.push(item);
        }
      }
    }

    totalInterest = round2(totalInterest + c.interest);
    totalLateFees = round2(totalLateFees + (c.lateFee || 0));
  }

  // Build Final Settlement ("Pago final por faltantes que ya pasaron el mes + interés diferido a tasa propia")
  const totalShortfall = round2(transferredItems.reduce((s, item) => s + item.shortfallAmount, 0));
  const totalShortfallInterest = round2(
    transferredItems.reduce((s, item) => s + item.generatedInterest, 0)
  );
  let finalSettlement: FinalSettlement | undefined;

  if ((totalShortfall > 0 || pendingMonthItems.length > 0) && finalRegularCuota) {
    const settlementDueIso = finalRegularCuota.dueDateIso || terms.firstDueDate;
    const settlementDueDisplay = finalRegularCuota.dueDate;
    finalSettlement = {
      dueDateIso: settlementDueIso,
      dueDate: settlementDueDisplay,
      totalShortfall,
      totalDeferredInterest: totalShortfallInterest,
      totalToPayAtEnd: round2(totalShortfall + totalShortfallInterest),
      items: transferredItems,
      pendingItems: pendingMonthItems,
    };

    if (totalShortfall > 0) {
      cuotas.push({
        number: lastRegularNumber + 1,
        totalCuotas: lastRegularNumber + 1,
        dueDate: settlementDueDisplay,
        dueDateIso: settlementDueIso,
        balanceBefore: totalShortfall,
        balanceAfter: 0,
        amount: finalSettlement.totalToPayAtEnd,
        capital: totalShortfall,
        interest: totalShortfallInterest,
        insurance: 0,
        shortfallRatePercent: round2(shortfallMonthlyRate * 100),
        shortfallPassedMonth: true,
        paidAmount: 0,
        status: 'FUTURO',
        isFinalSettlement: true,
        note: `Liquidación final: diferencia trasladada de ${transferredItems.length} cuota(s) que pasó el mes + interés al ${round2(shortfallMonthlyRate * 100)}%/mes`,
      });

      const countWithSettlement = cuotas.length;
      for (const c of cuotas) {
        c.totalCuotas = countWithSettlement;
      }

      totalInterest = round2(totalInterest + totalShortfallInterest);
    }
  }

  // If no unpaid cuota is marked PENDIENTE/VENCIDO/PARCIAL, check remaining
  const remainingAmount = round2(Math.max(0, terms.principal - paidCapitalTotal));
  const nextUnpaid = cuotas.find(
    (c) => c.status === 'VENCIDO' || c.status === 'PENDIENTE' || c.status === 'PARCIAL'
  );

  const status: Loan['status'] =
    remainingAmount <= 0.01 && totalShortfall <= 0.01
      ? 'FINALIZADO'
      : hasOverdue
      ? 'EN MORA'
      : 'EN CURSO';

  return {
    ...loan,
    asOfDate,
    status,
    remainingAmount,
    nextDueDate: nextUnpaid?.dueDate || 'Finalizado',
    cuotas,
    totalInterest,
    totalLateFees,
    totalShortfall,
    totalShortfallInterest,
    finalSettlement,
    effectiveMonths: Math.max(1, Math.round(terms.termMonths || 1)) + soloInteresRollOvers,
    annualRate: terms.rate,
    rateType: getRatePeriodLabel(terms.ratePeriod),
  };
}

export function buildLoanFromTerms(meta: {
  id: string;
  codeNumber: string;
  category: string;
  title: string;
  terms: LoanTerms;
  asOfDate?: string;
  events?: PaymentEvent[];
}): Loan {
  const baseLoan: Loan = {
    id: meta.id,
    codeNumber: meta.codeNumber,
    category: meta.category,
    title: meta.title,
    status: 'EN CURSO',
    totalAmount: meta.terms.principal,
    remainingAmount: meta.terms.principal,
    annualRate: meta.terms.rate,
    rateType: getRatePeriodLabel(meta.terms.ratePeriod),
    currency: meta.terms.currency,
    startDate: formatIsoToDisplay(meta.terms.firstDueDate),
    nextDueDate: formatIsoToDisplay(meta.terms.firstDueDate),
    cuotas: [],
    terms: meta.terms,
    events: meta.events || [],
    asOfDate: meta.asOfDate || meta.terms.firstDueDate,
  };

  return recalculateLoanFromEvents(baseLoan, baseLoan.asOfDate);
}

/**
 * Generates side-by-side comparison ("la resulta") of:
 * 1. Solo Interés (capital al final)
 * 2. Interés + Capital (Lineal simple — fijo sobre capital inicial)
 * 3. Interés + Capital (Francés — cuota fija sobre saldo)
 * 4. Interés + Capital (Alemán — capital fijo sobre saldo)
 * Plus optional Adelanto and Retraso comparison scenarios.
 */
export function compareLoanScenarios(
  terms: LoanTerms,
  options?: { extraDelayMonths?: number; simulatedDelayDays?: number }
): ScenarioSummary[] {
  const summarize = (
    id: string,
    label: string,
    shortLabel: string,
    description: string,
    customTerms: LoanTerms,
    bulletInterestRef: number,
    delayOpts?: { extraDelayMonths?: number; asOfDate?: string }
  ): ScenarioSummary => {
    const cuotas = generateSchedule(customTerms, {
      includePrepayments: true,
      extraDelayMonths: delayOpts?.extraDelayMonths,
      asOfDate: delayOpts?.asOfDate,
    });
    const totalCapital = round2(cuotas.reduce((s, c) => s + c.capital, 0));
    const totalInterest = round2(cuotas.reduce((s, c) => s + c.interest, 0));
    const totalInsurance = round2(cuotas.reduce((s, c) => s + c.insurance, 0));
    const totalLateFees = round2(cuotas.reduce((s, c) => s + (c.lateFee || 0), 0));
    const totalToPay = round2(totalCapital + totalInterest + totalInsurance + totalLateFees);

    return {
      id,
      label,
      shortLabel,
      description,
      system: customTerms.paymentMode === 'SOLO_INTERES' ? 'BULLET' : customTerms.amortizationSystem,
      interestMethod: customTerms.interestMethod,
      monthlyPaymentFirst: cuotas[0]?.amount || 0,
      monthlyPaymentLast: cuotas[cuotas.length - 1]?.amount || 0,
      totalCapital,
      totalInterest,
      totalInsurance,
      totalLateFees,
      totalToPay,
      effectiveMonths:
        Math.max(1, Math.round(customTerms.termMonths || 1)) +
        Math.max(0, Math.round(delayOpts?.extraDelayMonths || 0)),
      interestSavingsVsBullet: round2(bulletInterestRef - totalInterest),
      cuotas,
    };
  };

  const bulletTerms: LoanTerms = {
    ...terms,
    paymentMode: 'SOLO_INTERES',
    amortizationSystem: 'BULLET',
    interestMethod: 'SIMPLE_INICIAL',
  };
  const bulletCuotas = generateSchedule(bulletTerms, { includePrepayments: true });
  const bulletInterestRef = round2(bulletCuotas.reduce((s, c) => s + c.interest, 0));

  const scenarios: ScenarioSummary[] = [
    summarize(
      'bullet',
      'Solo Interés + Capital al Final',
      'Solo Interés',
      'Pagas únicamente interés cada mes y devuelves todo el capital en la última cuota.',
      bulletTerms,
      bulletInterestRef
    ),
    summarize(
      'lineal',
      'Interés + Capital (Lineal Simple)',
      'Int+Cap Lineal',
      'Cuota constante: interés fijo sobre capital inicial + capital dividido en partes iguales.',
      {
        ...terms,
        paymentMode: 'INTERES_MAS_CAPITAL',
        amortizationSystem: 'LINEAL_SIMPLE',
        interestMethod: 'SIMPLE_INICIAL',
      },
      bulletInterestRef
    ),
    summarize(
      'frances',
      'Interés + Capital (Francés)',
      'Francés',
      'Cuota fija con interés calculado sobre el saldo pendiente (baja el interés cada mes).',
      {
        ...terms,
        paymentMode: 'INTERES_MAS_CAPITAL',
        amortizationSystem: 'FRANCES',
        interestMethod: 'SOBRE_SALDO',
      },
      bulletInterestRef
    ),
    summarize(
      'aleman',
      'Interés + Capital (Alemán)',
      'Alemán',
      'Capital fijo cada mes + interés decreciente sobre saldo (el menor costo en intereses).',
      {
        ...terms,
        paymentMode: 'INTERES_MAS_CAPITAL',
        amortizationSystem: 'ALEMAN',
        interestMethod: 'SOBRE_SALDO',
      },
      bulletInterestRef
    ),
  ];

  // Optional delay scenario (roll-over months)
  const delayMonths = options?.extraDelayMonths || 0;
  if (delayMonths > 0) {
    scenarios.push(
      summarize(
        'delay',
        `Con Retraso (+${delayMonths} ${delayMonths === 1 ? 'mes' : 'meses'})`,
        `+${delayMonths}m retraso`,
        `Si el deudor solo paga interés durante ${delayMonths} ${delayMonths === 1 ? 'mes' : 'meses'} y extiende el plazo.`,
        terms,
        bulletInterestRef,
        { extraDelayMonths: delayMonths }
      )
    );
  }

  return scenarios;
}

export function formatMoney(amount: number, currency = 'S/'): string {
  const prefix = currency.endsWith(' ') ? currency : `${currency} `;
  return `${prefix}${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function getPaymentModeLabel(terms?: LoanTerms): string {
  if (!terms) return 'Cuota Estándar';
  if (terms.paymentMode === 'SOLO_INTERES') return 'Solo Interés + Capital al Final';
  if (terms.amortizationSystem === 'LINEAL_SIMPLE') return 'Int + Cap (Lineal Simple)';
  if (terms.amortizationSystem === 'FRANCES') return 'Int + Cap (Francés)';
  if (terms.amortizationSystem === 'ALEMAN') return 'Int + Cap (Alemán)';
  return 'Int + Cap';
}

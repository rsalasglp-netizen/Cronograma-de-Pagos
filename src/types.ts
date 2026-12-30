export type CuotaStatus =
  | 'PAGADO'
  | 'PENDIENTE'
  | 'FUTURO'
  | 'VENCIDO'
  | 'PARCIAL'
  | 'SOLO_INTERES';

export type RatePeriod = 'MENSUAL' | 'TRIMESTRAL' | 'SEMESTRAL' | 'ANUAL';
export type DateRule = 'DIA_FIJO_MES' | 'CADA_30_DIAS';
export type PaymentMode = 'SOLO_INTERES' | 'INTERES_MAS_CAPITAL';
export type InterestMethod = 'SIMPLE_INICIAL' | 'SOBRE_SALDO';
export type AmortizationSystem = 'BULLET' | 'LINEAL_SIMPLE' | 'FRANCES' | 'ALEMAN';
export type LateFeeType = 'NINGUNA' | 'PORCENTAJE_DIARIO' | 'PORCENTAJE_MENSUAL' | 'MONTO_FIJO';
export type DelayPolicy = 'MANTENER_PLAZO' | 'EXTENDER_PLAZO';

export type PaymentEventType =
  | 'PAGO_CUOTA'
  | 'SOLO_INTERES'
  | 'ADELANTO_CAPITAL'
  | 'PAGO_PARCIAL'
  | 'CANCELACION_TOTAL';

export interface CapitalPrepayment {
  id: string;
  month: number; // 1-indexed month number
  amount: number;
}

export interface LoanTerms {
  principal: number;
  currency: 'S/' | 'US$';
  rate: number; // percentage, e.g. 10 for 10%
  ratePeriod: RatePeriod;
  termMonths: number;
  firstDueDate: string; // ISO YYYY-MM-DD
  dateRule: DateRule;
  paymentMode: PaymentMode;
  interestMethod: InterestMethod;
  amortizationSystem: AmortizationSystem;
  graceDays: number;
  lateFeeType: LateFeeType;
  lateFeeValue: number;
  delayPolicy: DelayPolicy;
  insuranceMonthly: number;
  shortfallRateMonthly?: number; // Optional override % mensual for partial-payment shortfalls
  prepayments: CapitalPrepayment[];
}

export interface ShortfallItem {
  cuotaNumber: number;
  dueDateIso: string;
  dueDate: string;
  transferDateIso: string;
  transferDate: string;
  shortfallAmount: number;
  monthsUntilEnd: number;
  ratePercentMonthly: number;
  originalRatePercentMonthly: number;
  generatedInterest: number;
  passedMonth: boolean;
}

export interface FinalSettlement {
  dueDateIso: string;
  dueDate: string;
  totalShortfall: number;
  totalDeferredInterest: number;
  totalToPayAtEnd: number;
  items: ShortfallItem[];
  pendingItems: ShortfallItem[]; // Partial payments still inside their month (preview)
}

export interface PaymentAllocation {
  lateFee: number;
  interest: number;
  insurance: number;
  capital: number;
}

export interface PaymentEvent {
  id: string;
  date: string; // ISO YYYY-MM-DD
  cuotaNumber?: number;
  amountPaid: number;
  type: PaymentEventType;
  allocation: PaymentAllocation;
  paymentMethod: string;
  transactionId: string;
  receiptNumber: string;
  note?: string;
}

export interface Cuota {
  number: number;
  totalCuotas: number;
  dueDate: string; // Display date e.g. "15 Abr, 2026"
  dueDateIso?: string; // ISO YYYY-MM-DD
  balanceBefore?: number;
  balanceAfter?: number;
  amount: number; // Total due (capital + interest + insurance + lateFee)
  capital: number;
  interest: number;
  insurance: number;
  prepayment?: number;
  lateFee?: number;
  daysLate?: number;
  paidAmount?: number;
  shortfallAmount?: number; // Unpaid remainder of a partial cuota
  shortfallInterest?: number; // Deferred interest accrued by this shortfall until loan end
  shortfallMonths?: number; // Months from this cuota until loan maturity
  shortfallRatePercent?: number; // Distinct monthly % rate applied to the shortfall
  shortfallPassedMonth?: boolean; // True once asOfDate crosses next due date -> moved to final closing
  shortfallTransferDate?: string; // Formatted date when difference moves to final closing
  paymentEvents?: PaymentEvent[]; // Complete registry of partial/full payments on this cuota
  status: CuotaStatus;
  paidDate?: string;
  paidDateIso?: string;
  paymentMethod?: string;
  transactionId?: string;
  receiptNumber?: string;
  note?: string;
  isExtension?: boolean;
  isFinalSettlement?: boolean;
}

export interface Loan {
  id: string;
  codeNumber: string; // e.g. "#4829"
  category: string; // e.g. "PRÉSTAMO PERSONAL"
  title: string; // e.g. "Préstamo Referencia Excel"
  status: 'EN CURSO' | 'FINALIZADO' | 'EN REVISIÓN' | 'EN MORA';
  totalAmount: number;
  remainingAmount: number;
  annualRate: number; // kept for legacy displays
  rateType: string; // e.g. "mensual" | "fixed"
  currency: string; // "S/" or "US$"
  startDate: string;
  nextDueDate: string;
  cuotas: Cuota[];
  terms?: LoanTerms;
  events?: PaymentEvent[];
  asOfDate?: string; // ISO YYYY-MM-DD used to compute overdue / delay
  totalInterest?: number;
  totalLateFees?: number;
  totalShortfall?: number;
  totalShortfallInterest?: number;
  finalSettlement?: FinalSettlement;
  effectiveMonths?: number;
}

export interface ScenarioSummary {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
  system: AmortizationSystem;
  interestMethod: InterestMethod;
  monthlyPaymentFirst: number;
  monthlyPaymentLast: number;
  totalCapital: number;
  totalInterest: number;
  totalInsurance: number;
  totalLateFees: number;
  totalToPay: number;
  effectiveMonths: number;
  interestSavingsVsBullet: number;
  cuotas: Cuota[];
}

export interface PaymentReceipt {
  id: string;
  receiptNumber: string;
  loanId: string;
  loanTitle: string;
  cuotaNumber: number;
  totalCuotas: number;
  amount: number;
  paymentDate: string;
  paymentMethod: string;
  bankRef: string;
  cardLastDigits?: string;
  userEmail: string;
}

export type TabType = 'dashboard' | 'calculator' | 'payments' | 'history' | 'admin';

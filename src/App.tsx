import React, { useCallback, useEffect, useState } from 'react';
import { Cuota, Loan, PaymentEvent, PaymentEventType, TabType } from './types';
import { INITIAL_LOANS } from './data/mockLoans';
import {
  allocatePayment,
  getTodayIso,
  recalculateLoanFromEvents,
  round2,
} from './domain/loanEngine';
import {
  AuthSession,
  clearSession,
  getActiveSession,
  getAuthSettings,
  getUserInitials,
} from './auth/authService';
import { LoginScreen } from './components/LoginScreen';
import { Header } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { ScheduleView } from './views/ScheduleView';
import { DashboardView } from './views/DashboardView';
import { CalculatorDraftState, CalculatorView } from './views/CalculatorView';
import { HistoryView } from './views/HistoryView';
import { PaymentModal } from './components/PaymentModal';
import { ReceiptModal } from './components/ReceiptModal';
import { PdfModal } from './components/PdfModal';
import { InfoModal } from './components/InfoModal';
import { SimulateModal } from './components/SimulateModal';
import { ProfileModal } from './components/ProfileModal';

export default function App() {
  const [session, setSession] = useState<AuthSession | null>(() => getActiveSession());
  const [lockReason, setLockReason] = useState<'inactivity' | 'manual' | null>(null);
  const [inactivityMinutes, setInactivityMinutes] = useState<number>(
    () => getAuthSettings().inactivityMinutes
  );

  const LIVE_LOAN_ID = 'loan-excel-base';
  const [loans, setLoans] = useState<Loan[]>(INITIAL_LOANS);
  const [calculatorDraft, setCalculatorDraft] = useState<CalculatorDraftState | null>(null);
  const [selectedLoanId, setSelectedLoanId] = useState<string>(LIVE_LOAN_ID);
  const [activeTab, setActiveTab] = useState<TabType>('calculator');

  // Modal states
  const [payModalCuota, setPayModalCuota] = useState<Cuota | null>(null);
  const [receiptModalData, setReceiptModalData] = useState<{
    cuota: Cuota;
    loan: Loan;
  } | null>(null);
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [isInfoModalOpen, setIsInfoModalOpen] = useState(false);
  const [isSimulateModalOpen, setIsSimulateModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

  const handleLogout = useCallback((reason: 'inactivity' | 'manual' = 'manual') => {
    clearSession();
    setIsProfileModalOpen(false);
    setPayModalCuota(null);
    setReceiptModalData(null);
    setIsPdfModalOpen(false);
    setIsInfoModalOpen(false);
    setIsSimulateModalOpen(false);
    setLockReason(reason);
    setSession(null);
  }, []);

  // Live sync from the main Calculator ("hoja principal") into the main Pagos schedule
  const handleCalculatorLiveSync = useCallback(
    (draft: CalculatorDraftState & { effectiveTitle: string }) => {
      setCalculatorDraft(draft);
      const effectiveTermMonths =
        draft.selectedScenarioId === 'delay'
          ? draft.terms.termMonths + (draft.simulatedDelayMonths || 0)
          : draft.terms.termMonths;
      const effectiveTerms = {
        ...draft.terms,
        termMonths: Math.max(1, effectiveTermMonths),
      };

      setLoans((prevLoans) =>
        prevLoans.map((loan) => {
          if (loan.id !== LIVE_LOAN_ID) return loan;
          const nextCategory =
            draft.selectedScenarioId === 'delay'
              ? `EN VIVO · +${draft.simulatedDelayMonths}m RETRASO`
              : `${(draft.personName.trim() || 'CLIENTE').toUpperCase()} · EN VIVO`;
          const updated: Loan = {
            ...loan,
            title: draft.effectiveTitle || loan.title,
            category: nextCategory,
            currency: effectiveTerms.currency,
            totalAmount: effectiveTerms.principal,
            terms: effectiveTerms,
          };
          return recalculateLoanFromEvents(updated, loan.asOfDate);
        })
      );
    },
    []
  );

  // Auto-lock on inactivity
  useEffect(() => {
    if (!session || inactivityMinutes <= 0) return;

    let timerId: number;
    const resetTimer = () => {
      window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        handleLogout('inactivity');
      }, inactivityMinutes * 60_000);
    };

    const events = ['mousemove', 'keydown', 'click', 'touchstart', 'scroll'] as const;
    events.forEach((evt) => window.addEventListener(evt, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      window.clearTimeout(timerId);
      events.forEach((evt) => window.removeEventListener(evt, resetTimer));
    };
  }, [session, inactivityMinutes, handleLogout]);

  // Auth Gate
  if (!session) {
    return (
      <LoginScreen
        lockReason={lockReason}
        onAuthenticated={(newSession) => {
          setLockReason(null);
          setSession(newSession);
        }}
      />
    );
  }

  // Active Loan object
  const activeLoan =
    loans.find((l) => l.id === selectedLoanId) || loans[0] || INITIAL_LOANS[0];

  // Live "fecha de corte" updater to test overdue/delay calculation
  const handleChangeAsOfDate = (newAsOfDate: string) => {
    setLoans((prevLoans) =>
      prevLoans.map((loan) => {
        if (loan.id !== activeLoan.id) return loan;
        return recalculateLoanFromEvents(loan, newAsOfDate);
      })
    );
  };

  // Live "plazo en meses" updater to recalculate the active loan schedule immediately
  const handleChangeTermMonths = (newMonths: number) => {
    const clamped = Math.max(1, Math.min(120, Math.round(newMonths)));
    if (activeLoan.id === LIVE_LOAN_ID) {
      setCalculatorDraft((prev) =>
        prev
          ? { ...prev, terms: { ...prev.terms, termMonths: clamped } }
          : prev
      );
    }
    setLoans((prevLoans) =>
      prevLoans.map((loan) => {
        if (loan.id !== activeLoan.id || !loan.terms) return loan;
        const updatedLoan: Loan = {
          ...loan,
          terms: {
            ...loan.terms,
            termMonths: clamped,
          },
        };
        return recalculateLoanFromEvents(updatedLoan, loan.asOfDate);
      })
    );
  };

  // Live "tasa de interés sobre faltante de pago parcial" updater
  const handleChangeShortfallRate = (newRateMonthly: number) => {
    const cleanRate = Math.max(0, newRateMonthly);
    if (activeLoan.id === LIVE_LOAN_ID) {
      setCalculatorDraft((prev) =>
        prev
          ? { ...prev, terms: { ...prev.terms, shortfallRateMonthly: cleanRate } }
          : prev
      );
    }
    setLoans((prevLoans) =>
      prevLoans.map((loan) => {
        if (loan.id !== activeLoan.id || !loan.terms) return loan;
        const updatedLoan: Loan = {
          ...loan,
          terms: {
            ...loan.terms,
            shortfallRateMonthly: cleanRate,
          },
        };
        return recalculateLoanFromEvents(updatedLoan, loan.asOfDate);
      })
    );
  };

  // Payment Handler (records real PaymentEvent and recalculates schedule)
  const handlePaymentSuccess = (paymentDetails: {
    cuotaNumber: number;
    paymentMethod: string;
    transactionId: string;
    receiptNumber: string;
    dateIso: string;
    amountPaid: number;
    paymentType: PaymentEventType;
    note?: string;
  }) => {
    setLoans((prevLoans) =>
      prevLoans.map((loan) => {
        if (loan.id !== activeLoan.id) return loan;

        const targetCuota = loan.cuotas.find((c) => c.number === paymentDetails.cuotaNumber);
        const allocation = allocatePayment(
          paymentDetails.amountPaid,
          {
            lateFee: targetCuota?.lateFee || 0,
            interest: targetCuota?.interest || 0,
            insurance: targetCuota?.insurance || 0,
            capital: targetCuota?.capital || 0,
          },
          paymentDetails.paymentType
        );

        const newEvent: PaymentEvent = {
          id: `ev-${Date.now()}`,
          date: paymentDetails.dateIso,
          cuotaNumber: paymentDetails.cuotaNumber,
          amountPaid: round2(paymentDetails.amountPaid),
          type: paymentDetails.paymentType,
          allocation,
          paymentMethod: paymentDetails.paymentMethod,
          transactionId: paymentDetails.transactionId,
          receiptNumber: paymentDetails.receiptNumber,
          note: paymentDetails.note,
        };

        const updatedLoan: Loan = {
          ...loan,
          events: [...(loan.events || []), newEvent],
        };

        return recalculateLoanFromEvents(updatedLoan, loan.asOfDate);
      })
    );
  };

  // Extraordinary Capital Prepayment Handler
  const handleApplyExtraPayment = (
    extraAmount: number,
    month: number,
    strategy: 'plazo' | 'cuota'
  ) => {
    setLoans((prevLoans) =>
      prevLoans.map((loan) => {
        if (loan.id !== activeLoan.id) return loan;

        if (loan.terms) {
          const event: PaymentEvent = {
            id: `ev-extra-${Date.now()}`,
            date: loan.asOfDate || getTodayIso(),
            cuotaNumber: month,
            amountPaid: round2(extraAmount),
            type: 'ADELANTO_CAPITAL',
            allocation: {
              lateFee: 0,
              interest: 0,
              insurance: 0,
              capital: round2(extraAmount),
            },
            paymentMethod: 'Adelanto de Capital',
            transactionId: `TXN-EXT-${Math.floor(100000 + Math.random() * 900000)}`,
            receiptNumber: `REC-EXT-${Math.floor(100 + Math.random() * 900)}`,
            note: `Adelanto de capital mes ${month} (${strategy === 'plazo' ? 'reduce plazo' : 'reduce cuota/interés'})`,
          };

          const updatedLoan: Loan = {
            ...loan,
            events: [...(loan.events || []), event],
          };

          return recalculateLoanFromEvents(updatedLoan, loan.asOfDate);
        }

        return loan;
      })
    );
  };

  // Reset events on active loan (handy for testing scenarios)
  const handleResetLoanEvents = () => {
    setLoans((prevLoans) =>
      prevLoans.map((loan) => {
        if (loan.id !== activeLoan.id) return loan;
        const cleared: Loan = {
          ...loan,
          events: [],
        };
        return recalculateLoanFromEvents(cleared, loan.terms?.firstDueDate || loan.asOfDate);
      })
    );
  };

  // Add Loan from Calculator
  const handleAddSimulatedLoan = (newLoan: Loan) => {
    setLoans((prev) => [newLoan, ...prev]);
    setSelectedLoanId(newLoan.id);
    setActiveTab('payments');
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col font-sans">
      {/* Top Header */}
      <Header
        title="Cronograma de Pagos"
        loans={loans}
        selectedLoanId={selectedLoanId}
        userInitials={getUserInitials(session.name)}
        userName={session.name}
        userRole={session.role}
        onSelectLoan={(id) => setSelectedLoanId(id)}
        onOpenProfile={() => setIsProfileModalOpen(true)}
        onLogout={() => handleLogout('manual')}
        onBack={() => setActiveTab('dashboard')}
      />

      {/* Main Content Area */}
      <main className="flex-1 pt-20 pb-24 px-4 max-w-5xl w-full mx-auto">
        {activeTab === 'payments' && (
          <ScheduleView
            loan={activeLoan}
            isLiveConnected={activeLoan.id === LIVE_LOAN_ID}
            onGoToCalculator={() => setActiveTab('calculator')}
            onPayCuota={(cuota) => setPayModalCuota(cuota)}
            onViewReceipt={(cuota) =>
              setReceiptModalData({ cuota, loan: activeLoan })
            }
            onDownloadPdf={() => setIsPdfModalOpen(true)}
            onMoreInfo={() => setIsInfoModalOpen(true)}
            onSimulate={() => setIsSimulateModalOpen(true)}
            onChangeAsOfDate={handleChangeAsOfDate}
            onChangeShortfallRate={handleChangeShortfallRate}
            onChangeTermMonths={handleChangeTermMonths}
            onResetEvents={handleResetLoanEvents}
          />
        )}

        {activeTab === 'dashboard' && (
          <DashboardView
            loans={loans}
            session={session}
            onSelectLoanAndNavigate={(id) => {
              setSelectedLoanId(id);
              setActiveTab('payments');
            }}
            onOpenCalculator={() => setActiveTab('calculator')}
          />
        )}

        {activeTab === 'calculator' && (
          <CalculatorView
            defaultPersonName={session.name}
            createdByEmail={session.email}
            initialDraft={calculatorDraft}
            onLiveSync={handleCalculatorLiveSync}
            onAddSimulatedLoan={handleAddSimulatedLoan}
          />
        )}

        {activeTab === 'history' && (
          <HistoryView
            loans={loans}
            onViewReceipt={(cuota, loan) => setReceiptModalData({ cuota, loan })}
          />
        )}
      </main>

      {/* Bottom Navigation */}
      <BottomNav
        activeTab={activeTab}
        onChangeTab={(tab) => {
          if (tab === 'payments' && activeTab === 'calculator') {
            setSelectedLoanId(LIVE_LOAN_ID);
          }
          setActiveTab(tab);
        }}
      />

      {/* Dialogs & Modals */}
      {payModalCuota && (
        <PaymentModal
          loan={activeLoan}
          cuota={payModalCuota}
          onClose={() => setPayModalCuota(null)}
          onSuccess={(paymentDetails) => handlePaymentSuccess(paymentDetails)}
        />
      )}

      {receiptModalData && (
        <ReceiptModal
          loan={receiptModalData.loan}
          cuota={receiptModalData.cuota}
          onClose={() => setReceiptModalData(null)}
        />
      )}

      {isPdfModalOpen && (
        <PdfModal loan={activeLoan} onClose={() => setIsPdfModalOpen(false)} />
      )}

      {isInfoModalOpen && (
        <InfoModal
          onClose={() => setIsInfoModalOpen(false)}
          onOpenSimulate={() => setIsSimulateModalOpen(true)}
        />
      )}

      {isSimulateModalOpen && (
        <SimulateModal
          loan={activeLoan}
          onClose={() => setIsSimulateModalOpen(false)}
          onApplyExtraPayment={(amount, month, strat) =>
            handleApplyExtraPayment(amount, month, strat)
          }
        />
      )}

      {isProfileModalOpen && (
        <ProfileModal
          session={session}
          onClose={() => setIsProfileModalOpen(false)}
          onLogout={() => handleLogout('manual')}
          onSettingsChanged={(mins) => setInactivityMinutes(mins)}
        />
      )}
    </div>
  );
}

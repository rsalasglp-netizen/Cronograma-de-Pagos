import React, { useCallback, useEffect, useState } from 'react';
import { Cuota, Loan, LoanTerms, PaymentEvent, PaymentEventType, TabType } from './types';
import { INITIAL_LOANS } from './data/mockLoans';
import {
  allocatePayment,
  formatIsoToDisplay,
  getTodayIso,
  recalculateLoanFromEvents,
  round2,
} from './domain/loanEngine';
import {
  AuthSession,
  getAuthSettings,
  getUserInitials,
  logAuditEvent,
  restoreSupabaseSession,
  signOutUser,
} from './auth/authService';
import {
  deleteCloudLoan,
  fetchCloudLoans,
  subscribeToCloudTable,
  upsertCloudLoan,
} from './storage/cloudRepository';
import { supabase } from './lib/supabaseClient';
import { LoginScreen } from './components/LoginScreen';
import { Header } from './components/Header';
import { BottomNav, NAV_ITEMS } from './components/BottomNav';
import { ScheduleView } from './views/ScheduleView';
import { DashboardView } from './views/DashboardView';
import { CalculatorDraftState, CalculatorView } from './views/CalculatorView';
import { HistoryView } from './views/HistoryView';
import { AdminUsersView } from './views/AdminUsersView';
import { ExtornoModal } from './components/ExtornoModal';
import { EditLoanModal } from './components/EditLoanModal';
import { PaymentModal } from './components/PaymentModal';
import { ReceiptModal } from './components/ReceiptModal';
import { PdfModal } from './components/PdfModal';
import { InfoModal } from './components/InfoModal';
import { SimulateModal } from './components/SimulateModal';
import { ProfileModal } from './components/ProfileModal';

const TAB_TITLES: Record<TabType, string> = {
  dashboard: 'Resumen general',
  calculator: 'Simulador de créditos',
  payments: 'Cronograma de pagos',
  history: 'Historial de movimientos',
  admin: 'Administración de usuarios',
};

export default function App() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isBooting, setIsBooting] = useState<boolean>(true);
  const [lockReason, setLockReason] = useState<'inactivity' | 'manual' | null>(null);
  const [inactivityMinutes, setInactivityMinutes] = useState<number>(
    () => getAuthSettings().inactivityMinutes
  );

  const LIVE_LOAN_ID = 'loan-excel-base';
  const [loans, setLoans] = useState<Loan[]>(INITIAL_LOANS);
  const [calculatorDraft, setCalculatorDraft] = useState<CalculatorDraftState | null>(null);
  const [selectedLoanId, setSelectedLoanId] = useState<string>(LIVE_LOAN_ID);
  const [activeTab, setActiveTab] = useState<TabType>('calculator');

  // Restore Supabase session on boot
  useEffect(() => {
    let active = true;
    restoreSupabaseSession()
      .then((restored) => {
        if (active) setSession(restored);
      })
      .finally(() => {
        if (active) setIsBooting(false);
      });

    const sub = supabase?.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setSession(null);
      }
    });

    return () => {
      active = false;
      sub?.data.subscription.unsubscribe();
    };
  }, []);

  const [syncNotice, setSyncNotice] = useState<{
    kind: 'ok' | 'error';
    text: string;
  } | null>(null);

  const showSyncToast = useCallback((kind: 'ok' | 'error', text: string) => {
    setSyncNotice({ kind, text });
    window.setTimeout(() => {
      setSyncNotice((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  }, []);

  const persistLoanToCloud = useCallback(
    (loan: Loan, activeSession: AuthSession | null) => {
      if (!activeSession || loan.id === LIVE_LOAN_ID) return;
      void upsertCloudLoan(loan, activeSession).then((res) => {
        if (!res.ok) {
          showSyncToast('error', `Error al guardar en BD: ${res.error || 'intenta de nuevo'}`);
        } else {
          showSyncToast('ok', 'Guardado y sincronizado en Supabase');
        }
      });
    },
    [showSyncToast]
  );

  const syncLoansFromCloud = useCallback(async () => {
    if (!session) return;
    const res = await fetchCloudLoans();
    if (!res.ok) {
      showSyncToast('error', `Error al leer BD: ${res.error || 'sin conexión'}`);
      return;
    }
    const remote = res.data || [];
    setLoans((prev) => {
      const liveLoan = prev.find((l) => l.id === LIVE_LOAN_ID) || INITIAL_LOANS[0];
      const remoteMap = new Map(remote.map((r) => [r.id, r]));
      const mergedRemote = remote.filter((r) => r.id !== LIVE_LOAN_ID);
      const liveFromRemote = remoteMap.get(LIVE_LOAN_ID);
      return [liveFromRemote || liveLoan, ...mergedRemote];
    });
  }, [session, showSyncToast]);

  // Initial sync + Realtime subscription + refresh on tab focus
  useEffect(() => {
    if (!session) return;
    void syncLoansFromCloud();

    const unsubscribeLoans = subscribeToCloudTable('loans', () => {
      void syncLoansFromCloud();
    });

    const handleFocus = () => {
      void syncLoansFromCloud();
    };
    window.addEventListener('focus', handleFocus);

    return () => {
      unsubscribeLoans();
      window.removeEventListener('focus', handleFocus);
    };
  }, [session, syncLoansFromCloud]);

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
  const [extornoTargetLoan, setExtornoTargetLoan] = useState<Loan | null>(null);
  const [editTargetLoan, setEditTargetLoan] = useState<Loan | null>(null);

  const handleLogout = useCallback(
    (reason: 'inactivity' | 'manual' = 'manual') => {
      void signOutUser(session);
      setIsProfileModalOpen(false);
      setPayModalCuota(null);
      setReceiptModalData(null);
      setIsPdfModalOpen(false);
      setIsInfoModalOpen(false);
      setIsSimulateModalOpen(false);
      setLockReason(reason);
      setSession(null);
    },
    [session]
  );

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
              ? `En vivo · +${draft.simulatedDelayMonths}m retraso`
              : `${draft.personName.trim() || 'Cliente'} · En vivo`;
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

  // Booting state while verifying cloud session
  if (isBooting) {
    return (
      <div className="min-h-screen bg-[#f5f7fb] flex items-center justify-center p-4 font-sans">
        <div className="text-center space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center mx-auto animate-pulse">
            <span className="material-symbols-outlined text-[24px]">account_balance_wallet</span>
          </div>
          <p className="text-sm font-semibold text-slate-600">Conectando con la base de datos...</p>
        </div>
      </div>
    );
  }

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

  const isAdmin = session.role === 'admin';
  const effectiveTab: TabType =
    !isAdmin && (activeTab === 'dashboard' || activeTab === 'history' || activeTab === 'admin')
      ? 'calculator'
      : activeTab;

  const handleChangeTab = (tab: TabType) => {
    if (!isAdmin && (tab === 'dashboard' || tab === 'history' || tab === 'admin')) {
      setActiveTab('calculator');
      return;
    }
    if (tab === 'payments' && effectiveTab === 'calculator') {
      setSelectedLoanId(LIVE_LOAN_ID);
    }
    if (session && (tab === 'dashboard' || tab === 'payments' || tab === 'history')) {
      void syncLoansFromCloud();
    }
    setActiveTab(tab);
  };

  // Live "fecha de corte" updater to test overdue/delay calculation
  const handleChangeAsOfDate = (newAsOfDate: string) => {
    setLoans((prevLoans) =>
      prevLoans.map((loan) => {
        if (loan.id !== activeLoan.id) return loan;
        const recalculated = recalculateLoanFromEvents(loan, newAsOfDate);
        persistLoanToCloud(recalculated, session);
        return recalculated;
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
        const recalculated = recalculateLoanFromEvents(updatedLoan, loan.asOfDate);
        persistLoanToCloud(recalculated, session);
        return recalculated;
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
        const recalculated = recalculateLoanFromEvents(updatedLoan, loan.asOfDate);
        persistLoanToCloud(recalculated, session);
        return recalculated;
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

        const recalculated = recalculateLoanFromEvents(updatedLoan, loan.asOfDate);
        if (session) {
          persistLoanToCloud(recalculated, session);
          void logAuditEvent(session, 'PAYMENT_RECORDED', {
            loan_id: recalculated.id,
            title: recalculated.title,
            cuota: paymentDetails.cuotaNumber,
            amount: paymentDetails.amountPaid,
            type: paymentDetails.paymentType,
          });
        }
        return recalculated;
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

          const recalculated = recalculateLoanFromEvents(updatedLoan, loan.asOfDate);
          if (session) {
            persistLoanToCloud(recalculated, session);
            void logAuditEvent(session, 'PAYMENT_RECORDED', {
              loan_id: recalculated.id,
              title: recalculated.title,
              cuota: month,
              amount: extraAmount,
              type: 'ADELANTO_CAPITAL',
            });
          }
          return recalculated;
        }

        return loan;
      })
    );
  };

  // Reset events on active loan
  const handleResetLoanEvents = () => {
    setLoans((prevLoans) =>
      prevLoans.map((loan) => {
        if (loan.id !== activeLoan.id) return loan;
        const cleared: Loan = {
          ...loan,
          events: [],
        };
        const recalculated = recalculateLoanFromEvents(
          cleared,
          loan.terms?.firstDueDate || loan.asOfDate
        );
        persistLoanToCloud(recalculated, session);
        return recalculated;
      })
    );
  };

  // Edit an existing loan's terms (start date, amount, rate, term, etc.) and recalculate schedule
  const handleUpdateLoan = async (
    target: Loan,
    updatedTerms: LoanTerms,
    meta: { title: string; category: string; reason: string }
  ) => {
    const prevTerms = target.terms;
    const updatedLoan: Loan = {
      ...target,
      title: meta.title,
      category: meta.category,
      currency: updatedTerms.currency,
      totalAmount: updatedTerms.principal,
      startDate: formatIsoToDisplay(updatedTerms.firstDueDate),
      terms: updatedTerms,
    };
    const recalculated = recalculateLoanFromEvents(updatedLoan, target.asOfDate);

    // Keep calculator draft in sync when editing the live loan
    if (target.id === LIVE_LOAN_ID) {
      setCalculatorDraft((prev) => ({
        personName: prev?.personName || session.name,
        customTitle: meta.title,
        isTitleManual: true,
        terms: updatedTerms,
        selectedSystem: updatedTerms.amortizationSystem,
        selectedScenarioId: prev?.selectedScenarioId || 'bullet',
        simulatedDelayMonths: prev?.simulatedDelayMonths || 0,
      }));
    } else if (session) {
      const saveRes = await upsertCloudLoan(recalculated, session);
      if (!saveRes.ok) {
        throw new Error(saveRes.error || 'No se pudo guardar los cambios en Supabase.');
      }
      void logAuditEvent(session, 'LOAN_UPDATED', {
        loan_id: recalculated.id,
        code_number: recalculated.codeNumber,
        title: recalculated.title,
        prev_amount: prevTerms?.principal ?? target.totalAmount,
        next_amount: updatedTerms.principal,
        prev_currency: prevTerms?.currency ?? target.currency,
        next_currency: updatedTerms.currency,
        prev_rate: prevTerms?.rate ?? target.annualRate,
        next_rate: updatedTerms.rate,
        prev_rate_period: prevTerms?.ratePeriod ?? target.rateType,
        next_rate_period: updatedTerms.ratePeriod,
        prev_first_due_date: prevTerms?.firstDueDate ?? target.startDate,
        next_first_due_date: updatedTerms.firstDueDate,
        prev_term_months: prevTerms?.termMonths,
        next_term_months: updatedTerms.termMonths,
        reason: meta.reason || 'Actualización manual de condiciones',
      });
    }

    setLoans((prev) => prev.map((l) => (l.id === target.id ? recalculated : l)));
    showSyncToast('ok', `Préstamo actualizado: ${recalculated.codeNumber} · ${recalculated.title}`);
  };

  // Reverse / delete a credit as an auditable EXTORNO
  const handleReverseLoan = async (target: Loan, reason: string) => {
    if (!session) throw new Error('Sesión no activa.');
    if (target.id === LIVE_LOAN_ID) {
      throw new Error('El borrador en vivo de la calculadora no se puede extornar.');
    }

    const delRes = await deleteCloudLoan(target.id);
    if (!delRes.ok) {
      throw new Error(delRes.error || 'No se pudo extornar el crédito en Supabase.');
    }

    await logAuditEvent(session, 'LOAN_REVERSED', {
      loan_id: target.id,
      code_number: target.codeNumber,
      title: target.title,
      category: target.category,
      currency: target.currency,
      total_amount: target.totalAmount,
      remaining_amount: target.remainingAmount,
      payments_count: target.events?.length || 0,
      reason,
    });

    setLoans((prev) => {
      const next = prev.filter((l) => l.id !== target.id);
      if (selectedLoanId === target.id) {
        setSelectedLoanId(next[0]?.id || LIVE_LOAN_ID);
      }
      return next;
    });
    showSyncToast('ok', `Extorno completado: ${target.codeNumber} · ${target.title}`);
  };

  // Add Loan from Calculator
  const handleAddSimulatedLoan = (newLoan: Loan) => {
    setLoans((prev) => [newLoan, ...prev]);
    setSelectedLoanId(newLoan.id);
    setActiveTab('payments');
    if (session) {
      persistLoanToCloud(newLoan, session);
      void logAuditEvent(session, 'LOAN_CREATED', {
        loan_id: newLoan.id,
        title: newLoan.title,
        amount: newLoan.totalAmount,
        currency: newLoan.currency,
      });
    }
  };

  const userInitials = getUserInitials(session.name);

  return (
    <div className="min-h-screen bg-[#f5f7fb] text-slate-900 flex font-sans">
      {/* Desktop Left Sidebar Navigation */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white border-r border-slate-200/70 sticky top-0 h-screen">
        {/* Brand Wordmark */}
        <div className="h-16 px-5 flex items-center gap-3 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm shadow-blue-600/25 shrink-0">
            <span className="material-symbols-outlined text-[20px]">account_balance_wallet</span>
          </div>
          <span className="text-sm font-bold text-slate-900 tracking-tight whitespace-nowrap truncate">
            Cronograma
          </span>
        </div>

        {/* Navigation Links */}
        <nav aria-label="Navegación principal" className="px-3 py-2 space-y-1 flex-1 overflow-y-auto">
          {NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin).map((tab) => {
            const isActive = effectiveTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleChangeTab(tab.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20'
                    : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-[20px] ${
                    isActive ? 'text-white' : 'text-slate-400'
                  }`}
                  style={{
                    fontVariationSettings: isActive ? "'FILL' 1" : "'FILL' 0",
                  }}
                >
                  {tab.icon}
                </span>
                <span>{tab.label}</span>
              </button>
            );
          })}

          {/* Quick Loans Switcher in Sidebar */}
          {loans.length > 0 && (
            <div className="pt-7">
              <p className="px-3.5 pb-2 text-[11px] font-semibold text-slate-400">
                Mis créditos ({loans.length})
              </p>
              <div className="space-y-1">
                {loans.slice(0, 6).map((loan) => {
                  const isCurrent = loan.id === selectedLoanId;
                  const hasOverdue = loan.cuotas.some((c) => c.status === 'VENCIDO');
                  return (
                    <button
                      key={loan.id}
                      type="button"
                      onClick={() => {
                        setSelectedLoanId(loan.id);
                        setActiveTab('payments');
                      }}
                      className={`w-full text-left px-3.5 py-2.5 rounded-xl transition-colors cursor-pointer ${
                        isCurrent && activeTab === 'payments'
                          ? 'bg-slate-100 text-slate-900'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold truncate">{loan.title}</span>
                        {hasOverdue && (
                          <span className="text-[11px] font-semibold text-rose-600 shrink-0">
                            Mora
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5 tabular-nums">
                        {loan.currency} {loan.remainingAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </nav>

        {/* Sidebar Account Footer */}
        <div className="p-3 border-t border-slate-100 shrink-0">
          <button
            type="button"
            onClick={() => setIsProfileModalOpen(true)}
            className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-100/70 transition-colors cursor-pointer text-left"
          >
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center text-xs font-bold shrink-0">
              {userInitials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-900 truncate">{session.name}</p>
              <p className="text-[11px] text-slate-500 truncate">
                {session.role === 'admin' ? 'Administrador' : 'Usuario'}
              </p>
            </div>
            <span className="material-symbols-outlined text-slate-400 text-[18px]">
              chevron_right
            </span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Top Header */}
        <Header
          title={TAB_TITLES[effectiveTab]}
          loans={loans}
          selectedLoanId={selectedLoanId}
          showLoanSelector={effectiveTab === 'payments'}
          userInitials={userInitials}
          userName={session.name}
          userRole={session.role}
          onSelectLoan={(id) => setSelectedLoanId(id)}
          onOpenProfile={() => setIsProfileModalOpen(true)}
          onLogout={() => handleLogout('manual')}
          onBack={() => handleChangeTab(isAdmin ? 'dashboard' : 'calculator')}
        />

        {/* Mobile Loan Selector (when > 1 loan on small screens) */}
        {loans.length > 1 && activeTab === 'payments' && (
          <div className="sm:hidden px-4 pt-3">
            <select
              value={selectedLoanId}
              onChange={(e) => setSelectedLoanId(e.target.value)}
              aria-label="Seleccionar préstamo activo"
              className="w-full text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl px-3 py-2 focus:border-blue-500 focus:outline-none"
            >
              {loans.map((loan) => (
                <option key={loan.id} value={loan.id}>
                  {loan.codeNumber} · {loan.title} ({loan.currency})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Main Content Viewport */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10">
          {effectiveTab === 'payments' && (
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
              onRequestExtorno={(loan) => setExtornoTargetLoan(loan)}
              onRequestEdit={(loan) => setEditTargetLoan(loan)}
            />
          )}

          {isAdmin && effectiveTab === 'dashboard' && (
            <DashboardView
              loans={loans}
              session={session}
              onRefreshCloud={syncLoansFromCloud}
              onRequestExtorno={(loan) => setExtornoTargetLoan(loan)}
              onRequestEdit={(loan) => setEditTargetLoan(loan)}
              onSelectLoanAndNavigate={(id) => {
                setSelectedLoanId(id);
                setActiveTab('payments');
              }}
              onOpenCalculator={() => setActiveTab('calculator')}
            />
          )}

          {effectiveTab === 'calculator' && (
            <CalculatorView
              defaultPersonName={session.name}
              createdByEmail={session.email}
              session={session}
              initialDraft={calculatorDraft}
              onLiveSync={handleCalculatorLiveSync}
              onAddSimulatedLoan={handleAddSimulatedLoan}
            />
          )}

          {isAdmin && effectiveTab === 'history' && (
            <HistoryView
              loans={loans}
              onViewReceipt={(cuota, loan) => setReceiptModalData({ cuota, loan })}
            />
          )}

          {isAdmin && effectiveTab === 'admin' && (
            <AdminUsersView session={session} loans={loans} />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <BottomNav
        activeTab={effectiveTab}
        isAdmin={isAdmin}
        onChangeTab={handleChangeTab}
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

      {extornoTargetLoan && (
        <ExtornoModal
          loan={extornoTargetLoan}
          onClose={() => setExtornoTargetLoan(null)}
          onConfirm={handleReverseLoan}
        />
      )}

      {editTargetLoan && (
        <EditLoanModal
          loan={editTargetLoan}
          onClose={() => setEditTargetLoan(null)}
          onSave={(updatedTerms, meta) =>
            handleUpdateLoan(editTargetLoan, updatedTerms, meta)
          }
        />
      )}

      {syncNotice && (
        <div
          className={`fixed bottom-20 lg:bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl border text-xs font-semibold shadow-lg flex items-center gap-2 ${
            syncNotice.kind === 'error'
              ? 'bg-rose-50 border-rose-300 text-rose-800'
              : 'bg-slate-900 border-slate-800 text-white'
          }`}
        >
          <span className="material-symbols-outlined text-[16px]">
            {syncNotice.kind === 'error' ? 'cloud_off' : 'cloud_done'}
          </span>
          {syncNotice.text}
        </div>
      )}
    </div>
  );
}

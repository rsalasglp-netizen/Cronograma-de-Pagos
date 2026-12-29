import React from 'react';
import { Loan } from '../types';

interface HeaderProps {
  title: string;
  loans: Loan[];
  selectedLoanId: string;
  showLoanSelector?: boolean;
  userInitials: string;
  userName: string;
  userRole?: 'admin' | 'usuario';
  onSelectLoan: (loanId: string) => void;
  onOpenProfile: () => void;
  onLogout: () => void;
  onBack?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  title,
  loans,
  selectedLoanId,
  showLoanSelector = true,
  userInitials,
  userName,
  userRole,
  onSelectLoan,
  onOpenProfile,
  onLogout,
  onBack,
}) => {
  return (
    <header className="sticky top-0 z-30 h-14 lg:h-16 bg-white/85 backdrop-blur-xl border-b border-slate-200/70 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
      {/* Left: Contextual Page Title & Optional Loan Switcher */}
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <button
          onClick={onBack}
          id="btn-back-header"
          className="lg:hidden w-9 h-9 rounded-xl bg-slate-100/80 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer flex items-center justify-center shrink-0"
          title="Ir al resumen"
        >
          <span className="material-symbols-outlined text-[20px]">arrow_back</span>
        </button>

        <div className="min-w-0 flex items-center gap-3 flex-1">
          <h1 className="text-sm sm:text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            {title}
          </h1>

          {showLoanSelector && loans.length > 1 && (
            <div className="hidden sm:flex items-center gap-2 min-w-0 max-w-md">
              <span className="text-slate-300" aria-hidden="true">/</span>
              <div className="relative min-w-0 flex-1">
                <select
                  value={selectedLoanId}
                  onChange={(e) => onSelectLoan(e.target.value)}
                  id="select-loan-header"
                  aria-label="Seleccionar préstamo activo"
                  className="w-full appearance-none text-xs font-semibold text-slate-700 bg-slate-100/90 hover:bg-slate-200/70 rounded-xl pl-3.5 pr-8 py-2 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:outline-none cursor-pointer truncate transition-colors"
                >
                  {loans.map((loan) => (
                    <option key={loan.id} value={loan.id}>
                      {loan.codeNumber} · {loan.title} ({loan.currency})
                    </option>
                  ))}
                </select>
                <span className="material-symbols-outlined text-[16px] text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2">
                  unfold_more
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right: Clean Minimal Account Controls */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={onLogout}
          id="btn-logout-header"
          className="h-9 px-3 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
          title="Bloquear / Cerrar sesión"
        >
          <span className="material-symbols-outlined text-[18px]">lock</span>
          <span className="hidden sm:inline">Bloquear</span>
        </button>

        <button
          onClick={onOpenProfile}
          id="btn-profile-header"
          className="h-9 pl-1.5 pr-3 rounded-xl bg-slate-100/90 hover:bg-slate-200/70 transition-colors cursor-pointer flex items-center gap-2 shrink-0"
          title={`Cuenta: ${userName}`}
        >
          <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-[11px] uppercase shadow-2xs">
            {userInitials}
          </span>
          <span className="hidden md:inline text-xs font-semibold text-slate-800 max-w-[110px] truncate">
            {userName.split(' ')[0]}
          </span>
          {userRole === 'admin' && (
            <span className="hidden xl:inline text-[11px] text-slate-400 font-medium">
              · Admin
            </span>
          )}
        </button>
      </div>
    </header>
  );
};

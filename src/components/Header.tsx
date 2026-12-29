import React from 'react';
import { Loan } from '../types';

interface HeaderProps {
  title: string;
  loans: Loan[];
  selectedLoanId: string;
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
  userInitials,
  userName,
  userRole,
  onSelectLoan,
  onOpenProfile,
  onLogout,
  onBack,
}) => {
  const selectedLoan = loans.find((l) => l.id === selectedLoanId);

  return (
    <header className="fixed top-0 w-full h-16 z-40 flex justify-between items-center px-4 sm:px-6 bg-white border-b-2 border-slate-900 shadow-xs transition-all">
      <div className="flex items-center gap-3 sm:gap-4 min-w-0">
        <button
          onClick={onBack}
          id="btn-back-header"
          className="p-1.5 border-2 border-slate-900 text-slate-900 hover:bg-slate-900 hover:text-white transition-all cursor-pointer font-bold shrink-0"
          title="Regresar"
        >
          <span className="material-symbols-outlined text-[20px] block">arrow_back</span>
        </button>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-[14px] sm:text-[16px] font-black tracking-tight text-slate-900 uppercase truncate">
              {title}
            </h1>
            {selectedLoan && (
              <span className="hidden sm:inline-block text-[10px] font-black uppercase tracking-widest px-2 py-0.5 border-2 border-slate-900 bg-amber-300 text-slate-900">
                {selectedLoan.currency === 'S/' ? 'Soles (S/)' : 'Dólares (US$)'}
              </span>
            )}
          </div>
          {loans.length > 1 && (
            <div className="flex items-center gap-1">
              <select
                value={selectedLoanId}
                onChange={(e) => onSelectLoan(e.target.value)}
                id="select-loan-header"
                className="text-[11px] font-bold tracking-wider uppercase text-slate-500 bg-transparent border-none p-0 pr-3 focus:ring-0 cursor-pointer hover:text-slate-900 max-w-[200px] sm:max-w-none truncate"
              >
                {loans.map((loan) => (
                  <option key={loan.id} value={loan.id}>
                    {loan.codeNumber} - {loan.title} ({loan.currency === 'S/' ? 'Soles S/' : 'Dólares US$'})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {selectedLoan && (
          <span className="sm:hidden text-[10px] font-black uppercase tracking-widest px-2 py-0.5 border-2 border-slate-900 bg-amber-300 text-slate-900">
            {selectedLoan.currency === 'S/' ? 'S/' : 'US$'}
          </span>
        )}
        {userRole === 'admin' && (
          <span className="hidden sm:inline-block text-[9px] font-black uppercase tracking-widest px-2 py-1 border-2 border-slate-900 bg-slate-900 text-amber-300">
            ADMIN
          </span>
        )}
        <button
          onClick={onLogout}
          id="btn-logout-header"
          className="h-9 px-2.5 border-2 border-slate-900 bg-white text-slate-900 hover:bg-red-600 hover:border-red-900 hover:text-white transition-all cursor-pointer flex items-center gap-1 text-[10px] font-black uppercase tracking-wider"
          title="Bloquear / Cerrar sesión"
        >
          <span className="material-symbols-outlined text-[16px]">lock</span>
          <span className="hidden md:inline">Bloquear</span>
        </button>
        <button
          onClick={onOpenProfile}
          id="btn-profile-header"
          className="w-9 h-9 border-2 border-slate-900 bg-slate-900 text-white hover:bg-indigo-600 hover:border-indigo-600 transition-all cursor-pointer flex items-center justify-center font-black text-xs uppercase"
          title={`Cuenta: ${userName}`}
        >
          {userInitials}
        </button>
      </div>
    </header>
  );
};

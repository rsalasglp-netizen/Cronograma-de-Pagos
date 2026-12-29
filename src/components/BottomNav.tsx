import React from 'react';
import { TabType } from '../types';

interface BottomNavProps {
  activeTab: TabType;
  onChangeTab: (tab: TabType) => void;
}

export const NAV_ITEMS: { id: TabType; label: string; icon: string }[] = [
  { id: 'dashboard', label: 'Resumen', icon: 'dashboard' },
  { id: 'calculator', label: 'Simulador', icon: 'calculate' },
  { id: 'payments', label: 'Pagos', icon: 'calendar_month' },
  { id: 'history', label: 'Historial', icon: 'history' },
];

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onChangeTab }) => {
  return (
    <nav
      aria-label="Navegación principal móvil"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-14 bg-white/95 backdrop-blur-md border-t border-slate-200/80 flex justify-around items-center px-2"
    >
      {NAV_ITEMS.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            id={`nav-tab-${tab.id}`}
            onClick={() => onChangeTab(tab.id)}
            className={`flex flex-col items-center justify-center min-w-[68px] py-1 px-3 rounded-xl transition-colors cursor-pointer ${
              isActive
                ? 'text-blue-600 bg-blue-50/80'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <span
              className="material-symbols-outlined text-[20px] leading-none"
              style={{
                fontVariationSettings: isActive ? "'FILL' 1" : "'FILL' 0",
              }}
            >
              {tab.icon}
            </span>
            <span className="text-[11px] font-semibold mt-0.5 whitespace-nowrap">
              {tab.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
};

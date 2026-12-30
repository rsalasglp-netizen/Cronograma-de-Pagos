import React from 'react';
import { TabType } from '../types';

interface BottomNavProps {
  activeTab: TabType;
  isAdmin?: boolean;
  onChangeTab: (tab: TabType) => void;
}

export const NAV_ITEMS: { id: TabType; label: string; icon: string; adminOnly?: boolean }[] = [
  { id: 'dashboard', label: 'Resumen', icon: 'dashboard', adminOnly: true },
  { id: 'calculator', label: 'Simulador', icon: 'calculate' },
  { id: 'payments', label: 'Pagos', icon: 'calendar_month' },
  { id: 'history', label: 'Historial', icon: 'history', adminOnly: true },
  { id: 'admin', label: 'Usuarios', icon: 'manage_accounts', adminOnly: true },
];

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  isAdmin = false,
  onChangeTab,
}) => {
  const visibleItems = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);

  return (
    <nav
      aria-label="Navegación principal móvil"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-14 bg-white/95 backdrop-blur-md border-t border-slate-200/80 flex justify-around items-center px-1"
    >
      {visibleItems.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            id={`nav-tab-${tab.id}`}
            onClick={() => onChangeTab(tab.id)}
            className={`flex flex-col items-center justify-center min-w-[58px] py-1 px-2 rounded-xl transition-colors cursor-pointer ${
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
            <span className="text-[10px] font-semibold mt-0.5 whitespace-nowrap">
              {tab.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
};

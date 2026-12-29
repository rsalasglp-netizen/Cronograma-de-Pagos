import React from 'react';
import { TabType } from '../types';

interface BottomNavProps {
  activeTab: TabType;
  onChangeTab: (tab: TabType) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onChangeTab }) => {
  const tabs: { id: TabType; label: string; icon: string }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
    { id: 'calculator', label: 'Calculator', icon: 'calculate' },
    { id: 'payments', label: 'Payments', icon: 'calendar_month' },
    { id: 'history', label: 'History', icon: 'history' },
  ];

  return (
    <nav className="fixed bottom-0 w-full z-40 bg-white border-t-2 border-slate-900 flex justify-around items-center px-4 py-2.5">
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            id={`nav-tab-${tab.id}`}
            onClick={() => onChangeTab(tab.id)}
            className={`flex flex-col items-center justify-center px-4 py-1.5 transition-all cursor-pointer ${
              isActive
                ? 'bg-slate-900 text-white border-2 border-slate-900'
                : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100 border-2 border-transparent'
            }`}
          >
            <span
              className="material-symbols-outlined text-[20px]"
              style={{
                fontVariationSettings: isActive ? "'FILL' 1" : "'FILL' 0",
              }}
            >
              {tab.icon}
            </span>
            <span className="text-[10px] font-black uppercase tracking-widest mt-0.5">
              {tab.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
};


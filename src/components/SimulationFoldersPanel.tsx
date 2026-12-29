import React from 'react';
import {
  SimulationFolder,
  SimulationVersion,
} from '../storage/simulationArchive';
import { formatMoney } from '../domain/loanEngine';

interface SimulationFoldersPanelProps {
  folders: SimulationFolder[];
  selectedFolderKey: string | null;
  onSelectFolder: (folderKey: string) => void;
  onLoadVersion: (version: SimulationVersion) => void;
  onExportVersion: (version: SimulationVersion) => void;
  onDeleteVersion: (folderKey: string, versionId: string) => void;
}

export const SimulationFoldersPanel: React.FC<SimulationFoldersPanelProps> = ({
  folders,
  selectedFolderKey,
  onSelectFolder,
  onLoadVersion,
  onExportVersion,
  onDeleteVersion,
}) => {
  const activeFolder =
    folders.find((f) => f.folderKey === selectedFolderKey) || folders[0] || null;

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleString('es-PE', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  return (
    <div className="bg-white border-2 border-slate-900 p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b-2 border-slate-900 pb-3">
        <div>
          <span className="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 bg-indigo-100 border border-indigo-900 text-indigo-950 inline-block mb-1">
            Control de Versiones
          </span>
          <h3 className="text-lg font-black text-slate-900 uppercase tracking-tight">
            Carpetas de Simulaciones por Persona
          </h3>
          <p className="text-xs font-bold text-slate-500">
            Cada simulación se guarda como una versión inmutable (`v1`, `v2`, ...) dentro de la carpeta con el nombre de la persona.
          </p>
        </div>
        <span className="text-[10px] font-black uppercase px-2.5 py-1 border-2 border-slate-900 bg-slate-100 self-start sm:self-auto">
          {folders.length} {folders.length === 1 ? 'carpeta' : 'carpetas'}
        </span>
      </div>

      {folders.length === 0 ? (
        <div className="border-2 border-dashed border-slate-300 py-8 text-center space-y-1">
          <span className="material-symbols-outlined text-[40px] text-slate-300">
            folder_open
          </span>
          <p className="text-xs font-black uppercase text-slate-700">
            Aún no hay carpetas de simulaciones
          </p>
          <p className="text-[11px] font-bold text-slate-500">
            Ingresa el nombre de la persona y pulsa <strong>GUARDAR VERSIÓN</strong> o <strong>GUARDAR COMO MI CRÉDITO</strong>.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          {/* Folders List */}
          <div className="md:col-span-4 space-y-2">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">
              Carpetas
            </p>
            <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
              {folders.map((folder) => {
                const isSelected = activeFolder?.folderKey === folder.folderKey;
                return (
                  <button
                    key={folder.folderKey}
                    type="button"
                    onClick={() => onSelectFolder(folder.folderKey)}
                    className={`w-full p-3 border-2 text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-900 border-slate-300 hover:border-slate-900'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`material-symbols-outlined text-[20px] shrink-0 ${
                          isSelected ? 'text-amber-300' : 'text-amber-600'
                        }`}
                      >
                        folder
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-black uppercase truncate">
                          {folder.personName}
                        </p>
                        <p
                          className={`text-[9px] font-bold truncate ${
                            isSelected ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          {folder.versions.length}{' '}
                          {folder.versions.length === 1 ? 'versión' : 'versiones'}
                        </p>
                      </div>
                    </div>
                    <span className="material-symbols-outlined text-[16px] shrink-0">
                      chevron_right
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Versions Inside Selected Folder */}
          <div className="md:col-span-8 space-y-2">
            {activeFolder && (
              <>
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                    /{activeFolder.personName} — Historial de versiones
                  </p>
                </div>
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {activeFolder.versions.map((ver) => (
                    <div
                      key={ver.id}
                      className="border-2 border-slate-900 bg-slate-50 p-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-black uppercase px-2 py-0.5 bg-slate-900 text-amber-300 font-mono">
                              {ver.versionLabel}
                            </span>
                            <h4 className="text-xs font-black text-slate-900 uppercase">
                              {ver.title}
                            </h4>
                          </div>
                          <p className="text-[10px] font-bold text-slate-500 mt-0.5">
                            {formatDate(ver.createdAt)} • por {ver.createdByEmail}
                          </p>
                        </div>
                        <span className="text-xs font-mono font-black text-slate-900">
                          {formatMoney(ver.summary.totalToPay, ver.summary.currency)}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10px] font-bold text-slate-700 border-t border-slate-200 pt-2">
                        <span>
                          Capital:{' '}
                          <strong className="font-mono">
                            {formatMoney(ver.summary.principal, ver.summary.currency)}
                          </strong>
                        </span>
                        <span>
                          Tasa: <strong>{ver.summary.rate}% {ver.summary.ratePeriod.toLowerCase()}</strong>
                        </span>
                        <span>
                          Faltante: <strong className="text-orange-800">{ver.summary.shortfallRateMonthly}%/m</strong>
                        </span>
                        <span>
                          Plazo: <strong>{ver.summary.effectiveMonths}m</strong>
                        </span>
                        <span>
                          Interés:{' '}
                          <strong className="font-mono text-emerald-700">
                            {formatMoney(ver.summary.totalInterest, ver.summary.currency)}
                          </strong>
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onLoadVersion(ver)}
                          className="px-2.5 py-1 border-2 border-slate-900 bg-white hover:bg-slate-900 hover:text-white text-[10px] font-black uppercase cursor-pointer flex items-center gap-1"
                        >
                          <span className="material-symbols-outlined text-[14px]">
                            restore
                          </span>
                          Cargar
                        </button>
                        <button
                          type="button"
                          onClick={() => onExportVersion(ver)}
                          className="px-2.5 py-1 border-2 border-indigo-900 bg-indigo-50 text-indigo-900 hover:bg-indigo-600 hover:text-white text-[10px] font-black uppercase cursor-pointer flex items-center gap-1"
                        >
                          <span className="material-symbols-outlined text-[14px]">
                            create_new_folder
                          </span>
                          Guardar en carpeta PC
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteVersion(activeFolder.folderKey, ver.id)}
                          className="px-2 py-1 border-2 border-slate-300 bg-white text-red-700 hover:border-red-700 hover:bg-red-50 text-[10px] font-black uppercase cursor-pointer ml-auto"
                          title="Eliminar esta versión"
                        >
                          <span className="material-symbols-outlined text-[14px] block">
                            delete
                          </span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

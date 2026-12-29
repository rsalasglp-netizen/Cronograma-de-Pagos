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
    <section className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
      <div className="px-6 py-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <p className="text-xs font-medium text-blue-600">Control de versiones</p>
          <h3 className="text-base font-bold text-slate-900 mt-0.5">
            Carpetas de simulaciones por persona
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Cada simulación se guarda como una versión inmutable (v1, v2, …) dentro de la carpeta del cliente.
          </p>
        </div>
        <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
          {folders.length} {folders.length === 1 ? 'carpeta' : 'carpetas'}
        </span>
      </div>

      <div className="p-6">
        {folders.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 py-10 px-4 text-center space-y-2">
            <span className="material-symbols-outlined text-[36px] text-slate-300 block">
              folder_open
            </span>
            <p className="text-sm font-semibold text-slate-700">
              Aún no hay carpetas guardadas
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Escribe el nombre de la persona arriba y pulsa <span className="font-semibold text-slate-700">Guardar versión</span> o <span className="font-semibold text-slate-700">Guardar como mi crédito</span> para archivar tu primera simulación.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            {/* Folders List */}
            <div className="md:col-span-4 space-y-2">
              <p className="text-xs font-semibold text-slate-500 px-1">Carpetas</p>
              <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                {folders.map((folder) => {
                  const isSelected = activeFolder?.folderKey === folder.folderKey;
                  return (
                    <button
                      key={folder.folderKey}
                      type="button"
                      onClick={() => onSelectFolder(folder.folderKey)}
                      className={`w-full p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2.5 ${
                        isSelected
                          ? 'bg-blue-50/80 border-blue-200 text-blue-950'
                          : 'bg-white border-slate-200/80 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`material-symbols-outlined text-[20px] shrink-0 ${
                            isSelected ? 'text-blue-600' : 'text-amber-500'
                          }`}
                        >
                          folder
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate text-slate-900">
                            {folder.personName}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {folder.versions.length}{' '}
                            {folder.versions.length === 1 ? 'versión' : 'versiones'}
                          </p>
                        </div>
                      </div>
                      <span className="material-symbols-outlined text-[18px] text-slate-400 shrink-0">
                        chevron_right
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Versions Inside Selected Folder */}
            <div className="md:col-span-8 space-y-2.5">
              {activeFolder && (
                <>
                  <p className="text-xs font-semibold text-slate-500 px-1">
                    {activeFolder.personName} · Historial de versiones
                  </p>
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 bg-white max-h-80 overflow-y-auto">
                    {activeFolder.versions.map((ver) => (
                      <div key={ver.id} className="p-4 space-y-3 hover:bg-slate-50/50 transition-colors">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-mono font-bold text-blue-600">
                                {ver.versionLabel}
                              </span>
                              <span className="text-slate-300" aria-hidden="true">·</span>
                              <h4 className="text-sm font-semibold text-slate-900">
                                {ver.title}
                              </h4>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {formatDate(ver.createdAt)} · por {ver.createdByEmail}
                            </p>
                          </div>
                          <span className="text-sm font-mono font-bold text-slate-900 tabular-nums">
                            {formatMoney(ver.summary.totalToPay, ver.summary.currency)}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                          <span>
                            Capital:{' '}
                            <strong className="font-mono text-slate-800 tabular-nums">
                              {formatMoney(ver.summary.principal, ver.summary.currency)}
                            </strong>
                          </span>
                          <span>
                            Tasa:{' '}
                            <strong className="text-slate-800">
                              {ver.summary.rate}% {ver.summary.ratePeriod.toLowerCase()}
                            </strong>
                          </span>
                          <span>
                            Faltante:{' '}
                            <strong className="text-amber-700">
                              {ver.summary.shortfallRateMonthly}%/m
                            </strong>
                          </span>
                          <span>
                            Plazo: <strong className="text-slate-800">{ver.summary.effectiveMonths}m</strong>
                          </span>
                          <span>
                            Interés:{' '}
                            <strong className="font-mono text-emerald-700 tabular-nums">
                              {formatMoney(ver.summary.totalInterest, ver.summary.currency)}
                            </strong>
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => onLoadVersion(ver)}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5"
                          >
                            <span className="material-symbols-outlined text-[15px]">restore</span>
                            Cargar
                          </button>
                          <button
                            type="button"
                            onClick={() => onExportVersion(ver)}
                            className="px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50/70 text-blue-700 hover:bg-blue-600 hover:text-white text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5"
                          >
                            <span className="material-symbols-outlined text-[15px]">
                              create_new_folder
                            </span>
                            Exportar carpeta
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteVersion(activeFolder.folderKey, ver.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer ml-auto"
                            title="Eliminar esta versión"
                          >
                            <span className="material-symbols-outlined text-[17px] block">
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
    </section>
  );
};

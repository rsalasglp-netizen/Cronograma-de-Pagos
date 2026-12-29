import React, { useEffect, useMemo, useState } from 'react';
import {
  AmortizationSystem,
  CapitalPrepayment,
  DateRule,
  DelayPolicy,
  LateFeeType,
  Loan,
  LoanTerms,
  RatePeriod,
} from '../types';
import {
  buildLoanFromTerms,
  compareLoanScenarios,
  formatMoney,
  getAnnualEquivalentLabel,
} from '../domain/loanEngine';
import {
  SimulationFolder,
  SimulationVersion,
  deleteSimulationVersion,
  exportVersionToPersonFolder,
  getNextVersionNumber,
  listSimulationFolders,
  normalizeFolderKey,
  saveSimulationVersion,
} from '../storage/simulationArchive';
import { SimulationFoldersPanel } from '../components/SimulationFoldersPanel';

export interface CalculatorDraftState {
  personName: string;
  customTitle: string;
  isTitleManual: boolean;
  terms: LoanTerms;
  selectedSystem: AmortizationSystem;
  selectedScenarioId: string;
  simulatedDelayMonths: number;
}

interface CalculatorViewProps {
  defaultPersonName: string;
  createdByEmail: string;
  initialDraft?: CalculatorDraftState | null;
  onLiveSync?: (draft: CalculatorDraftState & { effectiveTitle: string }) => void;
  onAddSimulatedLoan: (loan: Loan) => void;
}

export const CalculatorView: React.FC<CalculatorViewProps> = ({
  defaultPersonName,
  createdByEmail,
  initialDraft,
  onLiveSync,
  onAddSimulatedLoan,
}) => {
  const [personName, setPersonName] = useState<string>(
    initialDraft?.personName || defaultPersonName || 'Usuario'
  );
  const [folders, setFolders] = useState<SimulationFolder[]>(() =>
    listSimulationFolders()
  );
  const [selectedFolderKey, setSelectedFolderKey] = useState<string | null>(
    () => listSimulationFolders()[0]?.folderKey || null
  );
  const [versionNotice, setVersionNotice] = useState<string | null>(null);

  const [customTitle, setCustomTitle] = useState<string>(
    initialDraft?.customTitle || ''
  );
  const [isTitleManual, setIsTitleManual] = useState<boolean>(
    initialDraft?.isTitleManual || false
  );
  const [currency, setCurrency] = useState<'S/' | 'US$'>(
    initialDraft?.terms.currency || 'S/'
  );
  const [principal, setPrincipal] = useState<number>(
    initialDraft?.terms.principal ?? 2100
  );
  const [principalInput, setPrincipalInput] = useState<string>(
    String(initialDraft?.terms.principal ?? 2100)
  );

  const defaultLoanTitle = useMemo(() => {
    const cleanName = personName.trim() || 'Cliente';
    const amt = Math.max(0, Number(principal) || 0).toLocaleString('en-US');
    return `Préstamo ${cleanName} - ${currency} ${amt}`;
  }, [personName, principal, currency]);

  const title = isTitleManual ? customTitle : defaultLoanTitle;
  const [rate, setRate] = useState<number>(initialDraft?.terms.rate ?? 10);
  const [ratePeriod, setRatePeriod] = useState<RatePeriod>(
    initialDraft?.terms.ratePeriod || 'MENSUAL'
  );
  const [termMonths, setTermMonths] = useState<number>(
    initialDraft?.terms.termMonths ?? 6
  );
  const [termMonthsInput, setTermMonthsInput] = useState<string>(
    String(initialDraft?.terms.termMonths ?? 6)
  );
  const [firstDueDate, setFirstDueDate] = useState<string>(
    initialDraft?.terms.firstDueDate || '2026-04-15'
  );
  const [dateRule, setDateRule] = useState<DateRule>(
    initialDraft?.terms.dateRule || 'DIA_FIJO_MES'
  );
  const [selectedSystem, setSelectedSystem] = useState<AmortizationSystem>(
    initialDraft?.selectedSystem || 'BULLET'
  );
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(
    initialDraft?.selectedScenarioId || 'bullet'
  );
  const [insuranceMonthly, setInsuranceMonthly] = useState<number>(
    initialDraft?.terms.insuranceMonthly ?? 0
  );

  // Delay & late fee rules
  const [graceDays, setGraceDays] = useState<number>(
    initialDraft?.terms.graceDays ?? 3
  );
  const [lateFeeType, setLateFeeType] = useState<LateFeeType>(
    initialDraft?.terms.lateFeeType || 'PORCENTAJE_DIARIO'
  );
  const [lateFeeValue, setLateFeeValue] = useState<number>(
    initialDraft?.terms.lateFeeValue ?? 0.5
  );
  const [shortfallRateMonthly, setShortfallRateMonthly] = useState<number>(
    initialDraft?.terms.shortfallRateMonthly ?? 15
  );
  const [delayPolicy, setDelayPolicy] = useState<DelayPolicy>(
    initialDraft?.terms.delayPolicy || 'EXTENDER_PLAZO'
  );
  const [simulatedDelayMonths, setSimulatedDelayMonths] = useState<number>(
    initialDraft?.simulatedDelayMonths ?? 1
  );

  // Capital prepayments (adelantos) — mes 0 means disabled / no prepayment
  const [prepayments, setPrepayments] = useState<CapitalPrepayment[]>(
    initialDraft?.terms.prepayments || []
  );
  const [newPrepMonth, setNewPrepMonth] = useState<number>(0);
  const [newPrepMonthInput, setNewPrepMonthInput] = useState<string>('0');
  const [newPrepAmountInput, setNewPrepAmountInput] = useState<string>('');

  const sanitizeNumericInput = (raw: string): string => {
    const cleaned = raw.replace(/[^0-9.]/g, '');
    const parts = cleaned.split('.');
    const intPart = (parts[0] || '').replace(/^0+(?=\d)/, '');
    if (parts.length > 1) {
      return `${intPart || '0'}.${parts.slice(1).join('').slice(0, 2)}`;
    }
    return intPart;
  };

  const applyTermMonths = (next: number) => {
    const clamped = Math.max(1, Math.min(120, Math.round(next)));
    setTermMonths(clamped);
    setTermMonthsInput(String(clamped));
    setNewPrepMonth((prev) => {
      const nextM = Math.min(prev, clamped);
      setNewPrepMonthInput(String(nextM));
      return nextM;
    });
  };

  const terms: LoanTerms = useMemo(
    () => ({
      principal: Math.max(0, Number(principal) || 0),
      currency,
      rate: Math.max(0, Number(rate) || 0),
      ratePeriod,
      termMonths: Math.max(1, Math.min(120, Math.round(Number(termMonths) || 1))),
      firstDueDate: firstDueDate || '2026-04-15',
      dateRule,
      paymentMode: selectedSystem === 'BULLET' ? 'SOLO_INTERES' : 'INTERES_MAS_CAPITAL',
      interestMethod:
        selectedSystem === 'BULLET' || selectedSystem === 'LINEAL_SIMPLE'
          ? 'SIMPLE_INICIAL'
          : 'SOBRE_SALDO',
      amortizationSystem: selectedSystem,
      graceDays: Math.max(0, Number(graceDays) || 0),
      lateFeeType,
      lateFeeValue: Math.max(0, Number(lateFeeValue) || 0),
      delayPolicy,
      insuranceMonthly: Math.max(0, Number(insuranceMonthly) || 0),
      shortfallRateMonthly: Math.max(0, Number(shortfallRateMonthly) || 0),
      prepayments,
    }),
    [
      principal,
      currency,
      rate,
      ratePeriod,
      termMonths,
      firstDueDate,
      dateRule,
      selectedSystem,
      graceDays,
      lateFeeType,
      lateFeeValue,
      shortfallRateMonthly,
      delayPolicy,
      insuranceMonthly,
      prepayments,
    ]
  );

  const scenarios = useMemo(
    () => compareLoanScenarios(terms, { extraDelayMonths: simulatedDelayMonths }),
    [terms, simulatedDelayMonths]
  );

  // Keep the main "Pagos" schedule live-synced with the calculator ("hoja principal")
  useEffect(() => {
    if (!onLiveSync) return;
    onLiveSync({
      personName,
      customTitle,
      isTitleManual,
      effectiveTitle: title,
      terms,
      selectedSystem,
      selectedScenarioId,
      simulatedDelayMonths,
    });
  }, [
    onLiveSync,
    personName,
    customTitle,
    isTitleManual,
    title,
    terms,
    selectedSystem,
    selectedScenarioId,
    simulatedDelayMonths,
  ]);

  const activeScenario = useMemo(() => {
    const picked = scenarios.find((s) => s.id === selectedScenarioId);
    if (picked) return picked;
    const idMap: Record<AmortizationSystem, string> = {
      BULLET: 'bullet',
      LINEAL_SIMPLE: 'lineal',
      FRANCES: 'frances',
      ALEMAN: 'aleman',
    };
    return scenarios.find((s) => s.id === idMap[selectedSystem]) || scenarios[0];
  }, [scenarios, selectedScenarioId, selectedSystem]);

  const handlePickScenario = (scenarioId: string) => {
    setSelectedScenarioId(scenarioId);
    const sysMap: Record<string, AmortizationSystem> = {
      bullet: 'BULLET',
      lineal: 'LINEAL_SIMPLE',
      frances: 'FRANCES',
      aleman: 'ALEMAN',
    };
    if (sysMap[scenarioId]) {
      setSelectedSystem(sysMap[scenarioId]);
    }
  };

  const handleAddPrepayment = () => {
    if (newPrepMonth <= 0) return;
    const amt = parseFloat(newPrepAmountInput);
    if (Number.isNaN(amt) || amt <= 0) return;
    const clampedMonth = Math.max(1, Math.min(termMonths, Math.round(newPrepMonth)));
    setPrepayments((prev) => [
      ...prev,
      { id: `prep-${Date.now()}`, month: clampedMonth, amount: amt },
    ]);
    setNewPrepAmountInput('');
  };

  const handleRemovePrepayment = (id: string) => {
    setPrepayments((prev) => prev.filter((p) => p.id !== id));
  };

  const handleLoadExcelAdelantoPreset = () => {
    setIsTitleManual(false);
    setCustomTitle('');
    setCurrency('S/');
    setPrincipal(2100);
    setPrincipalInput('2100');
    setRate(10);
    setRatePeriod('MENSUAL');
    applyTermMonths(6);
    setFirstDueDate('2026-04-15');
    setSelectedSystem('BULLET');
    setSelectedScenarioId('bullet');
    setPrepayments([{ id: `prep-${Date.now()}`, month: 2, amount: 1000 }]);
    setNewPrepMonth(2);
    setNewPrepMonthInput('2');
    setNewPrepAmountInput('');
  };

  const nextVersionNumber = useMemo(
    () => getNextVersionNumber(personName),
    [personName, folders]
  );

  const handleSaveVersionOnly = (): SimulationVersion => {
    const saved = saveSimulationVersion({
      personName,
      createdByEmail,
      title,
      activeSystem: selectedSystem,
      simulatedDelayMonths,
      terms,
      activeScenario,
      scenarios,
    });
    const refreshed = listSimulationFolders();
    setFolders(refreshed);
    setSelectedFolderKey(saved.folderKey);
    setVersionNotice(
      `Versión ${saved.versionLabel} guardada en carpeta "${saved.personName}".`
    );
    return saved;
  };

  const handleLoadVersion = (ver: SimulationVersion) => {
    setPersonName(ver.personName);
    setIsTitleManual(true);
    setCustomTitle(ver.title);
    setCurrency(ver.terms.currency);
    setPrincipal(ver.terms.principal);
    setPrincipalInput(String(ver.terms.principal));
    setRate(ver.terms.rate);
    setRatePeriod(ver.terms.ratePeriod);
    applyTermMonths(ver.terms.termMonths);
    setFirstDueDate(ver.terms.firstDueDate);
    setDateRule(ver.terms.dateRule);
    setSelectedSystem(ver.activeSystem);
    const idMap: Record<AmortizationSystem, string> = {
      BULLET: 'bullet',
      LINEAL_SIMPLE: 'lineal',
      FRANCES: 'frances',
      ALEMAN: 'aleman',
    };
    setSelectedScenarioId(idMap[ver.activeSystem]);
    setInsuranceMonthly(ver.terms.insuranceMonthly || 0);
    setGraceDays(ver.terms.graceDays || 0);
    setLateFeeType(ver.terms.lateFeeType);
    setLateFeeValue(ver.terms.lateFeeValue);
    setShortfallRateMonthly(ver.terms.shortfallRateMonthly ?? ver.terms.rate);
    setDelayPolicy(ver.terms.delayPolicy);
    setSimulatedDelayMonths(ver.simulatedDelayMonths || 0);
    setPrepayments(ver.terms.prepayments || []);
    setVersionNotice(`Cargada ${ver.versionLabel} de "${ver.personName}".`);
  };

  const handleExportVersion = async (ver: SimulationVersion) => {
    try {
      const verScenarios = compareLoanScenarios(ver.terms, {
        extraDelayMonths: ver.simulatedDelayMonths || 0,
      });
      const idMap: Record<AmortizationSystem, string> = {
        BULLET: 'bullet',
        LINEAL_SIMPLE: 'lineal',
        FRANCES: 'frances',
        ALEMAN: 'aleman',
      };
      const verActive =
        verScenarios.find((s) => s.id === idMap[ver.activeSystem]) || verScenarios[0];
      const result = await exportVersionToPersonFolder(ver, verActive);
      setVersionNotice(
        result.mode === 'folder'
          ? `Exportado en carpeta PC: ${result.location}`
          : `Descargado: ${result.location}`
      );
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      setVersionNotice('No se pudo exportar la carpeta.');
    }
  };

  const handleDeleteVersion = (folderKey: string, versionId: string) => {
    const next = deleteSimulationVersion(folderKey, versionId);
    setFolders(next);
    if (!next.some((f) => f.folderKey === selectedFolderKey)) {
      setSelectedFolderKey(next[0]?.folderKey || null);
    }
  };

  const handleSaveAsLoan = () => {
    const saved = handleSaveVersionOnly();
    const code = `#${Math.floor(1000 + Math.random() * 9000)}`;
    const newLoan = buildLoanFromTerms({
      id: `loan-custom-${Date.now()}`,
      codeNumber: code,
      category: `${saved.personName.toUpperCase()} • ${saved.versionLabel}`,
      title: title.trim() || `Préstamo ${code}`,
      terms,
      asOfDate: terms.firstDueDate,
    });
    onAddSimulatedLoan(newLoan);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header Banner */}
      <div className="bg-white border-2 border-slate-900 p-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 mb-5 border-b-2 border-slate-900">
          <div>
            <span className="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 bg-amber-300 border-2 border-slate-900 inline-block mb-2">
              Motor de Cálculo Unificado
            </span>
            <h2 className="text-2xl font-black text-slate-900 uppercase tracking-tight">
              Simulador & Comparador de Pagos
            </h2>
            <p className="text-xs font-bold text-slate-500 mt-1">
              Modela fechas reales, tasa mensual/trimestral/semestral/anual, adelantos de capital y retrasos. Compara al instante solo interés vs interés + capital.
            </p>
          </div>
          <button
            type="button"
            onClick={handleLoadExcelAdelantoPreset}
            className="px-3 py-2 border-2 border-slate-900 bg-slate-100 hover:bg-slate-900 hover:text-white text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap"
          >
            Cargar Ejemplo Adelanto (S/ 1,000 mes 2)
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Form (7 cols) */}
          <div className="lg:col-span-7 space-y-5">
            {/* Basic terms */}
            <div className="bg-indigo-50 border-2 border-slate-900 p-3 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-8">
                <label className="text-[10px] font-black uppercase tracking-widest text-indigo-950 block mb-1">
                  Persona / Cliente (Nombre de Carpeta)
                </label>
                <input
                  type="text"
                  value={personName}
                  onChange={(e) => setPersonName(e.target.value)}
                  placeholder="Ej. Roberto Salas"
                  className="w-full text-xs font-black p-2.5 border-2 border-slate-900 bg-white focus:outline-none"
                />
              </div>
              <div className="sm:col-span-4 text-[10px] font-bold text-indigo-900">
                <span className="block uppercase font-black">Carpeta / Próxima</span>
                <span className="font-mono font-black text-xs text-slate-900">
                  /{normalizeFolderKey(personName)} · v{nextVersionNumber}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-8">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-700">
                    Nombre del Préstamo
                  </label>
                  {isTitleManual ? (
                    <button
                      type="button"
                      onClick={() => {
                        setIsTitleManual(false);
                        setCustomTitle('');
                      }}
                      className="text-[9px] font-black uppercase text-indigo-700 hover:underline cursor-pointer"
                      title="Volver al nombre automático dinámico"
                    >
                      Usar automático
                    </button>
                  ) : (
                    <span className="text-[9px] font-bold uppercase text-emerald-700">
                      Automático · editable
                    </span>
                  )}
                </div>
                <input
                  id="input-loan-title"
                  type="text"
                  value={title}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    if (nextVal.trim() === '') {
                      setIsTitleManual(false);
                      setCustomTitle('');
                    } else {
                      setIsTitleManual(true);
                      setCustomTitle(nextVal);
                    }
                  }}
                  placeholder={defaultLoanTitle}
                  className="w-full text-xs font-bold p-2.5 border-2 border-slate-900 focus:outline-none focus:bg-slate-50"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-700 block mb-1">
                  Moneda
                </label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as 'S/' | 'US$')}
                  className="w-full text-xs font-black p-2.5 border-2 border-slate-900 bg-white focus:outline-none"
                >
                  <option value="S/">Soles (S/)</option>
                  <option value="US$">Dólares (US$)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-700 block mb-1">
                  Monto ({currency})
                </label>
                <input
                  id="input-principal"
                  type="text"
                  inputMode="decimal"
                  value={principalInput}
                  onChange={(e) => {
                    const sanitized = sanitizeNumericInput(e.target.value);
                    setPrincipalInput(sanitized);
                    const parsed = parseFloat(sanitized);
                    setPrincipal(Number.isNaN(parsed) ? 0 : parsed);
                  }}
                  onBlur={() => {
                    const parsed = parseFloat(principalInput);
                    if (Number.isNaN(parsed) || parsed <= 0) {
                      setPrincipalInput('');
                      setPrincipal(0);
                    } else {
                      setPrincipalInput(String(parsed));
                      setPrincipal(parsed);
                    }
                  }}
                  placeholder="Ej. 2100"
                  className="w-full text-xs font-black p-2.5 border-2 border-slate-900 font-mono focus:outline-none"
                />
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-700 block mb-1">
                  Interés Mensual (%)
                </label>
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  value={rate}
                  onChange={(e) => setRate(Number(e.target.value))}
                  className="w-full text-xs font-black p-2.5 border-2 border-slate-900 font-mono text-indigo-700 focus:outline-none"
                />
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-700 block mb-1">
                  Frecuencia Pago
                </label>
                <select
                  value={ratePeriod}
                  onChange={(e) => setRatePeriod(e.target.value as RatePeriod)}
                  className="w-full text-xs font-black p-2.5 border-2 border-slate-900 bg-white focus:outline-none"
                >
                  <option value="MENSUAL">Mensual (1m)</option>
                  <option value="TRIMESTRAL">Trimestral (3m)</option>
                  <option value="SEMESTRAL">Semestral (6m)</option>
                  <option value="ANUAL">Anual (12m)</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-700 block mb-1">
                  Plazo (Meses)
                </label>
                <div className="flex border-2 border-slate-900 bg-white">
                  <button
                    type="button"
                    onClick={() => applyTermMonths(termMonths - 1)}
                    className="px-2 bg-slate-100 hover:bg-slate-900 hover:text-white text-xs font-black border-r border-slate-900 cursor-pointer"
                    title="Restar 1 mes"
                  >
                    −
                  </button>
                  <input
                    id="input-term-months"
                    type="text"
                    inputMode="numeric"
                    value={termMonthsInput}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/\D/g, '').slice(0, 3);
                      setTermMonthsInput(raw);
                      const parsed = parseInt(raw, 10);
                      if (!Number.isNaN(parsed) && parsed >= 1) {
                        const clamped = Math.min(120, parsed);
                        setTermMonths(clamped);
                        setNewPrepMonth((prev) => Math.min(prev, clamped));
                      }
                    }}
                    onBlur={() => {
                      const parsed = parseInt(termMonthsInput, 10);
                      if (Number.isNaN(parsed) || parsed < 1) {
                        setTermMonthsInput(String(termMonths));
                      } else {
                        applyTermMonths(parsed);
                      }
                    }}
                    className="w-full min-w-0 text-xs font-black p-2 font-mono text-center focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => applyTermMonths(termMonths + 1)}
                    className="px-2 bg-slate-100 hover:bg-slate-900 hover:text-white text-xs font-black border-l border-slate-900 cursor-pointer"
                    title="Sumar 1 mes"
                  >
                    +
                  </button>
                </div>
                <div className="flex flex-wrap gap-1 mt-1">
                  {[3, 6, 9, 12, 18, 24].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => applyTermMonths(m)}
                      className={`px-1.5 py-0.5 text-[9px] font-black border cursor-pointer ${
                        termMonths === m
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-300 hover:border-slate-900'
                      }`}
                    >
                      {m}m
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-700 block mb-1">
                  1ra Fecha de Pago
                </label>
                <input
                  type="date"
                  value={firstDueDate}
                  onChange={(e) => setFirstDueDate(e.target.value)}
                  className="w-full text-xs font-bold p-2.5 border-2 border-slate-900 bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-700 block mb-1">
                  Regla de Fechas
                </label>
                <select
                  value={dateRule}
                  onChange={(e) => setDateRule(e.target.value as DateRule)}
                  className="w-full text-xs font-bold p-2.5 border-2 border-slate-900 bg-white focus:outline-none"
                >
                  <option value="DIA_FIJO_MES">Mismo día cada mes</option>
                  <option value="CADA_30_DIAS">Cada 30 días (Excel)</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-700 block mb-1">
                  Seguro/Cargo mes
                </label>
                <input
                  type="number"
                  min={0}
                  step={5}
                  value={insuranceMonthly}
                  onChange={(e) => setInsuranceMonthly(Number(e.target.value))}
                  className="w-full text-xs font-bold p-2.5 border-2 border-slate-900 font-mono focus:outline-none"
                />
              </div>
            </div>

            {/* Modalidad */}
            <div>
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-700 block mb-1.5">
                Modalidad Activa para Guardar / Ver Detalle
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: 'BULLET', label: 'Solo Interés', sub: 'Capital al final' },
                  { id: 'LINEAL_SIMPLE', label: 'Int+Cap Lineal', sub: 'Interés fijo' },
                  { id: 'FRANCES', label: 'Francés', sub: 'Cuota fija' },
                  { id: 'ALEMAN', label: 'Alemán', sub: 'Capital fijo' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      const nextSys = opt.id as AmortizationSystem;
                      setSelectedSystem(nextSys);
                      const idMap: Record<AmortizationSystem, string> = {
                        BULLET: 'bullet',
                        LINEAL_SIMPLE: 'lineal',
                        FRANCES: 'frances',
                        ALEMAN: 'aleman',
                      };
                      setSelectedScenarioId(idMap[nextSys]);
                    }}
                    className={`p-2.5 border-2 border-slate-900 text-left transition-all cursor-pointer ${
                      selectedSystem === opt.id && selectedScenarioId !== 'delay'
                        ? 'bg-slate-900 text-white'
                        : 'bg-white text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    <p className="text-[11px] font-black uppercase">{opt.label}</p>
                    <p
                      className={`text-[9px] font-bold mt-0.5 ${
                        selectedSystem === opt.id ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {opt.sub}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Adelantos de Capital */}
            <div
              className={`border-2 p-4 space-y-3 transition-colors ${
                newPrepMonth === 0 && prepayments.length === 0
                  ? 'border-slate-300 bg-slate-100/80'
                  : 'border-slate-900 bg-slate-50'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p
                  className={`text-[10px] font-black uppercase tracking-widest ${
                    newPrepMonth === 0 && prepayments.length === 0
                      ? 'text-slate-500'
                      : 'text-slate-900'
                  }`}
                >
                  Adelantos de Capital (Opcional)
                </p>
                <span className="text-[9px] font-bold uppercase px-2 py-0.5 border border-slate-300 bg-white text-slate-600">
                  {newPrepMonth === 0
                    ? 'Sin adelanto · pon mes ≥ 1 para activar'
                    : `Activo para mes ${newPrepMonth}`}
                </span>
              </div>

              <div className="grid grid-cols-12 gap-2">
                <div className="col-span-4">
                  <input
                    id="input-prep-month"
                    type="text"
                    inputMode="numeric"
                    value={newPrepMonthInput}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 3);
                      setNewPrepMonthInput(raw);
                      const parsed = parseInt(raw, 10);
                      if (Number.isNaN(parsed) || parsed <= 0) {
                        setNewPrepMonth(0);
                      } else {
                        setNewPrepMonth(Math.min(termMonths, parsed));
                      }
                    }}
                    onBlur={() => {
                      const parsed = parseInt(newPrepMonthInput, 10);
                      if (Number.isNaN(parsed) || parsed <= 0) {
                        setNewPrepMonth(0);
                        setNewPrepMonthInput('0');
                      } else {
                        const clamped = Math.min(termMonths, parsed);
                        setNewPrepMonth(clamped);
                        setNewPrepMonthInput(String(clamped));
                      }
                    }}
                    placeholder="0"
                    className="w-full text-xs font-black p-2 border-2 border-slate-900 bg-white font-mono text-center"
                  />
                  <span className="text-[9px] font-bold text-slate-500">
                    Mes (0 = sin adelanto)
                  </span>
                </div>
                <div className={`col-span-5 ${newPrepMonth === 0 ? 'opacity-45' : ''}`}>
                  <input
                    id="input-prep-amount"
                    type="text"
                    inputMode="decimal"
                    disabled={newPrepMonth === 0}
                    value={newPrepMonth === 0 ? '' : newPrepAmountInput}
                    onChange={(e) =>
                      setNewPrepAmountInput(sanitizeNumericInput(e.target.value))
                    }
                    placeholder={newPrepMonth === 0 ? 'Desactivado' : 'Escribe monto'}
                    className="w-full text-xs font-bold p-2 border-2 border-slate-900 bg-white font-mono disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed"
                  />
                  <span className="text-[9px] font-bold text-slate-500">
                    Monto manual ({currency})
                  </span>
                </div>
                <div className={`col-span-3 ${newPrepMonth === 0 ? 'opacity-45' : ''}`}>
                  <button
                    type="button"
                    disabled={
                      newPrepMonth === 0 ||
                      !(parseFloat(newPrepAmountInput) > 0)
                    }
                    onClick={handleAddPrepayment}
                    className="w-full bg-indigo-600 border-2 border-indigo-600 text-white py-2 text-[10px] font-black uppercase tracking-wider hover:bg-indigo-700 cursor-pointer disabled:bg-slate-400 disabled:border-slate-400 disabled:cursor-not-allowed"
                  >
                    + Agregar
                  </button>
                </div>
              </div>

              {prepayments.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {prepayments
                    .slice()
                    .sort((a, b) => a.month - b.month)
                    .map((p) => (
                      <span
                        key={p.id}
                        className="inline-flex items-center gap-1.5 bg-white border-2 border-slate-900 px-2.5 py-1 text-[10px] font-black"
                      >
                        Mes {p.month}: {formatMoney(p.amount, currency)}
                        <button
                          type="button"
                          onClick={() => handleRemovePrepayment(p.id)}
                          className="text-red-600 hover:text-red-800 cursor-pointer font-black"
                          title="Quitar adelanto"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                </div>
              )}
            </div>

            {/* Reglas de Retraso */}
            <div className="border-2 border-slate-900 bg-amber-50 p-4 space-y-3">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-900">
                Reglas en Caso de Retraso
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <label className="text-[9px] font-black uppercase text-slate-600 block mb-1">
                    Días gracia
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={graceDays}
                    onChange={(e) => setGraceDays(Number(e.target.value))}
                    className="w-full text-xs font-bold p-2 border-2 border-slate-900 bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-[9px] font-black uppercase text-slate-600 block mb-1">
                    Tipo Mora
                  </label>
                  <select
                    value={lateFeeType}
                    onChange={(e) => setLateFeeType(e.target.value as LateFeeType)}
                    className="w-full text-[11px] font-bold p-2 border-2 border-slate-900 bg-white"
                  >
                    <option value="NINGUNA">Ninguna</option>
                    <option value="PORCENTAJE_DIARIO">% Diario</option>
                    <option value="PORCENTAJE_MENSUAL">% Mensual</option>
                    <option value="MONTO_FIJO">Monto Fijo</option>
                  </select>
                </div>
                <div>
                  <label className="text-[9px] font-black uppercase text-slate-600 block mb-1">
                    Valor Mora
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={0.1}
                    value={lateFeeValue}
                    onChange={(e) => setLateFeeValue(Number(e.target.value))}
                    disabled={lateFeeType === 'NINGUNA'}
                    className="w-full text-xs font-bold p-2 border-2 border-slate-900 bg-white font-mono disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="text-[9px] font-black uppercase text-slate-600 block mb-1">
                    Si solo paga interés
                  </label>
                  <select
                    value={delayPolicy}
                    onChange={(e) => setDelayPolicy(e.target.value as DelayPolicy)}
                    className="w-full text-[11px] font-bold p-2 border-2 border-slate-900 bg-white"
                  >
                    <option value="EXTENDER_PLAZO">Extiende plazo</option>
                    <option value="MANTENER_PLAZO">Mantiene plazo</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <div>
                  <label className="text-[9px] font-black uppercase text-orange-900 block mb-1">
                    Interés faltante parcial (%/mes)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={shortfallRateMonthly}
                    onChange={(e) => setShortfallRateMonthly(Number(e.target.value))}
                    className="w-full text-xs font-black p-2 border-2 border-orange-900 bg-white font-mono text-orange-900"
                  />
                  <span className="text-[9px] font-bold text-slate-600">
                    Diferente a la tasa mensual original ({rate}%). Se traslada al cierre si pasa el mes.
                  </span>
                </div>
                <div className="flex flex-col justify-center gap-1">
                  <label className="text-[10px] font-black uppercase text-slate-700">
                    Simular retraso adicional: <span className="text-amber-900">{simulatedDelayMonths} {simulatedDelayMonths === 1 ? 'mes' : 'meses'}</span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={6}
                    value={simulatedDelayMonths}
                    onChange={(e) => setSimulatedDelayMonths(Number(e.target.value))}
                    className="w-full accent-slate-900 cursor-pointer"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right Summary Sidebar (5 cols) */}
          <div className="lg:col-span-5 bg-slate-900 text-white border-2 border-slate-900 p-5 flex flex-col justify-between">
            <div className="space-y-4">
              <div>
                <span className="text-[10px] font-black text-amber-300 uppercase tracking-widest block">
                  Resumen — {activeScenario.label}
                </span>
                <p className="text-[11px] text-slate-400 font-bold mt-1">
                  {getAnnualEquivalentLabel(terms)}
                </p>
              </div>

              <div className="border-t border-b border-slate-700 py-3">
                <p className="text-[10px] font-bold uppercase text-slate-400 tracking-widest">
                  Total a Devolver
                </p>
                <p className="text-3xl font-black text-white mt-0.5 font-mono">
                  {formatMoney(activeScenario.totalToPay, currency)}
                </p>
                <p className="text-[11px] text-slate-300 mt-1">
                  1ra cuota: <span className="font-black text-indigo-300">{formatMoney(activeScenario.monthlyPaymentFirst, currency)}</span>
                  {' '}• Última: <span className="font-black text-indigo-300">{formatMoney(activeScenario.monthlyPaymentLast, currency)}</span>
                </p>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400 font-bold uppercase text-[10px]">Capital Total</span>
                  <span className="font-mono font-black">{formatMoney(activeScenario.totalCapital, currency)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 font-bold uppercase text-[10px]">Interés Total</span>
                  <span className="font-mono font-black text-emerald-400">
                    {formatMoney(activeScenario.totalInterest, currency)}
                  </span>
                </div>
                {activeScenario.totalInsurance > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-400 font-bold uppercase text-[10px]">Seguros/Cargos</span>
                    <span className="font-mono font-black">{formatMoney(activeScenario.totalInsurance, currency)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-400 font-bold uppercase text-[10px]">Plazo Efectivo</span>
                  <span className="font-black">{activeScenario.effectiveMonths} meses</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 font-bold uppercase text-[10px]">Ahorro vs Solo Interés</span>
                  <span className="font-mono font-black text-amber-300">
                    {formatMoney(activeScenario.interestSavingsVsBullet, currency)}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-6 space-y-2">
              {versionNotice && (
                <div className="bg-emerald-950 border border-emerald-400 text-emerald-200 px-3 py-2 text-[10px] font-bold">
                  {versionNotice}
                </div>
              )}
              <button
                type="button"
                onClick={handleSaveVersionOnly}
                id="btn-save-simulation-version"
                className="w-full bg-amber-300 border-2 border-amber-200 text-slate-900 py-2.5 text-xs font-black uppercase tracking-widest hover:bg-amber-200 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <span className="material-symbols-outlined text-[18px]">create_new_folder</span>
                GUARDAR VERSIÓN v{nextVersionNumber}
              </button>
              <button
                onClick={handleSaveAsLoan}
                id="btn-add-loan-calculator"
                className="w-full bg-indigo-600 border-2 border-indigo-500 text-white py-3 text-xs font-black uppercase tracking-widest hover:bg-indigo-700 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <span className="material-symbols-outlined text-[18px]">add_circle</span>
                GUARDAR COMO MI CRÉDITO
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* LA RESULTA: Scenario Comparison Table */}
      <div className="bg-white border-2 border-slate-900 p-5">
        <div className="mb-4">
          <h3 className="text-lg font-black text-slate-900 uppercase tracking-tight">
            La Resulta — Comparación de Escenarios
          </h3>
          <p className="text-xs font-bold text-slate-500">
            Haz clic en cualquier escenario para marcarlo y ver su cronograma detallado abajo.
          </p>
        </div>

        <div className="overflow-x-auto border-2 border-slate-900">
          <table className="w-full text-left border-collapse min-w-[720px] text-xs">
            <thead>
              <tr className="bg-slate-900 text-white text-[10px] font-black uppercase tracking-widest">
                <th className="p-3 w-20 text-center">Ver</th>
                <th className="p-3">Escenario</th>
                <th className="p-3">Meses</th>
                <th className="p-3">1ra Cuota</th>
                <th className="p-3">Última Cuota</th>
                <th className="p-3">Interés Total</th>
                <th className="p-3">Total a Pagar</th>
                <th className="p-3">vs Solo Interés</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {scenarios.map((sc) => {
                const isDelay = sc.id === 'delay';
                const isActive = sc.id === activeScenario.id;
                return (
                  <tr
                    key={sc.id}
                    onClick={() => handlePickScenario(sc.id)}
                    className={`cursor-pointer transition-colors ${
                      isActive
                        ? isDelay
                          ? 'bg-amber-200/80 ring-2 ring-inset ring-amber-900'
                          : 'bg-indigo-100/80 ring-2 ring-inset ring-indigo-900'
                        : isDelay
                        ? 'bg-amber-50/70 hover:bg-amber-100/70'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="p-3 text-center">
                      <span
                        className={`inline-flex items-center justify-center px-2 py-0.5 border-2 text-[9px] font-black uppercase ${
                          isActive
                            ? 'bg-slate-900 text-amber-300 border-slate-900'
                            : 'bg-white text-slate-500 border-slate-300'
                        }`}
                      >
                        {isActive ? 'Activo' : 'Elegir'}
                      </span>
                    </td>
                    <td className="p-3">
                      <p className="font-black text-slate-900 uppercase text-[11px]">{sc.label}</p>
                      <p className="text-[10px] text-slate-500 font-medium">{sc.description}</p>
                    </td>
                    <td className="p-3 font-black">{sc.effectiveMonths}</td>
                    <td className="p-3 font-mono font-bold">{formatMoney(sc.monthlyPaymentFirst, currency)}</td>
                    <td className="p-3 font-mono font-bold">{formatMoney(sc.monthlyPaymentLast, currency)}</td>
                    <td className="p-3 font-mono font-black text-emerald-700">
                      {formatMoney(sc.totalInterest, currency)}
                    </td>
                    <td className="p-3 font-mono font-black text-slate-900">
                      {formatMoney(sc.totalToPay, currency)}
                    </td>
                    <td className="p-3 font-mono font-black">
                      {sc.interestSavingsVsBullet > 0.01 ? (
                        <span className="text-emerald-700">
                          Ahorras {formatMoney(sc.interestSavingsVsBullet, currency)}
                        </span>
                      ) : sc.interestSavingsVsBullet < -0.01 ? (
                        <span className="text-red-600">
                          +{formatMoney(Math.abs(sc.interestSavingsVsBullet), currency)} extra
                        </span>
                      ) : (
                        <span className="text-slate-400">Referencia</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Projected Schedule Table */}
      <div className="bg-white border-2 border-slate-900 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-lg font-black text-slate-900 uppercase tracking-tight">
              Cronograma Proyectado — {activeScenario.label} ({activeScenario.cuotas.length}{' '}
              {activeScenario.cuotas.length === 1 ? 'Pago' : 'Pagos'} {ratePeriod.toLowerCase()})
            </h3>
            <p className="text-[11px] font-bold text-slate-500">
              {activeScenario.description}
            </p>
          </div>
          {prepayments.length > 0 && (
            <span className="text-[10px] font-black uppercase px-2.5 py-1 bg-emerald-100 border-2 border-emerald-900 text-emerald-900">
              Incluye {prepayments.length} adelanto(s) de capital
            </span>
          )}
        </div>

        <div className="max-h-80 overflow-auto border-2 border-slate-900">
          <table className="w-full text-left border-collapse text-xs min-w-[700px]">
            <thead className="bg-slate-900 text-white sticky top-0 text-[10px] font-black uppercase tracking-widest">
              <tr>
                <th className="p-2.5">Pago</th>
                <th className="p-2.5">Fecha</th>
                <th className="p-2.5">Saldo Ini.</th>
                <th className="p-2.5">Interés</th>
                <th className="p-2.5">Capital</th>
                <th className="p-2.5">Adelanto</th>
                <th className="p-2.5">Cuota Total</th>
                <th className="p-2.5">Saldo Final</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {activeScenario.cuotas.map((c) => (
                <tr
                  key={c.number}
                  className={
                    c.isExtension
                      ? 'bg-amber-50/80'
                      : c.prepayment
                      ? 'bg-emerald-50/70'
                      : c.status === 'SOLO_INTERES'
                      ? 'bg-indigo-50/50'
                      : 'hover:bg-slate-50'
                  }
                >
                  <td className="p-2.5 font-black text-slate-900">
                    {c.number}
                    {ratePeriod !== 'MENSUAL' && c.note && (
                      <span className="block text-[9px] font-bold text-slate-500">
                        {c.note.replace(/^Suma \d+ cuotas? mensuale?s? \(/, '').replace(/\).*$/, '')}
                      </span>
                    )}
                  </td>
                  <td className="p-2.5 font-bold text-slate-700">{c.dueDate}</td>
                  <td className="p-2.5 font-mono text-slate-600">{formatMoney(c.balanceBefore || 0, currency)}</td>
                  <td className="p-2.5 font-mono font-bold text-emerald-700">{formatMoney(c.interest, currency)}</td>
                  <td className="p-2.5 font-mono font-bold text-slate-900">{formatMoney(c.capital - (c.prepayment || 0), currency)}</td>
                  <td className="p-2.5 font-mono font-black text-indigo-700">
                    {c.prepayment ? formatMoney(c.prepayment, currency) : '—'}
                  </td>
                  <td className="p-2.5 font-mono font-black text-slate-900">{formatMoney(c.amount, currency)}</td>
                  <td className="p-2.5 font-mono font-bold text-slate-600">{formatMoney(c.balanceAfter || 0, currency)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-100 border-t-2 border-slate-900 font-black text-xs">
              <tr>
                <td colSpan={3} className="p-2.5 uppercase">Totales</td>
                <td className="p-2.5 font-mono text-emerald-800">{formatMoney(activeScenario.totalInterest, currency)}</td>
                <td className="p-2.5 font-mono" colSpan={2}>{formatMoney(activeScenario.totalCapital, currency)}</td>
                <td className="p-2.5 font-mono text-slate-900">{formatMoney(activeScenario.totalToPay, currency)}</td>
                <td className="p-2.5 font-mono">{formatMoney(0, currency)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Virtual Folders & Immutable Versions per Person */}
      <SimulationFoldersPanel
        folders={folders}
        selectedFolderKey={selectedFolderKey}
        onSelectFolder={(key) => setSelectedFolderKey(key)}
        onLoadVersion={handleLoadVersion}
        onExportVersion={handleExportVersion}
        onDeleteVersion={handleDeleteVersion}
      />
    </div>
  );
};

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
      `Versión ${saved.versionLabel} guardada en la carpeta "${saved.personName}".`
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
          ? `Exportado en carpeta: ${result.location}`
          : `Archivo descargado: ${result.location}`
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
      category: `${saved.personName} · ${saved.versionLabel}`,
      title: title.trim() || `Préstamo ${code}`,
      terms,
      asOfDate: terms.firstDueDate,
    });
    onAddSimulatedLoan(newLoan);
  };

  const inputBase =
    'w-full text-sm text-slate-900 px-3 py-2.5 rounded-xl border border-slate-200 bg-white placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none transition-all';

  return (
    <div className="space-y-8">
      {/* Page Intro Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-blue-600 mb-1">Motor de cálculo unificado</p>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
            Simulador y comparador de pagos
          </h2>
          <p className="text-sm text-slate-500 mt-1 max-w-2xl">
            Modela fechas reales, frecuencias de pago, adelantos de capital y reglas de retraso. Los cambios se sincronizan al instante con tu cronograma principal.
          </p>
        </div>

        <button
          type="button"
          onClick={handleLoadExcelAdelantoPreset}
          className="self-start sm:self-auto px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shadow-2xs flex items-center gap-1.5"
        >
          <span className="material-symbols-outlined text-[16px] text-blue-600">bolt</span>
          Cargar ejemplo adelanto (S/ 1,000 mes 2)
        </button>
      </div>

      {/* Main Split: Form Canvas (Left 7 cols) + Summary Panel (Right 5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Form Container */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-6 space-y-6">
          {/* Client & Title Section */}
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
              <div className="sm:col-span-8">
                <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                  Persona o cliente
                </label>
                <input
                  type="text"
                  value={personName}
                  onChange={(e) => setPersonName(e.target.value)}
                  placeholder="Ej. Roberto Salas"
                  className={inputBase}
                />
              </div>
              <div className="sm:col-span-4 pb-1">
                <p className="text-[11px] font-medium text-slate-400">Carpeta y versión</p>
                <p className="text-xs font-mono font-semibold text-slate-700 mt-0.5 truncate">
                  /{normalizeFolderKey(personName)} · v{nextVersionNumber}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
              <div className="sm:col-span-8">
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="input-loan-title" className="text-xs font-semibold text-slate-700">
                    Nombre del préstamo
                  </label>
                  {isTitleManual ? (
                    <button
                      type="button"
                      onClick={() => {
                        setIsTitleManual(false);
                        setCustomTitle('');
                      }}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                    >
                      Usar automático
                    </button>
                  ) : (
                    <span className="text-[11px] font-medium text-emerald-600">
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
                  className={inputBase}
                />
              </div>
              <div className="sm:col-span-4">
                <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                  Moneda
                </label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as 'S/' | 'US$')}
                  className={inputBase}
                >
                  <option value="S/">Soles (S/)</option>
                  <option value="US$">Dólares (US$)</option>
                </select>
              </div>
            </div>
          </div>

          <hr className="border-slate-100" />

          {/* Core Financial Inputs */}
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Condiciones financieras</h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label htmlFor="input-principal" className="text-xs font-semibold text-slate-700 block mb-1.5">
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
                  placeholder="2100"
                  className={`${inputBase} font-mono font-semibold tabular-nums`}
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                  Interés mensual (%)
                </label>
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  value={rate}
                  onChange={(e) => setRate(Number(e.target.value))}
                  className={`${inputBase} font-mono font-semibold text-blue-700 tabular-nums`}
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                  Frecuencia
                </label>
                <select
                  value={ratePeriod}
                  onChange={(e) => setRatePeriod(e.target.value as RatePeriod)}
                  className={inputBase}
                >
                  <option value="MENSUAL">Mensual (1m)</option>
                  <option value="TRIMESTRAL">Trimestral (3m)</option>
                  <option value="SEMESTRAL">Semestral (6m)</option>
                  <option value="ANUAL">Anual (12m)</option>
                </select>
              </div>

              <div>
                <label htmlFor="input-term-months" className="text-xs font-semibold text-slate-700 block mb-1.5">
                  Plazo (meses)
                </label>
                <div className="flex items-center rounded-xl border border-slate-200 bg-white overflow-hidden focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/15">
                  <button
                    type="button"
                    onClick={() => applyTermMonths(termMonths - 1)}
                    className="px-2.5 py-2.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 font-semibold transition-colors cursor-pointer"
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
                    className="w-full min-w-0 text-sm font-mono font-semibold text-center text-slate-900 py-2 focus:outline-none tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => applyTermMonths(termMonths + 1)}
                    className="px-2.5 py-2.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 font-semibold transition-colors cursor-pointer"
                    title="Sumar 1 mes"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            {/* Quick Term Presets */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-slate-400 mr-1">Plazos rápidos:</span>
              {[3, 6, 9, 12, 18, 24].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => applyTermMonths(m)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    termMonths === m
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                  }`}
                >
                  {m}m
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                  Primera fecha de pago
                </label>
                <input
                  type="date"
                  value={firstDueDate}
                  onChange={(e) => setFirstDueDate(e.target.value)}
                  className={inputBase}
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                  Regla de fechas
                </label>
                <select
                  value={dateRule}
                  onChange={(e) => setDateRule(e.target.value as DateRule)}
                  className={inputBase}
                >
                  <option value="DIA_FIJO_MES">Mismo día cada mes</option>
                  <option value="CADA_30_DIAS">Cada 30 días</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                  Seguro o cargo mensual
                </label>
                <input
                  type="number"
                  min={0}
                  step={5}
                  value={insuranceMonthly}
                  onChange={(e) => setInsuranceMonthly(Number(e.target.value))}
                  className={`${inputBase} font-mono tabular-nums`}
                />
              </div>
            </div>
          </div>

          <hr className="border-slate-100" />

          {/* Amortization Modality Selector */}
          <div className="space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900">Modalidad de amortización</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[
                { id: 'BULLET', label: 'Solo interés', sub: 'Capital al final' },
                { id: 'LINEAL_SIMPLE', label: 'Lineal simple', sub: 'Interés fijo' },
                { id: 'FRANCES', label: 'Francés', sub: 'Cuota fija' },
                { id: 'ALEMAN', label: 'Alemán', sub: 'Capital fijo' },
              ].map((opt) => {
                const isSelected = selectedSystem === opt.id && selectedScenarioId !== 'delay';
                return (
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
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/80 text-blue-950 ring-1 ring-blue-600/20'
                        : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50 hover:border-slate-300'
                    }`}
                  >
                    <p className="text-xs font-bold">{opt.label}</p>
                    <p
                      className={`text-[11px] mt-0.5 ${
                        isSelected ? 'text-blue-700' : 'text-slate-500'
                      }`}
                    >
                      {opt.sub}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <hr className="border-slate-100" />

          {/* Capital Prepayments */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">Adelantos de capital (opcional)</h3>
              <span className="text-xs text-slate-500">
                {newPrepMonth === 0
                  ? 'Ingresa un mes ≥ 1 para agregar un adelanto'
                  : `Configurando adelanto para mes ${newPrepMonth}`}
              </span>
            </div>

            <div className="grid grid-cols-12 gap-3 items-start">
              <div className="col-span-4">
                <input
                  id="input-prep-month"
                  type="text"
                  inputMode="numeric"
                  value={newPrepMonthInput}
                  onChange={(e) => {
                    const raw = e.target.value
                      .replace(/\D/g, '')
                      .replace(/^0+(?=\d)/, '')
                      .slice(0, 3);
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
                  className={`${inputBase} font-mono text-center tabular-nums`}
                />
                <span className="text-[11px] text-slate-400 block mt-1">
                  Mes (0 = sin adelanto)
                </span>
              </div>

              <div className={`col-span-5 ${newPrepMonth === 0 ? 'opacity-50' : ''}`}>
                <input
                  id="input-prep-amount"
                  type="text"
                  inputMode="decimal"
                  disabled={newPrepMonth === 0}
                  value={newPrepMonth === 0 ? '' : newPrepAmountInput}
                  onChange={(e) =>
                    setNewPrepAmountInput(sanitizeNumericInput(e.target.value))
                  }
                  placeholder={newPrepMonth === 0 ? 'Desactivado' : 'Monto a adelantar'}
                  className={`${inputBase} font-mono tabular-nums disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed`}
                />
                <span className="text-[11px] text-slate-400 block mt-1">
                  Monto ({currency})
                </span>
              </div>

              <div className={`col-span-3 ${newPrepMonth === 0 ? 'opacity-50' : ''}`}>
                <button
                  type="button"
                  disabled={
                    newPrepMonth === 0 || !(parseFloat(newPrepAmountInput) > 0)
                  }
                  onClick={handleAddPrepayment}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white py-2.5 px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed whitespace-nowrap"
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
                    <div
                      key={p.id}
                      className="inline-flex items-center gap-2 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-3 py-1.5 text-xs font-semibold"
                    >
                      <span className="tabular-nums">
                        Mes {p.month}: {formatMoney(p.amount, currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemovePrepayment(p.id)}
                        className="text-emerald-700 hover:text-rose-600 cursor-pointer leading-none text-base"
                        title="Quitar adelanto"
                      >
                        ×
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </div>

          <hr className="border-slate-100" />

          {/* Delay & Late Fee Rules */}
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Reglas en caso de retraso</h3>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="text-xs font-medium text-slate-600 block mb-1.5">
                  Días de gracia
                </label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={graceDays}
                  onChange={(e) => setGraceDays(Number(e.target.value))}
                  className={`${inputBase} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 block mb-1.5">
                  Tipo de mora
                </label>
                <select
                  value={lateFeeType}
                  onChange={(e) => setLateFeeType(e.target.value as LateFeeType)}
                  className={inputBase}
                >
                  <option value="NINGUNA">Ninguna</option>
                  <option value="PORCENTAJE_DIARIO">% Diario</option>
                  <option value="PORCENTAJE_MENSUAL">% Mensual</option>
                  <option value="MONTO_FIJO">Monto fijo</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 block mb-1.5">
                  Valor mora
                </label>
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  value={lateFeeValue}
                  onChange={(e) => setLateFeeValue(Number(e.target.value))}
                  disabled={lateFeeType === 'NINGUNA'}
                  className={`${inputBase} font-mono tabular-nums disabled:opacity-50`}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 block mb-1.5">
                  Si solo paga interés
                </label>
                <select
                  value={delayPolicy}
                  onChange={(e) => setDelayPolicy(e.target.value as DelayPolicy)}
                  className={inputBase}
                >
                  <option value="EXTENDER_PLAZO">Extiende plazo</option>
                  <option value="MANTENER_PLAZO">Mantiene plazo</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <label className="text-xs font-medium text-amber-800 block mb-1.5">
                  Interés faltante parcial (%/mes)
                </label>
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  value={shortfallRateMonthly}
                  onChange={(e) => setShortfallRateMonthly(Number(e.target.value))}
                  className={`${inputBase} font-mono font-semibold text-amber-800 border-amber-200 focus:border-amber-500 focus:ring-amber-500/15 tabular-nums`}
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Diferente a la tasa original ({rate}%). Se traslada al cierre si pasa el mes.
                </p>
              </div>

              <div className="flex flex-col justify-center">
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-medium text-slate-700">
                    Simular retraso adicional
                  </label>
                  <span className="text-xs font-semibold text-blue-700 tabular-nums">
                    {simulatedDelayMonths} {simulatedDelayMonths === 1 ? 'mes' : 'meses'}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={6}
                  value={simulatedDelayMonths}
                  onChange={(e) => setSimulatedDelayMonths(Number(e.target.value))}
                  className="w-full accent-blue-600 cursor-pointer"
                />
                <div className="flex justify-between text-[11px] text-slate-400 mt-1 tabular-nums">
                  <span>0m</span>
                  <span>3m</span>
                  <span>6m</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Summary Sticky Card (5 cols) */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 bg-slate-900 text-white rounded-2xl p-6 shadow-[0_12px_32px_rgba(15,23,42,0.14)] flex flex-col justify-between space-y-6">
          <div className="space-y-5">
            <div>
              <p className="text-xs font-medium text-blue-300">
                Resumen del escenario · {activeScenario.label}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                {getAnnualEquivalentLabel(terms)}
              </p>
            </div>

            <div className="py-5 border-y border-white/10">
              <p className="text-xs font-medium text-slate-400">Total a devolver</p>
              <p className="text-3xl sm:text-4xl font-bold text-white mt-1 font-mono tabular-nums tracking-tight">
                {formatMoney(activeScenario.totalToPay, currency)}
              </p>
              <p className="text-xs text-slate-300 mt-2.5 tabular-nums">
                1ra cuota:{' '}
                <span className="font-semibold text-blue-300">
                  {formatMoney(activeScenario.monthlyPaymentFirst, currency)}
                </span>{' '}
                · Última:{' '}
                <span className="font-semibold text-blue-300">
                  {formatMoney(activeScenario.monthlyPaymentLast, currency)}
                </span>
              </p>
            </div>

            <div className="space-y-3 text-sm">
              <div className="flex justify-between items-center">
                <span className="text-slate-400 text-xs">Capital total</span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatMoney(activeScenario.totalCapital, currency)}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400 text-xs">Interés total</span>
                <span className="font-mono font-semibold text-emerald-400 tabular-nums">
                  {formatMoney(activeScenario.totalInterest, currency)}
                </span>
              </div>
              {activeScenario.totalInsurance > 0 && (
                <div className="flex justify-between items-center">
                  <span className="text-slate-400 text-xs">Seguros y cargos</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatMoney(activeScenario.totalInsurance, currency)}
                  </span>
                </div>
              )}
              <div className="flex justify-between items-center">
                <span className="text-slate-400 text-xs">Plazo efectivo</span>
                <span className="font-semibold tabular-nums">
                  {activeScenario.effectiveMonths} meses
                </span>
              </div>
              <div className="flex justify-between items-center pt-2 border-t border-white/10">
                <span className="text-slate-300 text-xs font-medium">
                  Ahorro vs Solo interés
                </span>
                <span className="font-mono font-bold text-amber-300 tabular-nums">
                  {formatMoney(activeScenario.interestSavingsVsBullet, currency)}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-2.5 pt-2">
            {versionNotice && (
              <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 px-3.5 py-2.5 text-xs font-medium">
                {versionNotice}
              </div>
            )}

            <button
              onClick={handleSaveAsLoan}
              id="btn-add-loan-calculator"
              className="w-full bg-blue-600 hover:bg-blue-500 text-white py-3 px-4 rounded-xl text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 shadow-sm"
            >
              <span className="material-symbols-outlined text-[19px]">add_circle</span>
              Guardar como mi crédito
            </button>

            <button
              type="button"
              onClick={handleSaveVersionOnly}
              id="btn-save-simulation-version"
              className="w-full bg-white/10 hover:bg-white/15 text-white border border-white/15 py-2.5 px-4 rounded-xl text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              <span className="material-symbols-outlined text-[18px]">create_new_folder</span>
              Guardar versión v{nextVersionNumber}
            </button>
          </div>
        </div>
      </div>

      {/* Scenario Comparison Table */}
      <section className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-100">
          <h3 className="text-base font-bold text-slate-900">
            Comparación de escenarios
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Selecciona cualquier fila para inspeccionar su cronograma detallado abajo.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[740px] text-sm">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200/80 text-xs font-semibold text-slate-500">
                <th className="py-3 px-4 w-24 text-center">Selección</th>
                <th className="py-3 px-4">Escenario</th>
                <th className="py-3 px-4 text-right">Meses</th>
                <th className="py-3 px-4 text-right">1ra cuota</th>
                <th className="py-3 px-4 text-right">Última cuota</th>
                <th className="py-3 px-4 text-right">Interés total</th>
                <th className="py-3 px-4 text-right">Total a pagar</th>
                <th className="py-3 px-4 text-right">vs Solo interés</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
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
                          ? 'bg-amber-50/90'
                          : 'bg-blue-50/70'
                        : isDelay
                        ? 'bg-amber-50/30 hover:bg-amber-50/60'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-3.5 px-4 text-center">
                      <span
                        className={`inline-flex items-center justify-center px-2.5 py-1 rounded-lg text-xs font-semibold ${
                          isActive
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {isActive ? 'Activo' : 'Elegir'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-slate-900">{sc.label}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{sc.description}</p>
                    </td>
                    <td className="py-3.5 px-4 text-right font-semibold text-slate-800 tabular-nums">
                      {sc.effectiveMonths}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs font-medium text-slate-700 tabular-nums">
                      {formatMoney(sc.monthlyPaymentFirst, currency)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs font-medium text-slate-700 tabular-nums">
                      {formatMoney(sc.monthlyPaymentLast, currency)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                      {formatMoney(sc.totalInterest, currency)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs font-bold text-slate-900 tabular-nums">
                      {formatMoney(sc.totalToPay, currency)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs font-semibold tabular-nums">
                      {sc.interestSavingsVsBullet > 0.01 ? (
                        <span className="text-emerald-700">
                          Ahorras {formatMoney(sc.interestSavingsVsBullet, currency)}
                        </span>
                      ) : sc.interestSavingsVsBullet < -0.01 ? (
                        <span className="text-rose-600">
                          +{formatMoney(Math.abs(sc.interestSavingsVsBullet), currency)} extra
                        </span>
                      ) : (
                        <span className="text-slate-400 font-sans font-medium">Referencia</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Projected Schedule Table */}
      <section className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Cronograma proyectado · {activeScenario.label}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {activeScenario.cuotas.length}{' '}
              {activeScenario.cuotas.length === 1 ? 'pago' : 'pagos'} ({ratePeriod.toLowerCase()}) · {activeScenario.description}
            </p>
          </div>
          {prepayments.length > 0 && (
            <span className="text-xs font-semibold text-emerald-700">
              Incluye {prepayments.length} adelanto(s) de capital
            </span>
          )}
        </div>

        <div className="max-h-96 overflow-auto">
          <table className="w-full text-left border-collapse text-sm min-w-[740px]">
            <thead className="bg-slate-50 border-b border-slate-200/80 sticky top-0 text-xs font-semibold text-slate-500">
              <tr>
                <th className="py-3 px-4">Pago</th>
                <th className="py-3 px-4">Fecha</th>
                <th className="py-3 px-4 text-right">Saldo inicial</th>
                <th className="py-3 px-4 text-right">Interés</th>
                <th className="py-3 px-4 text-right">Capital</th>
                <th className="py-3 px-4 text-right">Adelanto</th>
                <th className="py-3 px-4 text-right">Cuota total</th>
                <th className="py-3 px-4 text-right">Saldo final</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeScenario.cuotas.map((c) => (
                <tr
                  key={c.number}
                  className={`transition-colors ${
                    c.isExtension
                      ? 'bg-amber-50/60'
                      : c.prepayment
                      ? 'bg-emerald-50/60'
                      : c.status === 'SOLO_INTERES'
                      ? 'bg-blue-50/40'
                      : 'hover:bg-slate-50/80'
                  }`}
                >
                  <td className="py-3 px-4 font-semibold text-slate-900 tabular-nums">
                    #{c.number}
                    {ratePeriod !== 'MENSUAL' && c.note && (
                      <span className="block text-[11px] font-normal text-slate-500">
                        {c.note
                          .replace(/^Suma \d+ cuotas? mensuale?s? \(/, '')
                          .replace(/\).*$/, '')}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-slate-700 font-medium">{c.dueDate}</td>
                  <td className="py-3 px-4 text-right font-mono text-xs text-slate-500 tabular-nums">
                    {formatMoney(c.balanceBefore || 0, currency)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                    {formatMoney(c.interest, currency)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs font-medium text-slate-800 tabular-nums">
                    {formatMoney(c.capital - (c.prepayment || 0), currency)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-blue-600 tabular-nums">
                    {c.prepayment ? formatMoney(c.prepayment, currency) : '—'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs font-bold text-slate-900 tabular-nums">
                    {formatMoney(c.amount, currency)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs text-slate-600 tabular-nums">
                    {formatMoney(c.balanceAfter || 0, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-50 border-t border-slate-200 font-semibold text-xs">
              <tr>
                <td colSpan={3} className="py-3 px-4 text-slate-700">
                  Totales
                </td>
                <td className="py-3 px-4 text-right font-mono text-emerald-700 tabular-nums">
                  {formatMoney(activeScenario.totalInterest, currency)}
                </td>
                <td className="py-3 px-4 text-right font-mono text-slate-900 tabular-nums" colSpan={2}>
                  {formatMoney(activeScenario.totalCapital, currency)}
                </td>
                <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                  {formatMoney(activeScenario.totalToPay, currency)}
                </td>
                <td className="py-3 px-4 text-right font-mono text-slate-500 tabular-nums">
                  {formatMoney(0, currency)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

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

import React, { useEffect, useMemo, useState } from 'react';
import { AuthSession, logAuditEvent } from '../auth/authService';
import {
  deleteCloudSimulationVersion,
  fetchCloudSimulationFolders,
  insertCloudSimulationVersion,
  subscribeToCloudTable,
} from '../storage/cloudRepository';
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
  session?: AuthSession;
  initialDraft?: CalculatorDraftState | null;
  onLiveSync?: (draft: CalculatorDraftState & { effectiveTitle: string }) => void;
  onAddSimulatedLoan: (loan: Loan) => void;
}

type ResultTab = 'schedule' | 'compare' | 'folders';

export const CalculatorView: React.FC<CalculatorViewProps> = ({
  defaultPersonName,
  createdByEmail,
  session,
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

  // Progressive disclosure states (keep screen super clean by default)
  const [showPrepayments, setShowPrepayments] = useState<boolean>(
    (initialDraft?.terms.prepayments?.length || 0) > 0
  );
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const [resultTab, setResultTab] = useState<ResultTab>('schedule');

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

  // Capital prepayments (adelantos)
  const [prepayments, setPrepayments] = useState<CapitalPrepayment[]>(
    initialDraft?.terms.prepayments || []
  );
  const [newPrepMonth, setNewPrepMonth] = useState<number>(2);
  const [newPrepMonthInput, setNewPrepMonthInput] = useState<string>('2');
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

  const applyPrincipal = (amount: number) => {
    setPrincipal(amount);
    setPrincipalInput(String(amount));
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
    applyPrincipal(2100);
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
    setShowPrepayments(true);
  };

  // Compute next version number from LIVE merged folders (cloud + local), never local-only!
  const nextVersionNumber = useMemo(() => {
    const key = normalizeFolderKey(personName);
    const folder = folders.find((f) => f.folderKey === key);
    if (!folder || folder.versions.length === 0) return 1;
    return Math.max(...folder.versions.map((v) => v.versionNumber)) + 1;
  }, [personName, folders]);

  const loadRemoteFolders = () => {
    void fetchCloudSimulationFolders().then((res) => {
      if (res.ok && res.data) {
        setFolders(res.data);
        setSelectedFolderKey((prev) => prev || res.data?.[0]?.folderKey || null);
      }
    });
  };

  useEffect(() => {
    loadRemoteFolders();
    const unsub = subscribeToCloudTable('simulation_versions', loadRemoteFolders);
    return () => unsub();
  }, []);

  const handleSaveVersionOnly = (): SimulationVersion => {
    const versionNum = nextVersionNumber;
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
    // Ensure version number matches cloud folder sequence
    const normalizedSaved: SimulationVersion = {
      ...saved,
      versionNumber: versionNum,
      versionLabel: `v${versionNum}`,
      id: `sim-${saved.folderKey}-v${versionNum}-${Date.now()}`,
    };
    setFolders((prev) => {
      const existing = prev.find((f) => f.folderKey === normalizedSaved.folderKey);
      const updatedFolder: SimulationFolder = existing
        ? {
            ...existing,
            personName: normalizedSaved.personName,
            versions: [normalizedSaved, ...existing.versions],
            updatedAt: normalizedSaved.createdAt,
          }
        : {
            folderKey: normalizedSaved.folderKey,
            personName: normalizedSaved.personName,
            versions: [normalizedSaved],
            updatedAt: normalizedSaved.createdAt,
          };
      return [
        updatedFolder,
        ...prev.filter((f) => f.folderKey !== normalizedSaved.folderKey),
      ];
    });
    setSelectedFolderKey(normalizedSaved.folderKey);
    if (session) {
      void insertCloudSimulationVersion(normalizedSaved, session).then((res) => {
        if (!res.ok) {
          setVersionNotice(`Error al subir a la BD: ${res.error || 'intenta de nuevo'}`);
        } else {
          setVersionNotice(
            `Versión ${normalizedSaved.versionLabel} guardada y sincronizada en Supabase ("${normalizedSaved.personName}").`
          );
        }
      });
      void logAuditEvent(session, 'SIMULATION_SAVED', {
        person: normalizedSaved.personName,
        version: normalizedSaved.versionLabel,
        title: normalizedSaved.title,
      });
    } else {
      setVersionNotice(
        `Versión ${normalizedSaved.versionLabel} guardada localmente en "${normalizedSaved.personName}".`
      );
    }
    return normalizedSaved;
  };

  const handleLoadVersion = (ver: SimulationVersion) => {
    setPersonName(ver.personName);
    setIsTitleManual(true);
    setCustomTitle(ver.title);
    setCurrency(ver.terms.currency);
    applyPrincipal(ver.terms.principal);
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
    setShowPrepayments((ver.terms.prepayments || []).length > 0);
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
    setFolders((prev) =>
      prev
        .map((f) =>
          f.folderKey === folderKey
            ? { ...f, versions: f.versions.filter((v) => v.id !== versionId) }
            : f
        )
        .filter((f) => f.versions.length > 0)
    );
    void deleteCloudSimulationVersion(versionId);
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

  // Visual Capital vs Interest bar proportions
  const capitalPct =
    activeScenario.totalToPay > 0
      ? Math.round((activeScenario.totalCapital / activeScenario.totalToPay) * 100)
      : 100;
  const interestPct = Math.max(0, 100 - capitalPct);

  const inputBase =
    'w-full text-sm text-slate-900 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none transition-all';

  return (
    <div className="space-y-6">
      {/* Main Interactive Simulator Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Guided Controls (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          {/* Core Card — Only the 4 essential inputs */}
          <div className="surface-card p-6 sm:p-7 space-y-7">
            {/* 1. Hero Amount + Currency Switcher */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="input-principal"
                  className="text-sm font-semibold text-slate-700"
                >
                  ¿Cuánto vas a prestar?
                </label>
                <div className="inline-flex p-1 bg-slate-100 rounded-xl">
                  {(['S/', 'US$'] as const).map((curr) => (
                    <button
                      key={curr}
                      type="button"
                      onClick={() => setCurrency(curr)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        currency === curr
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      {curr === 'S/' ? 'Soles S/' : 'Dólares US$'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-2xl bg-slate-50/90 border border-slate-200/80 px-4 py-3 focus-within:bg-white focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/10 transition-all">
                <span className="text-2xl font-bold text-slate-400 select-none">
                  {currency}
                </span>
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
                  placeholder="2,100"
                  className="w-full bg-transparent text-3xl sm:text-4xl font-mono font-bold text-slate-900 tracking-tight focus:outline-none tabular-nums"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {[1000, 2100, 5000, 10000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => applyPrincipal(preset)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer tabular-nums ${
                      principal === preset
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'bg-slate-100/90 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                    }`}
                  >
                    {currency} {preset.toLocaleString('en-US')}
                  </button>
                ))}
              </div>
            </div>

            <hr className="border-slate-100" />

            {/* 2. Rate & Term with Interactive Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {/* Interest Rate */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-semibold text-slate-700">
                    Interés mensual
                  </label>
                  <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-1 focus-within:bg-white focus-within:border-blue-500">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      value={rate}
                      onChange={(e) => setRate(Number(e.target.value))}
                      aria-label="Interés mensual en porcentaje"
                      className="w-12 bg-transparent text-right text-sm font-mono font-bold text-blue-600 focus:outline-none tabular-nums"
                    />
                    <span className="text-xs font-semibold text-slate-400">%</span>
                  </div>
                </div>

                <input
                  type="range"
                  min={0}
                  max={25}
                  step={0.5}
                  value={Math.min(25, Math.max(0, rate))}
                  onChange={(e) => setRate(Number(e.target.value))}
                  aria-label="Ajustar tasa mensual"
                  className="w-full"
                />

                <div className="flex items-center gap-1.5">
                  {[5, 10, 15, 20].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRate(r)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer tabular-nums ${
                        rate === r
                          ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200'
                          : 'bg-slate-100/80 text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      {r}%
                    </button>
                  ))}
                </div>
              </div>

              {/* Term Months */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="input-term-months"
                    className="text-sm font-semibold text-slate-700"
                  >
                    Plazo
                  </label>
                  <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50/70 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => applyTermMonths(termMonths - 1)}
                      className="px-2.5 py-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 font-bold cursor-pointer"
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
                      className="w-10 bg-transparent text-center text-sm font-mono font-bold text-slate-900 py-1 focus:outline-none tabular-nums"
                    />
                    <span className="text-xs font-medium text-slate-400 pr-1.5">m</span>
                    <button
                      type="button"
                      onClick={() => applyTermMonths(termMonths + 1)}
                      className="px-2.5 py-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 font-bold cursor-pointer"
                      title="Sumar 1 mes"
                    >
                      +
                    </button>
                  </div>
                </div>

                <input
                  type="range"
                  min={1}
                  max={36}
                  step={1}
                  value={Math.min(36, Math.max(1, termMonths))}
                  onChange={(e) => applyTermMonths(Number(e.target.value))}
                  aria-label="Ajustar plazo en meses"
                  className="w-full"
                />

                <div className="flex flex-wrap items-center gap-1.5">
                  {[3, 6, 12, 18, 24].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => applyTermMonths(m)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer tabular-nums ${
                        termMonths === m
                          ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200'
                          : 'bg-slate-100/80 text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      {m}m
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <hr className="border-slate-100" />

            {/* 3. Payment Modality */}
            <div className="space-y-3">
              <p className="text-sm font-semibold text-slate-700">¿Cómo se pagará?</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  { id: 'BULLET', label: 'Solo interés', sub: 'Capital al final' },
                  { id: 'FRANCES', label: 'Cuota fija', sub: 'Sistema francés' },
                  { id: 'ALEMAN', label: 'Capital fijo', sub: 'Sistema alemán' },
                  { id: 'LINEAL_SIMPLE', label: 'Lineal', sub: 'Interés fijo' },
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
                      className={`p-3 rounded-xl text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20'
                          : 'bg-slate-50/90 text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      <p className="text-xs font-bold">{opt.label}</p>
                      <p
                        className={`text-[11px] mt-0.5 ${
                          isSelected ? 'text-blue-100' : 'text-slate-500'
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

            {/* 4. Client & Start Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                  Cliente / Persona
                </label>
                <input
                  type="text"
                  value={personName}
                  onChange={(e) => setPersonName(e.target.value)}
                  placeholder="Ej. Roberto Salas"
                  className={inputBase}
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                  Primera fecha de pago
                </label>
                <input
                  type="date"
                  value={firstDueDate}
                  onChange={(e) => setFirstDueDate(e.target.value)}
                  className={inputBase}
                />
              </div>
            </div>
          </div>

          {/* Collapsible 1: Adelantos de capital */}
          <div className="surface-card overflow-hidden">
            <button
              type="button"
              onClick={() => setShowPrepayments((v) => !v)}
              className="w-full px-6 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50/60 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[18px]">savings</span>
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">
                    Adelantos de capital
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    {prepayments.length > 0
                      ? `${prepayments.length} adelanto(s) programado(s)`
                      : 'Opcional · Simula abonos extra para ahorrar intereses'}
                  </p>
                </div>
              </div>
              <span className="material-symbols-outlined text-slate-400 text-[20px] shrink-0">
                {showPrepayments ? 'expand_less' : 'expand_more'}
              </span>
            </button>

            {showPrepayments && (
              <div className="px-6 pb-5 pt-2 border-t border-slate-100 space-y-4">
                <div className="grid grid-cols-12 gap-3 items-end">
                  <div className="col-span-3">
                    <label className="text-xs font-medium text-slate-600 block mb-1">
                      Mes
                    </label>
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
                          setNewPrepMonth(1);
                          setNewPrepMonthInput('1');
                        } else {
                          const clamped = Math.min(termMonths, parsed);
                          setNewPrepMonth(clamped);
                          setNewPrepMonthInput(String(clamped));
                        }
                      }}
                      placeholder="2"
                      className={`${inputBase} font-mono text-center tabular-nums`}
                    />
                  </div>

                  <div className="col-span-5">
                    <label className="text-xs font-medium text-slate-600 block mb-1">
                      Monto ({currency})
                    </label>
                    <input
                      id="input-prep-amount"
                      type="text"
                      inputMode="decimal"
                      value={newPrepAmountInput}
                      onChange={(e) =>
                        setNewPrepAmountInput(sanitizeNumericInput(e.target.value))
                      }
                      placeholder="Ej. 1000"
                      className={`${inputBase} font-mono tabular-nums`}
                    />
                  </div>

                  <div className="col-span-4">
                    <button
                      type="button"
                      disabled={
                        newPrepMonth <= 0 || !(parseFloat(newPrepAmountInput) > 0)
                      }
                      onClick={handleAddPrepayment}
                      className="w-full bg-blue-600 hover:bg-blue-700 text-white py-2.5 px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed whitespace-nowrap"
                    >
                      + Agregar
                    </button>
                  </div>
                </div>

                {prepayments.length > 0 && (
                  <div className="flex flex-wrap gap-2">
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

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={handleLoadExcelAdelantoPreset}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer inline-flex items-center gap-1"
                  >
                    <span className="material-symbols-outlined text-[15px]">bolt</span>
                    Probar ejemplo rápido (S/ 2,100 con adelanto de S/ 1,000 en mes 2)
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Collapsible 2: Opciones avanzadas (Frecuencia, Mora, Retrasos, Nombre) */}
          <div className="surface-card overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="w-full px-6 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50/60 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[18px]">tune</span>
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">
                    Opciones avanzadas y reglas de mora
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    {ratePeriod.toLowerCase()} · Gracia {graceDays}d · Int. faltante {shortfallRateMonthly}%/mes
                  </p>
                </div>
              </div>
              <span className="material-symbols-outlined text-slate-400 text-[20px] shrink-0">
                {showAdvanced ? 'expand_less' : 'expand_more'}
              </span>
            </button>

            {showAdvanced && (
              <div className="px-6 pb-6 pt-4 border-t border-slate-100 space-y-5">
                {/* Title & Frequency */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="input-loan-title" className="text-xs font-semibold text-slate-700">
                        Nombre personalizado
                      </label>
                      {isTitleManual && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsTitleManual(false);
                            setCustomTitle('');
                          }}
                          className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                        >
                          Automático
                        </button>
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

                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                      Frecuencia de pago
                    </label>
                    <select
                      value={ratePeriod}
                      onChange={(e) => setRatePeriod(e.target.value as RatePeriod)}
                      className={inputBase}
                    >
                      <option value="MENSUAL">Mensual (cada mes)</option>
                      <option value="TRIMESTRAL">Trimestral (cada 3 meses)</option>
                      <option value="SEMESTRAL">Semestral (cada 6 meses)</option>
                      <option value="ANUAL">Anual (cada 12 meses)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                      Seguro / cargo mensual ({currency})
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

                <hr className="border-slate-100" />

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="text-xs font-medium text-slate-600 block mb-1">
                      Días gracia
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
                    <label className="text-xs font-medium text-slate-600 block mb-1">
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
                    <label className="text-xs font-medium text-slate-600 block mb-1">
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
                    <label className="text-xs font-medium text-slate-600 block mb-1">
                      Solo interés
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-medium text-amber-800 block mb-1">
                      Interés faltante parcial (%/mes)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={shortfallRateMonthly}
                      onChange={(e) => setShortfallRateMonthly(Number(e.target.value))}
                      className={`${inputBase} font-mono font-semibold text-amber-800 border-amber-200 tabular-nums`}
                    />
                  </div>
                  <div className="flex flex-col justify-center">
                    <div className="flex justify-between text-xs mb-2">
                      <span className="font-medium text-slate-600">Simular retraso</span>
                      <span className="font-semibold text-blue-600 tabular-nums">
                        +{simulatedDelayMonths} {simulatedDelayMonths === 1 ? 'mes' : 'meses'}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={6}
                      value={simulatedDelayMonths}
                      onChange={(e) => setSimulatedDelayMonths(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Live Summary Card (5 cols) */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950 text-white p-6 sm:p-7 shadow-[0_20px_50px_-12px_rgba(15,23,42,0.28)] ring-1 ring-white/10 space-y-6">
          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-blue-300">
                {activeScenario.label}
              </p>
              <p className="text-xs text-slate-400 mt-0.5">
                {activeScenario.effectiveMonths} meses · {getAnnualEquivalentLabel(terms)}
              </p>
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              /{normalizeFolderKey(personName)}
            </span>
          </div>

          {/* Primary Figure: First Payment & Total */}
          <div className="space-y-4 py-5 border-y border-white/10">
            <div>
              <p className="text-xs text-slate-400">Total a devolver</p>
              <p className="text-4xl font-mono font-bold text-white tracking-tight mt-1 tabular-nums">
                {formatMoney(activeScenario.totalToPay, currency)}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="rounded-2xl bg-white/[0.06] p-3.5">
                <p className="text-[11px] text-slate-400">Primera cuota</p>
                <p className="text-base font-mono font-bold text-blue-300 mt-0.5 tabular-nums">
                  {formatMoney(activeScenario.monthlyPaymentFirst, currency)}
                </p>
              </div>
              <div className="rounded-2xl bg-white/[0.06] p-3.5">
                <p className="text-[11px] text-slate-400">Última cuota</p>
                <p className="text-base font-mono font-bold text-white mt-0.5 tabular-nums">
                  {formatMoney(activeScenario.monthlyPaymentLast, currency)}
                </p>
              </div>
            </div>

            {/* Visual Ratio Bar: Capital vs Interest */}
            <div className="space-y-2 pt-1">
              <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden flex">
                <div
                  className="h-full bg-blue-500 transition-all duration-300"
                  style={{ width: `${capitalPct}%` }}
                />
                <div
                  className="h-full bg-emerald-400 transition-all duration-300"
                  style={{ width: `${interestPct}%` }}
                />
              </div>
              <div className="flex justify-between text-xs tabular-nums">
                <span className="text-slate-300 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-blue-500" />
                  Capital {formatMoney(activeScenario.totalCapital, currency)}
                </span>
                <span className="text-emerald-300 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  Interés {formatMoney(activeScenario.totalInterest, currency)}
                </span>
              </div>
            </div>
          </div>

          {/* Savings highlight if positive */}
          {activeScenario.interestSavingsVsBullet > 0.01 && (
            <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/25 px-4 py-3 flex items-center justify-between gap-2 text-xs">
              <span className="text-emerald-200 font-medium">Ahorro vs Solo interés</span>
              <span className="font-mono font-bold text-emerald-300 text-sm tabular-nums">
                {formatMoney(activeScenario.interestSavingsVsBullet, currency)}
              </span>
            </div>
          )}

          {/* Actions */}
          <div className="space-y-2.5">
            {versionNotice && (
              <div className="rounded-xl bg-blue-500/20 border border-blue-400/30 text-blue-100 px-3.5 py-2.5 text-xs font-medium">
                {versionNotice}
              </div>
            )}

            <button
              onClick={handleSaveAsLoan}
              id="btn-add-loan-calculator"
              className="w-full bg-blue-600 hover:bg-blue-500 active:scale-[0.99] text-white py-3.5 px-4 rounded-xl text-sm font-semibold transition-all cursor-pointer flex items-center justify-center gap-2 shadow-lg shadow-blue-600/25"
            >
              <span className="material-symbols-outlined text-[19px]">check_circle</span>
              Crear crédito y ver pagos
            </button>

            <button
              type="button"
              onClick={handleSaveVersionOnly}
              id="btn-save-simulation-version"
              className="w-full bg-white/[0.08] hover:bg-white/[0.14] text-slate-200 py-2.5 px-4 rounded-xl text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              <span className="material-symbols-outlined text-[17px]">bookmark_add</span>
              Guardar versión v{nextVersionNumber} en carpeta
            </button>
          </div>
        </div>
      </div>

      {/* Tabbed Results Panel — 1 focused view at a time instead of 3 long stacked tables */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex p-1 bg-white rounded-2xl shadow-2xs ring-1 ring-slate-900/[0.06] self-start">
            <button
              type="button"
              onClick={() => setResultTab('schedule')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                resultTab === 'schedule'
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Cronograma ({activeScenario.cuotas.length})
            </button>
            <button
              type="button"
              onClick={() => setResultTab('compare')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                resultTab === 'compare'
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Comparar modalidades
            </button>
            <button
              type="button"
              onClick={() => setResultTab('folders')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                resultTab === 'folders'
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Carpetas ({folders.length})
            </button>
          </div>

          {prepayments.length > 0 && resultTab === 'schedule' && (
            <span className="text-xs font-semibold text-emerald-700">
              Incluye {prepayments.length} adelanto(s) de capital
            </span>
          )}
        </div>

        {/* TAB 1: Projected Schedule */}
        {resultTab === 'schedule' && (
          <section className="surface-card overflow-hidden">
            <div className="max-h-[420px] overflow-auto">
              <table className="w-full text-left border-collapse text-sm min-w-[680px]">
                <thead className="bg-slate-50/90 border-b border-slate-200/70 sticky top-0 text-xs font-semibold text-slate-500">
                  <tr>
                    <th className="py-3.5 px-5">Pago</th>
                    <th className="py-3.5 px-4">Fecha</th>
                    <th className="py-3.5 px-4 text-right">Interés</th>
                    <th className="py-3.5 px-4 text-right">Capital</th>
                    {prepayments.length > 0 && (
                      <th className="py-3.5 px-4 text-right">Adelanto</th>
                    )}
                    <th className="py-3.5 px-4 text-right">Cuota total</th>
                    <th className="py-3.5 px-5 text-right">Saldo restante</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeScenario.cuotas.map((c) => (
                    <tr
                      key={c.number}
                      className={`transition-colors ${
                        c.isExtension
                          ? 'bg-amber-50/50'
                          : c.prepayment
                          ? 'bg-emerald-50/50'
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3.5 px-5 font-semibold text-slate-900 tabular-nums">
                        #{c.number}
                      </td>
                      <td className="py-3.5 px-4 text-slate-700">{c.dueDate}</td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                        {formatMoney(c.interest, currency)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                        {formatMoney(c.capital - (c.prepayment || 0), currency)}
                      </td>
                      {prepayments.length > 0 && (
                        <td className="py-3.5 px-4 text-right font-mono text-xs font-semibold text-blue-600 tabular-nums">
                          {c.prepayment ? formatMoney(c.prepayment, currency) : '—'}
                        </td>
                      )}
                      <td className="py-3.5 px-4 text-right font-mono text-xs font-bold text-slate-900 tabular-nums">
                        {formatMoney(c.amount, currency)}
                      </td>
                      <td className="py-3.5 px-5 text-right font-mono text-xs text-slate-500 tabular-nums">
                        {formatMoney(c.balanceAfter || 0, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-slate-50/90 border-t border-slate-200 font-semibold text-xs">
                  <tr>
                    <td colSpan={2} className="py-3.5 px-5 text-slate-700">
                      Totales
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-emerald-700 tabular-nums">
                      {formatMoney(activeScenario.totalInterest, currency)}
                    </td>
                    <td
                      className="py-3.5 px-4 text-right font-mono text-slate-900 tabular-nums"
                      colSpan={prepayments.length > 0 ? 2 : 1}
                    >
                      {formatMoney(activeScenario.totalCapital, currency)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                      {formatMoney(activeScenario.totalToPay, currency)}
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono text-slate-400 tabular-nums">
                      {formatMoney(0, currency)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>
        )}

        {/* TAB 2: Scenario Comparison */}
        {resultTab === 'compare' && (
          <section className="surface-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[700px] text-sm">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-200/70 text-xs font-semibold text-slate-500">
                    <th className="py-3.5 px-5">Modalidad</th>
                    <th className="py-3.5 px-4 text-right">Meses</th>
                    <th className="py-3.5 px-4 text-right">1ra cuota</th>
                    <th className="py-3.5 px-4 text-right">Interés total</th>
                    <th className="py-3.5 px-4 text-right">Total a pagar</th>
                    <th className="py-3.5 px-5 text-right">Ahorro</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scenarios.map((sc) => {
                    const isActive = sc.id === activeScenario.id;
                    return (
                      <tr
                        key={sc.id}
                        onClick={() => handlePickScenario(sc.id)}
                        className={`cursor-pointer transition-colors ${
                          isActive ? 'bg-blue-50/70' : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td className="py-4 px-5">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                isActive
                                  ? 'border-blue-600 bg-blue-600'
                                  : 'border-slate-300'
                              }`}
                            >
                              {isActive && (
                                <span className="w-1.5 h-1.5 rounded-full bg-white" />
                              )}
                            </span>
                            <div>
                              <p className="font-semibold text-slate-900">{sc.label}</p>
                              <p className="text-xs text-slate-500">{sc.description}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-4 px-4 text-right font-semibold text-slate-800 tabular-nums">
                          {sc.effectiveMonths}
                        </td>
                        <td className="py-4 px-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                          {formatMoney(sc.monthlyPaymentFirst, currency)}
                        </td>
                        <td className="py-4 px-4 text-right font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                          {formatMoney(sc.totalInterest, currency)}
                        </td>
                        <td className="py-4 px-4 text-right font-mono text-xs font-bold text-slate-900 tabular-nums">
                          {formatMoney(sc.totalToPay, currency)}
                        </td>
                        <td className="py-4 px-5 text-right font-mono text-xs font-semibold tabular-nums">
                          {sc.interestSavingsVsBullet > 0.01 ? (
                            <span className="text-emerald-700">
                              Ahorras {formatMoney(sc.interestSavingsVsBullet, currency)}
                            </span>
                          ) : sc.interestSavingsVsBullet < -0.01 ? (
                            <span className="text-rose-600">
                              +{formatMoney(Math.abs(sc.interestSavingsVsBullet), currency)}
                            </span>
                          ) : (
                            <span className="text-slate-400 font-sans font-medium">Base</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* TAB 3: Saved Folders */}
        {resultTab === 'folders' && (
          <SimulationFoldersPanel
            folders={folders}
            selectedFolderKey={selectedFolderKey}
            onSelectFolder={(key) => setSelectedFolderKey(key)}
            onLoadVersion={(ver) => {
              handleLoadVersion(ver);
              setResultTab('schedule');
            }}
            onExportVersion={handleExportVersion}
            onDeleteVersion={handleDeleteVersion}
          />
        )}
      </div>
    </div>
  );
};

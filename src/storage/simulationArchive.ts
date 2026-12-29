import { AmortizationSystem, LoanTerms, RatePeriod, ScenarioSummary } from '../types';
import { formatMoney } from '../domain/loanEngine';

export interface SimulationVersion {
  id: string;
  versionNumber: number; // v1, v2, v3... per person folder
  versionLabel: string; // "v1"
  folderKey: string; // normalized slug e.g. "roberto-salas"
  personName: string; // display name e.g. "Roberto Salas"
  createdAt: string; // ISO timestamp
  createdByEmail: string;
  title: string;
  activeSystem: AmortizationSystem;
  simulatedDelayMonths: number;
  terms: LoanTerms;
  summary: {
    principal: number;
    currency: 'S/' | 'US$';
    rate: number;
    ratePeriod: RatePeriod;
    shortfallRateMonthly: number;
    termMonths: number;
    effectiveMonths: number;
    totalInterest: number;
    totalToPay: number;
    prepaymentsCount: number;
  };
  scenariosSnapshot: Array<{
    id: string;
    label: string;
    effectiveMonths: number;
    totalInterest: number;
    totalToPay: number;
  }>;
}

export interface SimulationFolder {
  folderKey: string;
  personName: string;
  versions: SimulationVersion[];
  updatedAt: string;
}

const STORAGE_ARCHIVE_KEY = 'cronograma_simulation_folders_v1';

export function normalizeFolderKey(personName: string): string {
  const cleaned = personName
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'sin-nombre';
}

export function sanitizeFsName(name: string): string {
  return (
    name
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9 _-]+/g, '')
      .trim()
      .replace(/\s+/g, '_')
      .slice(0, 48) || 'Sin_Nombre'
  );
}

function readArchive(): Record<string, SimulationFolder> {
  try {
    const raw = localStorage.getItem(STORAGE_ARCHIVE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeArchive(archive: Record<string, SimulationFolder>): void {
  localStorage.setItem(STORAGE_ARCHIVE_KEY, JSON.stringify(archive));
}

export function listSimulationFolders(): SimulationFolder[] {
  const archive = readArchive();
  return Object.values(archive).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );
}

export function getNextVersionNumber(personName: string): number {
  const archive = readArchive();
  const key = normalizeFolderKey(personName);
  const folder = archive[key];
  if (!folder || folder.versions.length === 0) return 1;
  return Math.max(...folder.versions.map((v) => v.versionNumber)) + 1;
}

export function saveSimulationVersion(params: {
  personName: string;
  createdByEmail: string;
  title: string;
  activeSystem: AmortizationSystem;
  simulatedDelayMonths: number;
  terms: LoanTerms;
  activeScenario: ScenarioSummary;
  scenarios: ScenarioSummary[];
}): SimulationVersion {
  const cleanName = params.personName.trim() || 'Sin Nombre';
  const folderKey = normalizeFolderKey(cleanName);
  const archive = readArchive();
  const existingFolder = archive[folderKey];
  const nextVer =
    existingFolder && existingFolder.versions.length > 0
      ? Math.max(...existingFolder.versions.map((v) => v.versionNumber)) + 1
      : 1;

  const nowIso = new Date().toISOString();
  const version: SimulationVersion = {
    id: `sim-${folderKey}-v${nextVer}-${Date.now()}`,
    versionNumber: nextVer,
    versionLabel: `v${nextVer}`,
    folderKey,
    personName: cleanName,
    createdAt: nowIso,
    createdByEmail: params.createdByEmail,
    title: params.title.trim() || `Simulación ${nextVer}`,
    activeSystem: params.activeSystem,
    simulatedDelayMonths: params.simulatedDelayMonths,
    terms: JSON.parse(JSON.stringify(params.terms)) as LoanTerms,
    summary: {
      principal: params.terms.principal,
      currency: params.terms.currency,
      rate: params.terms.rate,
      ratePeriod: params.terms.ratePeriod,
      shortfallRateMonthly:
        params.terms.shortfallRateMonthly ?? params.terms.rate,
      termMonths: params.terms.termMonths,
      effectiveMonths: params.activeScenario.effectiveMonths,
      totalInterest: params.activeScenario.totalInterest,
      totalToPay: params.activeScenario.totalToPay,
      prepaymentsCount: params.terms.prepayments?.length || 0,
    },
    scenariosSnapshot: params.scenarios.map((s) => ({
      id: s.id,
      label: s.label,
      effectiveMonths: s.effectiveMonths,
      totalInterest: s.totalInterest,
      totalToPay: s.totalToPay,
    })),
  };

  archive[folderKey] = {
    folderKey,
    personName: cleanName,
    versions: [version, ...(existingFolder?.versions || [])],
    updatedAt: nowIso,
  };

  writeArchive(archive);
  return version;
}

export function deleteSimulationVersion(
  folderKey: string,
  versionId: string
): SimulationFolder[] {
  const archive = readArchive();
  const folder = archive[folderKey];
  if (!folder) return listSimulationFolders();

  const remaining = folder.versions.filter((v) => v.id !== versionId);
  if (remaining.length === 0) {
    delete archive[folderKey];
  } else {
    archive[folderKey] = {
      ...folder,
      versions: remaining,
      updatedAt: remaining[0].createdAt,
    };
  }
  writeArchive(archive);
  return listSimulationFolders();
}

export function buildVersionCsv(version: SimulationVersion, scenario: ScenarioSummary): string {
  const headerLines = [
    `Carpeta Persona,${version.personName}`,
    `Version,${version.versionLabel}`,
    `Titulo,${version.title}`,
    `Fecha Guardado,${version.createdAt}`,
    `Monto,${formatMoney(version.summary.principal, version.summary.currency)}`,
    `Tasa Original,${version.summary.rate}% ${version.summary.ratePeriod}`,
    `Tasa Faltante Parcial,${version.summary.shortfallRateMonthly}% MENSUAL`,
    `Modalidad,${version.activeSystem}`,
    '',
    'Mes,Fecha,Saldo Inicial,Interes,Capital,Adelanto,Total Cuota,Saldo Final',
  ];

  const rows = scenario.cuotas.map((c) =>
    [
      c.number,
      `"${c.dueDate}"`,
      (c.balanceBefore ?? 0).toFixed(2),
      c.interest.toFixed(2),
      (c.capital - (c.prepayment || 0)).toFixed(2),
      (c.prepayment || 0).toFixed(2),
      c.amount.toFixed(2),
      (c.balanceAfter ?? 0).toFixed(2),
    ].join(',')
  );

  return [...headerLines, ...rows].join('\n');
}

export function buildVersionFilename(version: SimulationVersion, ext: 'json' | 'csv'): string {
  const datePart = version.createdAt.slice(0, 10);
  const titlePart = sanitizeFsName(version.title);
  return `${version.versionLabel}_${datePart}_${titlePart}.${ext}`;
}

export function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Exports a simulation version directly into a real OS folder named after the person
 * using the File System Access API (Chrome/Edge on HTTPS/localhost).
 * Falls back cleanly to a browser download named Persona__vN__fecha.json/.csv if unavailable.
 */
export async function exportVersionToPersonFolder(
  version: SimulationVersion,
  scenario: ScenarioSummary
): Promise<{ mode: 'folder' | 'download'; location: string }> {
  const folderName = sanitizeFsName(version.personName);
  const jsonName = buildVersionFilename(version, 'json');
  const csvName = buildVersionFilename(version, 'csv');
  const jsonContent = JSON.stringify(version, null, 2);
  const csvContent = buildVersionCsv(version, scenario);

  const picker = (window as unknown as {
    showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle>;
  }).showDirectoryPicker;

  if (typeof picker === 'function') {
    const rootDir = await picker();
    const personDir = await rootDir.getDirectoryHandle(folderName, { create: true });

    const jsonFile = await personDir.getFileHandle(jsonName, { create: true });
    const jsonWritable = await jsonFile.createWritable();
    await jsonWritable.write(jsonContent);
    await jsonWritable.close();

    const csvFile = await personDir.getFileHandle(csvName, { create: true });
    const csvWritable = await csvFile.createWritable();
    await csvWritable.write(csvContent);
    await csvWritable.close();

    return { mode: 'folder', location: `${folderName}/${jsonName} y .csv` };
  }

  downloadTextFile(`${folderName}__${jsonName}`, jsonContent, 'application/json;charset=utf-8');
  downloadTextFile(`${folderName}__${csvName}`, csvContent, 'text/csv;charset=utf-8');
  return { mode: 'download', location: `${folderName}__${jsonName}` };
}

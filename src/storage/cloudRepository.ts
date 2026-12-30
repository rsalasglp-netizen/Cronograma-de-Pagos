import { Loan, PaymentEvent } from '../types';
import { recalculateLoanFromEvents } from '../domain/loanEngine';
import { AuthSession } from '../auth/authService';
import { SimulationFolder, SimulationVersion } from './simulationArchive';
import { supabase } from '../lib/supabaseClient';

interface CloudLoanRow {
  id: string;
  owner_id: string;
  owner_email: string;
  owner_name: string;
  code_number: string;
  category: string;
  title: string;
  status: Loan['status'];
  currency: 'S/' | 'US$';
  total_amount: number | string;
  remaining_amount: number | string;
  annual_rate: number | string;
  rate_type: string;
  next_due_date: string | null;
  as_of_date: string | null;
  terms: Loan['terms'] | null;
  events: PaymentEvent[] | null;
  created_at: string;
  updated_at: string;
}

interface CloudSimulationRow {
  id: string;
  owner_id: string;
  owner_email: string;
  folder_key: string;
  person_name: string;
  version_number: number;
  version_label: string;
  title: string;
  active_system: SimulationVersion['activeSystem'];
  simulated_delay_months: number;
  terms: SimulationVersion['terms'];
  summary: SimulationVersion['summary'];
  scenarios_snapshot: SimulationVersion['scenariosSnapshot'];
  created_at: string;
}

function mapCloudRowToLoan(row: CloudLoanRow): Loan {
  const baseLoan: Loan = {
    id: row.id,
    codeNumber: row.code_number,
    category: row.category,
    title: row.title,
    status: row.status,
    totalAmount: Number(row.total_amount) || 0,
    remainingAmount: Number(row.remaining_amount) || 0,
    annualRate: Number(row.annual_rate) || 0,
    rateType: row.rate_type || 'mensual',
    currency: row.currency || 'S/',
    startDate: row.terms?.firstDueDate || '',
    nextDueDate: row.next_due_date || '',
    cuotas: [],
    terms: row.terms || undefined,
    events: Array.isArray(row.events) ? row.events : [],
    asOfDate: row.as_of_date || row.terms?.firstDueDate,
  };
  return recalculateLoanFromEvents(baseLoan, baseLoan.asOfDate);
}

export async function fetchCloudLoans(): Promise<Loan[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('loans')
    .select('*')
    .order('updated_at', { ascending: false });

  if (error || !data) return [];
  return (data as CloudLoanRow[]).map(mapCloudRowToLoan);
}

export async function upsertCloudLoan(loan: Loan, session: AuthSession): Promise<void> {
  if (!supabase || !loan.terms) return;
  const payload = {
    id: loan.id,
    owner_id: session.userId,
    owner_email: session.email,
    owner_name: session.name,
    code_number: loan.codeNumber,
    category: loan.category,
    title: loan.title,
    status: loan.status,
    currency: loan.currency === 'US$' ? 'US$' : 'S/',
    total_amount: loan.totalAmount,
    remaining_amount: loan.remainingAmount,
    annual_rate: loan.annualRate,
    rate_type: loan.rateType,
    next_due_date: loan.nextDueDate || null,
    as_of_date: loan.asOfDate || null,
    terms: loan.terms,
    events: loan.events || [],
    updated_at: new Date().toISOString(),
  };

  await supabase.from('loans').upsert(payload, { onConflict: 'id' });
}

export async function deleteCloudLoan(loanId: string): Promise<void> {
  if (!supabase) return;
  await supabase.from('loans').delete().eq('id', loanId);
}

export async function fetchCloudSimulationFolders(): Promise<SimulationFolder[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('simulation_versions')
    .select('*')
    .order('created_at', { ascending: false });

  if (error || !data) return [];

  const grouped = new Map<string, SimulationFolder>();
  for (const row of data as CloudSimulationRow[]) {
    const version: SimulationVersion = {
      id: row.id,
      versionNumber: row.version_number,
      versionLabel: row.version_label,
      folderKey: row.folder_key,
      personName: row.person_name,
      createdAt: row.created_at,
      createdByEmail: row.owner_email,
      title: row.title,
      activeSystem: row.active_system,
      simulatedDelayMonths: row.simulated_delay_months || 0,
      terms: row.terms,
      summary: row.summary,
      scenariosSnapshot: row.scenarios_snapshot || [],
    };
    const existing = grouped.get(row.folder_key);
    if (existing) {
      existing.versions.push(version);
      if (row.created_at > existing.updatedAt) {
        existing.updatedAt = row.created_at;
      }
    } else {
      grouped.set(row.folder_key, {
        folderKey: row.folder_key,
        personName: row.person_name,
        versions: [version],
        updatedAt: row.created_at,
      });
    }
  }

  return Array.from(grouped.values()).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );
}

export async function insertCloudSimulationVersion(
  version: SimulationVersion,
  session: AuthSession
): Promise<void> {
  if (!supabase) return;
  await supabase.from('simulation_versions').insert({
    id: version.id,
    owner_id: session.userId,
    owner_email: session.email,
    folder_key: version.folderKey,
    person_name: version.personName,
    version_number: version.versionNumber,
    version_label: version.versionLabel,
    title: version.title,
    active_system: version.activeSystem,
    simulated_delay_months: version.simulatedDelayMonths || 0,
    terms: version.terms,
    summary: version.summary,
    scenarios_snapshot: version.scenariosSnapshot,
    created_at: version.createdAt,
  });
}

export async function deleteCloudSimulationVersion(versionId: string): Promise<void> {
  if (!supabase) return;
  await supabase.from('simulation_versions').delete().eq('id', versionId);
}

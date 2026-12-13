export type VendorKind = 'supplier' | 'subcontractor' | 'both';
export type VendorUsage = 'material' | 'misc' | 'subcontractor';
export interface OwnerOption { id: string; name: string }
export interface ProjectOwnerRow {
  id: string;
  project_id: string;
  name: string;
  phone: string | null;
  email: string | null;
  created_at: string;
}
export interface VendorOption { id: string; name: string; kind: VendorKind }

export function ownerDisplayName(owner: Pick<OwnerOption, 'name'> | null | undefined): string {
  return owner?.name ?? '—';
}

export type TransactionAttributionKind = 'owner' | 'vendor' | 'none';

export interface TransactionAttribution {
  owner_id: string | null;
  owner_name: string | null;
  vendor_id: string | null;
  attribution: string | null;
}

interface TransactionAttributionSource {
  owner_id?: string | null;
  owner?: { id?: string; name: string } | null;
  vendor_id?: string | null;
  vendor?: { id?: string; name: string; kind?: string } | null;
}

export function transactionAttribution(
  row: TransactionAttributionSource,
  kind: Exclude<TransactionAttributionKind, 'none'>,
): TransactionAttribution;
export function transactionAttribution(row: unknown, kind: 'none'): TransactionAttribution;
export function transactionAttribution(
  row: unknown,
  kind: TransactionAttributionKind,
): TransactionAttribution {
  const source = row as TransactionAttributionSource;
  if (kind === 'owner') {
    const ownerName = source.owner?.name ?? null;
    return { owner_id: source.owner_id ?? null, owner_name: ownerName, vendor_id: null, attribution: ownerName };
  }
  if (kind === 'vendor') {
    const vendorName = source.vendor?.name ?? null;
    return { owner_id: null, owner_name: null, vendor_id: source.vendor_id ?? null, attribution: vendorName };
  }
  return { owner_id: null, owner_name: null, vendor_id: null, attribution: null };
}

export function attributionDisplayName(attribution: string | null | undefined): string {
  return attribution ?? '—';
}

export function transactionSearchText(row: {
  description: string | null;
  project: string;
  amount: number;
  attribution?: string | null;
}): string {
  return `${row.description ?? ''} ${row.project} ${row.amount} ${row.attribution ?? ''}`.toLowerCase();
}

export function initialOwnerId(owners: OwnerOption[], current: string | null | undefined, editing: boolean): string {
  if (editing) return current ?? '';
  return owners.length === 1 ? owners[0].id : '';
}

export function ownerSelectionError(owners: OwnerOption[], ownerId: string | null | undefined): string | null {
  if (owners.length === 0) return null;
  if (ownerId && !owners.some(o => o.id === ownerId)) return 'Selected owner does not belong to this project';
  if (owners.length > 1 && !ownerId) return 'Select the owner who made this payment';
  return null;
}

export function vendorSelectionError(vendor: { kind: string } | null, usage: VendorUsage): string | null {
  if (!vendor || vendor.kind === 'both') return null;
  const allowed = usage === 'subcontractor' ? 'subcontractor' : 'supplier';
  return vendor.kind === allowed ? null : `Selected vendor cannot be used as ${usage === 'subcontractor' ? 'a subcontractor' : 'a supplier'}`;
}

export function visibleVendors(vendors: VendorOption[], usage: VendorUsage, current?: VendorOption | null): VendorOption[] {
  const allowed = vendors.filter(v => vendorSelectionError(v, usage) === null);
  if (current && !allowed.some(v => v.id === current.id)) allowed.push(current);
  return allowed;
}

export interface VendorSpendTransaction {
  vendor_id: string | null;
  amount: number;
  projectId: string;
  project: string;
}

export interface VendorSpend {
  total: number;
  bills: number;
  projects: Set<string>;
}

export function summarizeVendorSpend(transactions: VendorSpendTransaction[]): Map<string, VendorSpend> {
  const spend = new Map<string, VendorSpend>();
  for (const transaction of transactions) {
    if (!transaction.vendor_id) continue;
    const entry = spend.get(transaction.vendor_id) ?? { total: 0, bills: 0, projects: new Set<string>() };
    entry.total += transaction.amount;
    entry.bills += 1;
    entry.projects.add(transaction.projectId);
    spend.set(transaction.vendor_id, entry);
  }
  return spend;
}

'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { DataTable } from '@/components/DataTable';
import { Card, CardTitle, CardDescription } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { DeleteConfirm } from '@/components/DeleteConfirm';
import { Toast } from '@/components/ui/Toast';
import { formatCurrency } from '@/lib/utils';
import { apiFetch, apiMutation } from '@/lib/fetch-client';
import {
  summarizeVendorSpend,
  type VendorKind,
  type VendorOption,
  type VendorSpendTransaction,
} from '@/lib/owners-payees';
import { ArrowLeft, Plus, Store } from 'lucide-react';

type Vendor = VendorOption;
type VendorFilter = 'all' | VendorKind;

const KIND_LABELS: Record<VendorKind, string> = {
  supplier: 'Supplier',
  subcontractor: 'Subcontractor',
  both: 'Both',
};

export function filterVendorsByKind<T extends VendorOption>(vendors: T[], filter: VendorFilter): T[] {
  return filter === 'all' ? vendors : vendors.filter((vendor) => vendor.kind === filter);
}

interface VendorFormProps {
  initial?: Vendor | null;
  onSubmit: (data: { name: string; kind: VendorKind }) => void | Promise<void>;
  onCancel?: () => void;
}

export function VendorForm({ initial, onSubmit, onCancel }: VendorFormProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [kind, setKind] = useState<VendorKind>(initial?.kind ?? 'supplier');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!name.trim()) {
      setError('Vendor name is required');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit({ name: name.trim(), kind });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3">
      <div className="min-w-[200px] flex-1">
        <Input
          label="Vendor name"
          placeholder="e.g. Kuriyil Stores"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
      </div>
      <div className="min-w-[180px] flex-1">
        <Select label="Type" value={kind} onChange={(e) => setKind(e.target.value as VendorKind)}>
          <option value="supplier">Supplier</option>
          <option value="subcontractor">Subcontractor</option>
          <option value="both">Both</option>
        </Select>
      </div>
      <button
        type="submit"
        disabled={saving}
        className="flex min-h-[40px] items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-slate-700 disabled:opacity-60"
      >
        <Plus className="h-4 w-4" />
        {saving ? 'Saving…' : initial ? 'Update Vendor' : 'Add Vendor'}
      </button>
      {onCancel && (
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[40px] rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
        >
          Cancel
        </button>
      )}
      {error && <p role="alert" className="w-full text-sm text-red-600">{error}</p>}
    </form>
  );
}

export default function VendorsClient() {
  const router = useRouter();
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [transactions, setTransactions] = useState<VendorSpendTransaction[]>([]);
  const [editing, setEditing] = useState<Vendor | null>(null);
  const [formVersion, setFormVersion] = useState(0);
  const [kindFilter, setKindFilter] = useState<VendorFilter>('all');
  const [deleting, setDeleting] = useState<Vendor | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchAll = () => {
    Promise.all([
      apiFetch('/api/vendors').then((r) => r.json()),
      apiFetch('/api/transactions').then((r) => r.json()),
    ])
      .then(([v, t]) => {
        if (Array.isArray(v)) setVendors(v);
        if (Array.isArray(t)) setTransactions(t);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  };

  useEffect(() => {
    fetchAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const spendByVendor = useMemo(() => summarizeVendorSpend(transactions), [transactions]);
  const projectNames = useMemo(() => new Map(
    transactions.map((transaction) => [transaction.projectId, transaction.project]),
  ), [transactions]);
  const filteredVendors = useMemo(
    () => filterVendorsByKind(vendors, kindFilter),
    [vendors, kindFilter],
  );

  const handleSave = async (data: { name: string; kind: VendorKind }) => {
    const wasEditing = editing !== null;
    await apiMutation(editing ? `/api/vendors/${editing.id}` : '/api/vendors', {
      method: editing ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    setEditing(null);
    setFormVersion((version) => version + 1);
    setToast(wasEditing ? 'Vendor updated' : 'Vendor added');
    fetchAll();
  };

  const handleDelete = async () => {
    if (!deleting) return;
    await apiMutation(`/api/vendors/${deleting.id}`, { method: 'DELETE' });
    setDeleting(null);
    setToast('Vendor deleted');
    fetchAll();
  };

  return (
    <>
      <div className="mb-3 flex items-center gap-1">
        <button
          onClick={() => router.push('/')}
          className="flex min-h-[44px] items-center gap-1.5 pl-0 text-sm font-medium text-slate-500 transition-colors hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
      </div>

      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Vendors &amp; Subcontractors</h1>
        <p className="text-xs text-slate-500">Suppliers and subcontractors you pay — assign them to project transactions</p>
      </div>

      <Card className="mt-5">
        <VendorForm
          key={`${editing?.id ?? 'new'}-${formVersion}`}
          initial={editing}
          onSubmit={handleSave}
          onCancel={editing ? () => setEditing(null) : undefined}
        />
      </Card>

      <Card className="mt-4 overflow-hidden p-0">
        <div className="p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <div>
              <CardTitle>All Vendors &amp; Subcontractors</CardTitle>
              <CardDescription className="hidden sm:block">
                {loading ? 'Loading…' : `${filteredVendors.length} of ${vendors.length} shown — totals include linked material, misc, and subcontractor payments`}
              </CardDescription>
            </div>
            <div className="flex items-end gap-3">
              <Select label="Filter by type" value={kindFilter} onChange={(e) => setKindFilter(e.target.value as VendorFilter)}>
                <option value="all">All types</option>
                <option value="supplier">Supplier</option>
                <option value="subcontractor">Subcontractor</option>
                <option value="both">Both</option>
              </Select>
              <Store className="mb-3 h-4 w-4 text-slate-400" />
            </div>
          </div>
          <DataTable
            columns={[
              { key: 'name', label: 'Vendor', render: (vendor) => (
                <Link href={`/vendors/${vendor.id}`} className="font-medium text-slate-900 hover:underline">
                  {vendor.name}
                </Link>
              ) },
              { key: 'kind', label: 'Type', render: (vendor) => KIND_LABELS[vendor.kind] },
              {
                key: 'id',
                label: 'Total Billed',
                render: (vendor) => (
                  <span className="font-semibold tabular-nums text-slate-900">
                    {formatCurrency(spendByVendor.get(vendor.id)?.total ?? 0)}
                  </span>
                ),
              },
              {
                key: 'bills',
                label: 'Bills',
                render: (vendor) => (
                  <span className="tabular-nums text-slate-600">{spendByVendor.get(vendor.id)?.bills ?? 0}</span>
                ),
              },
              {
                key: 'projects',
                label: 'Projects',
                render: (vendor) => {
                  const projects = spendByVendor.get(vendor.id)?.projects;
                  const names = projects
                    ? Array.from(projects).map((id) => projectNames.get(id) ?? id)
                    : [];
                  return <span className="text-slate-600">{names.length > 0 ? names.join(', ') : '—'}</span>;
                },
              },
            ]}
            rows={filteredVendors.map((vendor) => ({ ...vendor, bills: '', projects: '' }))}
            onEdit={(vendor) => setEditing(vendor)}
            onDelete={(vendor) => setDeleting(vendor)}
          />
          {!loading && filteredVendors.length === 0 && (
            <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
              <p className="text-sm font-medium text-slate-900">{vendors.length === 0 ? 'No vendors yet' : 'No vendors match this type'}</p>
              <p className="mt-1 text-xs text-slate-500">Add a supplier or subcontractor above, then assign them when recording project transactions.</p>
            </div>
          )}
        </div>
      </Card>

      {toast && <Toast message={toast} onDone={() => setToast(null)} />}
      {deleting && (
        <DeleteConfirm
          title={`Delete vendor "${deleting.name}"? Their existing transactions stay, but the vendor link is removed.`}
          onConfirm={handleDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </>
  );
}

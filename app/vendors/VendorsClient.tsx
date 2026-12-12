'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { DataTable } from '@/components/DataTable';
import { Card, CardTitle, CardDescription } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { DeleteConfirm } from '@/components/DeleteConfirm';
import { Toast } from '@/components/ui/Toast';
import { formatCurrency } from '@/lib/utils';
import { apiFetch } from '@/lib/fetch-client';
import { ArrowLeft, Plus, Store } from 'lucide-react';

interface Vendor {
  id: string;
  name: string;
}

interface VendorSpend {
  total: number;
  bills: number;
  projects: Set<string>;
}

export default function VendorsClient() {
  const router = useRouter();
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [transactions, setTransactions] = useState<{ vendor_id: string | null; amount: number; project: string }[]>([]);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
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

  /* Total spend per vendor from material + misc bills linked to them */
  const spendByVendor = useMemo(() => {
    const map = new Map<string, VendorSpend>();
    transactions.forEach((t) => {
      if (!t.vendor_id) return;
      const entry = map.get(t.vendor_id) ?? { total: 0, bills: 0, projects: new Set<string>() };
      entry.total += t.amount;
      entry.bills += 1;
      entry.projects.add(t.project);
      map.set(t.vendor_id, entry);
    });
    return map;
  }, [transactions]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      await apiFetch('/api/vendors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() }),
      });
      setName('');
      setToast('Vendor added');
      fetchAll();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    await apiFetch(`/api/vendors/${deleting.id}`, { method: 'DELETE' });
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
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Vendors</h1>
        <p className="text-xs text-slate-500">People and companies you buy from — assign them to expenses when adding bills</p>
      </div>

      <Card className="mt-5">
        <form onSubmit={handleAdd} className="flex flex-wrap items-end gap-3">
          <div className="min-w-[200px] flex-1">
            <Input
              label="Vendor name"
              placeholder="e.g. Kuriyil Stores"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="flex min-h-[40px] items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-slate-700 disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            {saving ? 'Adding…' : 'Add Vendor'}
          </button>
        </form>
      </Card>

      <Card className="mt-4 overflow-hidden p-0">
        <div className="p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <CardTitle>All Vendors</CardTitle>
              <CardDescription className="hidden sm:block">
                {loading ? 'Loading…' : `${vendors.length} vendors — spend from linked material & misc bills`}
              </CardDescription>
            </div>
            <Store className="h-4 w-4 text-slate-400" />
          </div>
          <DataTable
            columns={[
              { key: 'name', label: 'Vendor' },
              {
                key: 'id',
                label: 'Total Billed',
                render: (v) => (
                  <span className="font-semibold tabular-nums text-slate-900">
                    {formatCurrency(spendByVendor.get(v.id)?.total ?? 0)}
                  </span>
                ),
              },
              {
                key: 'bills',
                label: 'Bills',
                render: (v) => (
                  <span className="tabular-nums text-slate-600">{spendByVendor.get(v.id)?.bills ?? 0}</span>
                ),
              },
              {
                key: 'projects',
                label: 'Projects',
                render: (v) => {
                  const projects = spendByVendor.get(v.id)?.projects;
                  return <span className="text-slate-600">{projects && projects.size > 0 ? Array.from(projects).join(', ') : '—'}</span>;
                },
              },
            ]}
            rows={vendors.map((v) => ({ ...v, bills: '', projects: '' }))}
            onDelete={(v) => setDeleting(v)}
          />
          {!loading && vendors.length === 0 && (
            <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
              <p className="text-sm font-medium text-slate-900">No vendors yet</p>
              <p className="mt-1 text-xs text-slate-500">Add your first supplier above, then assign them when recording expenses.</p>
            </div>
          )}
        </div>
      </Card>

      {toast && <Toast message={toast} onDone={() => setToast(null)} />}
      {deleting && (
        <DeleteConfirm
          title={`Delete vendor "${deleting.name}"? Their existing bills stay, but the vendor link is removed.`}
          onConfirm={handleDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </>
  );
}

'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { DataTable } from '@/components/DataTable';
import { Card, CardTitle, CardDescription } from '@/components/ui/Card';
import { formatCurrency, formatDate } from '@/lib/utils';
import { CATEGORY_STYLES, categoryBadgeClass, type CategoryKey } from '@/lib/category-styles';
import type { VendorKind } from '@/lib/owners-payees';
import { ArrowLeft, ListFilter } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
export interface VendorTransactionRow {
  id: string;
  date: string;
  projectId: string;
  project: string;
  archived: boolean;
  category: string;
  description: string | null;
  amount: number;
  paid: boolean;
  vendor_id: string | null;
  attribution: string | null;
}

export interface VendorDetailVendor {
  id: string;
  name: string;
  kind: VendorKind;
}

const KIND_LABELS: Record<VendorKind, string> = {
  supplier: 'Supplier',
  subcontractor: 'Subcontractor',
  both: 'Both',
};

/** Maps a transaction category to the tab that shows it on the project page. */
const TAB_FOR: Record<string, string> = {
  'Owner Payment': 'Payment Received',
  'Owner Direct': 'Owner Direct Payments',
  Subcontractor: 'Subcontractor Payments',
  Material: 'Material Expenses',
  Misc: 'Misc Expenses',
  'Commission Payout': 'Commission Payout',
};

export function filterVendorTransactions(
  rows: VendorTransactionRow[],
  project: string,
): VendorTransactionRow[] {
  return project === 'All projects' ? rows : rows.filter((r) => r.project === project);
}

function CreditBadge() {
  return (
    <span className="ml-2 inline-flex items-center rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-amber-700 ring-1 ring-amber-200">
      Credit
    </span>
  );
}

function VendorTxCardContent({ row }: { row: VendorTransactionRow }) {
  const style = CATEGORY_STYLES[row.category as CategoryKey];
  return (
    <>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className={categoryBadgeClass(row.category as CategoryKey)}>
          {row.category}
        </span>
        <span className="text-xs text-slate-500">{formatDate(row.date)}</span>
      </div>
      <p className="mb-0.5 truncate text-xs font-semibold text-slate-500">{row.project}</p>
      {row.description && (
        <p className="mb-1 truncate text-sm text-slate-600">{row.description}</p>
      )}
      <p className={`text-lg font-bold ${style.amountClass}`}>
        {style.sign} {formatCurrency(row.amount)}
        {row.paid === false && <CreditBadge />}
      </p>
    </>
  );
}

export function VendorDetailView({
  vendor,
  rows,
  onOpenTransaction,
}: {
  vendor: VendorDetailVendor;
  rows: VendorTransactionRow[];
  onOpenTransaction: (row: VendorTransactionRow) => void;
}) {
  const [projectFilter, setProjectFilter] = useState('All projects');

  const projects = useMemo(() => {
    const names = Array.from(new Set(rows.map((r) => r.project)));
    return ['All projects', ...names];
  }, [rows]);

  const filtered = useMemo(
    () => filterVendorTransactions(rows, projectFilter),
    [rows, projectFilter],
  );

  const total = filtered.reduce((sum, r) => sum + r.amount, 0);
  const projectCount = new Set(filtered.map((r) => r.projectId)).size;

  return (
    <>
      <div className="mb-3 flex items-center gap-1">
        <a
          href="/vendors"
          className="flex min-h-[44px] items-center gap-1.5 pl-0 text-sm font-medium text-slate-500 transition-colors hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </a>
      </div>

      <div className="border-b border-slate-200 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">{vendor.name}</h1>
          <Badge variant="neutral">{KIND_LABELS[vendor.kind] ?? vendor.kind}</Badge>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-slate-200/80 bg-slate-200 shadow-sm sm:grid-cols-3">
        <div className="col-span-2 bg-white px-4 py-3 sm:col-span-1">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Total Billed</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{formatCurrency(total)}</p>
        </div>
        <div className="bg-white px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Bills</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{filtered.length}</p>
        </div>
        <div className="bg-white px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Projects</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{projectCount}</p>
        </div>
      </div>

      <Card className="mt-6 overflow-hidden p-0">
        <div className="p-4 sm:p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <CardTitle>Transactions</CardTitle>
              <CardDescription className="hidden sm:block">
                {filtered.length} of {rows.length} shown — click a row to open it in the project
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <ListFilter className="h-4 w-4 text-slate-400" />
              <select
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
                aria-label="Filter by project"
                className="glass-select min-h-[38px] text-xs font-semibold sm:text-sm"
              >
                {projects.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
          </div>

          <DataTable
            columns={[
              { key: 'date', label: 'Date', render: (r) => formatDate(r.date) },
              { key: 'project', label: 'Project' },
              {
                key: 'category',
                label: 'Category',
                render: (r) => (
                  <span className={categoryBadgeClass(r.category as CategoryKey)}>
                    {r.category}
                  </span>
                ),
              },
              { key: 'description', label: 'Description' },
              {
                key: 'amount',
                label: 'Amount',
                render: (r) => {
                  const style = CATEGORY_STYLES[r.category as CategoryKey];
                  return (
                    <span className={`font-semibold ${style.amountClass}`}>
                      {style.sign} {formatCurrency(r.amount)}
                      {r.paid === false && <CreditBadge />}
                    </span>
                  );
                },
              },
            ]}
            rows={filtered}
            onRowClick={onOpenTransaction}
            getRowClassName={(r) => CATEGORY_STYLES[r.category as CategoryKey].rowClass}
            renderCard={(row) => <VendorTxCardContent row={row} />}
            getCardDate={(row) => row.date}
          />
        </div>
      </Card>
    </>
  );
}

export default function VendorDetailClient({
  vendor,
  rows,
}: {
  vendor: VendorDetailVendor;
  rows: VendorTransactionRow[];
}) {
  const router = useRouter();
  return (
    <VendorDetailView
      vendor={vendor}
      rows={rows}
      onOpenTransaction={(r) =>
        router.push(
          `/project/${r.projectId}?tab=${encodeURIComponent(TAB_FOR[r.category] ?? 'All Transactions')}&highlight=${r.id}`
        )
      }
    />
  );
}

'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { DataTable } from '@/components/DataTable';
import { TabNav } from '@/components/TabNav';
import { Card, CardTitle, CardDescription } from '@/components/ui/Card';
import { formatCurrency, formatDate } from '@/lib/utils';
import { CATEGORY_STYLES, categoryBadgeClass, type CategoryKey } from '@/lib/category-styles';
import { apiFetch } from '@/lib/fetch-client';
import { attributionDisplayName, transactionSearchText } from '@/lib/owners-payees';
import { ArrowLeft, ListFilter, RefreshCw, Search } from 'lucide-react';

interface TransactionRow {
  id: string;
  date: string;
  projectId: string;
  project: string;
  archived: boolean;
  category: string;
  description: string | null;
  amount: number;
  paid: boolean;
  owner_id: string | null;
  owner_name: string | null;
  vendor_id: string | null;
  attribution: string | null;
}

function CreditBadge() {
  return (
    <span className="ml-2 inline-flex items-center rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-amber-700 ring-1 ring-amber-200">
      Credit
    </span>
  );
}

export function TransactionCardContent({ row }: { row: TransactionRow }) {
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
      <p className="mb-1 text-sm text-slate-600">Owner / Payee: {attributionDisplayName(row.attribution)}</p>
      <p className={`text-lg font-bold ${style.amountClass}`}>
        {style.sign} {formatCurrency(row.amount)}
        {row.paid === false && <CreditBadge />}
      </p>
    </>
  );
}

/** Maps a transaction category to the tab that shows it on the project page. */
const TAB_FOR: Record<string, string> = {
  'Owner Payment': 'Payment Received',
  'Owner Direct': 'Owner Direct Payments',
  'Subcontractor': 'Subcontractor Payments',
  'Material': 'Material Expenses',
  'Misc': 'Misc Expenses',
  'Commission Payout': 'Commission Payout',
};

const FILTERS = ['All', 'Owner Payment', 'Owner Direct', 'Subcontractor', 'Material', 'Misc', 'Commission Payout'];

export default function TransactionsClient() {
  const router = useRouter();
  const [rows, setRows] = useState<TransactionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('All');
  const [projectFilter, setProjectFilter] = useState('All projects');
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const fetchRows = () => {
    apiFetch('/api/transactions')
      .then((res) => {
        if (res.status === 401) {
          router.push('/login');
          return null;
        }
        return res.json();
      })
      .then((data) => {
        if (Array.isArray(data)) setRows(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  };

  useEffect(() => {
    fetchRows();
    // Refetch when the tab becomes visible again — deletions made elsewhere
    // (another tab, or after navigating back from a project) must not linger.
    const onVisible = () => {
      if (document.visibilityState === 'visible') fetchRows();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [router]);

  const projects = useMemo(() => {
    const names = Array.from(new Set(rows.map((r) => r.project)));
    return ['All projects', ...names];
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const from = fromDate ? new Date(fromDate + 'T00:00:00') : null;
    const to = toDate ? new Date(toDate + 'T23:59:59.999') : null;
    return rows.filter((r) => {
      if (filter !== 'All' && r.category !== filter) return false;
      if (projectFilter !== 'All projects' && r.project !== projectFilter) return false;
      const d = new Date(r.date);
      if (from && d < from) return false;
      if (to && d > to) return false;
      if (q) {
        if (!transactionSearchText(r).includes(q)) return false;
      }
      return true;
    });
  }, [rows, filter, projectFilter, search, fromDate, toDate]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { All: rows.length };
    FILTERS.slice(1).forEach((f) => {
      c[f] = rows.filter((r) => r.category === f).length;
    });
    return c;
  }, [rows]);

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

      {/* Header */}
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">All Transactions</h1>
        <p className="text-xs text-slate-500">Every payment and expense across all projects</p>
      </div>

      {/* Filters + table */}
      <Card className="mt-6 overflow-hidden p-0">
        <div className="border-b border-slate-100 px-3 pt-3 pb-2 sm:px-4">
          <TabNav tabs={FILTERS} active={filter} onChange={setFilter} counts={counts} />
        </div>
        <div className="p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <div className="relative min-w-[180px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search description, project, owner, or payee"
                className="glass-input w-full pl-9"
              />
            </div>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              aria-label="From date"
              className="glass-input"
            />
            <span className="text-xs text-slate-400">to</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              aria-label="To date"
              className="glass-input"
            />
            {(search || fromDate || toDate) && (
              <button
                onClick={() => { setSearch(''); setFromDate(''); setToDate(''); }}
                className="min-h-[36px] rounded-md px-2 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                Clear
              </button>
            )}
          </div>
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <CardTitle>Transactions</CardTitle>
              <CardDescription className="hidden sm:block">
                {loading ? 'Loading…' : `${filtered.length} entries`}
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={fetchRows}
                aria-label="Refresh transactions"
                title="Refresh"
                className="flex min-h-[38px] items-center justify-center rounded-md border border-slate-300 bg-white px-2.5 text-slate-500 shadow-sm transition-colors hover:bg-slate-50 hover:text-slate-800"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
              <ListFilter className="h-4 w-4 text-slate-400" />
              <select
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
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
              { key: 'attribution', label: 'Owner / Payee', render: (r) => attributionDisplayName(r.attribution) },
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
            onRowClick={(r) =>
              router.push(
                `/project/${r.projectId}?tab=${encodeURIComponent(TAB_FOR[r.category] ?? 'All Transactions')}&highlight=${r.id}`
              )
            }
            getRowClassName={(r) => CATEGORY_STYLES[r.category as CategoryKey].rowClass}
            renderCard={(row) => <TransactionCardContent row={row} />}
            getCardDate={(row) => row.date}
          />
        </div>
      </Card>
    </>
  );
}

'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { DataTable } from '@/components/DataTable';
import { TabNav } from '@/components/TabNav';
import { Card, CardTitle, CardDescription } from '@/components/ui/Card';
import { formatCurrency, formatDate } from '@/lib/utils';
import { CATEGORY_STYLES, categoryBadgeClass, type CategoryKey } from '@/lib/category-styles';
import { apiFetch } from '@/lib/fetch-client';
import { ArrowLeft, HardHat, ListFilter } from 'lucide-react';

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

  useEffect(() => {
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
  }, [router]);

  const projects = useMemo(() => {
    const names = Array.from(new Set(rows.map((r) => r.project)));
    return ['All projects', ...names];
  }, [rows]);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (filter !== 'All' && r.category !== filter) return false;
      if (projectFilter !== 'All projects' && r.project !== projectFilter) return false;
      return true;
    });
  }, [rows, filter, projectFilter]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { All: rows.length };
    FILTERS.slice(1).forEach((f) => {
      c[f] = rows.filter((r) => r.category === f).length;
    });
    return c;
  }, [rows]);

  const CreditBadge = () => (
    <span className="ml-2 inline-flex items-center rounded-full bg-amber-100/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700 ring-1 ring-white/60">
      Credit
    </span>
  );

  return (
    <>
      <div className="mb-3 flex items-center gap-1">
        <button
          onClick={() => router.push('/')}
          className="flex min-h-[44px] items-center gap-1.5 pl-0 text-sm font-medium text-slate-500 transition-colors hover:text-brand-600"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
      </div>

      {/* Header */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-white/95 via-slate-50/95 to-white/95 p-4 shadow-xl shadow-slate-900/5 ring-1 ring-white/80 backdrop-blur-2xl sm:rounded-3xl sm:p-6">
        <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-brand-300/20 blur-[80px]" />
        <div className="absolute -bottom-12 -left-12 h-56 w-56 rounded-full bg-blue-300/20 blur-[80px]" />
        <div className="relative flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white shadow-lg shadow-brand-500/25 sm:h-12 sm:w-12 sm:rounded-2xl">
            <HardHat className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-3xl">All Transactions</h1>
            <p className="text-xs text-slate-500">Every payment and expense across all projects</p>
          </div>
        </div>
      </div>

      {/* Filters + table */}
      <Card className="mt-6 overflow-hidden p-0">
        <div className="bg-white/40 px-3 pt-3 pb-1 sm:px-4">
          <TabNav tabs={FILTERS} active={filter} onChange={setFilter} counts={counts} />
        </div>
        <div className="p-4 sm:p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <CardTitle>Transactions</CardTitle>
              <CardDescription className="hidden sm:block">
                {loading ? 'Loading…' : `${filtered.length} entries`}
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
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
            renderCard={(row) => {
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
            }}
            getCardDate={(row) => row.date}
          />
        </div>
      </Card>
    </>
  );
}

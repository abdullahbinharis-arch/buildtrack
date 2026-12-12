'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { DataTable } from '@/components/DataTable';
import { Card } from '@/components/ui/Card';
import { formatCurrency, formatDate } from '@/lib/utils';
import { apiFetch } from '@/lib/fetch-client';
import { ArrowLeft, AlertTriangle } from 'lucide-react';

interface LiabilityRow {
  id: string;
  date: string;
  projectId: string;
  project: string;
  category: string;
  description: string | null;
  amount: number;
}

const TAB_FOR: Record<string, string> = {
  Material: 'Material Expenses',
  Misc: 'Misc Expenses',
};

function daysOutstanding(dateStr: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(dateStr).getTime()) / 86400000));
}

export default function LiabilitiesClient() {
  const router = useRouter();
  const [rows, setRows] = useState<LiabilityRow[]>([]);
  const [loading, setLoading] = useState(true);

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
        if (Array.isArray(data)) {
          setRows(data.filter((r) => r.paid === false));
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [router]);

  const total = useMemo(() => rows.reduce((s, r) => s + r.amount, 0), [rows]);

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
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Liabilities</h1>
        <p className="text-xs text-slate-500">Unpaid credit bills, oldest first — the longer they sit, the more urgent</p>
      </div>

      <div className="mt-5 flex items-center justify-between rounded-lg border border-slate-200/80 bg-white px-4 py-3 shadow-sm">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-600" />
          <span className="text-sm font-medium text-slate-700">Total outstanding</span>
        </div>
        <span className={`text-lg font-semibold tabular-nums ${total > 0 ? 'text-amber-700' : 'text-slate-900'}`}>
          {formatCurrency(total)}
        </span>
      </div>

      <Card className="mt-4 overflow-hidden p-0">
        <div className="p-4 sm:p-5">
          <DataTable
            columns={[
              {
                key: 'id',
                label: 'Days',
                render: (r) => {
                  const d = daysOutstanding(r.date);
                  return (
                    <span className={`font-semibold tabular-nums ${d > 30 ? 'text-rose-600' : d > 7 ? 'text-amber-700' : 'text-slate-700'}`}>
                      {d}d
                    </span>
                  );
                },
              },
              { key: 'date', label: 'Bill Date', render: (r) => formatDate(r.date) },
              { key: 'project', label: 'Project' },
              { key: 'category', label: 'Type' },
              { key: 'description', label: 'Description' },
              {
                key: 'amount',
                label: 'Amount',
                render: (r) => <span className="font-semibold tabular-nums text-slate-900">{formatCurrency(r.amount)}</span>,
              },
            ]}
            rows={rows}
            onRowClick={(r) =>
              router.push(`/project/${r.projectId}?tab=${encodeURIComponent(TAB_FOR[r.category] ?? 'Material Expenses')}&highlight=${r.id}`)
            }
            renderCard={(row) => {
              const d = daysOutstanding(row.date);
              return (
                <>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500">{row.project}</span>
                    <span className={`text-xs font-semibold tabular-nums ${d > 30 ? 'text-rose-600' : d > 7 ? 'text-amber-700' : 'text-slate-500'}`}>
                      {d} days
                    </span>
                  </div>
                  {row.description && (
                    <p className="mb-1 truncate text-sm text-slate-600">{row.description}</p>
                  )}
                  <p className="text-lg font-semibold tabular-nums text-slate-900">{formatCurrency(row.amount)}</p>
                </>
              );
            }}
            getCardDate={(row) => row.date}
          />
          {!loading && rows.length === 0 && (
            <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
              <p className="text-sm font-medium text-slate-900">No unpaid bills</p>
              <p className="mt-1 text-xs text-slate-500">All credit expenses have been settled.</p>
            </div>
          )}
        </div>
      </Card>
    </>
  );
}

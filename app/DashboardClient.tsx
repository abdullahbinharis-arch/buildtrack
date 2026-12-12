'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ProjectCard } from '@/components/ProjectCard';
import { ProjectForm } from '@/components/ProjectForm';
import { formatCurrency } from '@/lib/utils';
import { apiFetch } from '@/lib/fetch-client';
import {
  Download, Plus, List, Store, Settings,
} from 'lucide-react';

interface ProjectSummary {
  id: string;
  name: string;
  estimated_value: number;
  commission_rate: number;
  archived: boolean;
  created_at: string;
  total_received: number;
  total_expenses: number;
  total_project_cost?: number;
  profit_loss: number;
  commission_paid: number;
  liabilities: number;
}

interface DashboardClientProps {
  initialProjects: ProjectSummary[];
}

export default function DashboardClient({ initialProjects }: DashboardClientProps) {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectSummary[]>(initialProjects);
  const [showForm, setShowForm] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  useEffect(() => {
    // If API key is set on the server but not in sessionStorage, redirect to login
    const hasKey = sessionStorage.getItem('buildtrack_key');
    // Only redirect if we get a 401 from the API (key might be set server-side)
    if (!hasKey) {
      apiFetch('/api/projects').then((res) => {
        if (res.status === 401) router.push('/login');
      });
    }
  }, [router]);

  const fetchProjects = async () => {
    const res = await apiFetch('/api/projects');
    const data = await res.json();
    setProjects(data);
  };

  const handleCreate = async (payload: { name: string; estimated_value: number; commission_rate: number }) => {
    await apiFetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    setShowForm(false);
    fetchProjects();
  };

  const handleExport = async () => {
    const res = await apiFetch('/api/export');
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BuildTrack_Backup_${new Date().toISOString().split('T')[0]}.xlsx`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const activeProjects = useMemo(() => projects.filter((p) => !p.archived), [projects]);
  const archivedProjects = useMemo(() => projects.filter((p) => p.archived), [projects]);
  const visibleProjects = showArchived ? archivedProjects : activeProjects;

  const totals = useMemo(() => {
    return activeProjects.reduce(
      (acc, p) => {
        acc.revenue += p.total_received;
        acc.expenses += p.total_expenses;
        acc.projectCost += p.total_project_cost ?? p.total_expenses;
        acc.balance += p.profit_loss;
        acc.commission += p.commission_paid;
        acc.liabilities += p.liabilities ?? 0;
        return acc;
      },
      { revenue: 0, expenses: 0, projectCost: 0, balance: 0, commission: 0, liabilities: 0 }
    );
  }, [activeProjects]);

  return (
    <>
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">BuildTrack</h1>
          <p className="text-xs text-slate-500">Track payments, expenses, and profitability</p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/transactions"
            className="flex min-h-[36px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition-all hover:border-slate-400 hover:bg-slate-50"
          >
            <List className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">All Transactions</span>
          </Link>
          <Link
            href="/vendors"
            className="flex min-h-[36px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition-all hover:border-slate-400 hover:bg-slate-50"
          >
            <Store className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Vendors</span>
          </Link>
          <Link
            href="/settings"
            className="flex min-h-[36px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition-all hover:border-slate-400 hover:bg-slate-50"
          >
            <Settings className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Settings</span>
          </Link>
          <button
            onClick={handleExport}
            className="flex min-h-[36px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition-all hover:border-slate-400 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Download Backup</span>
          </button>
          <button
            onClick={() => setShowForm(true)}
            className="flex min-h-[36px] items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-slate-700"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">New Project</span>
          </button>
        </div>
      </div>

      {/* Stats — compact ledger row */}
      <div className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-slate-200/80 bg-slate-200 shadow-sm sm:grid-cols-3 xl:grid-cols-6">
        <div className="bg-white px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Active Projects</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{activeProjects.length}</p>
        </div>
        <div className="bg-white px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Owner Payments Received</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-emerald-700">{formatCurrency(totals.revenue)}</p>
        </div>
        <div className="bg-white px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Construction Cost</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{formatCurrency(totals.expenses)}</p>
        </div>
        <div className="bg-white px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Commission Paid</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{formatCurrency(totals.commission)}</p>
        </div>
        <Link href="/liabilities" className="block bg-white px-4 py-3 transition-colors hover:bg-slate-50">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Liabilities (Credit)</p>
          <p className={`mt-1 text-lg font-semibold tabular-nums ${totals.liabilities > 0 ? 'text-amber-700' : 'text-slate-900'}`}>{formatCurrency(totals.liabilities)}</p>
        </Link>
        <div className="bg-white px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Balance in Hand</p>
          <p className={`mt-1 text-lg font-semibold tabular-nums ${totals.balance >= 0 ? 'text-slate-900' : 'text-rose-600'}`}>
            {formatCurrency(Math.abs(totals.balance))}
            {totals.balance < 0 && ' deficit'}
          </p>
        </div>
      </div>

      {showForm && (
        <div className="mt-6">
          <ProjectForm onSubmit={handleCreate} onCancel={() => setShowForm(false)} />
        </div>
      )}

      {/* Projects */}
      <div className="mt-8">
        <div className="flex items-center justify-between">
          <h2 className="section-title">Projects</h2>
          {archivedProjects.length > 0 && (
            <div className="flex rounded-md border border-slate-200 bg-white p-0.5">
              <button
                onClick={() => setShowArchived(false)}
                className={`min-h-[32px] rounded px-3 text-xs font-medium transition-colors ${
                  !showArchived ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Active ({activeProjects.length})
              </button>
              <button
                onClick={() => setShowArchived(true)}
                className={`min-h-[32px] rounded px-3 text-xs font-medium transition-colors ${
                  showArchived ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Archived ({archivedProjects.length})
              </button>
            </div>
          )}
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {visibleProjects.map((p) => (
            <ProjectCard key={p.id} project={p} />
          ))}
        </div>

        {visibleProjects.length === 0 && (
          <div className="mt-6 flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center">
            <p className="text-sm font-medium text-slate-900">
              {showArchived ? 'No archived projects' : 'No projects yet'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {showArchived ? 'Completed projects you archive will appear here.' : 'Click “New Project” to get started.'}
            </p>
          </div>
        )}
      </div>
    </>
  );
}

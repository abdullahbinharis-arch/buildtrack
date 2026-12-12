import Link from 'next/link';
import { Card } from './ui/Card';
import { Badge } from './ui/Badge';
import { formatCurrency } from '@/lib/utils';
import { ArrowUpRight } from 'lucide-react';

interface ProjectCardProps {
  project: {
    id: string;
    name: string;
    estimated_value: number;
    commission_rate: number;
    archived?: boolean;
    total_received: number;
    total_expenses: number;
    total_project_cost?: number;
    profit_loss: number;
    liabilities?: number;
  };
}

export function ProjectCard({ project }: ProjectCardProps) {
  const balance = project.profit_loss;

  return (
    <Link href={`/project/${project.id}`} className="block touch-manipulation">
      <Card hover className="group h-full p-4">
        <div className="flex items-start justify-between">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-slate-900">{project.name}</h3>
            <p className="text-xs text-slate-500">Construction site</p>
          </div>
          {project.archived ? (
            <Badge variant="neutral">Archived</Badge>
          ) : (
            <Badge variant="neutral">Active</Badge>
          )}
        </div>

        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex items-center justify-between">
            <dt className="text-xs text-slate-500">Received</dt>
            <dd className="font-medium tabular-nums text-emerald-700">{formatCurrency(project.total_received)}</dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-xs text-slate-500">Construction Cost</dt>
            <dd className="font-medium tabular-nums text-slate-900">{formatCurrency(project.total_expenses)}</dd>
          </div>
          <div className="flex items-center justify-between border-t border-slate-100 pt-2">
            <dt className="text-xs text-slate-500">Balance in Hand</dt>
            <dd className={`font-semibold tabular-nums ${balance >= 0 ? 'text-slate-900' : 'text-rose-600'}`}>
              {formatCurrency(Math.abs(balance))}
              {balance < 0 && ' deficit'}
            </dd>
          </div>
          {(project.liabilities ?? 0) > 0 && (
            <div className="flex items-center justify-between">
              <dt className="text-xs text-slate-500">Liabilities</dt>
              <dd className="font-medium tabular-nums text-amber-700">{formatCurrency(project.liabilities ?? 0)}</dd>
            </div>
          )}
        </dl>

        <div className="mt-3 flex items-center gap-1 text-xs font-medium text-slate-400 transition-colors group-hover:text-slate-700">
          View project
          <ArrowUpRight className="h-3.5 w-3.5" />
        </div>
      </Card>
    </Link>
  );
}

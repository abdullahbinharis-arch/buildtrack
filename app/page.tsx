import DashboardClient from './DashboardClient';
import { prisma } from '@/lib/prisma';
import { toProjectSummary } from '@/lib/project-stats';

export const dynamic = 'force-dynamic';

async function getProjects() {
  const projects = await prisma.project.findMany({
    include: {
      owner_payments: true,
      owner_direct_payments: true,
      subcontractor_payments: true,
      material_expenses: true,
      miscellaneous_expenses: true,
      commission_payouts: true,
    },
    orderBy: { created_at: 'desc' },
  });

  return projects.map(toProjectSummary);
}

export default async function DashboardPage() {
  const projects = await getProjects();

  return (
    <div className="relative min-h-screen bg-slate-50">
      <main className="page-container animate-fade-in">
        <DashboardClient initialProjects={projects} />
      </main>
    </div>
  );
}

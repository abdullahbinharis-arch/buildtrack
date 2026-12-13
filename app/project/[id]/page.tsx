import { notFound } from 'next/navigation';
import ProjectDetailClient, { type ProjectWithRecords } from './ProjectDetailClient';
import { prisma } from '@/lib/prisma';
import type { VendorKind } from '@/lib/owners-payees';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: { id: string };
}

async function getProject(id: string): Promise<ProjectWithRecords | null> {
  const project = await prisma.project.findUnique({
    where: { id },
    include: {
      owners: { orderBy: { created_at: 'asc' } },
      owner_payments: { orderBy: { date: 'desc' }, include: { owner: true } },
      owner_direct_payments: { orderBy: { date: 'desc' }, include: { owner: true } },
      subcontractor_payments: { orderBy: { date: 'desc' }, include: { vendor: true } },
      material_expenses: { orderBy: { date: 'desc' }, include: { vendor: true } },
      miscellaneous_expenses: { orderBy: { date: 'desc' }, include: { vendor: true } },
      commission_payouts: { orderBy: { date: 'desc' } },
    },
  });

  if (!project) return null;

  const serializeOwner = (owner: typeof project.owners[number]) => ({
    ...owner,
    created_at: owner.created_at.toISOString(),
  });
  const serializeVendor = (vendor: { id: string; name: string; kind: string } | null) => (
    vendor ? { id: vendor.id, name: vendor.name, kind: vendor.kind as VendorKind } : null
  );

  return {
    ...project,
    owners: project.owners.map(serializeOwner),
    owner_payments: project.owner_payments.map((p) => ({
      ...p,
      date: p.date.toISOString(),
      owner: p.owner ? serializeOwner(p.owner) : null,
    })),
    owner_direct_payments: project.owner_direct_payments.map((p) => ({
      ...p,
      date: p.date.toISOString(),
      owner: p.owner ? serializeOwner(p.owner) : null,
    })),
    subcontractor_payments: project.subcontractor_payments.map((p) => ({
      ...p,
      date: p.date.toISOString(),
      type: p.type as 'Labour' | 'Labour+Material',
      vendor: serializeVendor(p.vendor),
    })),
    material_expenses: project.material_expenses.map((e) => ({
      ...e,
      date: e.date.toISOString(),
      vendor: serializeVendor(e.vendor),
    })),
    commission_payouts: project.commission_payouts.map((p) => ({
      ...p,
      date: p.date.toISOString(),
    })),
    miscellaneous_expenses: project.miscellaneous_expenses.map((e) => ({
      ...e,
      date: e.date.toISOString(),
      vendor: serializeVendor(e.vendor),
    })),
  };
}

export default async function ProjectDetailPage({ params }: PageProps) {
  const project = await getProject(params.id);

  if (!project) {
    notFound();
  }

  return (
    <div className="relative min-h-screen bg-slate-50">
      <main className="page-container animate-fade-in">
        <ProjectDetailClient initialProject={project} />
      </main>
    </div>
  );
}

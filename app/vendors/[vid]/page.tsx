import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { transactionAttribution, type VendorKind } from '@/lib/owners-payees';
import VendorDetailClient, { type VendorTransactionRow } from './VendorDetailClient';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: { vid: string };
}

export default async function VendorDetailPage({ params }: PageProps) {
  const vendor = await prisma.vendor.findUnique({ where: { id: params.vid } });
  if (!vendor) notFound();

  const projectSelect = { select: { id: true, name: true, archived: true } };
  const [materialExpenses, miscellaneousExpenses, subcontractorPayments] = await Promise.all([
    prisma.materialExpense.findMany({ where: { vendor_id: vendor.id }, include: { project: projectSelect }, orderBy: { date: 'desc' } }),
    prisma.miscellaneousExpense.findMany({ where: { vendor_id: vendor.id }, include: { project: projectSelect }, orderBy: { date: 'desc' } }),
    prisma.subcontractorPayment.findMany({ where: { vendor_id: vendor.id }, include: { project: projectSelect }, orderBy: { date: 'desc' } }),
  ]);

  const rows: VendorTransactionRow[] = [
    ...subcontractorPayments.map((r) => ({
      id: r.id,
      date: r.date.toISOString(),
      projectId: r.project.id,
      project: r.project.name,
      archived: r.project.archived,
      category: 'Subcontractor',
      description: r.description ?? r.type,
      amount: r.amount,
      paid: true,
      ...transactionAttribution(r, 'vendor'),
    })),
    ...materialExpenses.map((r) => ({
      id: r.id,
      date: r.date.toISOString(),
      projectId: r.project.id,
      project: r.project.name,
      archived: r.project.archived,
      category: 'Material',
      description: r.description,
      amount: r.amount,
      paid: r.paid,
      ...transactionAttribution(r, 'vendor'),
    })),
    ...miscellaneousExpenses.map((r) => ({
      id: r.id,
      date: r.date.toISOString(),
      projectId: r.project.id,
      project: r.project.name,
      archived: r.project.archived,
      category: 'Misc',
      description: r.description,
      amount: r.amount,
      paid: r.paid,
      ...transactionAttribution(r, 'vendor'),
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return (
    <div className="relative min-h-screen bg-slate-50">
      <main className="page-container animate-fade-in">
        <VendorDetailClient
          vendor={{ id: vendor.id, name: vendor.name, kind: vendor.kind as VendorKind }}
          rows={rows}
        />
      </main>
    </div>
  );
}

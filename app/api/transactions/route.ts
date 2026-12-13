import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { transactionAttribution } from '@/lib/owners-payees';

/** Every transaction across all projects, flattened with project name, newest first. */
export async function GET() {
  try {
    const [
      ownerPayments,
      ownerDirectPayments,
      subcontractorPayments,
      materialExpenses,
      miscExpenses,
      commissionPayouts,
    ] = await Promise.all([
      prisma.ownerPayment.findMany({ include: { project: { select: { id: true, name: true, archived: true } }, owner: true } }),
      prisma.ownerDirectPayment.findMany({ include: { project: { select: { id: true, name: true, archived: true } }, owner: true } }),
      prisma.subcontractorPayment.findMany({ include: { project: { select: { id: true, name: true, archived: true } }, vendor: true } }),
      prisma.materialExpense.findMany({ include: { project: { select: { id: true, name: true, archived: true } }, vendor: true } }),
      prisma.miscellaneousExpense.findMany({ include: { project: { select: { id: true, name: true, archived: true } }, vendor: true } }),
      prisma.commissionPayout.findMany({ include: { project: { select: { id: true, name: true, archived: true } } } }),
    ]);

    const rows = [
      ...ownerPayments.map((r) => ({ id: r.id, date: r.date, projectId: r.project.id, project: r.project.name, archived: r.project.archived, category: 'Owner Payment', description: null as string | null, amount: r.amount, paid: true, ...transactionAttribution(r, 'owner') })),
      ...ownerDirectPayments.map((r) => ({ id: r.id, date: r.date, projectId: r.project.id, project: r.project.name, archived: r.project.archived, category: 'Owner Direct', description: r.description, amount: r.amount, paid: true, ...transactionAttribution(r, 'owner') })),
      ...subcontractorPayments.map((r) => ({ id: r.id, date: r.date, projectId: r.project.id, project: r.project.name, archived: r.project.archived, category: 'Subcontractor', description: r.description ?? r.type, amount: r.amount, paid: true, ...transactionAttribution(r, 'vendor') })),
      ...materialExpenses.map((r) => ({ id: r.id, date: r.date, projectId: r.project.id, project: r.project.name, archived: r.project.archived, category: 'Material', description: r.description, amount: r.amount, paid: r.paid, ...transactionAttribution(r, 'vendor') })),
      ...miscExpenses.map((r) => ({ id: r.id, date: r.date, projectId: r.project.id, project: r.project.name, archived: r.project.archived, category: 'Misc', description: r.description, amount: r.amount, paid: r.paid, ...transactionAttribution(r, 'vendor') })),
      ...commissionPayouts.map((r) => ({ id: r.id, date: r.date, projectId: r.project.id, project: r.project.name, archived: r.project.archived, category: 'Commission Payout', description: r.description, amount: r.amount, paid: true, ...transactionAttribution(r, 'none') })),
    ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    return NextResponse.json(rows);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

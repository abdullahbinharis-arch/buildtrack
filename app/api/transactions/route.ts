import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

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
      prisma.ownerPayment.findMany({ include: { project: { select: { id: true, name: true, archived: true } } } }),
      prisma.ownerDirectPayment.findMany({ include: { project: { select: { id: true, name: true, archived: true } } } }),
      prisma.subcontractorPayment.findMany({ include: { project: { select: { id: true, name: true, archived: true } } } }),
      prisma.materialExpense.findMany({ include: { project: { select: { id: true, name: true, archived: true } } } }),
      prisma.miscellaneousExpense.findMany({ include: { project: { select: { id: true, name: true, archived: true } } } }),
      prisma.commissionPayout.findMany({ include: { project: { select: { id: true, name: true, archived: true } } } }),
    ]);

    const rows = [
      ...ownerPayments.map((r) => ({ id: r.id, date: r.date, projectId: r.project.id, project: r.project.name, archived: r.project.archived, category: 'Owner Payment', description: null as string | null, amount: r.amount, paid: true })),
      ...ownerDirectPayments.map((r) => ({ id: r.id, date: r.date, projectId: r.project.id, project: r.project.name, archived: r.project.archived, category: 'Owner Direct', description: r.description, amount: r.amount, paid: true })),
      ...subcontractorPayments.map((r) => ({ id: r.id, date: r.date, projectId: r.project.id, project: r.project.name, archived: r.project.archived, category: 'Subcontractor', description: r.description ?? r.type, amount: r.amount, paid: true, vendor_id: r.vendor_id })),
      ...materialExpenses.map((r) => ({ id: r.id, date: r.date, projectId: r.project.id, project: r.project.name, archived: r.project.archived, category: 'Material', description: r.description, amount: r.amount, paid: r.paid, vendor_id: r.vendor_id })),
      ...miscExpenses.map((r) => ({ id: r.id, date: r.date, projectId: r.project.id, project: r.project.name, archived: r.project.archived, category: 'Misc', description: r.description, amount: r.amount, paid: r.paid, vendor_id: r.vendor_id })),
      ...commissionPayouts.map((r) => ({ id: r.id, date: r.date, projectId: r.project.id, project: r.project.name, archived: r.project.archived, category: 'Commission Payout', description: r.description, amount: r.amount, paid: true })),
    ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    return NextResponse.json(rows);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

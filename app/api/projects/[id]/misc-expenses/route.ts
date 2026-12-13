import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/audit';
import { vendorSelectionError } from '@/lib/owners-payees';

interface Params { params: { id: string } }

export async function GET(_req: NextRequest, { params }: Params) {
  const expenses = await prisma.miscellaneousExpense.findMany({
    where: { project_id: params.id },
    orderBy: { date: 'desc' },
    include: { vendor: true },
  });
  return NextResponse.json(expenses);
}

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const body = await req.json();
    const date = new Date(body.date);
    if (
      typeof body.amount !== 'number' || !Number.isFinite(body.amount) || body.amount <= 0 ||
      typeof body.date !== 'string' || !body.date || Number.isNaN(date.getTime())
    ) {
      return NextResponse.json({ error: 'Invalid expense data' }, { status: 400 });
    }
    if (body.paid !== undefined && typeof body.paid !== 'boolean') {
      return NextResponse.json({ error: 'Invalid paid status' }, { status: 400 });
    }
    if (
      body.vendor_id !== undefined && body.vendor_id !== null &&
      (typeof body.vendor_id !== 'string' || !body.vendor_id.trim())
    ) {
      return NextResponse.json({ error: 'Invalid vendor' }, { status: 400 });
    }
    const vendorId = body.vendor_id ?? null;
    if (vendorId) {
      const vendor = await prisma.vendor.findUnique({ where: { id: vendorId } });
      if (!vendor) return NextResponse.json({ error: 'Vendor not found' }, { status: 400 });
      const vendorError = vendorSelectionError(vendor, 'misc');
      if (vendorError) return NextResponse.json({ error: vendorError }, { status: 400 });
    }
    const expense = await prisma.miscellaneousExpense.create({
      data: {
        project_id: params.id,
        amount: body.amount,
        date,
        description: body.description || null,
        paid: typeof body.paid === 'boolean' ? body.paid : true,
        vendor_id: vendorId,
      },
    });
    await recordAudit(req, 'create', 'misc_expense', `Added misc expense ₹${expense.amount}${expense.paid === false ? ' (credit)' : ''}${expense.description ? ` — ${expense.description}` : ''}`, expense.id);
    return NextResponse.json(expense, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

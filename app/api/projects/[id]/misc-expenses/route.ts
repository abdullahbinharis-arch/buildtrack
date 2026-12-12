import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/audit';

interface Params { params: { id: string } }

export async function GET(_req: NextRequest, { params }: Params) {
  const expenses = await prisma.miscellaneousExpense.findMany({
    where: { project_id: params.id },
    orderBy: { date: 'desc' },
  });
  return NextResponse.json(expenses);
}

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const body = await req.json();
    if (typeof body.amount !== 'number' || !body.date) {
      return NextResponse.json({ error: 'Invalid expense data' }, { status: 400 });
    }
    const expense = await prisma.miscellaneousExpense.create({
      data: {
        project_id: params.id,
        amount: body.amount,
        date: new Date(body.date),
        description: body.description || null,
        paid: typeof body.paid === 'boolean' ? body.paid : true,
        vendor_id: body.vendor_id || null,
      },
    });
    await recordAudit(req, 'create', 'misc_expense', `Added misc expense ₹${expense.amount}${expense.paid === false ? ' (credit)' : ''}${expense.description ? ` — ${expense.description}` : ''}`, expense.id);
    return NextResponse.json(expense, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

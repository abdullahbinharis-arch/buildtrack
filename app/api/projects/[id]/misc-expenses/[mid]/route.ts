import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/audit';

interface Params { params: { id: string; mid: string } }

export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const body = await req.json();
    const expense = await prisma.miscellaneousExpense.update({
      where: { id: params.mid },
      data: {
        amount: body.amount,
        date: new Date(body.date),
        description: body.description || null,
        paid: typeof body.paid === 'boolean' ? body.paid : true,
        vendor_id: body.vendor_id || null,
      },
    });
    await recordAudit(req, 'update', 'misc_expense', `Updated misc expense ₹${expense.amount}${expense.description ? ` — ${expense.description}` : ''}`, expense.id);
    return NextResponse.json(expense);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const expense = await prisma.miscellaneousExpense.findUnique({ where: { id: params.mid } });
    await prisma.miscellaneousExpense.delete({ where: { id: params.mid } });
    await recordAudit(req, 'delete', 'misc_expense', `Deleted misc expense ₹${expense?.amount}${expense?.description ? ` — ${expense.description}` : ''}`, params.mid);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

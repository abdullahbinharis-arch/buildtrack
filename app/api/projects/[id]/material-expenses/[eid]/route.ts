import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/audit';

interface Params { params: { id: string; eid: string } }

export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const body = await req.json();
    const expense = await prisma.materialExpense.update({
      where: { id: params.eid },
      data: {
        amount: body.amount,
        date: new Date(body.date),
        description: body.description || null,
        paid: typeof body.paid === 'boolean' ? body.paid : true,
        vendor_id: body.vendor_id || null,
      },
    });
    const action = body.paid === true && typeof body.amount === 'number' ? 'mark_paid' : 'update';
    await recordAudit(req, action, 'material_expense', `${action === 'mark_paid' ? 'Marked material expense paid' : 'Updated material expense'} ₹${expense.amount}${expense.description ? ` — ${expense.description}` : ''}`, expense.id);
    return NextResponse.json(expense);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const expense = await prisma.materialExpense.findUnique({ where: { id: params.eid } });
    await prisma.materialExpense.delete({ where: { id: params.eid } });
    await recordAudit(req, 'delete', 'material_expense', `Deleted material expense ₹${expense?.amount}${expense?.description ? ` — ${expense.description}` : ''}`, params.eid);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

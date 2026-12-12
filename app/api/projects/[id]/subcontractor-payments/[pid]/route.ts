import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/audit';

interface Params { params: { id: string; pid: string } }

const VALID_TYPES = ['Labour', 'Labour+Material'];

export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const body = await req.json();
    if (!VALID_TYPES.includes(body.type)) {
      return NextResponse.json({ error: 'Invalid type' }, { status: 400 });
    }
    const payment = await prisma.subcontractorPayment.update({
      where: { id: params.pid },
      data: {
        amount: body.amount,
        type: body.type,
        date: new Date(body.date),
        description: body.description || null,
      },
    });
    await recordAudit(req, 'update', 'subcontractor', `Updated subcontractor payment ₹${payment.amount} (${payment.type})${payment.description ? ` — ${payment.description}` : ''}`, payment.id);
    return NextResponse.json(payment);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const payment = await prisma.subcontractorPayment.findUnique({ where: { id: params.pid } });
    await prisma.subcontractorPayment.delete({ where: { id: params.pid } });
    await recordAudit(req, 'delete', 'subcontractor', `Deleted subcontractor payment ₹${payment?.amount} (${payment?.type})${payment?.description ? ` — ${payment.description}` : ''}`, params.pid);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

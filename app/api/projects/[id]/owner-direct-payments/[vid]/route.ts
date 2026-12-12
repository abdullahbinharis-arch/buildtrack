import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/audit';

interface Params { params: { id: string; vid: string } }

export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const body = await req.json();
    const payment = await prisma.ownerDirectPayment.update({
      where: { id: params.vid },
      data: {
        amount: body.amount,
        date: new Date(body.date),
        description: body.description || null,
      },
    });
    await recordAudit(req, 'update', 'owner_direct', `Updated owner-direct payment ₹${payment.amount}${payment.description ? ` — ${payment.description}` : ''}`, payment.id);
    return NextResponse.json(payment);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const payment = await prisma.ownerDirectPayment.findUnique({ where: { id: params.vid } });
    await prisma.ownerDirectPayment.delete({ where: { id: params.vid } });
    await recordAudit(req, 'delete', 'owner_direct', `Deleted owner-direct payment ₹${payment?.amount}${payment?.description ? ` — ${payment.description}` : ''}`, params.vid);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

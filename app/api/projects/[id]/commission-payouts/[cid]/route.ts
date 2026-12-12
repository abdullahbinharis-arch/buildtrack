import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/audit';

interface Params { params: { id: string; cid: string } }

export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const body = await req.json();
    const payout = await prisma.commissionPayout.update({
      where: { id: params.cid },
      data: {
        amount: body.amount,
        date: new Date(body.date),
        description: body.description || null,
      },
    });
    await recordAudit(req, 'update', 'commission', `Updated commission payout ₹${payout.amount}${payout.description ? ` — ${payout.description}` : ''}`, payout.id);
    return NextResponse.json(payout);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const payout = await prisma.commissionPayout.findUnique({ where: { id: params.cid } });
    await prisma.commissionPayout.delete({ where: { id: params.cid } });
    await recordAudit(req, 'delete', 'commission', `Deleted commission payout ₹${payout?.amount}${payout?.description ? ` — ${payout.description}` : ''}`, params.cid);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

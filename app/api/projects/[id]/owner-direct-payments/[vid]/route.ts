import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/audit';
import { ownerSelectionError } from '@/lib/owners-payees';

interface Params { params: { id: string; vid: string } }

export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const body = await req.json();
    const date = new Date(body.date);
    if (
      typeof body.amount !== 'number' || !Number.isFinite(body.amount) || body.amount <= 0 ||
      typeof body.date !== 'string' || !body.date || Number.isNaN(date.getTime())
    ) {
      return NextResponse.json({ error: 'Enter a valid positive amount and date' }, { status: 400 });
    }
    if (body.owner_id !== undefined && body.owner_id !== null && typeof body.owner_id !== 'string') {
      return NextResponse.json({ error: 'Invalid owner' }, { status: 400 });
    }
    const ownerId = body.owner_id || null;
    const owners = await prisma.projectOwner.findMany({ where: { project_id: params.id } });
    const ownerError = ownerSelectionError(owners, ownerId);
    if (ownerError) return NextResponse.json({ error: ownerError }, { status: 400 });

    const existing = await prisma.ownerDirectPayment.findFirst({
      where: { id: params.vid, project_id: params.id },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Payment not found in this project' }, { status: 400 });
    }
    const payment = await prisma.ownerDirectPayment.update({
      where: { id: params.vid, project_id: params.id },
      data: {
        amount: body.amount,
        date,
        description: body.description || null,
        owner_id: ownerId,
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

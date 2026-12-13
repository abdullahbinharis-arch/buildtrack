import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/audit';
import { ownerSelectionError } from '@/lib/owners-payees';

interface Params { params: { id: string } }

export async function GET(_req: NextRequest, { params }: Params) {
  const payments = await prisma.ownerDirectPayment.findMany({
    where: { project_id: params.id },
    orderBy: { date: 'desc' },
    include: { owner: true },
  });
  return NextResponse.json(payments);
}

export async function POST(req: NextRequest, { params }: Params) {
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

    const payment = await prisma.ownerDirectPayment.create({
      data: {
        project_id: params.id,
        amount: body.amount,
        date,
        description: body.description || null,
        owner_id: ownerId,
      },
    });
    await recordAudit(req, 'create', 'owner_direct', `Added owner-direct payment ₹${payment.amount}${payment.description ? ` — ${payment.description}` : ''}`, payment.id);
    return NextResponse.json(payment, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

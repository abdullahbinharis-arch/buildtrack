import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/audit';
import { vendorSelectionError } from '@/lib/owners-payees';

interface Params { params: { id: string } }

const VALID_TYPES = ['Labour', 'Labour+Material'];

export async function GET(_req: NextRequest, { params }: Params) {
  const payments = await prisma.subcontractorPayment.findMany({
    where: { project_id: params.id },
    orderBy: { date: 'desc' },
    include: { vendor: true },
  });
  return NextResponse.json(payments);
}

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const body = await req.json();
    const date = new Date(body.date);
    if (
      typeof body.amount !== 'number' || !Number.isFinite(body.amount) || body.amount <= 0 ||
      typeof body.date !== 'string' || !body.date || Number.isNaN(date.getTime()) ||
      !VALID_TYPES.includes(body.type)
    ) {
      return NextResponse.json({ error: 'Invalid payment data' }, { status: 400 });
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
      const vendorError = vendorSelectionError(vendor, 'subcontractor');
      if (vendorError) return NextResponse.json({ error: vendorError }, { status: 400 });
    }
    const payment = await prisma.subcontractorPayment.create({
      data: {
        project_id: params.id,
        vendor_id: vendorId,
        amount: body.amount,
        type: body.type,
        date,
        description: body.description || null,
      },
    });
    await recordAudit(req, 'create', 'subcontractor', `Added subcontractor payment ₹${payment.amount} (${payment.type})${payment.description ? ` — ${payment.description}` : ''}`, payment.id);
    return NextResponse.json(payment, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

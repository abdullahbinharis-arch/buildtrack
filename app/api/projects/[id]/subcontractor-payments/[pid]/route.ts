import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/audit';
import { vendorSelectionError } from '@/lib/owners-payees';

interface Params { params: { id: string; pid: string } }

const VALID_TYPES = ['Labour', 'Labour+Material'];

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
    if (!VALID_TYPES.includes(body.type)) {
      return NextResponse.json({ error: 'Invalid type' }, { status: 400 });
    }
    if (
      body.vendor_id !== undefined && body.vendor_id !== null &&
      (typeof body.vendor_id !== 'string' || !body.vendor_id.trim())
    ) {
      return NextResponse.json({ error: 'Invalid vendor' }, { status: 400 });
    }
    const vendorId = body.vendor_id ?? null;
    const existing = await prisma.subcontractorPayment.findFirst({
      where: { id: params.pid, project_id: params.id },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Payment not found in this project' }, { status: 400 });
    }
    if (vendorId && vendorId !== existing.vendor_id) {
      const vendor = await prisma.vendor.findUnique({ where: { id: vendorId } });
      if (!vendor) return NextResponse.json({ error: 'Vendor not found' }, { status: 400 });
      const vendorError = vendorSelectionError(vendor, 'subcontractor');
      if (vendorError) return NextResponse.json({ error: vendorError }, { status: 400 });
    }
    const payment = await prisma.subcontractorPayment.update({
      where: { id: params.pid, project_id: params.id },
      data: {
        vendor_id: vendorId,
        amount: body.amount,
        type: body.type,
        date,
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

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/audit';
import { vendorSelectionError } from '@/lib/owners-payees';

interface Params { params: { id: string; eid: string } }

export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const body = await req.json();
    const data: {
      amount?: number;
      date?: Date;
      description?: string | null;
      paid?: boolean;
      vendor_id?: string | null;
    } = {};
    if (body.amount !== undefined) {
      if (typeof body.amount !== 'number' || !Number.isFinite(body.amount) || body.amount <= 0) {
        return NextResponse.json({ error: 'Enter a valid positive amount' }, { status: 400 });
      }
      data.amount = body.amount;
    }
    if (body.date !== undefined) {
      const date = new Date(body.date);
      if (typeof body.date !== 'string' || !body.date || Number.isNaN(date.getTime())) {
        return NextResponse.json({ error: 'Enter a valid date' }, { status: 400 });
      }
      data.date = date;
    }
    if (body.description !== undefined) data.description = body.description || null;
    if (body.paid !== undefined) {
      if (typeof body.paid !== 'boolean') {
        return NextResponse.json({ error: 'Invalid paid status' }, { status: 400 });
      }
      data.paid = body.paid;
    }
    const existing = await prisma.materialExpense.findFirst({
      where: { id: params.eid, project_id: params.id },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Expense not found in this project' }, { status: 400 });
    }
    if (body.vendor_id !== undefined) {
      if (
        body.vendor_id !== null &&
        (typeof body.vendor_id !== 'string' || !body.vendor_id.trim())
      ) {
        return NextResponse.json({ error: 'Invalid vendor' }, { status: 400 });
      }
      const vendorId = body.vendor_id ?? null;
      if (vendorId && vendorId !== existing.vendor_id) {
        const vendor = await prisma.vendor.findUnique({ where: { id: vendorId } });
        if (!vendor) return NextResponse.json({ error: 'Vendor not found' }, { status: 400 });
        const vendorError = vendorSelectionError(vendor, 'material');
        if (vendorError) return NextResponse.json({ error: vendorError }, { status: 400 });
      }
      data.vendor_id = vendorId;
    }
    const expense = await prisma.materialExpense.update({
      where: { id: params.eid, project_id: params.id },
      data,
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

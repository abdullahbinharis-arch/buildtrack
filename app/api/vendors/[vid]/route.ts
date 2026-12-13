import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/audit';

interface Params { params: { vid: string } }

const VALID_KINDS = ['supplier', 'subcontractor', 'both'];

export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const body = await req.json();
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) {
      return NextResponse.json({ error: 'Vendor name is required' }, { status: 400 });
    }
    if (!VALID_KINDS.includes(body.kind)) {
      return NextResponse.json({ error: 'Invalid vendor type' }, { status: 400 });
    }
    const vendor = await prisma.vendor.update({
      where: { id: params.vid },
      data: { name, kind: body.kind },
    });
    await recordAudit(req, 'update', 'vendor', `Updated vendor "${vendor.name}" (${vendor.kind})`, vendor.id);
    return NextResponse.json(vendor);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const vendor = await prisma.vendor.findUnique({ where: { id: params.vid } });
    await prisma.vendor.delete({ where: { id: params.vid } });
    await recordAudit(req, 'delete', 'vendor', `Deleted vendor "${vendor?.name ?? params.vid}"`, params.vid);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

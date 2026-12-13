import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/audit';

export async function GET() {
  const vendors = await prisma.vendor.findMany({ orderBy: { name: 'asc' } });
  return NextResponse.json(vendors);
}

const VALID_KINDS = ['supplier', 'subcontractor', 'both'];

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const kind = body.kind === undefined ? 'supplier' : body.kind;
    if (!name) {
      return NextResponse.json({ error: 'Vendor name is required' }, { status: 400 });
    }
    if (!VALID_KINDS.includes(kind)) {
      return NextResponse.json({ error: 'Invalid vendor type' }, { status: 400 });
    }
    const vendor = await prisma.vendor.create({ data: { name, kind } });
    await recordAudit(req, 'create', 'vendor', `Added vendor "${vendor.name}" (${vendor.kind})`, vendor.id);
    return NextResponse.json(vendor, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

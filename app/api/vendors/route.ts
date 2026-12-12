import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/audit';

export async function GET() {
  const vendors = await prisma.vendor.findMany({ orderBy: { name: 'asc' } });
  return NextResponse.json(vendors);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body.name || typeof body.name !== 'string') {
      return NextResponse.json({ error: 'Vendor name is required' }, { status: 400 });
    }
    const vendor = await prisma.vendor.create({ data: { name: body.name.trim() } });
    await recordAudit(req, 'create', 'vendor', `Added vendor "${vendor.name}"`, vendor.id);
    return NextResponse.json(vendor, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

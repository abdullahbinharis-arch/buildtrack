import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/audit';

interface Params { params: { vid: string } }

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

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

interface Params { params: { pid: string } }

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    await prisma.person.delete({ where: { id: params.pid } });
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

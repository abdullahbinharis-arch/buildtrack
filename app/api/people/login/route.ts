import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

/** Verifies a person's name + PIN at login (after the shared access key). */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const person = await prisma.person.findUnique({ where: { id: body.personId } });
    if (!person || person.pin !== String(body.pin ?? '')) {
      return NextResponse.json({ error: 'Wrong PIN' }, { status: 401 });
    }
    return NextResponse.json({ id: person.id, name: person.name, role: person.role });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

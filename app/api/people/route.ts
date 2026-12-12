import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET() {
  const people = await prisma.person.findMany({
    select: { id: true, name: true, role: true },
    orderBy: { name: 'asc' },
  });
  return NextResponse.json(people);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body.name || typeof body.name !== 'string' || !body.pin) {
      return NextResponse.json({ error: 'Name and PIN are required' }, { status: 400 });
    }
    const person = await prisma.person.create({
      data: {
        name: body.name.trim(),
        pin: String(body.pin),
        role: body.role === 'admin' ? 'admin' : 'staff',
      },
    });
    return NextResponse.json({ id: person.id, name: person.name, role: person.role }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

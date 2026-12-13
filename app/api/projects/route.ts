import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { toProjectSummary } from '@/lib/project-stats';
import { recordAudit } from '@/lib/audit';

export async function GET() {
  const projects = await prisma.project.findMany({
    include: {
      owners: { orderBy: { created_at: 'asc' } },
      owner_payments: { include: { owner: true } },
      owner_direct_payments: { include: { owner: true } },
      subcontractor_payments: { include: { vendor: true } },
      material_expenses: { include: { vendor: true } },
      miscellaneous_expenses: { include: { vendor: true } },
      commission_payouts: true,
    },
    orderBy: { created_at: 'desc' },
  });

  return NextResponse.json(projects.map(toProjectSummary));
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (typeof body.name !== 'string' || !body.name.trim() || typeof body.estimated_value !== 'number') {
      return NextResponse.json({ error: 'Invalid project data' }, { status: 400 });
    }
    if (!Array.isArray(body.owners) || body.owners.length === 0) {
      return NextResponse.json({ error: 'At least one owner is required' }, { status: 400 });
    }
    const owners: { name: string; phone: string | null; email: string | null }[] = [];
    for (const owner of body.owners) {
      const name = typeof owner?.name === 'string' ? owner.name.trim() : '';
      if (!name) {
        return NextResponse.json({ error: 'Owner name is required' }, { status: 400 });
      }
      const phone = typeof owner.phone === 'string' ? owner.phone.trim() : '';
      const email = typeof owner.email === 'string' ? owner.email.trim() : '';
      owners.push({ name, phone: phone || null, email: email || null });
    }
    const commission_rate = typeof body.commission_rate === 'number' ? body.commission_rate : 10;
    const project = await prisma.project.create({
      data: {
        name: body.name,
        estimated_value: body.estimated_value,
        commission_rate,
        owners: { create: owners },
      },
      include: { owners: { orderBy: { created_at: 'asc' } } },
    });
    await recordAudit(req, 'create', 'project', `Created project "${project.name}"`, project.id);
    return NextResponse.json(project, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}
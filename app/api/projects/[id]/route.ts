import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/audit';

interface Params { params: { id: string } }

export async function GET(_req: NextRequest, { params }: Params) {
  const project = await prisma.project.findUnique({
    where: { id: params.id },
    include: {
      owner_payments: { orderBy: { date: 'desc' } },
      owner_direct_payments: { orderBy: { date: 'desc' } },
      subcontractor_payments: { orderBy: { date: 'desc' } },
      material_expenses: { orderBy: { date: 'desc' } },
      miscellaneous_expenses: { orderBy: { date: 'desc' } },
      commission_payouts: { orderBy: { date: 'desc' } },
    },
  });
  if (!project) return NextResponse.json({ error: 'Project not found' }, { status: 404 });
  return NextResponse.json(project);
}

export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const body = await req.json();
    const data: { name?: string; estimated_value?: number; commission_rate?: number; archived?: boolean } = {};
    if (typeof body.name === 'string') data.name = body.name;
    if (typeof body.estimated_value === 'number') data.estimated_value = body.estimated_value;
    if (typeof body.commission_rate === 'number') data.commission_rate = body.commission_rate;
    if (typeof body.archived === 'boolean') data.archived = body.archived;

    const project = await prisma.project.update({
      where: { id: params.id },
      data,
    });
    const what = typeof body.archived === 'boolean'
      ? (body.archived ? `Archived project "${project.name}"` : `Unarchived project "${project.name}"`)
      : `Edited project "${project.name}"`;
    await recordAudit(req, typeof body.archived === 'boolean' ? 'archive' : 'update', 'project', what, project.id);
    return NextResponse.json(project);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const project = await prisma.project.findUnique({ where: { id: params.id } });
    await prisma.$transaction(async (tx) => {
      await tx.ownerPayment.deleteMany({ where: { project_id: params.id } });
      await tx.ownerDirectPayment.deleteMany({ where: { project_id: params.id } });
      await tx.project.delete({ where: { id: params.id } });
    });
    await recordAudit(req, 'delete', 'project', `Deleted project "${project?.name ?? params.id}" and all its records`, params.id);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

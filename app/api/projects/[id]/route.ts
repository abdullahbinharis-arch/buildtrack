import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { recordAudit } from '@/lib/audit';

interface Params { params: { id: string } }

export async function GET(_req: NextRequest, { params }: Params) {
  const project = await prisma.project.findUnique({
    where: { id: params.id },
    include: {
      owners: { orderBy: { created_at: 'asc' } },
      owner_payments: { orderBy: { date: 'desc' }, include: { owner: true } },
      owner_direct_payments: { orderBy: { date: 'desc' }, include: { owner: true } },
      subcontractor_payments: { orderBy: { date: 'desc' }, include: { vendor: true } },
      material_expenses: { orderBy: { date: 'desc' }, include: { vendor: true } },
      miscellaneous_expenses: { orderBy: { date: 'desc' }, include: { vendor: true } },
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

    let project;
    if (body.owners !== undefined) {
      if (!Array.isArray(body.owners)) {
        return NextResponse.json({ error: 'Invalid owners' }, { status: 400 });
      }
      const owners: { id?: string; name: string; phone: string | null; email: string | null }[] = [];
      for (const owner of body.owners) {
        const name = typeof owner?.name === 'string' ? owner.name.trim() : '';
        if (!name) {
          return NextResponse.json({ error: 'Owner name is required' }, { status: 400 });
        }
        const phone = typeof owner.phone === 'string' ? owner.phone.trim() : '';
        const email = typeof owner.email === 'string' ? owner.email.trim() : '';
        owners.push({
          id: typeof owner.id === 'string' && owner.id ? owner.id : undefined,
          name,
          phone: phone || null,
          email: email || null,
        });
      }

      const result = await prisma.$transaction(async (tx) => {
        const existingOwners = await tx.projectOwner.findMany({ where: { project_id: params.id } });
        if (owners.some((owner) => owner.id && !existingOwners.some((existing) => existing.id === owner.id))) {
          return { project: null, error: 'One or more owners do not belong to this project', status: 400 };
        }
        const retainedIds = new Set(owners.flatMap((owner) => owner.id ? [owner.id] : []));
        const removedOwners = existingOwners.filter((owner) => !retainedIds.has(owner.id));
        for (const owner of removedOwners) {
          const ownerPayments = await tx.ownerPayment.count({ where: { owner_id: owner.id } });
          const ownerDirectPayments = await tx.ownerDirectPayment.count({ where: { owner_id: owner.id } });
          if (ownerPayments + ownerDirectPayments > 0) {
            return {
              project: null,
              error: `Owner "${owner.name}" has linked payments and cannot be removed`,
              status: 409,
            };
          }
        }

        const updatedProject = await tx.project.update({ where: { id: params.id }, data });
        for (const owner of owners) {
          const ownerData = { name: owner.name, phone: owner.phone, email: owner.email };
          if (owner.id) {
            await tx.projectOwner.update({ where: { id: owner.id }, data: ownerData });
          } else {
            await tx.projectOwner.create({ data: { project_id: params.id, ...ownerData } });
          }
        }
        if (removedOwners.length > 0) {
          await tx.projectOwner.deleteMany({ where: { id: { in: removedOwners.map((owner) => owner.id) } } });
        }
        return { project: updatedProject, error: null, status: 200 };
      });
      if (!result.project) {
        return NextResponse.json({ error: result.error }, { status: result.status });
      }
      project = result.project;
    } else {
      project = await prisma.project.update({
        where: { id: params.id },
        data,
      });
    }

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

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

/**
 * Activity log — admin only. Requires x-admin-id + x-admin-pin headers
 * matching a Person with role 'admin', so staff with the shared access key
 * cannot read who changed what.
 */
export async function GET(req: NextRequest) {
  const adminId = req.headers.get('x-admin-id');
  const adminPin = req.headers.get('x-admin-pin');
  if (!adminId || !adminPin) {
    return NextResponse.json({ error: 'Admin login required' }, { status: 401 });
  }
  const admin = await prisma.person.findUnique({ where: { id: adminId } });
  if (!admin || admin.role !== 'admin' || admin.pin !== adminPin) {
    return NextResponse.json({ error: 'Not authorised' }, { status: 403 });
  }

  const logs = await prisma.auditLog.findMany({
    orderBy: { created_at: 'desc' },
    take: 200,
  });
  return NextResponse.json(logs);
}

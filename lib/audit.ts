import { prisma } from '@/lib/prisma';

/**
 * Records who did what. Called from every mutation API route.
 * The actor is the person selected at login (sent as x-person-name);
 * mutations made without a login person are recorded as 'Unknown'.
 */
export async function recordAudit(req: Request, action: string, entity: string, summary: string, entityId?: string) {
  try {
    const actor = req.headers.get('x-person-name') || 'Unknown';
    await prisma.auditLog.create({
      data: {
        actor,
        action,
        entity,
        entity_id: entityId ?? null,
        summary,
      },
    });
  } catch {
    // Auditing must never break the actual mutation
  }
}

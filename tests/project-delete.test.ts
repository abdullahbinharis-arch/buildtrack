import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import type { NextRequest } from 'next/server';

interface JsonResponse {
  body: unknown;
  status: number;
}

test('project deletion removes owner-linked payments before the project in one transaction', async () => {
  const operations: string[] = [];
  const transaction = {
    ownerPayment: {
      deleteMany: async ({ where }: { where: { project_id: string } }) => {
        operations.push(`ownerPayment.deleteMany:${where.project_id}`);
      },
    },
    ownerDirectPayment: {
      deleteMany: async ({ where }: { where: { project_id: string } }) => {
        operations.push(`ownerDirectPayment.deleteMany:${where.project_id}`);
      },
    },
    project: {
      delete: async ({ where }: { where: { id: string } }) => {
        operations.push(`project.delete:${where.id}`);
      },
    },
  };
  const prisma = {
    project: {
      findUnique: async ({ where }: { where: { id: string } }) => {
        operations.push(`project.findUnique:${where.id}`);
        return { id: where.id, name: 'Mehfil Apartment' };
      },
      delete: transaction.project.delete,
    },
    $transaction: async <T>(callback: (tx: typeof transaction) => Promise<T>): Promise<T> => {
      operations.push('transaction');
      return callback(transaction);
    },
  };
  const recordAudit = async (
    _req: Request,
    action: string,
    entity: string,
    summary: string,
    entityId: string,
  ) => {
    operations.push(`audit:${action}:${entity}:${summary}:${entityId}`);
  };

  const source = readFileSync(new URL('../app/api/projects/[id]/route.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const route = { exports: {} as { DELETE: (req: NextRequest, context: { params: { id: string } }) => Promise<JsonResponse> } };
  const requireModule = (id: string) => {
    if (id === 'next/server') {
      return {
        NextResponse: {
          json: (body: unknown, init?: { status?: number }): JsonResponse => ({
            body,
            status: init?.status ?? 200,
          }),
        },
      };
    }
    if (id === '@/lib/prisma') return { prisma };
    if (id === '@/lib/audit') return { recordAudit };
    throw new Error(`Unexpected import: ${id}`);
  };
  new Function('exports', 'module', 'require', outputText)(route.exports, route, requireModule);

  const response = await route.exports.DELETE(
    new Request('http://localhost/api/projects/p1') as NextRequest,
    { params: { id: 'p1' } },
  );

  assert.equal(response.status, 200);
  assert.deepEqual(operations, [
    'project.findUnique:p1',
    'transaction',
    'ownerPayment.deleteMany:p1',
    'ownerDirectPayment.deleteMany:p1',
    'project.delete:p1',
    'audit:delete:project:Deleted project "Mehfil Apartment" and all its records:p1',
  ]);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import type { NextRequest } from 'next/server';

interface JsonResponse {
  body: any;
  status: number;
}

type Handler = (
  req: NextRequest,
  context?: { params: { id: string } },
) => Promise<JsonResponse>;

function loadRoute(path: string, prisma: unknown, recordAudit: () => Promise<void> = async () => {}) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const route = { exports: {} as Record<string, Handler> };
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
    if (id === '@/lib/project-stats') return { toProjectSummary: (project: unknown) => project };
    throw new Error(`Unexpected import: ${id}`);
  };
  new Function('exports', 'module', 'require', outputText)(route.exports, route, requireModule);
  return route.exports;
}

function jsonRequest(url: string, method: string, body: unknown) {
  return new Request(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }) as NextRequest;
}

const ownerInclude = { orderBy: { created_at: 'asc' } };
const paymentInclude = { include: { owner: true } };

test('project reads include ordered owners and payment owner relations', async () => {
  let listInclude: any;
  const listRoute = loadRoute('../app/api/projects/route.ts', {
    project: {
      findMany: async (args: any) => {
        listInclude = args.include;
        return [];
      },
    },
  });
  const listResponse = await listRoute.GET(new Request('http://localhost/api/projects') as NextRequest);
  assert.equal(listResponse.status, 200);
  assert.deepEqual(listInclude.owners, ownerInclude);
  assert.deepEqual(listInclude.owner_payments, paymentInclude);
  assert.deepEqual(listInclude.owner_direct_payments, paymentInclude);
  assert.deepEqual(listInclude.subcontractor_payments, { include: { vendor: true } });
  assert.deepEqual(listInclude.material_expenses, { include: { vendor: true } });
  assert.deepEqual(listInclude.miscellaneous_expenses, { include: { vendor: true } });

  let detailInclude: any;
  const detailRoute = loadRoute('../app/api/projects/[id]/route.ts', {
    project: {
      findUnique: async (args: any) => {
        detailInclude = args.include;
        return null;
      },
    },
  });
  const detailResponse = await detailRoute.GET(
    new Request('http://localhost/api/projects/p1') as NextRequest,
    { params: { id: 'p1' } },
  );
  assert.equal(detailResponse.status, 404);
  assert.deepEqual(detailInclude.owners, ownerInclude);
  assert.deepEqual(detailInclude.owner_payments, { orderBy: { date: 'desc' }, include: { owner: true } });
  assert.deepEqual(detailInclude.owner_direct_payments, { orderBy: { date: 'desc' }, include: { owner: true } });
  assert.deepEqual(detailInclude.subcontractor_payments, { orderBy: { date: 'desc' }, include: { vendor: true } });
  assert.deepEqual(detailInclude.material_expenses, { orderBy: { date: 'desc' }, include: { vendor: true } });
  assert.deepEqual(detailInclude.miscellaneous_expenses, { orderBy: { date: 'desc' }, include: { vendor: true } });
});

test('POST rejects missing, empty, and blank owner lists before creating a project', async () => {
  let creates = 0;
  const route = loadRoute('../app/api/projects/route.ts', {
    project: {
      create: async () => {
        creates += 1;
        return { id: 'p1' };
      },
    },
  });
  const invalidPayloads = [
    { name: 'Mehfil', estimated_value: 100 },
    { name: 'Mehfil', estimated_value: 100, owners: [] },
    { name: 'Mehfil', estimated_value: 100, owners: [{ name: '   ', phone: '', email: '' }] },
    { name: '   ', estimated_value: 100, owners: [{ name: 'Asha', phone: '', email: '' }] },
  ];

  for (const payload of invalidPayloads) {
    const response = await route.POST(jsonRequest('http://localhost/api/projects', 'POST', payload));
    assert.equal(response.status, 400);
    assert.equal(typeof response.body.error, 'string');
  }
  assert.equal(creates, 0);
});

test('POST trims owners and creates them atomically with the project', async () => {
  let createArgs: any;
  const route = loadRoute('../app/api/projects/route.ts', {
    project: {
      create: async (args: any) => {
        createArgs = args;
        return { id: 'p1', name: args.data.name };
      },
    },
  });

  const response = await route.POST(jsonRequest('http://localhost/api/projects', 'POST', {
    name: 'Mehfil',
    estimated_value: 100000,
    commission_rate: 10,
    owners: [
      { name: '  Asha  ', phone: '  123  ', email: '  asha@example.com  ' },
      { name: ' Joseph ', phone: '   ', email: '' },
    ],
  }));

  assert.equal(response.status, 201);
  assert.deepEqual(createArgs.data, {
    name: 'Mehfil',
    estimated_value: 100000,
    commission_rate: 10,
    owners: {
      create: [
        { name: 'Asha', phone: '123', email: 'asha@example.com' },
        { name: 'Joseph', phone: null, email: null },
      ],
    },
  });
  assert.deepEqual(createArgs.include, { owners: ownerInclude });
});

test('archive-only PUT updates only archived and never processes owners', async () => {
  let updateArgs: any;
  const route = loadRoute('../app/api/projects/[id]/route.ts', {
    project: {
      update: async (args: any) => {
        updateArgs = args;
        return { id: 'p1', name: 'Mehfil', archived: true };
      },
    },
    $transaction: async () => {
      throw new Error('Archive-only update must not start an owner transaction');
    },
  });

  const response = await route.PUT(
    jsonRequest('http://localhost/api/projects/p1', 'PUT', { archived: true }),
    { params: { id: 'p1' } },
  );

  assert.equal(response.status, 200);
  assert.deepEqual(updateArgs, { where: { id: 'p1' }, data: { archived: true } });
});

test('PUT rejects an owner ID belonging to another project before any writes', async () => {
  const operations: string[] = [];
  const tx = {
    projectOwner: {
      findMany: async () => {
        operations.push('findMany');
        return [{ id: 'o1', project_id: 'p1', name: 'Asha' }];
      },
    },
    project: {
      update: async () => {
        operations.push('project.update');
        return { id: 'p1' };
      },
    },
  };
  const route = loadRoute('../app/api/projects/[id]/route.ts', {
    $transaction: async (callback: (tx: any) => Promise<unknown>) => {
      operations.push('transaction');
      return callback(tx);
    },
  });

  const response = await route.PUT(
    jsonRequest('http://localhost/api/projects/p1', 'PUT', {
      owners: [{ id: 'outside', name: 'Impostor', phone: '', email: '' }],
    }),
    { params: { id: 'p1' } },
  );

  assert.equal(response.status, 400);
  assert.match(response.body.error, /belong to this project/);
  assert.deepEqual(operations, ['transaction', 'findMany']);
});

test('PUT protects linked owners from removal with a 409 before writes', async () => {
  const operations: string[] = [];
  const tx = {
    projectOwner: {
      findMany: async () => [{ id: 'o1', project_id: 'p1', name: 'Asha' }],
    },
    ownerPayment: {
      count: async ({ where }: any) => {
        operations.push(`ownerPayment.count:${where.owner_id}`);
        return 0;
      },
    },
    ownerDirectPayment: {
      count: async ({ where }: any) => {
        operations.push(`ownerDirectPayment.count:${where.owner_id}`);
        return 1;
      },
    },
    project: {
      update: async () => {
        operations.push('project.update');
        return { id: 'p1' };
      },
    },
  };
  const route = loadRoute('../app/api/projects/[id]/route.ts', {
    $transaction: async (callback: (tx: any) => Promise<unknown>) => callback(tx),
  });

  const response = await route.PUT(
    jsonRequest('http://localhost/api/projects/p1', 'PUT', { owners: [] }),
    { params: { id: 'p1' } },
  );

  assert.equal(response.status, 409);
  assert.equal(response.body.error, 'Owner "Asha" has linked payments and cannot be removed');
  assert.deepEqual(operations, ['ownerPayment.count:o1', 'ownerDirectPayment.count:o1']);
});

test('PUT updates project fields and owner additions, changes, and removals in one transaction', async () => {
  const operations: string[] = [];
  let projectUpdate: any;
  let ownerUpdate: any;
  let ownerCreate: any;
  let ownerDelete: any;
  const tx = {
    projectOwner: {
      findMany: async () => [
        { id: 'o1', project_id: 'p1', name: 'Asha' },
        { id: 'o2', project_id: 'p1', name: 'Former Owner' },
      ],
      update: async (args: any) => {
        operations.push('owner.update');
        ownerUpdate = args;
      },
      create: async (args: any) => {
        operations.push('owner.create');
        ownerCreate = args;
      },
      deleteMany: async (args: any) => {
        operations.push('owner.deleteMany');
        ownerDelete = args;
      },
    },
    ownerPayment: {
      count: async () => 0,
    },
    ownerDirectPayment: {
      count: async () => 0,
    },
    project: {
      update: async (args: any) => {
        operations.push('project.update');
        projectUpdate = args;
        return { id: 'p1', name: args.data.name };
      },
    },
  };
  const route = loadRoute('../app/api/projects/[id]/route.ts', {
    $transaction: async (callback: (tx: any) => Promise<unknown>) => {
      operations.push('transaction');
      return callback(tx);
    },
    project: {
      update: async () => {
        throw new Error('Owner edits must update the project through the transaction');
      },
    },
  });

  const response = await route.PUT(
    jsonRequest('http://localhost/api/projects/p1', 'PUT', {
      name: 'Mehfil Updated',
      estimated_value: 200000,
      commission_rate: 12,
      owners: [
        { id: 'o1', name: ' Asha Updated ', phone: ' 999 ', email: ' asha@new.example ' },
        { name: ' Joseph ', phone: '', email: '' },
      ],
    }),
    { params: { id: 'p1' } },
  );

  assert.equal(response.status, 200);
  assert.deepEqual(projectUpdate, {
    where: { id: 'p1' },
    data: { name: 'Mehfil Updated', estimated_value: 200000, commission_rate: 12 },
  });
  assert.deepEqual(ownerUpdate, {
    where: { id: 'o1' },
    data: { name: 'Asha Updated', phone: '999', email: 'asha@new.example' },
  });
  assert.deepEqual(ownerCreate, {
    data: { project_id: 'p1', name: 'Joseph', phone: null, email: null },
  });
  assert.deepEqual(ownerDelete, { where: { id: { in: ['o2'] } } });
  assert.deepEqual(operations, [
    'transaction',
    'project.update',
    'owner.update',
    'owner.create',
    'owner.deleteMany',
  ]);
});

test('PUT allows an existing legacy project to remain ownerless', async () => {
  let updated = false;
  const tx = {
    projectOwner: {
      findMany: async () => [],
    },
    project: {
      update: async () => {
        updated = true;
        return { id: 'p1', name: 'Legacy Project' };
      },
    },
  };
  const route = loadRoute('../app/api/projects/[id]/route.ts', {
    $transaction: async (callback: (tx: any) => Promise<unknown>) => callback(tx),
  });

  const response = await route.PUT(
    jsonRequest('http://localhost/api/projects/p1', 'PUT', { owners: [] }),
    { params: { id: 'p1' } },
  );

  assert.equal(response.status, 200);
  assert.equal(updated, true);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import type { NextRequest } from 'next/server';
import * as ownersPayees from '../lib/owners-payees.ts';

interface JsonResponse {
  body: any;
  status: number;
}

type Handler = (req: NextRequest, context?: any) => Promise<JsonResponse>;

function loadRoute(
  path: string,
  prisma: unknown,
  recordAudit: (...args: any[]) => Promise<void> = async () => {},
) {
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
    if (id === '@/lib/owners-payees') return ownersPayees;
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

const transactionRoutes = [
  {
    name: 'material',
    usage: 'material',
    model: 'materialExpense',
    createPath: '../app/api/projects/[id]/material-expenses/route.ts',
    updatePath: '../app/api/projects/[id]/material-expenses/[eid]/route.ts',
    idParam: 'eid',
    allowedKind: 'supplier',
    incompatibleKind: 'subcontractor',
  },
  {
    name: 'misc',
    usage: 'misc',
    model: 'miscellaneousExpense',
    createPath: '../app/api/projects/[id]/misc-expenses/route.ts',
    updatePath: '../app/api/projects/[id]/misc-expenses/[mid]/route.ts',
    idParam: 'mid',
    allowedKind: 'supplier',
    incompatibleKind: 'subcontractor',
  },
  {
    name: 'subcontractor',
    usage: 'subcontractor',
    model: 'subcontractorPayment',
    createPath: '../app/api/projects/[id]/subcontractor-payments/route.ts',
    updatePath: '../app/api/projects/[id]/subcontractor-payments/[pid]/route.ts',
    idParam: 'pid',
    allowedKind: 'subcontractor',
    incompatibleKind: 'supplier',
  },
] as const;

function payload(config: typeof transactionRoutes[number], vendor_id: unknown = 'allowed') {
  return {
    amount: 100,
    date: '2026-12-13',
    description: 'Work completed',
    paid: false,
    vendor_id,
    ...(config.usage === 'subcontractor' ? { type: 'Labour' } : {}),
  };
}

function updateContext(config: typeof transactionRoutes[number]) {
  return { params: { id: 'p1', [config.idParam]: 'transaction-1' } };
}

function vendors(config: typeof transactionRoutes[number]) {
  return [
    { id: 'allowed', name: 'Allowed', kind: config.allowedKind },
    { id: 'incompatible', name: 'Incompatible', kind: config.incompatibleKind },
    { id: 'both', name: 'Both', kind: 'both' },
  ];
}

test('vendor POST trims nonempty names, defaults and whitelists kinds, and audits the kind', async () => {
  let creates = 0;
  let createArgs: any;
  const audits: any[][] = [];
  const route = loadRoute('../app/api/vendors/route.ts', {
    vendor: {
      create: async (args: any) => {
        creates += 1;
        createArgs = args;
        return { id: `vendor-${creates}`, ...args.data };
      },
    },
  }, async (...args: any[]) => { audits.push(args); });

  for (const body of [
    {},
    { name: '' },
    { name: '   ' },
    { name: 42 },
    { name: 'Store', kind: '' },
    { name: 'Store', kind: 'contractor' },
    { name: 'Store', kind: 42 },
    { name: 'Store', kind: null },
  ]) {
    const response = await route.POST(jsonRequest('http://localhost/api/vendors', 'POST', body));
    assert.equal(response.status, 400, JSON.stringify(body));
    assert.equal(typeof response.body.error, 'string');
  }
  assert.equal(creates, 0);

  for (const kind of [undefined, 'supplier', 'subcontractor', 'both'] as const) {
    const response = await route.POST(jsonRequest('http://localhost/api/vendors', 'POST', {
      name: '  Build Co  ',
      ...(kind === undefined ? {} : { kind }),
    }));
    const expectedKind = kind ?? 'supplier';
    assert.equal(response.status, 201);
    assert.deepEqual(createArgs, { data: { name: 'Build Co', kind: expectedKind } });
    assert.match(audits.at(-1)?.[3], new RegExp(expectedKind));
  }
});

test('vendor PUT validates and trims names and kinds, persists edits, and audits the kind', async () => {
  let updates = 0;
  let updateArgs: any;
  const audits: any[][] = [];
  const route = loadRoute('../app/api/vendors/[vid]/route.ts', {
    vendor: {
      update: async (args: any) => {
        updates += 1;
        updateArgs = args;
        return { id: 'v1', ...args.data };
      },
    },
  }, async (...args: any[]) => { audits.push(args); });

  assert.equal(typeof route.PUT, 'function');
  for (const body of [
    {},
    { name: ' ', kind: 'supplier' },
    { name: 'Vendor', kind: 'unknown' },
    { name: 'Vendor', kind: null },
  ]) {
    const response = await route.PUT(
      jsonRequest('http://localhost/api/vendors/v1', 'PUT', body),
      { params: { vid: 'v1' } },
    );
    assert.equal(response.status, 400, JSON.stringify(body));
  }
  assert.equal(updates, 0);

  const response = await route.PUT(
    jsonRequest('http://localhost/api/vendors/v1', 'PUT', { name: '  Ravi & Co  ', kind: 'both' }),
    { params: { vid: 'v1' } },
  );
  assert.equal(response.status, 200);
  assert.deepEqual(updateArgs, { where: { id: 'v1' }, data: { name: 'Ravi & Co', kind: 'both' } });
  assert.match(audits.at(-1)?.[3], /both/);
});

test('transaction POST routes reject invalid amounts, dates, and subcontractor types before writes', async () => {
  for (const config of transactionRoutes) {
    let creates = 0;
    const route = loadRoute(config.createPath, {
      vendor: { findUnique: async () => vendors(config)[0] },
      [config.model]: { create: async () => { creates += 1; return {}; } },
    });
    const overrides: Record<string, unknown>[] = [
      { amount: 0 },
      { amount: -1 },
      { amount: Number.NaN },
      { amount: Number.POSITIVE_INFINITY },
      { amount: '100' },
      { date: '' },
      { date: 'not-a-date' },
      { date: 123 },
    ];
    if (config.usage === 'subcontractor') overrides.push({ type: 'Materials' });
    for (const override of overrides) {
      const response = await route.POST(
        jsonRequest('http://localhost/api/projects/p1', 'POST', { ...payload(config), ...override }),
        { params: { id: 'p1' } },
      );
      assert.equal(response.status, 400, `${config.name}: ${JSON.stringify(override)}`);
    }
    assert.equal(creates, 0, config.name);
  }
});

test('transaction PUT routes reject invalid provided amounts, dates, and paid statuses', async () => {
  for (const config of transactionRoutes) {
    let updates = 0;
    const route = loadRoute(config.updatePath, {
      vendor: { findUnique: async () => ({ id: 'allowed', name: 'Allowed', kind: config.allowedKind }) },
      [config.model]: {
        findFirst: async () => ({ id: 'transaction-1', project_id: 'p1', paid: false }),
        update: async () => { updates += 1; return {}; },
      },
    });
    const overrides: Record<string, unknown>[] = [
      { amount: 0 },
      { amount: -1 },
      { amount: Number.NaN },
      { amount: Number.POSITIVE_INFINITY },
      { amount: '100' },
      { date: '' },
      { date: 'not-a-date' },
      { date: 123 },
    ];
    if (config.usage !== 'subcontractor') overrides.push({ paid: 'yes' });
    for (const override of overrides) {
      const response = await route.PUT(
        jsonRequest('http://localhost/api/projects/p1', 'PUT', { ...payload(config), ...override }),
        updateContext(config),
      );
      assert.equal(response.status, 400, `${config.name}: ${JSON.stringify(override)}`);
    }
    assert.equal(updates, 0, config.name);
  }
});

test('transaction POST routes reject unknown and incompatible vendors and persist valid assignments', async () => {
  for (const config of transactionRoutes) {
    let creates = 0;
    const createArgs: any[] = [];
    const route = loadRoute(config.createPath, {
      vendor: {
        findUnique: async ({ where }: any) => vendors(config).find((vendor) => (
          vendor.id === where.id && vendor.kind === (where.id === 'allowed' ? config.allowedKind : vendor.kind)
        )) ?? null,
      },
      [config.model]: {
        create: async (args: any) => {
          creates += 1;
          createArgs.push(args);
          return { id: `transaction-${creates}`, project_id: 'p1', ...args.data };
        },
      },
    });

    for (const vendor_id of ['', '   ', 'missing', 'incompatible', 42]) {
      const response = await route.POST(
        jsonRequest('http://localhost/api/projects/p1', 'POST', payload(config, vendor_id)),
        { params: { id: 'p1' } },
      );
      assert.equal(response.status, 400, `${config.name}: ${vendor_id}`);
      assert.equal(typeof response.body.error, 'string');
    }
    assert.equal(creates, 0, config.name);

    for (const vendor_id of ['allowed', 'both', null]) {
      const response = await route.POST(
        jsonRequest('http://localhost/api/projects/p1', 'POST', payload(config, vendor_id)),
        { params: { id: 'p1' } },
      );
      assert.equal(response.status, 201, `${config.name}: ${vendor_id}`);
      assert.equal(createArgs.at(-1).data.vendor_id, vendor_id);
      assert.equal(createArgs.at(-1).data.project_id, 'p1');
    }
  }
});

test('transaction PUT routes reject unknown and incompatible vendors without writing', async () => {
  for (const config of transactionRoutes) {
    let updates = 0;
    const route = loadRoute(config.updatePath, {
      vendor: {
        findUnique: async ({ where }: any) => vendors(config).find((vendor) => (
          vendor.id === where.id && vendor.kind === (where.id === 'allowed' ? config.allowedKind : vendor.kind)
        )) ?? null,
      },
      [config.model]: {
        findFirst: async () => ({ id: 'transaction-1', project_id: 'p1' }),
        update: async () => { updates += 1; return {}; },
      },
    });

    for (const vendor_id of ['', '   ', 'missing', 'incompatible', 42]) {
      const response = await route.PUT(
        jsonRequest('http://localhost/api/projects/p1', 'PUT', payload(config, vendor_id)),
        updateContext(config),
      );
      assert.equal(response.status, 400, `${config.name}: ${vendor_id}`);
    }
    assert.equal(updates, 0, config.name);
  }
});

test('transaction PUT routes preserve an unchanged vendor link after its type is narrowed', async () => {
  for (const config of transactionRoutes) {
    let updateArgs: any;
    let vendorQueries = 0;
    const route = loadRoute(config.updatePath, {
      vendor: {
        findUnique: async () => {
          vendorQueries += 1;
          return { id: 'incompatible', name: 'Legacy', kind: config.incompatibleKind };
        },
      },
      [config.model]: {
        findFirst: async () => ({
          id: 'transaction-1',
          project_id: 'p1',
          vendor_id: 'incompatible',
          paid: false,
        }),
        update: async (args: any) => {
          updateArgs = args;
          return { id: 'transaction-1', project_id: 'p1', ...args.data };
        },
      },
    });

    const response = await route.PUT(
      jsonRequest('http://localhost/api/projects/p1', 'PUT', payload(config, 'incompatible')),
      updateContext(config),
    );
    assert.equal(response.status, 200, config.name);
    assert.equal(updateArgs.data.vendor_id, 'incompatible');
    assert.equal(vendorQueries, 0, config.name);
  }
});

test('transaction PUT routes reject cross-project rows and persist valid project-scoped vendor updates', async () => {
  for (const config of transactionRoutes) {
    let updates = 0;
    let updateArgs: any;
    let findFirstArgs: any;
    let existing = null as any;
    const route = loadRoute(config.updatePath, {
      vendor: {
        findUnique: async ({ where }: any) => ({ id: where.id, name: 'Allowed', kind: config.allowedKind }),
      },
      [config.model]: {
        findFirst: async (args: any) => { findFirstArgs = args; return existing; },
        update: async (args: any) => {
          updates += 1;
          updateArgs = args;
          return { id: 'transaction-1', project_id: 'p1', ...args.data };
        },
      },
    });

    const missing = await route.PUT(
      jsonRequest('http://localhost/api/projects/p1', 'PUT', payload(config)),
      updateContext(config),
    );
    assert.equal(missing.status, 400, config.name);
    assert.match(missing.body.error, /not found in this project/);
    assert.deepEqual(findFirstArgs, { where: { id: 'transaction-1', project_id: 'p1' } });
    assert.equal(updates, 0, config.name);

    existing = { id: 'transaction-1', project_id: 'p1', paid: false };
    const response = await route.PUT(
      jsonRequest('http://localhost/api/projects/p1', 'PUT', payload(config, 'both')),
      updateContext(config),
    );
    assert.equal(response.status, 200, config.name);
    assert.deepEqual(updateArgs.where, { id: 'transaction-1', project_id: 'p1' });
    assert.equal(updateArgs.data.vendor_id, 'both');
    assert.equal(updateArgs.data.amount, 100);
    assert.deepEqual(updateArgs.data.date, new Date('2026-12-13'));
  }
});

test('material and misc partial PUTs preserve omitted vendor_id and allow explicit clearing', async () => {
  for (const config of transactionRoutes.filter((route) => route.usage !== 'subcontractor')) {
    const updateArgs: any[] = [];
    let vendorQueries = 0;
    const existing = {
      id: 'transaction-1',
      project_id: 'p1',
      amount: 100,
      date: new Date('2026-12-13'),
      description: 'Existing bill',
      paid: false,
      vendor_id: 'legacy-vendor',
    };
    const route = loadRoute(config.updatePath, {
      vendor: { findUnique: async () => { vendorQueries += 1; return null; } },
      [config.model]: {
        findFirst: async () => existing,
        update: async (args: any) => {
          updateArgs.push(args);
          return { ...existing, ...args.data };
        },
      },
    });

    const paid = await route.PUT(
      jsonRequest('http://localhost/api/projects/p1', 'PUT', { paid: true }),
      updateContext(config),
    );
    assert.equal(paid.status, 200, config.name);
    assert.equal(Object.hasOwn(updateArgs[0].data, 'vendor_id'), false);
    assert.deepEqual(Object.keys(updateArgs[0].data), ['paid'], config.name);
    assert.equal(updateArgs[0].data.paid, true);
    assert.equal(vendorQueries, 0);

    const cleared = await route.PUT(
      jsonRequest('http://localhost/api/projects/p1', 'PUT', { vendor_id: null }),
      updateContext(config),
    );
    assert.equal(cleared.status, 200, config.name);
    assert.deepEqual(Object.keys(updateArgs[1].data), ['vendor_id'], config.name);
    assert.equal(updateArgs[1].data.vendor_id, null);
    assert.equal(vendorQueries, 0);
  }
});

test('material PUT retains legacy numeric paid mark_paid audit semantics for partial updates', async () => {
  const audits: any[][] = [];
  const updateData: any[] = [];
  const existing = {
    id: 'transaction-1',
    project_id: 'p1',
    amount: 100,
    description: 'Existing bill',
    paid: true,
    vendor_id: 'legacy-vendor',
  };
  const route = loadRoute('../app/api/projects/[id]/material-expenses/[eid]/route.ts', {
    materialExpense: {
      findFirst: async () => existing,
      update: async (args: any) => {
        updateData.push(args.data);
        return { ...existing, ...args.data };
      },
    },
  }, async (...args: any[]) => { audits.push(args); });

  const markedPaid = await route.PUT(
    jsonRequest('http://localhost/api/projects/p1', 'PUT', { paid: true, amount: 100 }),
    { params: { id: 'p1', eid: 'transaction-1' } },
  );
  assert.equal(markedPaid.status, 200);
  assert.deepEqual(updateData[0], { paid: true, amount: 100 });
  assert.equal(Object.hasOwn(updateData[0], 'vendor_id'), false);
  assert.deepEqual(audits[0].slice(1), [
    'mark_paid',
    'material_expense',
    'Marked material expense paid ₹100 — Existing bill',
    'transaction-1',
  ]);

  const updated = await route.PUT(
    jsonRequest('http://localhost/api/projects/p1', 'PUT', { paid: true }),
    { params: { id: 'p1', eid: 'transaction-1' } },
  );
  assert.equal(updated.status, 200);
  assert.deepEqual(updateData[1], { paid: true });
  assert.deepEqual(audits[1].slice(1), [
    'update',
    'material_expense',
    'Updated material expense ₹100 — Existing bill',
    'transaction-1',
  ]);
});

test('misc PUT always uses the original update action and summary for partial mark-paid', async () => {
  const audits: any[][] = [];
  let updateData: any;
  const existing = {
    id: 'transaction-1',
    project_id: 'p1',
    amount: 100,
    description: 'Existing bill',
    paid: false,
    vendor_id: 'legacy-vendor',
  };
  const route = loadRoute('../app/api/projects/[id]/misc-expenses/[mid]/route.ts', {
    miscellaneousExpense: {
      findFirst: async () => existing,
      update: async (args: any) => {
        updateData = args.data;
        return { ...existing, ...args.data };
      },
    },
  }, async (...args: any[]) => { audits.push(args); });

  const response = await route.PUT(
    jsonRequest('http://localhost/api/projects/p1', 'PUT', { paid: true, amount: 100 }),
    { params: { id: 'p1', mid: 'transaction-1' } },
  );
  assert.equal(response.status, 200);
  assert.deepEqual(updateData, { paid: true, amount: 100 });
  assert.equal(Object.hasOwn(updateData, 'vendor_id'), false);
  assert.deepEqual(audits[0].slice(1), [
    'update',
    'misc_expense',
    'Updated misc expense ₹100 — Existing bill',
    'transaction-1',
  ]);
});

test('subcontractor GET and all-transactions responses expose vendor attribution', async () => {
  let findManyArgs: any;
  const route = loadRoute('../app/api/projects/[id]/subcontractor-payments/route.ts', {
    subcontractorPayment: {
      findMany: async (args: any) => { findManyArgs = args; return []; },
    },
  });
  const response = await route.GET(
    new Request('http://localhost/api/projects/p1/subcontractor-payments') as NextRequest,
    { params: { id: 'p1' } },
  );
  assert.equal(response.status, 200);
  assert.deepEqual(findManyArgs, {
    where: { project_id: 'p1' },
    orderBy: { date: 'desc' },
    include: { vendor: true },
  });

  const transactionsRoute = loadRoute('../app/api/transactions/route.ts', {
    ownerPayment: { findMany: async () => [] },
    ownerDirectPayment: { findMany: async () => [] },
    subcontractorPayment: {
      findMany: async () => [{
        id: 'sub-1',
        project: { id: 'p1', name: 'Project One', archived: false },
        vendor_id: 'worker-1',
        date: new Date('2026-12-13'),
        description: 'Framing',
        type: 'Labour',
        amount: 500,
      }],
    },
    materialExpense: { findMany: async () => [] },
    miscellaneousExpense: { findMany: async () => [] },
    commissionPayout: { findMany: async () => [] },
  });
  const transactions = await transactionsRoute.GET();
  assert.equal(transactions.status, 200);
  assert.equal(transactions.body[0].vendor_id, 'worker-1');
  assert.equal(transactions.body[0].projectId, 'p1');
});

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

const routes = [
  {
    name: 'owner payment',
    createPath: '../app/api/projects/[id]/owner-payments/route.ts',
    updatePath: '../app/api/projects/[id]/owner-payments/[pid]/route.ts',
    model: 'ownerPayment',
    transactionId: 'payment-1',
    params: { id: 'p1', pid: 'payment-1' },
    extra: {},
  },
  {
    name: 'owner-direct payment',
    createPath: '../app/api/projects/[id]/owner-direct-payments/route.ts',
    updatePath: '../app/api/projects/[id]/owner-direct-payments/[vid]/route.ts',
    model: 'ownerDirectPayment',
    transactionId: 'direct-1',
    params: { id: 'p1', vid: 'direct-1' },
    extra: { description: 'Cement purchase' },
  },
] as const;

function payment(args: any, model: string) {
  return {
    id: model === 'ownerPayment' ? 'payment-1' : 'direct-1',
    project_id: args.data.project_id ?? 'p1',
    amount: args.data.amount,
    description: args.data.description ?? null,
  };
}

test('owner payment GET routes include owner relations', async () => {
  for (const config of routes) {
    let findManyArgs: any;
    const route = loadRoute(config.createPath, {
      [config.model]: {
        findMany: async (args: any) => {
          findManyArgs = args;
          return [];
        },
      },
    });

    const response = await route.GET(
      new Request(`http://localhost/api/projects/p1`) as NextRequest,
      { params: { id: 'p1' } },
    );

    assert.equal(response.status, 200, config.name);
    assert.deepEqual(findManyArgs, {
      where: { project_id: 'p1' },
      orderBy: { date: 'desc' },
      include: { owner: true },
    }, config.name);
  }
});

test('owner payment POST routes reject invalid amounts and dates before writes', async () => {
  for (const config of routes) {
    let creates = 0;
    const route = loadRoute(config.createPath, {
      projectOwner: { findMany: async () => [] },
      [config.model]: {
        create: async () => {
          creates += 1;
          return {};
        },
      },
    });

    for (const override of [
      { amount: 0 },
      { amount: -10 },
      { amount: Number.POSITIVE_INFINITY },
      { amount: Number.NaN },
      { date: '' },
      { date: 'not-a-date' },
    ]) {
      const response = await route.POST(jsonRequest('http://localhost/api/projects/p1', 'POST', {
        amount: 100,
        date: '2026-12-13',
        owner_id: null,
        ...config.extra,
        ...override,
      }), { params: { id: 'p1' } });
      assert.equal(response.status, 400, `${config.name}: ${JSON.stringify(override)}`);
      assert.equal(typeof response.body.error, 'string');
    }
    assert.equal(creates, 0, config.name);
  }
});

test('owner payment POST routes require project-owned owners and persist valid attribution', async () => {
  for (const config of routes) {
    const projectOwners = [
      { id: 'o1', project_id: 'p1', name: 'Asha' },
      { id: 'o2', project_id: 'p1', name: 'Joseph' },
    ];
    let creates = 0;
    let createArgs: any;
    let ownerQuery: any;
    const route = loadRoute(config.createPath, {
      projectOwner: {
        findMany: async (args: any) => {
          ownerQuery = args;
          return projectOwners;
        },
      },
      [config.model]: {
        create: async (args: any) => {
          creates += 1;
          createArgs = args;
          return payment(args, config.model);
        },
      },
    });

    for (const ownerId of [null, 'outside']) {
      const response = await route.POST(jsonRequest('http://localhost/api/projects/p1', 'POST', {
        amount: 100,
        date: '2026-12-13',
        owner_id: ownerId,
        ...config.extra,
      }), { params: { id: 'p1' } });
      assert.equal(response.status, 400, `${config.name}: ${ownerId}`);
      assert.match(response.body.error, ownerId ? /belong to this project/ : /Select the owner/);
    }
    assert.equal(creates, 0, config.name);

    const response = await route.POST(jsonRequest('http://localhost/api/projects/p1', 'POST', {
      amount: 1250.5,
      date: '2026-12-13',
      owner_id: 'o2',
      ...config.extra,
    }), { params: { id: 'p1' } });

    assert.equal(response.status, 201, config.name);
    assert.deepEqual(ownerQuery, { where: { project_id: 'p1' } }, config.name);
    assert.equal(createArgs.data.owner_id, 'o2', config.name);
    assert.equal(createArgs.data.project_id, 'p1', config.name);
    assert.equal(createArgs.data.amount, 1250.5, config.name);
    assert.deepEqual(createArgs.data.date, new Date('2026-12-13'), config.name);
  }
});

test('owner payment POST routes retain unassigned legacy payments when a project has no owners', async () => {
  for (const config of routes) {
    let createArgs: any;
    const route = loadRoute(config.createPath, {
      projectOwner: { findMany: async () => [] },
      [config.model]: {
        create: async (args: any) => {
          createArgs = args;
          return payment(args, config.model);
        },
      },
    });

    const response = await route.POST(jsonRequest('http://localhost/api/projects/p1', 'POST', {
      amount: 75,
      date: '2026-12-13',
      ...config.extra,
    }), { params: { id: 'p1' } });

    assert.equal(response.status, 201, config.name);
    assert.equal(createArgs.data.owner_id, null, config.name);
  }
});

test('owner payment POST routes reject supplied owner IDs when the project has no owners', async () => {
  for (const config of routes) {
    let creates = 0;
    const route = loadRoute(config.createPath, {
      projectOwner: { findMany: async () => [] },
      [config.model]: {
        create: async () => {
          creates += 1;
          return {};
        },
      },
    });

    for (const ownerId of ['outside', 'nonexistent']) {
      const response = await route.POST(jsonRequest('http://localhost/api/projects/p1', 'POST', {
        amount: 75,
        date: '2026-12-13',
        owner_id: ownerId,
        ...config.extra,
      }), { params: { id: 'p1' } });

      assert.equal(response.status, 400, `${config.name}: ${ownerId}`);
      assert.match(response.body.error, /belong to this project/);
    }
    assert.equal(creates, 0, config.name);
  }
});

test('owner payment PUT routes reject supplied owner IDs when the project has no owners', async () => {
  for (const config of routes) {
    let updates = 0;
    const route = loadRoute(config.updatePath, {
      projectOwner: { findMany: async () => [] },
      [config.model]: {
        findFirst: async () => ({ id: config.transactionId, project_id: 'p1' }),
        update: async () => {
          updates += 1;
          return {};
        },
      },
    });

    for (const ownerId of ['outside', 'nonexistent']) {
      const response = await route.PUT(jsonRequest('http://localhost/api/projects/p1', 'PUT', {
        amount: 100,
        date: '2026-12-13',
        owner_id: ownerId,
        ...config.extra,
      }), { params: config.params });

      assert.equal(response.status, 400, `${config.name}: ${ownerId}`);
      assert.match(response.body.error, /belong to this project/);
    }
    assert.equal(updates, 0, config.name);
  }
});

test('owner payment PUT routes validate input and project-owned owners before updates', async () => {
  for (const config of routes) {
    let updates = 0;
    const route = loadRoute(config.updatePath, {
      projectOwner: {
        findMany: async () => [
          { id: 'o1', project_id: 'p1', name: 'Asha' },
          { id: 'o2', project_id: 'p1', name: 'Joseph' },
        ],
      },
      [config.model]: {
        findFirst: async () => ({ id: config.transactionId, project_id: 'p1' }),
        update: async () => {
          updates += 1;
          return {};
        },
      },
    });

    for (const override of [
      { amount: 0 },
      { amount: -1 },
      { date: 'invalid' },
      { owner_id: null },
      { owner_id: 'outside' },
    ]) {
      const response = await route.PUT(jsonRequest('http://localhost/api/projects/p1', 'PUT', {
        amount: 100,
        date: '2026-12-13',
        owner_id: 'o1',
        ...config.extra,
        ...override,
      }), { params: config.params });
      assert.equal(response.status, 400, `${config.name}: ${JSON.stringify(override)}`);
      assert.equal(typeof response.body.error, 'string');
    }
    assert.equal(updates, 0, config.name);
  }
});

test('owner payment PUT routes reject transactions from another project without writing', async () => {
  for (const config of routes) {
    let updates = 0;
    let findFirstArgs: any;
    const route = loadRoute(config.updatePath, {
      projectOwner: { findMany: async () => [{ id: 'o1', project_id: 'p1', name: 'Asha' }] },
      [config.model]: {
        findFirst: async (args: any) => {
          findFirstArgs = args;
          return null;
        },
        update: async () => {
          updates += 1;
          return {};
        },
      },
    });

    const response = await route.PUT(jsonRequest('http://localhost/api/projects/p1', 'PUT', {
      amount: 100,
      date: '2026-12-13',
      owner_id: 'o1',
      ...config.extra,
    }), { params: config.params });

    assert.equal(response.status, 400, config.name);
    assert.match(response.body.error, /not found in this project/);
    assert.deepEqual(findFirstArgs, {
      where: { id: config.transactionId, project_id: 'p1' },
    }, config.name);
    assert.equal(updates, 0, config.name);
  }
});

test('owner payment PUT routes persist owner attribution with a project-scoped update', async () => {
  for (const config of routes) {
    let updateArgs: any;
    const route = loadRoute(config.updatePath, {
      projectOwner: { findMany: async () => [{ id: 'o1', project_id: 'p1', name: 'Asha' }] },
      [config.model]: {
        findFirst: async () => ({ id: config.transactionId, project_id: 'p1' }),
        update: async (args: any) => {
          updateArgs = args;
          return payment({ data: { ...args.data, project_id: 'p1' } }, config.model);
        },
      },
    });

    const response = await route.PUT(jsonRequest('http://localhost/api/projects/p1', 'PUT', {
      amount: 200,
      date: '2026-12-13',
      owner_id: 'o1',
      ...config.extra,
    }), { params: config.params });

    assert.equal(response.status, 200, config.name);
    assert.deepEqual(updateArgs.where, { id: config.transactionId, project_id: 'p1' }, config.name);
    assert.equal(updateArgs.data.owner_id, 'o1', config.name);
    assert.equal(updateArgs.data.amount, 200, config.name);
    assert.deepEqual(updateArgs.data.date, new Date('2026-12-13'), config.name);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import * as ownersPayees from '../lib/owners-payees.ts';

interface JsonResponse {
  body: any;
  status: number;
}

function loadTransactionsRoute(records: Record<string, any[]>) {
  const queries: Record<string, any> = {};
  const prisma = Object.fromEntries(Object.entries(records).map(([model, rows]) => [model, {
    findMany: async (args: any) => {
      queries[model] = args;
      return rows;
    },
  }]));
  const source = readFileSync(new URL('../app/api/transactions/route.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const route = { exports: {} as { GET: () => Promise<JsonResponse> } };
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
    if (id === '@/lib/owners-payees') return ownersPayees;
    throw new Error(`Unexpected import: ${id}`);
  };
  new Function('exports', 'module', 'require', outputText)(route.exports, route, requireModule);
  return { GET: route.exports.GET, queries };
}

test('all-transactions GET includes relations and returns normalized attribution without losing existing fields', async () => {
  const project = { id: 'p1', name: 'Skyline Villa', archived: false };
  const date = new Date('2026-12-13');
  const { GET, queries } = loadTransactionsRoute({
    ownerPayment: [{ id: 'owner-payment', project, date, amount: 100, owner_id: 'owner-1', owner: { id: 'owner-1', name: 'Asha' } }],
    ownerDirectPayment: [{ id: 'owner-direct', project, date, description: 'Owner bought cement', amount: 200, owner_id: 'owner-2', owner: { id: 'owner-2', name: 'Joseph' } }],
    subcontractorPayment: [{ id: 'subcontractor', project, date, description: 'Framing', type: 'Labour', amount: 300, vendor_id: 'vendor-1', vendor: { id: 'vendor-1', name: 'Ravi & Co' } }],
    materialExpense: [{ id: 'material', project, date, description: 'Cement', amount: 400, paid: false, vendor_id: 'vendor-1', vendor: { id: 'vendor-1', name: 'Ravi & Co' } }],
    miscellaneousExpense: [{ id: 'misc', project, date, description: 'Permits', amount: 500, paid: true, vendor_id: 'vendor-1', vendor: { id: 'vendor-1', name: 'Ravi & Co' } }],
    commissionPayout: [{ id: 'commission', project, date, description: 'Broker fee', amount: 600 }],
  });

  const response = await GET();
  assert.equal(response.status, 200);
  for (const model of ['ownerPayment', 'ownerDirectPayment']) {
    assert.deepEqual(queries[model].include, {
      project: { select: { id: true, name: true, archived: true } },
      owner: true,
    });
  }
  for (const model of ['subcontractorPayment', 'materialExpense', 'miscellaneousExpense']) {
    assert.deepEqual(queries[model].include, {
      project: { select: { id: true, name: true, archived: true } },
      vendor: true,
    });
  }
  assert.deepEqual(queries.commissionPayout.include, {
    project: { select: { id: true, name: true, archived: true } },
  });

  const rows = Object.fromEntries(response.body.map((row: any) => [row.category, row]));
  const expected = {
    'Owner Payment': { owner_id: 'owner-1', owner_name: 'Asha', vendor_id: null, attribution: 'Asha' },
    'Owner Direct': { owner_id: 'owner-2', owner_name: 'Joseph', vendor_id: null, attribution: 'Joseph' },
    Subcontractor: { owner_id: null, owner_name: null, vendor_id: 'vendor-1', attribution: 'Ravi & Co' },
    Material: { owner_id: null, owner_name: null, vendor_id: 'vendor-1', attribution: 'Ravi & Co' },
    Misc: { owner_id: null, owner_name: null, vendor_id: 'vendor-1', attribution: 'Ravi & Co' },
    'Commission Payout': { owner_id: null, owner_name: null, vendor_id: null, attribution: null },
  };
  for (const [category, attribution] of Object.entries(expected)) {
    const row = rows[category];
    assert.ok(row, category);
    assert.deepEqual({
      owner_id: row.owner_id,
      owner_name: row.owner_name,
      vendor_id: row.vendor_id,
      attribution: row.attribution,
    }, attribution, category);
    assert.equal(row.projectId, 'p1', category);
    assert.equal(row.project, 'Skyline Villa', category);
    assert.equal(row.archived, false, category);
  }
  assert.equal(rows['Owner Payment'].paid, true);
  assert.equal(rows['Owner Payment'].description, null);
  assert.equal(rows['Owner Direct'].description, 'Owner bought cement');
  assert.equal(rows.Subcontractor.description, 'Framing');
  assert.equal(rows.Material.paid, false);
  assert.equal(rows.Misc.description, 'Permits');
  assert.equal(rows['Commission Payout'].amount, 600);

  const vendorSpend = ownersPayees.summarizeVendorSpend(response.body);
  assert.equal(vendorSpend.get('vendor-1')?.total, 1200);
  assert.equal(vendorSpend.get('vendor-1')?.bills, 3);
});

test('transaction attribution normalizes owner, vendor, and unassigned rows', async () => {
  const helpers = await import('../lib/owners-payees.ts');
  assert.equal(typeof helpers.transactionAttribution, 'function');

  assert.deepEqual(helpers.transactionAttribution({
    owner_id: 'owner-1',
    owner: { id: 'owner-1', name: 'Asha' },
  }, 'owner'), {
    owner_id: 'owner-1',
    owner_name: 'Asha',
    vendor_id: null,
    attribution: 'Asha',
  });
  assert.deepEqual(helpers.transactionAttribution({
    vendor_id: 'vendor-1',
    vendor: { id: 'vendor-1', name: 'Build Co', kind: 'both' },
  }, 'vendor'), {
    owner_id: null,
    owner_name: null,
    vendor_id: 'vendor-1',
    attribution: 'Build Co',
  });
  assert.deepEqual(helpers.transactionAttribution({}, 'none'), {
    owner_id: null,
    owner_name: null,
    vendor_id: null,
    attribution: null,
  });
  assert.deepEqual(helpers.transactionAttribution({ owner_id: 'legacy-owner', owner: null }, 'owner'), {
    owner_id: 'legacy-owner',
    owner_name: null,
    vendor_id: null,
    attribution: null,
  });
});

test('transaction search retains existing fields and includes owner or payee attribution', async () => {
  const helpers = await import('../lib/owners-payees.ts');
  assert.equal(typeof helpers.transactionSearchText, 'function');

  const text = helpers.transactionSearchText({
    description: 'Cement delivery',
    project: 'Skyline Villa',
    amount: 1250.5,
    attribution: 'Kuriyil Stores',
  });
  for (const term of ['cement', 'skyline', '1250.5', 'kuriyil']) {
    assert.ok(text.includes(term), `Expected search text to include ${term}`);
  }
  assert.equal(typeof helpers.attributionDisplayName, 'function');
  assert.equal(helpers.attributionDisplayName('Asha'), 'Asha');
  assert.equal(helpers.attributionDisplayName(null), '—');
  assert.equal(helpers.attributionDisplayName(undefined), '—');
});

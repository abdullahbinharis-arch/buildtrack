import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

const nativeRequire = createRequire(import.meta.url);
const projectRoot = fileURLToPath(new URL('..', import.meta.url));
const moduleCache = new Map<string, any>();
let transactionRenderState: { rows: any[]; search: string } | null = null;

function loadModule(file: string): any {
  if (moduleCache.has(file)) return moduleCache.get(file);
  const source = readFileSync(file, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  });
  const loaded = { exports: {} as any };
  moduleCache.set(file, loaded.exports);
  const requireModule = (id: string) => {
    if (id === 'next/navigation') return { useRouter: () => ({ push: () => {} }) };
    if (id === 'react' && file.endsWith('TransactionsClient.tsx') && transactionRenderState) {
      const react = nativeRequire(id);
      const state = transactionRenderState;
      let stateIndex = 0;
      return {
        ...react,
        useState: (initial: unknown) => {
          const index = stateIndex++;
          const value = index === 0 ? state.rows : index === 1 ? false : index === 4 ? state.search : initial;
          return [value, () => {}];
        },
      };
    }
    if (!id.startsWith('.') && !id.startsWith('@/')) return nativeRequire(id);
    const base = id.startsWith('@/')
      ? resolve(projectRoot, id.slice(2))
      : resolve(dirname(file), id);
    const target = existsSync(base) ? base : ['.tsx', '.ts'].map((extension) => base + extension).find(existsSync);
    if (!target) throw new Error(`Cannot resolve ${id} from ${file}`);
    return loadModule(target);
  };
  new Function('exports', 'module', 'require', outputText)(loaded.exports, loaded, requireModule);
  moduleCache.set(file, loaded.exports);
  return loaded.exports;
}

const transactions = loadModule(fileURLToPath(new URL('../app/transactions/TransactionsClient.tsx', import.meta.url)));

function transactionRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'transaction-1',
    date: '2026-12-13',
    projectId: 'p1',
    project: 'Skyline Villa',
    archived: false,
    category: 'Owner Payment',
    description: null,
    amount: 100,
    paid: true,
    owner_id: 'owner-1',
    owner_name: 'Asha',
    vendor_id: null,
    attribution: 'Asha',
    ...overrides,
  };
}

test('global All Transactions renders attribution column, mobile card, fallback, and search placeholder', () => {
  const page = renderToStaticMarkup(createElement(transactions.default));
  assert.match(page, /placeholder="Search description, project, owner, or payee"/);
  assert.match(page, /<th[^>]*>Owner \/ Payee<\/th>/);

  assert.equal(typeof transactions.TransactionCardContent, 'function');
  const ownerCard = renderToStaticMarkup(createElement(transactions.TransactionCardContent, {
    row: transactionRow(),
  }));
  assert.match(ownerCard, /Owner \/ Payee:/);
  assert.match(ownerCard, /Asha/);
  assert.doesNotMatch(ownerCard, /\[object Object\]/);

  const legacyCard = renderToStaticMarkup(createElement(transactions.TransactionCardContent, {
    row: transactionRow({
      category: 'Commission Payout',
      owner_id: null,
      owner_name: null,
      attribution: null,
    }),
  }));
  assert.match(legacyCard, /Owner \/ Payee:/);
  assert.match(legacyCard, /—/);
});

test('global desktop rows and search use populated owner attribution', () => {
  transactionRenderState = {
    rows: [
      transactionRow(),
      transactionRow({
        id: 'transaction-2',
        category: 'Owner Direct',
        owner_id: 'owner-2',
        owner_name: 'Joseph',
        attribution: 'Joseph',
      }),
    ],
    search: 'Asha',
  };
  moduleCache.clear();
  try {
    const populatedTransactions = loadModule(fileURLToPath(new URL('../app/transactions/TransactionsClient.tsx', import.meta.url)));
    const page = renderToStaticMarkup(createElement(populatedTransactions.default));

    assert.match(page, /value="Asha"/);
    assert.match(page, /1 entries/);
    assert.match(page, /<td[^>]*>Asha<\/td>/);
    assert.match(page, /Owner \/ Payee: Asha/);
    assert.doesNotMatch(page, />Joseph</);
    assert.doesNotMatch(page, /\[object Object\]/);
  } finally {
    transactionRenderState = null;
    moduleCache.clear();
  }
});

test('project All Transactions renders the same normalized attribution on desktop rows and mobile cards', () => {
  const projectDetail = loadModule(fileURLToPath(new URL('../app/project/[id]/ProjectDetailClient.tsx', import.meta.url)));
  const date = '2026-12-13';
  const initialProject = {
    id: 'p1',
    name: 'Skyline Villa',
    estimated_value: 10000,
    commission_rate: 5,
    archived: false,
    owners: [
      { id: 'owner-1', project_id: 'p1', name: 'Asha', phone: null, email: null, created_at: date },
      { id: 'owner-2', project_id: 'p1', name: 'Joseph', phone: null, email: null, created_at: date },
    ],
    owner_payments: [{ id: 'owner-payment', date, amount: 100, owner_id: 'owner-1', owner: { id: 'owner-1', name: 'Asha' } }],
    owner_direct_payments: [{ id: 'owner-direct', date, amount: 200, description: 'Direct cement', owner_id: 'owner-2', owner: { id: 'owner-2', name: 'Joseph' } }],
    subcontractor_payments: [{ id: 'subcontractor', date, amount: 300, type: 'Labour', description: 'Framing', vendor_id: 'vendor-1', vendor: { id: 'vendor-1', name: 'Ravi & Co', kind: 'subcontractor' } }],
    material_expenses: [{ id: 'material', date, amount: 400, description: 'Cement', paid: false, vendor_id: 'vendor-2', vendor: { id: 'vendor-2', name: 'Build Co', kind: 'supplier' } }],
    miscellaneous_expenses: [{ id: 'misc', date, amount: 500, description: 'Permits', paid: true, vendor_id: 'vendor-3', vendor: { id: 'vendor-3', name: 'City Services', kind: 'both' } }],
    commission_payouts: [{ id: 'commission', date, amount: 600, description: 'Broker fee' }],
  };

  const page = renderToStaticMarkup(createElement(projectDetail.default, { initialProject }));
  assert.match(page, /<th[^>]*>Owner \/ Payee<\/th>/);
  assert.equal((page.match(/Owner \/ Payee:/g) ?? []).length, 6);
  for (const name of ['Asha', 'Joseph', 'Ravi &amp; Co', 'Build Co', 'City Services']) {
    assert.ok(page.includes(name), `Expected rendered attribution ${name}`);
  }
  assert.ok((page.match(/—/g) ?? []).length >= 2, 'Commission desktop and mobile rows need the missing-attribution fallback');
  assert.doesNotMatch(page, /\[object Object\]/);
  assert.match(page, /data-txid="owner-payment"/);
  assert.match(page, /data-txid="commission"/);
});

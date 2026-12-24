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
    if (!id.startsWith('.') && !id.startsWith('@/')) return nativeRequire(id);
    const base = id.startsWith('@/')
      ? resolve(projectRoot, id.slice(2))
      : resolve(dirname(file), id);
    const target = ['.tsx', '.ts'].map((extension) => base + extension).find(existsSync);
    if (!target) throw new Error(`Cannot resolve ${id} from ${file}`);
    return loadModule(target);
  };
  new Function('exports', 'module', 'require', outputText)(loaded.exports, loaded, requireModule);
  moduleCache.set(file, loaded.exports);
  return loaded.exports;
}

const { PaymentForm } = loadModule(fileURLToPath(new URL('../components/PaymentForm.tsx', import.meta.url)));
const { ExpenseForm } = loadModule(fileURLToPath(new URL('../components/ExpenseForm.tsx', import.meta.url)));
const owners = [{ id: 'o1', name: 'Asha' }, { id: 'o2', name: 'Joseph' }];

function render(Component: any, props: Record<string, unknown>) {
  return renderToStaticMarkup(createElement(Component, {
    amount: 100,
    onSubmit: () => {},
    ...props,
  }));
}

function assertSelected(html: string, value: string) {
  assert.match(
    html,
    new RegExp(`<option(?=[^>]*value="${value}")(?=[^>]*selected="")[^>]*>`),
    `Expected option ${JSON.stringify(value)} to be selected in ${html}`,
  );
}

test('PaymentForm defaults a sole owner and requires an explicit multi-owner choice', () => {
  const sole = render(PaymentForm, { owners: [owners[0]] });
  assert.match(sole, />Owner</);
  assertSelected(sole, 'o1');

  const multiple = render(PaymentForm, { owners });
  assert.match(multiple, />Select owner</);
  assertSelected(multiple, '');
  assert.match(multiple, /<select(?=[^>]*required="")/);
});

test('PaymentForm preserves selected and unassigned values when editing', () => {
  const selected = render(PaymentForm, {
    owners,
    initial: { amount: 100, date: '2026-12-13', owner_id: 'o2' },
  });
  assertSelected(selected, 'o2');

  const unassigned = render(PaymentForm, {
    owners: [owners[0]],
    initial: { amount: 100, date: '2026-12-13', owner_id: null },
  });
  assertSelected(unassigned, '');
});

test('ExpenseForm applies owner defaults and preserves edit attribution', () => {
  const sole = render(ExpenseForm, { owners: [owners[0]], hideDescription: true });
  assert.match(sole, />Owner</);
  assertSelected(sole, 'o1');

  const multiple = render(ExpenseForm, { owners, hideDescription: true });
  assertSelected(multiple, '');
  assert.match(multiple, /<select(?=[^>]*required="")/);

  const selected = render(ExpenseForm, {
    owners,
    hideDescription: true,
    initial: { amount: 100, date: '2026-12-13', owner_id: 'o2' },
  });
  assertSelected(selected, 'o2');

  const unassigned = render(ExpenseForm, {
    owners: [owners[0]],
    hideDescription: true,
    initial: { amount: 100, date: '2026-12-13', owner_id: null },
  });
  assertSelected(unassigned, '');
});

test('owner selectors are omitted for legacy projects without owners', () => {
  assert.doesNotMatch(render(PaymentForm, { owners: [] }), />Owner</);
  assert.doesNotMatch(render(ExpenseForm, { owners: [], hideDescription: true }), />Owner</);
});

test('PaymentForm shows a typing autofill combobox for Subcontractor and marks a narrowed current vendor as legacy', () => {
  const html = render(PaymentForm, {
    showType: true,
    initial: {
      amount: 100,
      date: '2026-12-13',
      type: 'Labour',
      vendor_id: 'supplier-1',
      vendor: { id: 'supplier-1', name: 'Legacy Store', kind: 'supplier' },
    },
  });

  assert.match(html, />Subcontractor</);
  assert.match(html, />Labour\+Material</);
  assert.doesNotMatch(html, /<option(?=[^>]*value="supplier-1")/);
  assert.match(html, />\(legacy\)</);
  assert.match(
    html,
    /<input(?=[^>]*role="combobox")(?=[^>]*aria-autocomplete="list")(?=[^>]*value="Legacy Store")(?=[^>]*data-vendor-id="supplier-1")(?=[^>]*data-vendor-legacy="true")[^>]*>/,
  );
  assert.match(html, /aria-label="Clear vendor"/);
});

test('ExpenseForm renders a typing autofill combobox for Vendor (optional)', () => {
  const html = render(ExpenseForm, { showVendorSelect: true });
  assert.match(html, />Vendor \(optional\)</);
  assert.doesNotMatch(html, /<select\b/);
  assert.doesNotMatch(html, /— None —<\/option>/);
  assert.match(
    html,
    /<input(?=[^>]*role="combobox")(?=[^>]*aria-autocomplete="list")(?=[^>]*aria-expanded="false")(?=[^>]*placeholder="None — type to search")[^>]*>/,
  );
});

test('ExpenseForm retains an incompatible current supplier link as a legacy combobox value', () => {
  const html = render(ExpenseForm, {
    showVendorSelect: true,
    initial: {
      amount: 100,
      date: '2026-12-13',
      vendor_id: 'worker-1',
      vendor: { id: 'worker-1', name: 'Legacy Worker', kind: 'subcontractor' },
    },
  });

  assert.match(html, />Vendor \(optional\)</);
  assert.match(html, />\(legacy\)</);
  assert.doesNotMatch(html, /<option[^>]*>— None —<\/option>/);
  assert.match(
    html,
    /<input(?=[^>]*role="combobox")(?=[^>]*value="Legacy Worker")(?=[^>]*data-vendor-id="worker-1")(?=[^>]*data-vendor-legacy="true")[^>]*>/,
  );
  assert.match(html, /aria-label="Clear vendor"/);
});

test('compatible currently linked vendors remain enabled while editing', () => {
  const payment = render(PaymentForm, {
    showType: true,
    initial: {
      amount: 100,
      date: '2026-12-13',
      type: 'Labour',
      vendor_id: 'both-1',
      vendor: { id: 'both-1', name: 'Build Co', kind: 'both' },
    },
  });
  assert.match(
    payment,
    /<input(?=[^>]*role="combobox")(?=[^>]*value="Build Co")(?=[^>]*data-vendor-id="both-1")[^>]*>/,
  );
  assert.doesNotMatch(payment, /data-vendor-legacy="true"/);
  assert.doesNotMatch(payment, />\(legacy\)</);

  const expense = render(ExpenseForm, {
    showVendorSelect: true,
    initial: {
      amount: 100,
      date: '2026-12-13',
      vendor_id: 'both-1',
      vendor: { id: 'both-1', name: 'Build Co', kind: 'both' },
    },
  });
  assert.match(
    expense,
    /<input(?=[^>]*role="combobox")(?=[^>]*value="Build Co")(?=[^>]*data-vendor-id="both-1")[^>]*>/,
  );
  assert.doesNotMatch(expense, /data-vendor-legacy="true"/);
  assert.doesNotMatch(expense, />\(legacy\)</);
});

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

const detail = loadModule(fileURLToPath(new URL('../app/vendors/[vid]/VendorDetailClient.tsx', import.meta.url)));

const vendor = { id: 'v1', name: 'Kuriyil Stores', kind: 'supplier' };
const rows = [
  { id: 't1', date: '2026-12-14T00:00:00.000Z', projectId: 'p1', project: 'Peekay Kaloor', archived: false, category: 'Material', description: 'Cement', amount: 18130, paid: true, vendor_id: 'v1', attribution: 'Kuriyil Stores' },
  { id: 't2', date: '2026-12-12T00:00:00.000Z', projectId: 'p2', project: 'Shaheed Peekay Quarters', archived: false, category: 'Material', description: 'TMT', amount: 6204, paid: false, vendor_id: 'v1', attribution: 'Kuriyil Stores' },
  { id: 't3', date: '2026-11-22T00:00:00.000Z', projectId: 'p1', project: 'Peekay Kaloor', archived: false, category: 'Material', description: 'Steel', amount: 47450, paid: true, vendor_id: 'v1', attribution: 'Kuriyil Stores' },
];

test('filterVendorTransactions returns all rows or filters by project name', () => {
  assert.equal(typeof detail.filterVendorTransactions, 'function');
  assert.equal(detail.filterVendorTransactions(rows, 'All projects').length, 3);
  const kaloor = detail.filterVendorTransactions(rows, 'Peekay Kaloor');
  assert.deepEqual(kaloor.map((r: any) => r.id), ['t1', 't3']);
  assert.equal(detail.filterVendorTransactions(rows, 'Unknown Project').length, 0);
});

test('vendor detail header shows name, kind badge, and prominent stat cards', () => {
  const html = renderToStaticMarkup(createElement(detail.VendorDetailView, { vendor, rows, onOpenTransaction: () => {} }));
  assert.match(html, />Kuriyil Stores</);
  assert.match(html, />Supplier</);
  assert.match(html, />Total Billed</);
  assert.match(html, /₹71,784/);
  assert.match(html, />Bills</);
  assert.match(html, />3<\/p>/);
  assert.match(html, />Projects</);
  assert.match(html, />2<\/p>/);
});

test('vendor detail lists distinct projects in the filter and marks the default selection', () => {
  const html = renderToStaticMarkup(createElement(detail.VendorDetailView, { vendor, rows, onOpenTransaction: () => {} }));
  assert.match(html, /aria-label="Filter by project"/);
  assert.match(html, /<option(?=[^>]*value="All projects")(?=[^>]*selected="")[^>]*>/);
  assert.match(html, /<option(?=[^>]*value="Peekay Kaloor")[^>]*>/);
  assert.match(html, /<option(?=[^>]*value="Shaheed Peekay Quarters")[^>]*>/);
});

test('vendor detail table shows each transaction with project, category, and amount', () => {
  const html = renderToStaticMarkup(createElement(detail.VendorDetailView, { vendor, rows, onOpenTransaction: () => {} }));
  assert.match(html, />Cement</);
  assert.match(html, />TMT</);
  assert.match(html, /Credit/);
  assert.match(html, /₹47,450/);
  assert.match(html, />Peekay Kaloor</);
  assert.match(html, />Material</);
});

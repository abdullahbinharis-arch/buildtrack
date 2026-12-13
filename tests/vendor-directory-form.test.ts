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

const directory = loadModule(fileURLToPath(new URL('../app/vendors/VendorsClient.tsx', import.meta.url)));

function assertSelected(html: string, value: string) {
  assert.match(
    html,
    new RegExp(`<option(?=[^>]*value="${value}")(?=[^>]*selected="")[^>]*>`),
  );
}

test('VendorForm provides all types for add and preserves the type when editing', () => {
  assert.equal(typeof directory.VendorForm, 'function');
  const add = renderToStaticMarkup(createElement(directory.VendorForm, {
    onSubmit: () => {},
  }));
  assert.match(add, />Type</);
  assert.match(add, />Supplier</);
  assert.match(add, />Subcontractor</);
  assert.match(add, />Both</);
  assert.match(add, />Add Vendor</);
  assertSelected(add, 'supplier');

  const edit = renderToStaticMarkup(createElement(directory.VendorForm, {
    initial: { id: 'v1', name: 'Build Co', kind: 'both' },
    onSubmit: () => {},
    onCancel: () => {},
  }));
  assert.match(edit, /value="Build Co"/);
  assertSelected(edit, 'both');
  assert.match(edit, />Update Vendor</);
  assert.match(edit, />Cancel</);
});

test('vendor directory type filter supports all, supplier, subcontractor, and both', () => {
  assert.equal(typeof directory.filterVendorsByKind, 'function');
  const vendors = [
    { id: 's', name: 'Store', kind: 'supplier' },
    { id: 'w', name: 'Worker', kind: 'subcontractor' },
    { id: 'b', name: 'Build Co', kind: 'both' },
  ];
  assert.deepEqual(directory.filterVendorsByKind(vendors, 'all').map((v: any) => v.id), ['s', 'w', 'b']);
  assert.deepEqual(directory.filterVendorsByKind(vendors, 'supplier').map((v: any) => v.id), ['s']);
  assert.deepEqual(directory.filterVendorsByKind(vendors, 'subcontractor').map((v: any) => v.id), ['w']);
  assert.deepEqual(directory.filterVendorsByKind(vendors, 'both').map((v: any) => v.id), ['b']);
});

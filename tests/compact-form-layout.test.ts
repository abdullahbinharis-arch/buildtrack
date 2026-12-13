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

function loadModule(file: string, initialError?: string): any {
  const cacheKey = initialError ? `${file}?error=${initialError}` : file;
  if (moduleCache.has(cacheKey)) return moduleCache.get(cacheKey);
  const originalSource = readFileSync(file, 'utf8');
  const source = initialError
    ? originalSource.replace('useState<string | null>(null)', `useState<string | null>(${JSON.stringify(initialError)})`)
    : originalSource;
  if (initialError) assert.notEqual(source, originalSource, 'Controlled error-state seam must initialize the real form error state');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  });
  const loaded = { exports: {} as any };
  moduleCache.set(cacheKey, loaded.exports);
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
  moduleCache.set(cacheKey, loaded.exports);
  return loaded.exports;
}

const paymentFormPath = fileURLToPath(new URL('../components/PaymentForm.tsx', import.meta.url));
const expenseFormPath = fileURLToPath(new URL('../components/ExpenseForm.tsx', import.meta.url));
const { ProjectForm } = loadModule(fileURLToPath(new URL('../components/ProjectForm.tsx', import.meta.url)));
const { PaymentForm } = loadModule(paymentFormPath);
const { ExpenseForm } = loadModule(expenseFormPath);
const { PaymentForm: PaymentFormWithError } = loadModule(paymentFormPath, 'Unable to save payment');
const { ExpenseForm: ExpenseFormWithError } = loadModule(expenseFormPath, 'Unable to save expense');
const owners = [{ id: 'o1', name: 'Asha' }, { id: 'o2', name: 'Joseph' }];

function render(Component: any, props: Record<string, unknown> = {}) {
  return renderToStaticMarkup(createElement(Component, {
    onSubmit: () => {},
    onCancel: () => {},
    ...props,
  }));
}

function assertCompactControls(html: string) {
  const labels = html.match(/<label\b[^>]*>/g) ?? [];
  assert.ok(labels.length > 0);
  for (const label of labels) {
    assert.match(label, /class="[^"]*text-xs[^"]*font-medium[^"]*text-slate-700/);
  }

  const controls = html.match(/<(?:input|select)\b[^>]*>/g) ?? [];
  assert.ok(controls.length > 0);
  for (const control of controls) {
    assert.match(control, /class="[^"]*min-h-\[44px\][^"]*sm:h-10[^"]*sm:min-h-0/);
  }
}

function assertResponsiveActions(html: string) {
  assert.match(html, /<div class="flex flex-col gap-2 sm:flex-row sm:justify-end">/);
  const submit = html.match(/<button(?=[^>]*type="submit")[^>]*>/)?.[0];
  const cancel = html.match(/<button(?=[^>]*type="button")[^>]*>Cancel<\/button>/)?.[0];
  assert.ok(submit);
  assert.ok(cancel);
  for (const button of [submit, cancel]) {
    assert.match(button, /class="[^"]*h-11[^"]*w-full[^"]*sm:h-10[^"]*sm:w-auto/);
  }
}

const transactionCases = [
  {
    name: 'commission',
    html: () => render(ExpenseForm, { hideDescription: true }),
    grid: 'lg:grid-cols-[repeat(2,minmax(0,1fr))_auto]',
  },
  {
    name: 'payment received',
    html: () => render(PaymentForm, { owners }),
    grid: 'lg:grid-cols-[repeat(3,minmax(0,1fr))_auto]',
  },
  {
    name: 'owner direct',
    html: () => render(ExpenseForm, { owners }),
    grid: 'lg:grid-cols-[minmax(140px,0.8fr)_minmax(110px,0.7fr)_minmax(180px,1.2fr)_minmax(150px,1fr)_auto]',
  },
  {
    name: 'material and misc',
    html: () => render(ExpenseForm, { showPaidToggle: true, showVendorSelect: true }),
    grid: 'xl:grid-cols-[minmax(130px,0.8fr)_minmax(110px,0.7fr)_minmax(160px,1fr)_minmax(150px,1fr)_auto_auto]',
  },
  {
    name: 'subcontractor',
    html: () => render(PaymentForm, { showType: true }),
    grid: 'xl:grid-cols-[minmax(130px,0.8fr)_minmax(110px,0.7fr)_minmax(150px,1fr)_minmax(160px,1fr)_minmax(180px,1.2fr)_auto]',
  },
];

for (const { name, html, grid } of transactionCases) {
  test(`${name} uses an explicit compact grid with actions aligned to the fields`, () => {
    const markup = html();
    assert.doesNotMatch(markup, /glass-strong/);
    assert.match(markup, new RegExp(`class="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 ${grid.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`));
    assertCompactControls(markup);
    assertResponsiveActions(markup);
  });
}

test('transaction forms keep the paid and credit touch targets at 44px on mobile', () => {
  const html = render(ExpenseForm, { showPaidToggle: true, showVendorSelect: true });
  const paid = html.match(/<button(?=[^>]*type="button")[^>]*>Paid<\/button>/)?.[0];
  const credit = html.match(/<button(?=[^>]*type="button")[^>]*>Credit \(pay later\)<\/button>/)?.[0];
  assert.ok(paid);
  assert.ok(credit);
  for (const button of [paid, credit]) {
    assert.match(button, /class="[^"]*h-11[^"]*sm:h-10/);
  }
});

test('ProjectForm uses compact controls and full-width narrow-screen actions', () => {
  const html = render(ProjectForm);
  assertCompactControls(html);
  assert.match(html, /<form[^>]*class="[^"]*rounded-lg border border-slate-200 bg-white/);
  assert.match(html, /<div class="flex flex-col gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">/);
  const submit = html.match(/<button(?=[^>]*type="submit")[^>]*>/)?.[0];
  const cancel = html.match(/<button(?=[^>]*type="button")[^>]*>Cancel<\/button>/)?.[0];
  assert.ok(submit);
  assert.ok(cancel);
  for (const button of [submit, cancel]) {
    assert.match(button, /class="[^"]*min-h-\[44px\][^"]*w-full[^"]*sm:min-h-10[^"]*sm:w-auto/);
  }
});

function assertVisibleErrorAfterActions(html: string, message: string) {
  assertResponsiveActions(html);
  assert.match(html, new RegExp(`</button></div></div><p role="alert" class="mt-3 text-sm text-red-600">${message}</p></form>`));
  assert.doesNotMatch(html, /role="alert" class="[^"]*col-span/);
}

test('PaymentForm keeps actions in the desktop field grid when an error is visible', () => {
  const html = render(PaymentFormWithError, { owners });
  assertVisibleErrorAfterActions(html, 'Unable to save payment');
  assert.match(html, /lg:grid-cols-\[repeat\(3,minmax\(0,1fr\)\)_auto\]/);
});

test('ExpenseForm keeps actions in the wide field grid when an error is visible', () => {
  const html = render(ExpenseFormWithError, { showPaidToggle: true, showVendorSelect: true });
  assertVisibleErrorAfterActions(html, 'Unable to save expense');
  assert.match(html, /xl:grid-cols-\[minmax\(130px,0\.8fr\)_minmax\(110px,0\.7fr\)_minmax\(160px,1fr\)_minmax\(150px,1fr\)_auto_auto\]/);
});

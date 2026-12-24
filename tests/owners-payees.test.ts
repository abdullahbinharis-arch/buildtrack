import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterVendorSuggestions,
  initialOwnerId,
  ownerDisplayName,
  ownerSelectionError,
  resolveVendorInput,
  vendorSelectionError,
  visibleVendors,
} from '../lib/owners-payees.ts';

const owners = [{ id: 'o1', name: 'Asha' }, { id: 'o2', name: 'Joseph' }];

test('owner display preserves names and marks legacy unassigned rows', () => {
  assert.equal(ownerDisplayName(owners[0]), 'Asha');
  assert.equal(ownerDisplayName(null), '—');
  assert.equal(ownerDisplayName(undefined), '—');
});

test('sole-owner default and multi-owner choice', () => {
  assert.equal(initialOwnerId([owners[0]], null, false), 'o1');
  assert.equal(initialOwnerId(owners, null, false), '');
  assert.equal(initialOwnerId(owners, null, true), '');
  assert.equal(initialOwnerId(owners, 'o2', true), 'o2');
  assert.equal(ownerSelectionError(owners, null), 'Select the owner who made this payment');
  assert.equal(ownerSelectionError([], null), null);
  assert.equal(ownerSelectionError(owners, 'outside'), 'Selected owner does not belong to this project');
});

test('vendor kinds filter correctly and retain a legacy linked vendor', () => {
  const suppliers = [{ id: 's', name: 'Store', kind: 'supplier' as const }];
  const workers = [{ id: 'w', name: 'Ravi', kind: 'subcontractor' as const }];
  const both = [{ id: 'b', name: 'Build Co', kind: 'both' as const }];
  assert.deepEqual(visibleVendors([...suppliers, ...workers, ...both], 'material').map(v => v.id), ['s', 'b']);
  assert.deepEqual(visibleVendors([...suppliers, ...workers, ...both], 'misc').map(v => v.id), ['s', 'b']);
  assert.deepEqual(visibleVendors([...suppliers, ...workers, ...both], 'subcontractor').map(v => v.id), ['w', 'b']);
  assert.deepEqual(visibleVendors([...suppliers, ...workers], 'subcontractor', suppliers[0]).map(v => v.id), ['w', 's']);
  assert.equal(vendorSelectionError(suppliers[0], 'subcontractor'), 'Selected vendor cannot be used as a subcontractor');
  assert.equal(vendorSelectionError(workers[0], 'material'), 'Selected vendor cannot be used as a supplier');
  assert.equal(vendorSelectionError(both[0], 'subcontractor'), null);
  assert.equal(vendorSelectionError(null, 'material'), null);
});

test('vendor totals include every linked transaction and key projects by ID despite duplicate names', async () => {
  const helpers = await import('../lib/owners-payees.ts');
  assert.equal(typeof helpers.summarizeVendorSpend, 'function');
  const spend = helpers.summarizeVendorSpend([
    { vendor_id: 'v1', amount: 100, projectId: 'p1', project: 'Twin' },
    { vendor_id: 'v1', amount: 200, projectId: 'p2', project: 'Twin' },
    { vendor_id: 'v1', amount: 50, projectId: 'p1', project: 'Twin' },
    { vendor_id: 'v2', amount: 75, projectId: 'p1', project: 'Twin' },
    { vendor_id: null, amount: 999, projectId: 'p1', project: 'Twin' },
  ]);

  assert.equal(spend.get('v1')?.total, 350);
  assert.equal(spend.get('v1')?.bills, 3);
  assert.deepEqual(Array.from(spend.get('v1')?.projects ?? []).sort(), ['p1', 'p2']);
  assert.equal(spend.get('v2')?.total, 75);
  assert.equal(spend.has('null'), false);
});

test('vendor suggestions filter case-insensitively with prefix matches first and show all when matching selected name', () => {
  const vendors = [
    { id: 'v1', name: 'Lab Hardware', kind: 'supplier' as const },
    { id: 'v2', name: 'ABC Traders', kind: 'supplier' as const },
    { id: 'v3', name: 'Global Cement', kind: 'both' as const },
  ];

  assert.deepEqual(filterVendorSuggestions(vendors, '').map(v => v.id), ['v1', 'v2', 'v3']);
  assert.deepEqual(filterVendorSuggestions(vendors, '   ').map(v => v.id), ['v1', 'v2', 'v3']);
  assert.deepEqual(filterVendorSuggestions(vendors, 'ab').map(v => v.id), ['v2', 'v1']);
  assert.deepEqual(filterVendorSuggestions(vendors, 'cem').map(v => v.id), ['v3']);
  assert.deepEqual(filterVendorSuggestions(vendors, 'xyz').map(v => v.id), []);
  assert.deepEqual(
    filterVendorSuggestions(vendors, 'abc traders', { selectedVendorName: 'ABC Traders' }).map(v => v.id),
    ['v1', 'v2', 'v3'],
  );
});

test('vendor input resolution preserves valid and legacy links, matches exact names, and rejects invalid text', () => {
  const supplier = { id: 's1', name: 'ABC Hardware', kind: 'supplier' as const };
  const duplicate = { id: 's2', name: 'Dup Supply', kind: 'supplier' as const };
  const duplicate2 = { id: 's3', name: 'Dup Supply', kind: 'both' as const };
  const worker = { id: 'w1', name: 'Legacy Worker', kind: 'subcontractor' as const };
  const vendors = [supplier, duplicate, duplicate2, worker];

  assert.deepEqual(resolveVendorInput(vendors, 'material', '', '   '), { vendorId: null, error: null });
  assert.deepEqual(resolveVendorInput(vendors, 'material', 's1', 'ABC Hardware'), { vendorId: 's1', error: null });
  assert.deepEqual(resolveVendorInput(vendors, 'material', '', 'abc hardware'), { vendorId: 's1', error: null });
  assert.deepEqual(
    resolveVendorInput(vendors, 'material', 's2', 'Dup Supply'),
    { vendorId: 's2', error: null },
  );
  assert.deepEqual(
    resolveVendorInput(vendors, 'material', '', 'dup supply'),
    { vendorId: null, error: 'Multiple vendors match this name — select one from the list' },
  );
  assert.deepEqual(
    resolveVendorInput(vendors, 'material', 'w1', 'Legacy Worker', worker),
    { vendorId: 'w1', error: null },
  );
  assert.deepEqual(
    resolveVendorInput([], 'material', 'w1', 'Legacy Worker', worker),
    { vendorId: 'w1', error: null },
  );
  assert.deepEqual(
    resolveVendorInput(vendors, 'material', '', 'Legacy Worker'),
    { vendorId: null, error: 'Selected vendor cannot be used as a supplier' },
  );
  assert.deepEqual(
    resolveVendorInput(vendors, 'material', '', 'ABC Hard'),
    { vendorId: null, error: 'Select a matching vendor from the list or leave blank' },
  );
});

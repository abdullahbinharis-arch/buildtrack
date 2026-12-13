import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { buildExportWorkbook } from '../lib/export-workbook.ts';

const projectOne = { name: 'Akshaya Raha' };
const projectTwo = { name: 'Second Project' };
const owners = [
  {
    id: 'owner-1',
    project_id: 'project-1',
    project: projectOne,
    name: 'Alexandria Longname Owner',
    phone: '+91 90000 00001',
    email: 'alexandria@example.com',
    created_at: new Date('2026-01-01T00:00:00.000Z'),
  },
  {
    id: 'owner-2',
    project_id: 'project-1',
    project: projectOne,
    name: 'Bernadette Secondowner',
    phone: null,
    email: 'bernadette@example.com',
    created_at: new Date('2026-01-02T00:00:00.000Z'),
  },
];
const vendors = [
  {
    id: 'vendor-1',
    name: 'Constantine Subcontracting Services International',
    kind: 'both',
    created_at: new Date('2026-02-01T00:00:00.000Z'),
  },
  {
    id: 'vendor-2',
    name: 'Distinguished Building Materials Supplier',
    kind: 'supplier',
    created_at: new Date('2026-02-02T00:00:00.000Z'),
  },
  {
    id: 'vendor-unused',
    name: 'Unused Vendor',
    kind: 'subcontractor',
    created_at: new Date('2026-02-03T00:00:00.000Z'),
  },
];

function exportData() {
  return {
    owners,
    vendors,
    ownerPayments: [
      {
        id: 'payment-1', project_id: 'project-1', project: projectOne,
        date: new Date('2026-12-01T00:00:00.000Z'), amount: 5000,
        owner_id: 'owner-1', owner: owners[0],
      },
      {
        id: 'payment-2', project_id: 'project-1', project: projectOne,
        date: new Date('2026-12-02T00:00:00.000Z'), amount: 6000,
        owner_id: 'owner-2', owner: owners[1],
      },
    ],
    ownerDirectPayments: [{
      id: 'direct-1', project_id: 'project-1', project: projectOne,
      date: new Date('2026-12-03T00:00:00.000Z'), amount: 700,
      description: 'Direct purchase', owner_id: 'owner-2', owner: owners[1],
    }],
    subcontractorPayments: [{
      id: 'sub-1', project_id: 'project-1', project: projectOne,
      date: new Date('2026-12-04T00:00:00.000Z'), amount: 800,
      type: 'Labour+Material', description: 'Structural frame',
      vendor_id: 'vendor-1', vendor: vendors[0],
    }],
    materialExpenses: [
      {
        id: 'material-1', project_id: 'project-1', project: projectOne,
        date: new Date('2026-12-05T00:00:00.000Z'), amount: 900,
        description: 'Steel', paid: true, vendor_id: 'vendor-2', vendor: vendors[1],
      },
      {
        id: 'material-2', project_id: 'project-2', project: projectTwo,
        date: new Date('2026-12-06T00:00:00.000Z'), amount: 1000,
        description: 'Cement credit', paid: false, vendor_id: 'vendor-2', vendor: vendors[1],
      },
    ],
    miscellaneousExpenses: [{
      id: 'misc-1', project_id: 'project-2', project: projectTwo,
      date: new Date('2026-12-07T00:00:00.000Z'), amount: 1100,
      description: 'Permit', paid: false, vendor_id: 'vendor-1', vendor: vendors[0],
    }],
    commissionPayouts: [{
      id: 'commission-1', project_id: 'project-1', project: projectOne,
      date: new Date('2026-12-08T00:00:00.000Z'), amount: 1200,
      description: 'Commission',
    }],
  };
}

function rows(workbook: XLSX.WorkBook, name: string): Record<string, unknown>[] {
  const sheet = workbook.Sheets[name];
  assert.ok(sheet, `${name} sheet should exist`);
  return XLSX.utils.sheet_to_json(sheet);
}

test('workbook preserves the six sheets, amounts, dates, and paid/credit values', () => {
  const workbook = buildExportWorkbook(exportData());

  assert.deepEqual(workbook.SheetNames, [
    'Haris', 'Joseph', 'Expense', 'Owner Direct', 'Misc', 'Commission Payout', 'Owners', 'Vendors',
  ]);
  assert.deepEqual(rows(workbook, 'Haris').map((row) => row.amount), [5000, 6000]);
  assert.deepEqual(rows(workbook, 'Haris').map((row) => row.date), ['2026-12-01', '2026-12-02']);
  assert.deepEqual(rows(workbook, 'Expense').map((row) => row.paid), ['yes', 'credit']);
  assert.deepEqual(rows(workbook, 'Misc').map((row) => row.paid), ['credit']);
  assert.deepEqual(rows(workbook, 'Commission Payout'), [{
    id: 'commission-1',
    project_id: 'project-1',
    project_name: 'Akshaya Raha',
    date: '2026-12-08',
    amount: 1200,
    description: 'Commission',
  }]);
});

test('transaction sheets include stable owner and vendor IDs and names', () => {
  const workbook = buildExportWorkbook(exportData());

  assert.deepEqual(rows(workbook, 'Haris').map((row) => [row.owner_id, row.owner_name]), [
    ['owner-1', 'Alexandria Longname Owner'],
    ['owner-2', 'Bernadette Secondowner'],
  ]);
  assert.deepEqual(rows(workbook, 'Owner Direct')[0], {
    id: 'direct-1', project_id: 'project-1', project_name: 'Akshaya Raha',
    date: '2026-12-03', amount: 700, description: 'Direct purchase',
    owner_id: 'owner-2', owner_name: 'Bernadette Secondowner',
  });
  assert.equal(rows(workbook, 'Joseph')[0].vendor_id, 'vendor-1');
  assert.equal(rows(workbook, 'Joseph')[0].vendor_name, 'Constantine Subcontracting Services International');
  assert.equal(rows(workbook, 'Joseph')[0].type, 'Labour+Material');
  assert.equal(rows(workbook, 'Expense')[0].vendor_id, 'vendor-2');
  assert.equal(rows(workbook, 'Expense')[0].vendor_name, 'Distinguished Building Materials Supplier');
  assert.equal(rows(workbook, 'Misc')[0].vendor_id, 'vendor-1');
  assert.equal(rows(workbook, 'Misc')[0].vendor_name, 'Constantine Subcontracting Services International');
});

test('Owners and Vendors directories retain contacts, kinds, and project associations', () => {
  const workbook = buildExportWorkbook(exportData());
  const ownerRows = rows(workbook, 'Owners');
  const vendorRows = rows(workbook, 'Vendors');

  assert.deepEqual(ownerRows.map((row) => [row.id, row.project_id, row.project_name, row.name]), [
    ['owner-1', 'project-1', 'Akshaya Raha', 'Alexandria Longname Owner'],
    ['owner-2', 'project-1', 'Akshaya Raha', 'Bernadette Secondowner'],
  ]);
  assert.equal(ownerRows[0].phone, '+91 90000 00001');
  assert.equal(ownerRows[0].email, 'alexandria@example.com');
  assert.equal(ownerRows[0].created_at, '2026-01-01');
  assert.equal(vendorRows[0].kind, 'both');
  assert.deepEqual(JSON.parse(vendorRows[0].project_ids as string), ['project-1', 'project-2']);
  assert.deepEqual(JSON.parse(vendorRows[0].project_names as string), ['Akshaya Raha', 'Second Project']);
  assert.deepEqual(JSON.parse(vendorRows[1].project_ids as string), ['project-1', 'project-2']);
  assert.deepEqual(JSON.parse(vendorRows[2].project_ids as string), []);
  assert.equal(vendorRows[2].created_at, '2026-02-03');

  for (const sheetName of workbook.SheetNames) {
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[sheetName], { header: 1 });
    for (const row of matrix) {
      for (const value of row) {
        assert.ok(value === null || typeof value !== 'object', `${sheetName} must not contain relation objects`);
      }
    }
  }
});

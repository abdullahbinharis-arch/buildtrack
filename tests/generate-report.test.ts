import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REPORT_THEME,
  buildReportSummary,
  generateProjectReport,
} from '../lib/generate-report.ts';

const stats = {
  received: 500000,
  directCost: 43200,
  subCost: 100000,
  matCost: 100000,
  miscCost: 62730,
  contractorCost: 262730,
  totalProjectCost: 305930,
  commissionPaid: 0,
  liabilities: 20000,
  balanceInHand: 257270,
};

test('PDF summary matches the six project-page metrics in order', () => {
  assert.deepEqual(buildReportSummary(stats), [
    { label: 'Owner Direct', value: 'Rs.43,200', tone: 'neutral' },
    { label: 'Owner Payments Received', value: 'Rs.5,00,000', tone: 'success' },
    { label: 'Construction Cost', value: 'Rs.3,05,930', tone: 'neutral' },
    { label: 'Commission Paid', value: 'Rs.0', tone: 'neutral' },
    { label: 'Liabilities', value: 'Rs.20,000', tone: 'warning' },
    { label: 'Balance in Hand', value: 'Rs.2,57,270', tone: 'success' },
  ]);
});

test('PDF palette uses slate surfaces instead of the legacy purple', () => {
  assert.deepEqual(REPORT_THEME.section, [15, 23, 42]);
  assert.deepEqual(REPORT_THEME.tableHeader, [248, 250, 252]);
  assert.deepEqual(REPORT_THEME.tableHeaderText, [71, 85, 105]);
});

test('negative balances are labelled Deficit and use the danger tone', () => {
  const summary = buildReportSummary({ ...stats, balanceInHand: -1000 });
  assert.deepEqual(summary.at(-1), {
    label: 'Deficit',
    value: 'Rs.1,000',
    tone: 'danger',
  });
});

test('report generation retains the selected period and transaction tables', () => {
  const doc = generateProjectReport({
    name: 'Akshaya Raha',
    estimated_value: 0,
    commission_rate: 0,
    owner_payments: [{ id: 'p1', date: '2026-12-01', amount: 500000 }],
    owner_direct_payments: [],
    subcontractor_payments: [],
    material_expenses: [{ id: 'm1', date: '2026-12-02', amount: 895, description: '5Lts waterproof' }],
    miscellaneous_expenses: [],
    commission_payouts: [],
  }, '1 Dec 2026 to 13 Dec 2026');
  const pdf = doc.output();
  assert.equal(doc.getNumberOfPages(), 1);
  assert.match(pdf, /1 Dec 2026 to 13 Dec 2026/);
  assert.match(pdf, /Payments Received/);
  assert.match(pdf, /Material Expenses/);
  assert.match(pdf, /5Lts waterproof/);
});

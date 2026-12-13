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
  assert.equal(doc.getNumberOfPages(), 2);
  assert.match(pdf, /1 Dec 2026 to 13 Dec 2026/);
  assert.match(pdf, /Payments Received/);
  assert.match(pdf, /Material Expenses/);
  assert.match(pdf, /5Lts waterproof/);
});

function emptyProject(name = 'Akshaya Raha'): Parameters<typeof generateProjectReport>[0] {
  return {
    name,
    estimated_value: 0,
    commission_rate: 0,
    owner_payments: [],
    owner_direct_payments: [],
    subcontractor_payments: [],
    material_expenses: [],
    miscellaneous_expenses: [],
    commission_payouts: [],
  };
}

test('report renders the neutral document header and six bordered summary cells', () => {
  const pdf = generateProjectReport(emptyProject('A wrapped project name')).output();

  assert.match(pdf, /\(Track payments, expenses, and profitability\) Tj/);
  assert.match(pdf, /\(PROJECT FINANCIAL REPORT\) Tj/);
  assert.match(pdf, /\(A wrapped project name\) Tj/);
  assert.match(pdf, /\(OWNER DIRECT\) Tj/);
  assert.match(pdf, /\(OWNER PAYMENTS/);
  assert.match(pdf, /\(RECEIVED\) Tj/);
  assert.ok((pdf.match(/\nB\n/g) ?? []).length >= 6);
  assert.doesNotMatch(pdf, /0\.31 0\.27 0\.9 rg/);
});

test('breakdown rows use slate, emerald, amber, and rose semantically', () => {
  const data = emptyProject();
  data.material_expenses = [Object.assign(
    { id: 'm1', date: '2026-12-01', amount: 2000, description: 'Credit bill' },
    { paid: false },
  )];
  data.commission_payouts = [{ id: 'c1', date: '2026-12-02', amount: 500, description: 'Commission' }];
  const pdf = generateProjectReport(data).output();

  assert.match(pdf, /0\.97 0\.98 0\.99 rg/);
  assert.match(pdf, /0\.882 0\.114 0\.282 rg/);
  assert.match(pdf, /0\.706 0\.325 0\.035 rg/);
  assert.match(pdf, /1\. 0\.95 0\.95 rg/);

  const positiveData = emptyProject();
  positiveData.owner_payments = [{ id: 'p1', date: '2026-12-01', amount: 5000 }];
  const positivePdf = generateProjectReport(positiveData).output();
  assert.match(positivePdf, /0\.016 0\.471 0\.341 rg/);
  assert.match(positivePdf, /0\.93 0\.99 0\.96 rg/);
});

test('transaction tables use the shared palette without empty-table initialization warnings', () => {
  const data = emptyProject();
  data.owner_payments = [{ id: 'p1', date: '2026-12-01', amount: 5000 }];
  const warnings: string[] = [];
  const originalWarn = console.warn;
  console.warn = (...args: unknown[]) => warnings.push(args.join(' '));
  let pdf: string;
  try {
    pdf = generateProjectReport(data).output();
  } finally {
    console.warn = originalWarn;
  }

  assert.deepEqual(warnings, []);
  assert.match(pdf, /0\.97 0\.98 0\.99 rg/);
  assert.match(pdf, /0\.278 0\.333 0\.412 rg/);
  assert.match(pdf, /0\.2 0\.255 0\.333 rg/);
});

test('footer keeps project identity left and page numbering separate on the right', () => {
  const pdf = generateProjectReport(emptyProject()).output();

  assert.match(pdf, /\(BuildTrack - Akshaya Raha\) Tj/);
  assert.match(pdf, /\(Page 1 of 1\) Tj/);
  assert.doesNotMatch(pdf, /\(BuildTrack - Akshaya Raha - Page 1 of 1\) Tj/);
});

test('footer reserves measurable space between long project names and page numbers', () => {
  const projectName = 'Akshaya Raha '.repeat(20).trim();
  const doc = generateProjectReport(emptyProject(projectName));
  const pdf = doc.output();
  const leftFooter = pdf.match(/\((BuildTrack - [^)\n]+)\) Tj/)?.[1];
  const pageNumber = 'Page 1 of 1';

  assert.ok(leftFooter, 'left footer text should be present');
  assert.match(pdf, /\(Page 1 of 1\) Tj/);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  const leftFooterRight = 14 + doc.getTextWidth(leftFooter);
  const pageNumberLeft = doc.internal.pageSize.getWidth() - 14 - doc.getTextWidth(pageNumber);
  assert.ok(
    leftFooterRight + 4 <= pageNumberLeft,
    `left footer ends at ${leftFooterRight} mm; page number starts at ${pageNumberLeft} mm`,
  );
});

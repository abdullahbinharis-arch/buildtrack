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

test('near-bottom table heading, header, and wrapped first row stay on the same page', () => {
  const data = emptyProject();
  data.owner_payments = [{ id: 'p1', date: '2026-12-01', amount: 1000 }];
  data.owner_direct_payments = [{ id: 'd1', date: '2026-12-01', amount: 100, description: 'Direct payment' }];
  data.subcontractor_payments = [{ id: 's1', date: '2026-12-01', amount: 100, type: 'Labor', description: 'Labor payment' }];
  data.material_expenses = [{ id: 'm1', date: '2026-12-01', amount: 100, description: 'Material payment' }];
  data.miscellaneous_expenses = Array.from({ length: 12 }, (_, index) => ({
    id: `x${index}`,
    date: '2026-12-01',
    amount: 100,
    description: `Miscellaneous payment ${index}`,
  }));
  data.commission_payouts = [{
    id: 'c1',
    date: '2026-12-01',
    amount: 100,
    description: 'BOUNDARYROW ' + 'wrapped commission detail '.repeat(12),
  }];

  const doc = generateProjectReport(data);
  const pages = doc.internal.pages.slice(1).map((page: string[]) => page.join('\n'));
  const headingPage = pages.findIndex((page: string) => page.includes('(Commission Payouts) Tj'));
  const firstRowPage = pages.findIndex((page: string) => page.includes('BOUNDARYROW'));

  assert.ok(headingPage >= 0, 'commission heading should be rendered');
  assert.ok(firstRowPage >= 0, 'wrapped first row should be rendered');
  assert.match(pages[headingPage], /\(Description\) Tj/);
  assert.match(pages[firstRowPage], /\(Description\) Tj/);
  assert.equal(firstRowPage, headingPage, 'heading, table header, and first row must move as one block');
});

function renderedTitleLines(doc: ReturnType<typeof generateProjectReport>): string[] {
  const page = doc.internal.pages[1].join('\n');
  const lines = Array.from(page.matchAll(/\(([^)\n]*)\) Tj/g), (match) => match[1]);
  const labelIndex = lines.indexOf('PROJECT FINANCIAL REPORT');
  const generatedIndex = lines.findIndex((line) => line.startsWith('Generated:'));
  assert.ok(labelIndex >= 0 && generatedIndex > labelIndex, 'title boundaries should be rendered');
  return lines.slice(labelIndex + 1, generatedIndex);
}

test('extreme project names use at most three title lines without changing normal names', () => {
  const normalLines = renderedTitleLines(generateProjectReport(emptyProject()));
  assert.deepEqual(normalLines, ['Akshaya Raha']);

  const doc = generateProjectReport(emptyProject('Extreme project name '.repeat(80).trim()));
  const titleLines = renderedTitleLines(doc);
  assert.ok(titleLines.length <= 3, `expected at most three title lines, received ${titleLines.length}`);
  assert.ok(titleLines.at(-1)?.endsWith('...'), 'only a truncated title should end in an ellipsis');

  const firstPage = doc.internal.pages[1].join('\n');
  const breakdownPosition = firstPage.match(/-?[\d.]+ (-?[\d.]+) Td\n\(Cost Breakdown\) Tj/);
  assert.ok(breakdownPosition, 'cost breakdown should be rendered on the first page');
  const breakdownY = Number(breakdownPosition[1]);
  assert.ok(breakdownY >= 0 && breakdownY <= doc.internal.pageSize.getHeight() * doc.internal.scaleFactor);
});

test('summary cells grow around wrapped values and advance following content by their actual height', () => {
  const data = emptyProject();
  data.owner_direct_payments = [{ id: 'd1', date: '2026-12-01', amount: 1e22, description: 'Very large value' }];
  const doc = generateProjectReport(data);
  const firstPage = doc.internal.pages[1].join('\n');
  const scaleFactor = doc.internal.scaleFactor;
  const cellWidth = (doc.internal.pageSize.getWidth() - 28) / 6;
  const expectedValue = 'Rs.' + Math.round(1e22).toLocaleString('en-IN');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  const expectedLines = doc.splitTextToSize(expectedValue, cellWidth - 4);
  assert.ok(expectedLines.length >= 3, 'fixture should wrap to at least three value lines');

  const cellMatch = firstPage.match(/-?[\d.]+ (-?[\d.]+) -?[\d.]+ (-?[\d.]+) re\nB/);
  assert.ok(cellMatch, 'first summary cell should be rendered');
  const cellTop = Number(cellMatch[1]);
  const cellBottom = cellTop + Number(cellMatch[2]);
  const valueBlock = firstPage.split('BT').find((block) => {
    const position = block.match(/(-?[\d.]+) (-?[\d.]+) Td/);
    return block.includes('/F2 9 Tf') && position && Math.abs(Number(position[1]) - 16 * scaleFactor) < 0.01;
  });
  assert.ok(valueBlock, 'first summary value block should be rendered');
  const renderedLines = Array.from(valueBlock.matchAll(/\(([^)\n]*)\) Tj/g), (match) => match[1]);
  assert.deepEqual(renderedLines, expectedLines);
  const firstLineY = Number(valueBlock.match(/-?[\d.]+ (-?[\d.]+) Td/)?.[1]);
  const leading = Number(valueBlock.match(/([\d.]+) TL/)?.[1]);

  renderedLines.forEach((line, index) => {
    const lineY = firstLineY - index * leading;
    assert.ok(
      lineY <= cellTop && lineY >= cellBottom,
      `value line ${line} at ${lineY} escapes cell bottom ${cellBottom}`,
    );
  });

  const breakdownPosition = firstPage.match(/-?[\d.]+ (-?[\d.]+) Td\n\(Cost Breakdown\) Tj/);
  assert.ok(breakdownPosition, 'cost breakdown should follow the summary');
  const breakdownY = Number(breakdownPosition[1]);
  assert.ok(Math.abs(cellBottom - breakdownY - 10 * scaleFactor) < 0.01);
});

test('transaction tables attribute multiple owners and long payees without losing subcontractor types', () => {
  const data = emptyProject();
  data.owner_payments = [
    {
      id: 'p1',
      date: '2026-12-01',
      amount: 5000,
      owner: { name: 'Alexandria Longname Owner' },
    },
    {
      id: 'p2',
      date: '2026-12-02',
      amount: 6000,
      owner: { name: 'Bernadette Secondowner' },
    },
  ];
  data.owner_direct_payments = [{
    id: 'd1',
    date: '2026-12-03',
    amount: 700,
    description: 'Direct purchase',
    owner: { name: 'Alexandria Longname Owner' },
  }];
  data.subcontractor_payments = [{
    id: 's1',
    date: '2026-12-04',
    amount: 800,
    type: 'Labour+Material',
    description: 'Structural frame',
    vendor: { name: 'Constantine Subcontracting Services International' },
  }];
  data.material_expenses = [{
    id: 'm1',
    date: '2026-12-05',
    amount: 900,
    description: 'Steel',
    vendor: { name: 'Distinguished Building Materials Supplier' },
  }];
  data.miscellaneous_expenses = [{
    id: 'x1',
    date: '2026-12-06',
    amount: 1000,
    description: 'Permit',
    vendor: { name: 'Extraordinary Miscellaneous Payee' },
  }];

  const doc = generateProjectReport(data);
  const pdf = doc.output();
  const pages = doc.internal.pages.slice(1).map((page: string[]) => page.join('\n'));
  const subcontractorPage = pages.find((page: string) => page.includes('(Constantine'));

  assert.match(pdf, /Alexandria/);
  assert.match(pdf, /Bernadette/);
  assert.match(pdf, /Constantine/);
  assert.match(pdf, /Distinguished/);
  assert.match(pdf, /Extraordinary/);
  assert.match(pdf, /\(Owner\) Tj/);
  assert.match(pdf, /\(Payee\) Tj/);
  assert.ok(subcontractorPage, 'subcontractor table should be rendered');
  assert.match(subcontractorPage, /\(Type\) Tj/);
  assert.match(subcontractorPage, /\(Payee\) Tj/);
  assert.match(subcontractorPage, /Labour\+Material/);
  assert.doesNotMatch(pdf, /\[object Object\]/);
});

test('PDF transaction tables never stringify null or omitted relations', () => {
  const data = emptyProject();
  data.owner_payments = [
    { id: 'p-null', date: '2026-12-01', amount: 100, owner: null },
    { id: 'p-omitted', date: '2026-12-02', amount: 200 },
  ];
  data.owner_direct_payments = [
    { id: 'd-null', date: '2026-12-01', amount: 100, description: 'Null owner', owner: null },
    { id: 'd-omitted', date: '2026-12-02', amount: 200, description: 'Omitted owner' },
  ];
  data.subcontractor_payments = [
    { id: 's-null', date: '2026-12-01', amount: 100, type: 'Labour', description: 'Null vendor', vendor: null },
    { id: 's-omitted', date: '2026-12-02', amount: 200, type: 'Labour', description: 'Omitted vendor' },
  ];
  data.material_expenses = [
    { id: 'm-null', date: '2026-12-01', amount: 100, description: 'Null vendor', vendor: null },
    { id: 'm-omitted', date: '2026-12-02', amount: 200, description: 'Omitted vendor' },
  ];
  data.miscellaneous_expenses = [
    { id: 'x-null', date: '2026-12-01', amount: 100, description: 'Null vendor', vendor: null },
    { id: 'x-omitted', date: '2026-12-02', amount: 200, description: 'Omitted vendor' },
  ];

  const pdf = generateProjectReport(data).output();

  assert.match(pdf, /Payments Received/);
  assert.match(pdf, /Subcontractor Payments/);
  assert.match(pdf, /Miscellaneous Expenses/);
  assert.doesNotMatch(pdf, /\[object Object\]/);
});

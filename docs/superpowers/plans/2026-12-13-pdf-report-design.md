# BuildTrack PDF Report Design Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make generated project PDFs visually match BuildTrack's slate-and-white accounting interface without changing financial results or report filtering.

**Architecture:** Keep browser-side A4 generation in `lib/generate-report.ts` and keep `computeProjectStats` as the only financial calculation source. Add a small exported summary model and palette so their order and values are regression-tested, then use those primitives for the header, six-cell summary, breakdowns, and transaction tables.

**Tech Stack:** TypeScript, jsPDF 4.2.1, jsPDF-AutoTable 5.0.8, Node's built-in test runner, Next.js 14.

## Global Constraints

- Preserve transaction content, calculations, report-period filtering, filenames, and the existing Report button workflow.
- Do not add dependencies or change application navigation.
- Use white, slate, emerald, amber, and rose only as specified in `docs/superpowers/specs/2026-12-13-pdf-report-design.md`.
- Keep the report A4 and prevent split rows, clipped summary values, and blank table artifacts.
- Prefix external shell commands with `rtk` as required by `AGENTS.md`.

---

### Task 1: Lock the Report Palette and Summary Contract

**Files:**
- Create: `tests/generate-report.test.ts`
- Modify: `lib/generate-report.ts`

**Interfaces:**
- Consumes: `ProjectStats` from `lib/project-stats.ts`.
- Produces: `REPORT_THEME`, `ReportSummaryItem`, and `buildReportSummary(stats: ProjectStats): ReportSummaryItem[]` for the rendering task.

- [ ] **Step 1: Write the failing summary and palette tests**

Create `tests/generate-report.test.ts` with:

```ts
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
```

- [ ] **Step 2: Run the test and identify the first module-resolution blocker**

Run: `rtk node --test tests/generate-report.test.ts`
Expected: FAIL. Node cannot resolve the generator's `@/lib/project-stats` import; the named exports are also absent.

- [ ] **Step 3: Make the generator directly testable and add the summary model**

Change the stats import to `import { computeProjectStats, type ProjectStats } from '../lib/project-stats';`.

Add these exports after `pdfCurrency`:

```ts
export const REPORT_THEME = {
  section: [15, 23, 42],
  body: [51, 65, 85],
  muted: [100, 116, 139],
  border: [226, 232, 240],
  tableHeader: [248, 250, 252],
  tableHeaderText: [71, 85, 105],
  success: [4, 120, 87],
  danger: [225, 29, 72],
  warning: [180, 83, 9],
} as const;

export interface ReportSummaryItem {
  label: string;
  value: string;
  tone: 'neutral' | 'success' | 'danger' | 'warning';
}

export function buildReportSummary(calcs: ProjectStats): ReportSummaryItem[] {
  return [
    { label: 'Owner Direct', value: pdfCurrency(calcs.directCost), tone: 'neutral' },
    { label: 'Owner Payments Received', value: pdfCurrency(calcs.received), tone: 'success' },
    { label: 'Construction Cost', value: pdfCurrency(calcs.totalProjectCost), tone: 'neutral' },
    { label: 'Commission Paid', value: pdfCurrency(calcs.commissionPaid), tone: 'neutral' },
    { label: 'Liabilities', value: pdfCurrency(calcs.liabilities), tone: calcs.liabilities > 0 ? 'warning' : 'neutral' },
    {
      label: calcs.balanceInHand >= 0 ? 'Balance in Hand' : 'Deficit',
      value: pdfCurrency(Math.abs(calcs.balanceInHand)),
      tone: calcs.balanceInHand >= 0 ? 'success' : 'danger',
    },
  ];
}
```

- [ ] **Step 4: Run the focused tests to verify the remaining failure is rendering-related**

Run: `rtk node --test tests/generate-report.test.ts`
Expected: the three summary/palette tests PASS; the generation test FAILS because the legacy report does not yet render correctly under the Node test environment or lacks the expected output contract. If generation already passes, retain it as a regression test and proceed.

- [ ] **Step 5: Commit the tested report contract**

```bash
rtk git add lib/generate-report.ts tests/generate-report.test.ts
rtk git commit -m "test: define BuildTrack PDF summary and palette"
```

### Task 2: Render the BuildTrack-Matched Report

**Files:**
- Modify: `lib/generate-report.ts`
- Test: `tests/generate-report.test.ts`

**Interfaces:**
- Consumes: `REPORT_THEME`, `buildReportSummary`, and `ReportSummaryItem` from Task 1.
- Produces: The unchanged `generateProjectReport(data: ProjectReportData, periodLabel?: string): jsPDF` public entry point.

- [ ] **Step 1: Replace the purple header with the neutral document header and six-cell summary**

Use margins of 14 mm and a content width of `pageWidth - 28`. Render `BuildTrack` in bold slate at 10 pt, its `Track payments, expenses, and profitability` subtitle at 7.5 pt, `PROJECT FINANCIAL REPORT` in muted 7 pt, and the wrapped project name in bold 20 pt. Put generated and period metadata beneath the title, separated by a thin `REPORT_THEME.border` rule.

Render `buildReportSummary(calcs)` as six equal bordered cells with a 26 mm height. Use this complete helper so long labels wrap and amounts stay inside their cells:

```ts
function drawSummary(items: ReportSummaryItem[], startY: number): number {
  const cellWidth = contentWidth / items.length;
  const cellHeight = 26;
  items.forEach((item, index) => {
    const x = margin + index * cellWidth;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...REPORT_THEME.border);
    doc.setLineWidth(0.2);
    doc.rect(x, startY, cellWidth, cellHeight, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...REPORT_THEME.muted);
    const labels = doc.splitTextToSize(item.label.toUpperCase(), cellWidth - 4);
    doc.text(labels, x + 2, startY + 5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    const color = item.tone === 'neutral' ? REPORT_THEME.section : REPORT_THEME[item.tone];
    doc.setTextColor(...color);
    const value = doc.splitTextToSize(item.value, cellWidth - 4);
    doc.text(value, x + 2, startY + 19);
  });
  return startY + cellHeight + 10;
}
```

Set `yPos = drawSummary(buildReportSummary(calcs), headerEndY)` before the breakdown sections.

- [ ] **Step 2: Restyle breakdowns without changing their calculations**

Make `sectionTitle` use `REPORT_THEME.section`, 11 pt bold text, and a 0.2 mm border-colored rule. Replace the local `brandColor`, `darkText`, and `mutedText` values with the shared palette. Keep all breakdown labels and `computeProjectStats` fields unchanged. Use a neutral slate-50 fill for Total Project Cost, emerald for received and positive balance, amber for liabilities, and rose only for the deficit and cash outflow rows.

- [ ] **Step 3: Restyle transaction tables and remove dummy table initialization**

Delete both empty `autoTable` calls. Initialize `tableY = yPos + 8`. For each non-empty category, move to a new page when `tableY + 22 > doc.internal.pageSize.getHeight() - 18`, then render its heading and table with:

```ts
autoTable(doc, {
  startY: secY,
  margin: { left: margin, right: margin, bottom: 18 },
  tableWidth: contentWidth,
  head: [['Date', 'Type', 'Description', 'Amount']],
  body: rows.map((r) => [
    pdfDate(r.date),
    r.type || '',
    r.description || '',
    pdfCurrency(r.amount),
  ]),
  theme: 'striped',
  headStyles: {
    fillColor: [...REPORT_THEME.tableHeader] as [number, number, number],
    fontSize: 7.5,
    fontStyle: 'bold',
    textColor: [...REPORT_THEME.tableHeaderText] as [number, number, number],
    cellPadding: { top: 3, bottom: 3, left: 2.5, right: 2.5 },
  },
  alternateRowStyles: { fillColor: [248, 250, 252] as [number, number, number] },
  styles: {
    fontSize: 8,
    textColor: [...REPORT_THEME.body] as [number, number, number],
    lineColor: [...REPORT_THEME.border] as [number, number, number],
    lineWidth: 0.1,
    cellPadding: { top: 2.5, bottom: 2.5, left: 2.5, right: 2.5 },
    overflow: 'linebreak',
  },
  columnStyles: {
    0: { cellWidth: 25 },
    1: { cellWidth: 27 },
    2: { cellWidth: 'auto' },
    3: { cellWidth: 29, halign: 'right' },
  },
  rowPageBreak: 'avoid',
  didParseCell: (cell) => {
    if (cell.section === 'body' && cell.column.index === 3) {
      cell.cell.styles.textColor = (incomeCol
        ? [...REPORT_THEME.success]
        : [...REPORT_THEME.body]) as [number, number, number];
      cell.cell.styles.fontStyle = 'bold';
    }
  },
});
tableY = doc.lastAutoTable.finalY + 8;
```

Keep the six existing `addTable` calls and their order. Retain the existing footer text but use `REPORT_THEME.muted` and right-align `Page i of totalPages` while keeping BuildTrack and the project name on the left.

- [ ] **Step 4: Run the report tests and existing calculation tests**

Run: `rtk npm test`
Expected: all existing project-stats tests and all four new report tests PASS.

- [ ] **Step 5: Run static verification**

Run: `rtk npm run lint && rtk npm run build`
Expected: lint exits 0; the Next.js production build exits 0 with no TypeScript errors.

- [ ] **Step 6: Commit the visual implementation**

```bash
rtk git add lib/generate-report.ts tests/generate-report.test.ts
rtk git commit -m "feat: match PDF reports to BuildTrack design"
```

### Task 3: Inspect Real PDF Output and Deploy

**Files:**
- Generate locally, ignored by git: `.next/report-full.pdf` and `.next/report-period.pdf`
- Modify only if inspection reveals a concrete layout defect: `lib/generate-report.ts`, `tests/generate-report.test.ts`

**Interfaces:**
- Consumes: `generateProjectReport` from Task 2.
- Produces: Verified full-history, filtered-period, and multi-page report output; no new runtime API.

- [ ] **Step 1: Generate representative PDFs**

Create a Node invocation that imports `generateProjectReport`, supplies project data with long descriptions and more than 40 material rows, and writes `Buffer.from(doc.output('arraybuffer'))` to `.next/report-full.pdf`. Generate `.next/report-period.pdf` with the period label `1 Dec 2026 to 13 Dec 2026`. Use `rtk node --experimental-strip-types --input-type=module` and create `.next` with `rtk mkdir -p .next` if necessary.

Expected: both files exist, the full report has at least two pages, and the filtered report includes the period label.

- [ ] **Step 2: Render and inspect the PDF pages**

Check for `pdftoppm` with `rtk which pdftoppm`. If available, run:

```bash
rtk pdftoppm -png -f 1 -singlefile -r 120 .next/report-full.pdf .next/report-full-page-1
rtk pdftoppm -png -f 2 -singlefile -r 120 .next/report-full.pdf .next/report-full-page-2
```

Read both PNGs with the media tool. Verify all six summary cells are legible, no labels or values overlap, table rows are intact across pages, descriptions wrap, amounts align right, and footers remain inside the page. If `pdftoppm` is unavailable, use macOS `qlmanage -t -s 1400 -o .next .next/report-full.pdf` and inspect the generated thumbnail; explicitly report that limitation.

- [ ] **Step 3: Re-run all standard checks after any inspection fixes**

Run: `rtk npm test && rtk npm run lint && rtk npm run build`
Expected: every command exits 0. If inspection required a code fix, add a regression assertion for that defect and commit it with `fix: correct PDF report layout` before proceeding.

- [ ] **Step 4: Push and verify the deployed application**

```bash
rtk git push origin main
rtk curl -s -o /dev/null -w "%{http_code}\n" https://buildtrack-rose.vercel.app/login
```

Expected: push succeeds and the login route returns `200` after deployment. Report the implementation commit and visual-verification result; do not claim a production PDF was downloaded unless that browser interaction was actually performed.

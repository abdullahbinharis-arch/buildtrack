import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { computeProjectStats, type ProjectStats } from '../lib/project-stats.ts';

interface ReportRelation {
  name: string;
}

interface ProjectReportData {
  name: string;
  estimated_value: number;
  commission_rate: number;
  owner_payments: { id: string; date: string; amount: number; owner?: ReportRelation | null }[];
  owner_direct_payments: { id: string; date: string; amount: number; description: string | null; owner?: ReportRelation | null }[];
  subcontractor_payments: { id: string; date: string; amount: number; type: string; description: string | null; vendor?: ReportRelation | null }[];
  material_expenses: { id: string; date: string; amount: number; description: string | null; vendor?: ReportRelation | null }[];
  miscellaneous_expenses: { id: string; date: string; amount: number; description: string | null; vendor?: ReportRelation | null }[];
  commission_payouts: { id: string; date: string; amount: number; description: string | null }[];
}

function pdfCurrency(amount: number): string {
  return 'Rs.' + Math.round(amount).toLocaleString('en-IN');
}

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

function pdfDate(dateStr: string): string {
  const d = new Date(dateStr);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return d.getDate() + ' ' + months[d.getMonth()] + ' ' + d.getFullYear();
}

export function generateProjectReport(data: ProjectReportData, periodLabel?: string): jsPDF {
  const doc = new jsPDF({ format: 'a4', unit: 'mm' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentWidth = pageWidth - 28;
  const calcs = computeProjectStats(data);

  function sectionTitle(text: string, y: number) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...REPORT_THEME.section);
    doc.text(text, margin, y);
    doc.setDrawColor(...REPORT_THEME.border);
    doc.setLineWidth(0.2);
    doc.line(margin, y + 1, pageWidth - margin, y + 1);
    return y + 8;
  }

  doc.setTextColor(...REPORT_THEME.section);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('BuildTrack', margin, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...REPORT_THEME.muted);
  doc.text('Track payments, expenses, and profitability', margin, 19);

  doc.setFontSize(7);
  doc.text('PROJECT FINANCIAL REPORT', margin, 29);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(...REPORT_THEME.section);
  const wrappedTitleLines = doc.splitTextToSize(data.name, contentWidth);
  const titleLines = wrappedTitleLines.slice(0, 3);
  if (wrappedTitleLines.length > 3) {
    let lastLine = titleLines[2].trimEnd();
    while (lastLine && doc.getTextWidth(lastLine + '...') > contentWidth) {
      lastLine = lastLine.slice(0, -1).trimEnd();
    }
    titleLines[2] = lastLine + '...';
  }
  doc.text(titleLines, margin, 39);

  const metadataY = 49 + (titleLines.length - 1) * 8;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...REPORT_THEME.muted);
  doc.text('Generated: ' + pdfDate(new Date().toISOString()), margin, metadataY);
  if (periodLabel) {
    doc.text('Period: ' + periodLabel, margin, metadataY + 5);
  }

  const headerRuleY = metadataY + (periodLabel ? 10 : 5);
  doc.setDrawColor(...REPORT_THEME.border);
  doc.setLineWidth(0.2);
  doc.line(margin, headerRuleY, pageWidth - margin, headerRuleY);
  const headerEndY = headerRuleY + 5;

  function drawSummary(items: ReportSummaryItem[], startY: number): number {
    const cellWidth = contentWidth / items.length;
    const cells = items.map((item) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      const labels = doc.splitTextToSize(item.label.toUpperCase(), cellWidth - 4);
      const labelLineHeight = doc.getLineHeight() / doc.internal.scaleFactor;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      const values = doc.splitTextToSize(item.value, cellWidth - 4);
      const valueLineHeight = doc.getLineHeight() / doc.internal.scaleFactor;
      const valueY = Math.max(19, 5 + labels.length * labelLineHeight + 3);
      return { item, labels, values, valueY, valueLineHeight };
    });
    const cellHeight = Math.max(26, ...cells.map((cell) =>
      cell.valueY + (cell.values.length - 1) * cell.valueLineHeight + 3
    ));

    cells.forEach((cell, index) => {
      const x = margin + index * cellWidth;
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(...REPORT_THEME.border);
      doc.setLineWidth(0.2);
      doc.rect(x, startY, cellWidth, cellHeight, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(...REPORT_THEME.muted);
      doc.text(cell.labels, x + 2, startY + 5);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      const color = cell.item.tone === 'neutral' ? REPORT_THEME.section : REPORT_THEME[cell.item.tone];
      doc.setTextColor(...([...color] as [number, number, number]));
      doc.text(cell.values, x + 2, startY + cell.valueY);
    });
    return startY + cellHeight + 10;
  }

  let yPos = drawSummary(buildReportSummary(calcs), headerEndY);

  yPos = sectionTitle('Cost Breakdown', yPos) + 4;

  function breakdownRow(label: string, amount: number, opts?: { bold?: boolean; color?: readonly [number, number, number]; bg?: [number, number, number] }) {
    const y = yPos + 3;
    const rowH = opts?.bg ? 8 : 5;

    if (opts?.bg) {
      doc.setFillColor(...opts.bg);
      doc.rect(margin - 2, y - 2, contentWidth + 4, rowH, 'F');
    }

    doc.setFont('helvetica', opts?.bold ? 'bold' : 'normal');
    doc.setFontSize(10);
    doc.setTextColor(...([...(opts?.color ?? REPORT_THEME.body)] as [number, number, number]));
    doc.text(label, margin, y + 1);
    doc.text(pdfCurrency(amount), pageWidth - margin, y + 1, { align: 'right' });
    yPos = y + rowH;
  }

  function drawSeparator() {
    yPos += 2;
    doc.setDrawColor(...REPORT_THEME.border);
    doc.setLineWidth(0.2);
    doc.line(margin, yPos, pageWidth - margin, yPos);
    yPos += 1;
  }

  breakdownRow('Subcontractor Payments', calcs.subCost);
  breakdownRow('Material Expenses', calcs.matCost);
  breakdownRow('Miscellaneous Expenses', calcs.miscCost);
  breakdownRow('Owner Direct Payments', calcs.directCost);

  drawSeparator();

  breakdownRow('Total Project Cost', calcs.totalProjectCost, { bold: true, bg: [248, 250, 252] });
  yPos += 4;

  yPos += 6;
  yPos = sectionTitle('Cash Balance Breakdown', yPos) + 4;

  breakdownRow('Total Received Payments', calcs.received, { bold: true, color: REPORT_THEME.success });
  breakdownRow('Expenses Paid by Contractor', calcs.contractorCost - calcs.liabilities, { color: REPORT_THEME.danger });

  drawSeparator();

  breakdownRow('Commission Paid', calcs.commissionPaid, { bold: true, color: REPORT_THEME.danger });

  if (calcs.liabilities > 0) {
    breakdownRow('Liabilities (Unpaid Credit Bills)', calcs.liabilities, { bold: true, color: REPORT_THEME.warning });
  }

  const balLabel = calcs.balanceInHand >= 0 ? 'Balance in Hand' : 'Deficit';
  breakdownRow(balLabel, Math.abs(calcs.balanceInHand), {
    bold: true,
    color: calcs.balanceInHand >= 0 ? REPORT_THEME.success : REPORT_THEME.danger,
    bg: calcs.balanceInHand >= 0 ? [236, 253, 245] : [255, 241, 242],
  });

  yPos += 6;

  let tableY = yPos + 8;

  function addTable(
    title: string,
    rows: {
      date: string;
      amount: number;
      description?: string | null;
      type?: string;
      owner?: ReportRelation | null;
      vendor?: ReportRelation | null;
    }[],
    incomeCol: boolean,
    options: { attribution?: 'Owner' | 'Payee'; includeType?: boolean } = {},
  ) {
    if (rows.length === 0) return;

    const includeType = options.includeType ?? false;
    const amountIndex = includeType ? 4 : 3;
    const head = includeType
      ? ['Date', 'Type', options.attribution || '', 'Description', 'Amount']
      : ['Date', options.attribution || 'Type', 'Description', 'Amount'];
    const body = rows.map((r) => {
      const attribution = options.attribution === 'Owner' ? r.owner?.name : r.vendor?.name;
      return includeType
        ? [pdfDate(r.date), r.type || '', attribution || '', r.description || '', pdfCurrency(r.amount)]
        : [pdfDate(r.date), attribution || r.type || '', r.description || '', pdfCurrency(r.amount)];
    });
    const columnWidths = includeType
      ? [25, 27, 38, contentWidth - 119, 29]
      : [25, options.attribution ? 38 : 27, contentWidth - (options.attribution ? 92 : 81), 29];
    const scaleFactor = doc.internal.scaleFactor;
    const lineHeightFactor = doc.getLineHeightFactor();
    const headerHeight = Math.max(...head.map((label, index) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      const lines = doc.splitTextToSize(label, columnWidths[index] - 5 + 1 / scaleFactor, { fontSize: 7.5 });
      return lines.length * (7.5 / scaleFactor) * lineHeightFactor + 6;
    }));
    const firstRowHeight = Math.max(...body[0].map((value, index) => {
      doc.setFont('helvetica', index === amountIndex ? 'bold' : 'normal');
      doc.setFontSize(8);
      const lines = doc.splitTextToSize(value, columnWidths[index] - 5 + 1 / scaleFactor, { fontSize: 8 });
      return lines.length * (8 / scaleFactor) * lineHeightFactor + 5;
    }));
    const firstBlockHeight = 10 + headerHeight + firstRowHeight;

    if (tableY + firstBlockHeight > doc.internal.pageSize.getHeight() - 18) {
      doc.addPage();
      tableY = margin + 5;
    }

    const secY = sectionTitle(title, tableY) + 2;
    const columnStyles = columnWidths.reduce<Record<number, { cellWidth: number | 'auto'; halign?: 'right' }>>(
      (styles, width, index) => {
        styles[index] = {
          cellWidth: index === amountIndex - 1 ? 'auto' : width,
          ...(index === amountIndex ? { halign: 'right' } : {}),
        };
        return styles;
      },
      {},
    );

    autoTable(doc, {
      startY: secY,
      margin: { left: margin, right: margin, bottom: 18 },
      tableWidth: contentWidth,
      head: [head],
      body,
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
      columnStyles,
      rowPageBreak: 'avoid',
      didParseCell: (cell) => {
        if (cell.section === 'body' && cell.column.index === amountIndex) {
          cell.cell.styles.textColor = (incomeCol
            ? [...REPORT_THEME.success]
            : [...REPORT_THEME.body]) as [number, number, number];
          cell.cell.styles.fontStyle = 'bold';
        }
      },
    });
    tableY = doc.lastAutoTable.finalY + 8;
  }

  addTable('Payments Received', data.owner_payments, true, { attribution: 'Owner' });
  addTable('Owner Direct Payments', data.owner_direct_payments, false, { attribution: 'Owner' });
  addTable('Subcontractor Payments', data.subcontractor_payments, false, { attribution: 'Payee', includeType: true });
  addTable('Material Expenses', data.material_expenses, false, { attribution: 'Payee' });
  addTable('Miscellaneous Expenses', data.miscellaneous_expenses, false, { attribution: 'Payee' });
  addTable('Commission Payouts', data.commission_payouts, false);

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...REPORT_THEME.muted);
    const pageNumber = 'Page ' + i + ' of ' + totalPages;
    const pageNumberWidth = doc.getTextWidth(pageNumber);
    const leftFooter = doc.splitTextToSize('BuildTrack - ' + data.name, contentWidth - pageNumberWidth - 4)[0];
    doc.text(leftFooter, margin, doc.internal.pageSize.getHeight() - 8);
    doc.text(pageNumber, pageWidth - margin, doc.internal.pageSize.getHeight() - 8, { align: 'right' });
  }

  return doc;
}

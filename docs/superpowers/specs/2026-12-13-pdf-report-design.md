# BuildTrack PDF Report Design

## Goal

Restyle generated project PDF reports to match BuildTrack's neutral slate-and-white accounting interface. Preserve all financial calculations, transaction content, date-range filtering, filenames, and the existing Report button workflow.

## Design

The report uses a white page with dark slate typography and subtle grey borders. A compact header identifies BuildTrack, the project, the selected reporting period, and the generated date.

Below the header, a six-cell summary strip presents the same metrics and order as the project page: Owner Direct, Owner Payments Received, Construction Cost, Commission Paid, Liabilities, and Balance in Hand. Values retain the existing Indian currency formatting. Green is reserved for received money and positive balances; red identifies deficits. Other values use neutral slate.

The existing Cost Breakdown and Cash Balance Breakdown remain, with dark slate section headings and thin separators. Transaction tables use light slate header rows, uppercase labels, dark text, subtle row borders, and right-aligned amounts. Tables continue to flow across pages without splitting individual rows. Each page includes BuildTrack, the project name, and its page number.

## Implementation Boundary

Changes belong primarily in `lib/generate-report.ts`, using the existing jsPDF and jsPDF-AutoTable dependencies. `computeProjectStats` remains the sole source of financial totals. Shared palette and layout helpers may be kept inside the report module; no new dependency or UI navigation change is needed.

`app/project/[id]/ProjectDetailClient.tsx` continues to supply the project data and optional period label unchanged. The PDF remains an A4 document generated in the browser.

## Error Handling and Layout

Existing report generation behavior remains unchanged. Long project names and descriptions must wrap or be constrained without overlapping adjacent content. Summary values must fit their cells. Section headings and tables must move to a new page when there is insufficient space. Empty transaction categories remain omitted.

## Verification

Run the existing automated tests, lint, and production build. Generate representative reports for a full project history and a filtered date range, including enough transactions to span multiple pages. Inspect the PDFs for correct totals, readable typography, aligned amounts, intact rows, consistent headers and footers, and no overflow or blank table artifacts.

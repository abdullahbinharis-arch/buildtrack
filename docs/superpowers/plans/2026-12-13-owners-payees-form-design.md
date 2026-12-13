# Owners, Payees, and Compact Forms Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add multi-owner payment attribution and subcontractor-aware vendor records while modernizing every project form without changing BuildTrack's financial behavior or familiar navigation.

**Architecture:** Add nullable relations to the existing Prisma models and a new ProjectOwner model. Centralize selection/validation rules in a pure TypeScript module, use those rules in forms and APIs, and preserve `computeProjectStats` unchanged. Extend the existing project, transaction, vendor, PDF, and Excel paths rather than creating parallel screens.

**Tech Stack:** Next.js 14 App Router, React 18, TypeScript, Prisma/PostgreSQL, Tailwind CSS, jsPDF/AutoTable, SheetJS, Node's built-in test runner.

## Global Constraints

- Preserve existing financial calculations, transaction categories, navigation locations, and historical data.
- New projects require at least one owner; legacy zero-owner projects continue accepting unassigned payments.
- Owner details are required name, optional phone, optional email. One owner is selected by default; multiple owners require an explicit payer.
- Vendor kinds are exactly `supplier`, `subcontractor`, and `both`; existing vendors default to `supplier`.
- Material/Misc accept supplier/both; Subcontractor Payments accept subcontractor/both. Narrowing a type must not clear old links.
- Linked owners cannot be deleted; all mutations retain audit logs.
- Additive migration only; production migration is a separate explicit step before deployment.
- No new dependencies. Prefix external commands with `rtk` per `AGENTS.md`.

---

### Task 1: Schema, Migration, and Shared Selection Rules

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/20261213020000_owners_payees/migration.sql`
- Create: `lib/owners-payees.ts`
- Create: `tests/owners-payees.test.ts`

**Interfaces:**
- Produces `OwnerOption`, `VendorOption`, `VendorKind`, `VendorUsage`, `initialOwnerId`, `ownerSelectionError`, `vendorSelectionError`, and `visibleVendors` for later tasks.

- [ ] **Step 1: Write failing pure-rule tests**

Create tests covering: new sole owner returns that ID; new multiple owners return an empty selection; editing preserves a null or existing owner ID; zero owners allow null; multiple owners reject null; unknown owners are rejected; supplier/both and subcontractor/both filtering; incompatible vendors return a readable error; `visibleVendors` appends the currently linked incompatible vendor exactly once.

```ts
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  initialOwnerId, ownerSelectionError, vendorSelectionError, visibleVendors,
} from '../lib/owners-payees.ts';

const owners = [{ id: 'o1', name: 'Asha' }, { id: 'o2', name: 'Joseph' }];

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
  assert.deepEqual(visibleVendors([...suppliers, ...workers, ...both], 'subcontractor').map(v => v.id), ['w', 'b']);
  assert.deepEqual(visibleVendors([...suppliers, ...workers], 'subcontractor', suppliers[0]).map(v => v.id), ['w', 's']);
  assert.equal(vendorSelectionError(suppliers[0], 'subcontractor'), 'Selected vendor cannot be used as a subcontractor');
  assert.equal(vendorSelectionError(both[0], 'subcontractor'), null);
  assert.equal(vendorSelectionError(null, 'material'), null);
});
```

Run `rtk node --test tests/owners-payees.test.ts`; expected RED because the module does not exist.

- [ ] **Step 2: Implement the exact pure contracts**

```ts
export type VendorKind = 'supplier' | 'subcontractor' | 'both';
export type VendorUsage = 'material' | 'misc' | 'subcontractor';
export interface OwnerOption { id: string; name: string }
export interface VendorOption { id: string; name: string; kind: VendorKind }

export function initialOwnerId(owners: OwnerOption[], current: string | null | undefined, editing: boolean): string {
  if (editing) return current ?? '';
  return owners.length === 1 ? owners[0].id : '';
}

export function ownerSelectionError(owners: OwnerOption[], ownerId: string | null | undefined): string | null {
  if (owners.length === 0) return null;
  if (ownerId && !owners.some(o => o.id === ownerId)) return 'Selected owner does not belong to this project';
  if (owners.length > 1 && !ownerId) return 'Select the owner who made this payment';
  return null;
}

export function vendorSelectionError(vendor: Pick<VendorOption, 'kind'> | null, usage: VendorUsage): string | null {
  if (!vendor || vendor.kind === 'both') return null;
  const allowed = usage === 'subcontractor' ? 'subcontractor' : 'supplier';
  return vendor.kind === allowed ? null : `Selected vendor cannot be used as ${usage === 'subcontractor' ? 'a subcontractor' : 'a supplier'}`;
}

export function visibleVendors(vendors: VendorOption[], usage: VendorUsage, current?: VendorOption | null): VendorOption[] {
  const allowed = vendors.filter(v => vendorSelectionError(v, usage) === null);
  if (current && !allowed.some(v => v.id === current.id)) allowed.push(current);
  return allowed;
}
```

Run the focused test; expected PASS.

- [ ] **Step 3: Add the additive Prisma schema and SQL migration**

Add `ProjectOwner` with UUID ID, project FK, required name, nullable phone/email, and created_at. Add `owners` to Project; nullable `owner_id`/relations to both owner payment models; `kind String @default("supplier")` and subcontractor back-relation to Vendor; nullable `vendor_id`/relation to SubcontractorPayment. Owner FK deletion is RESTRICT, project-owner deletion is CASCADE, and vendor FK deletion is SET NULL. Add indexes on every new FK.

The migration must only `CREATE TABLE ProjectOwner`, `ALTER TABLE` for new columns/defaults, and create foreign keys/indexes. Include no drops or rewrites of transaction amounts/dates. Run `rtk npx prisma validate && rtk npx prisma generate` and `rtk npm test`; expected PASS.

- [ ] **Step 4: Commit**

```bash
rtk git add prisma/schema.prisma prisma/migrations/20261213020000_owners_payees lib/owners-payees.ts tests/owners-payees.test.ts
rtk git commit -m "feat: add owner and payee data model"
```

### Task 2: Project Owner Management and Project Form

**Files:**
- Modify: `components/ProjectForm.tsx`, `app/DashboardClient.tsx`, `app/project/[id]/ProjectDetailClient.tsx`
- Modify: `app/api/projects/route.ts`, `app/api/projects/[id]/route.ts`, `app/project/[id]/page.tsx`
- Modify: `lib/fetch-client.ts`

**Interfaces:**
- `ProjectFormData` adds `owners: { id?: string; name: string; phone: string; email: string }[]`.
- Project reads produce `owners: ProjectOwnerRow[]`; archive-only updates omit `owners` and leave them untouched.

- [ ] **Step 1: Add mutation error propagation**

Add `apiMutation(input, init)` to `lib/fetch-client.ts`. It awaits `apiFetch`, parses an error JSON body when `!res.ok`, throws `Error(data.error || 'Request failed')`, and returns the successful response. Use it for project create/edit and subsequent changed mutation handlers. Do not change read requests or global fetch behavior.

- [ ] **Step 2: Implement atomic project create/edit APIs**

POST trims owners and rejects an empty list or blank name with 400. Create the project and nested owners in one Prisma call. PUT processes `owners` only when supplied: validate all IDs belong to the project; count links in both payment models; return 409 with `Owner "<name>" has linked payments and cannot be removed` before deletion; use `prisma.$transaction` for project fields, owner updates, additions, and removals. Include owners ordered by created_at and payment owner relations in reads. Preserve archive/unarchive behavior.

- [ ] **Step 3: Build the owner editor and restyled project panel**

ProjectForm exports its data types, initializes one blank owner for create and existing owners for edit, and renders name/phone/email rows with remove and Add another owner. It validates trimmed owner names, uses `apiMutation` through the parent, displays the caught error with `role="alert"`, disables the submit button while saving, and retains all values on failure. Use `rounded-lg border border-slate-200 bg-white`, compact header, a three-column project grid, owner subsection, and bottom-right actions. Dashboard and Edit Project pass the same typed payload; editing initial values includes owners.

- [ ] **Step 4: Verify and commit**

Run `rtk npm test && rtk npm run lint && rtk npm run build`. Exercise the component through a local dev render if available. Commit `feat: manage project owners in project form`.

### Task 3: Owner Attribution on Received and Direct Payments

**Files:**
- Modify: `components/PaymentForm.tsx`, `components/ExpenseForm.tsx`
- Modify: `app/project/[id]/ProjectDetailClient.tsx`, `app/project/[id]/page.tsx`
- Modify: owner-payment and owner-direct create/update routes under `app/api/projects/[id]/`

**Interfaces:**
- Payment/Expense form data add `owner_id?: string | null`; row types add `owner_id` and `owner: { id, name, phone?, email? } | null`.
- Forms accept `owners?: OwnerOption[]`; zero owners omit the selector.

- [ ] **Step 1: Add failing owner-rule integration assertions**

Extend `tests/owners-payees.test.ts` with the actual form-facing cases: new sole-owner default, new multi-owner blank required selection, edit preserving an unassigned legacy row, and a cross-project ID rejection. Run focused RED only if a missing rule is discovered; otherwise record that Task 1 already covers this contract.

- [ ] **Step 2: Add owner selectors and preserve edit state**

PaymentForm uses `initialOwnerId(owners, initial?.owner_id, Boolean(initial))`; ExpenseForm does the same for Owner Direct. Both submit `owner_id` when the selector is present, require a choice for multiple owners, and never rewrite an existing selection on fetch/re-render. Add catch-state error text with `role="alert"`; parents clear editing/form keys and show toasts only after successful `apiMutation` calls.

- [ ] **Step 3: Validate and persist owner relations**

Create/update routes validate finite positive amounts, valid dates, and `ownerSelectionError` against owners queried from `params.id`. Return 400 for invalid input. Updates use a compound project/id check or `updateMany` followed by a verified fetch so one project cannot modify another project's transaction. Include owner relations in GET/project reads. Add owner names to desktop columns and mobile cards for both payment categories; use `—` for legacy unassigned rows.

- [ ] **Step 4: Verify and commit**

Run `rtk npm test && rtk npm run lint && rtk npm run build`. Commit `feat: attribute owner payments to project owners`.

### Task 4: Vendor Types and Subcontractor Assignment

**Files:**
- Modify: `components/PaymentForm.tsx`, `app/project/[id]/ProjectDetailClient.tsx`, `app/project/[id]/page.tsx`
- Modify: subcontractor/material/misc create/update routes, `app/api/vendors/route.ts`, `app/api/vendors/[vid]/route.ts`
- Modify: `app/vendors/VendorsClient.tsx`

**Interfaces:**
- `Vendor` exposes `kind: VendorKind`; subcontractor form/rows expose `vendor_id` and `vendor`.
- `visibleVendors(vendors, usage, currentVendor)` supplies options and retains narrowed legacy links.

- [ ] **Step 1: Implement vendor APIs and directory editing**

POST and new PUT trim nonempty names and whitelist the three kinds. Add audit logs with the vendor kind. Vendor page adds Type to add/edit, type filter/column, edit action, and copy “Vendors & Subcontractors.” Totals use project IDs as set keys and project names only for display. Existing delete confirmation remains valid for all three transaction relations.

- [ ] **Step 2: Assign and validate subcontractors**

PaymentForm loads vendors in subcontractor mode, filters with `visibleVendors(..., 'subcontractor', initial?.vendor)`, and submits vendor_id. API routes validate amount/date/type and vendor compatibility, returning 400 for invalid references. Project reads/tables/mobile cards include the subcontractor name.

- [ ] **Step 3: Preserve links on paid/credit and partial updates**

Material/misc updates only change vendor_id when the property is present; do not rewrite omitted vendor_id to null. Update `handleMarkPaid()` to preserve the row's current vendor_id or use the partial-update contract. Apply supplier/both filtering in ExpenseForm and retain an incompatible currently linked vendor as a disabled legacy option. Add focused tests for the filtering/preservation helper and run the full suite.

- [ ] **Step 4: Verify and commit**

Run `rtk npm test && rtk npm run lint && rtk npm run build`. Commit `feat: manage subcontractors in vendor directory`.

### Task 5: Compact, Consistent Responsive Forms

**Files:**
- Modify: `components/PaymentForm.tsx`, `components/ExpenseForm.tsx`, `components/ProjectForm.tsx`
- Modify only if a shared compact variant is cleaner: `components/ui/Input.tsx`, `components/ui/Select.tsx`

**Interfaces:** Existing form props and submitted data remain unchanged.

- [ ] **Step 1: Apply a shared compact layout**

Use text-xs font-medium labels, 40 px desktop controls, 12 px gaps, white surfaces, and thin slate borders. Align Add/Update and Cancel with the bottom of fields on desktop. Use explicit responsive grids: date/amount/action for commission; date/amount/owner/action for received; date/amount/description/owner/action for direct; six fields/action for material and misc at wide breakpoints; date/amount/type/subcontractor/description/action for subcontractors. Below desktop, use two columns; on narrow mobile use one column with full-width actions.

- [ ] **Step 2: Remove nested-card weight without moving controls**

Replace form `glass-strong space-y-4` wrappers with a compact white panel or a bottom separator appropriate to the existing tab Card. Keep titles, totals, forms, and transaction tables in their current positions. Preserve 44 px touch targets on mobile, disabled Saving states, keyboard submission, and visible role=alert errors.

- [ ] **Step 3: Inspect and verify**

Run the app locally and inspect New Project plus every transaction form at desktop and mobile widths. Confirm no Add button sits alone on desktop and no input/action overflows. Run `rtk npm test && rtk npm run lint && rtk npm run build`. Commit `style: align and compact project transaction forms`.

### Task 6: Attribution in All Transactions

**Files:**
- Modify: `app/api/transactions/route.ts`
- Modify: `app/transactions/TransactionsClient.tsx`
- Modify: `app/project/[id]/ProjectDetailClient.tsx`

**Interfaces:**
- Every flattened transaction may expose `owner_id`, `owner_name`, `vendor_id`, and `attribution: string | null`; existing category, paid, project, and vendor_id fields remain compatible.

- [ ] **Step 1: Normalize API attribution**

Include owner/vendor relations in each Prisma query. Owner Payment and Owner Direct set attribution to owner name; Subcontractor/Material/Misc set attribution to vendor name; Commission uses null. Retain vendor_id for all three vendor-backed categories and include subcontractor vendor_id for vendor totals.

- [ ] **Step 2: Display and search attribution**

Add an Owner / Payee column and mobile-card line, using `—` when absent. Include attribution in the search haystack and update the placeholder to `Search description, project, owner, or payee`. Add the same common attribution to the project-level All Transactions table/cards without altering deep links or highlight behavior.

- [ ] **Step 3: Verify and commit**

Run `rtk npm test && rtk npm run lint && rtk npm run build`. Commit `feat: show owners and payees in transaction lists`.

### Task 7: PDF and Excel Attribution

**Files:**
- Modify: `lib/generate-report.ts`, `tests/generate-report.test.ts`
- Modify: `app/api/export/route.ts`
- Create for testable workbook construction: `lib/export-workbook.ts`
- Create: `tests/export-workbook.test.ts`

**Interfaces:**
- PDF row inputs accept optional owner/vendor names; workbook construction accepts complete export relations and returns `XLSX.WorkBook`.

- [ ] **Step 1: Add failing report/export tests**

Extend PDF fixtures with two owner payments from different owners and a linked subcontractor/material vendor. Assert names appear and heading/first-row/amount geometry tests still pass. Workbook tests inspect sheets by name and rows using `XLSX.utils.sheet_to_json`; assert existing `Haris`, `Joseph`, `Expense`, `Owner Direct`, `Misc`, and `Commission Payout` sheets remain, new `Owners` and `Vendors` sheets exist, and owner/vendor IDs and names are present. Run focused tests and record RED.

- [ ] **Step 2: Render PDF names without breaking pagination**

Use a dynamic attribution column label: Owner for owner payment tables, Payee for subcontractor/material/misc, and the existing blank/type behavior elsewhere. Update the AutoTable head, body, column widths, measured preflight widths, and amount column index together. Keep A4 margins and rowPageBreak avoid. Empty attribution renders an empty cell, not `[object Object]`.

- [ ] **Step 3: Build complete Excel backups**

Move workbook array/sheet construction into `lib/export-workbook.ts`; keep the route's filename and response headers. Add owner columns to Haris and Owner Direct, vendor columns to Joseph/Expense/Misc, and complete Owners/Vendors directory sheets with stable IDs and project association. Keep paid as `yes`/`credit`. The existing daily GitHub Action needs no change because `/api/export` remains XLSX.

- [ ] **Step 4: Verify and commit**

Run `rtk node --test tests/generate-report.test.ts tests/export-workbook.test.ts`, then `rtk npm test && rtk npm run lint && rtk npm run build`. Generate and visually inspect a PDF containing long owner/payee names. Commit `feat: include owners and payees in reports and backups`.

### Task 8: Migration, End-to-End Verification, and Deployment

**Files:**
- Apply: `prisma/migrations/20261213020000_owners_payees/migration.sql` to production
- Modify only for reproduced defects discovered during verification

**Interfaces:** The public UI and `/api/export` remain stable; production data gains only the new records/columns.

- [ ] **Step 1: Record safe pre-migration counts**

Using the approved production connection without printing credentials, record counts for projects, every transaction table, vendors, and each financial sum. Confirm the new table/columns do not yet exist. Do not run a destructive reset or baseline over existing migration history.

- [ ] **Step 2: Apply and verify the additive migration**

Run `psql` with `ON_ERROR_STOP=1` against the production connection and the migration file. Record the same counts/sums afterward and require equality. Confirm existing vendors are `supplier`, new FKs are nullable, owner deletion is restricted, and project deletion still cascades correctly using a temporary transaction that is rolled back.

- [ ] **Step 3: Exercise real user flows**

Run the application against the migrated database. Create a temporary multi-owner project; verify sole-owner default in a separate temporary project; record/edit owner and owner-direct payments; add supplier and subcontractor contacts; assign material, misc, and subcontractor transactions; verify credit/paid totals, mark-paid vendor preservation, attribution search, PDF text, and Excel sheets. Test linked-owner deletion returns 409 and invalid/cross-project references return 400. Delete only the temporary test projects afterward and confirm their transactions are removed. Inspect all changed forms at desktop and mobile widths.

- [ ] **Step 4: Final verification and deployment**

Run `rtk npm test && rtk npm run lint && rtk npm run build` on merged main. Push main, wait for the Vercel production deployment to be Ready, and verify `/login`, `/`, `/vendors`, and a project page return 200 with authorized access where required. Perform a final deployed report/export smoke test if browser/API credentials are available; otherwise explicitly distinguish local real-flow verification from deployed HTTP verification.

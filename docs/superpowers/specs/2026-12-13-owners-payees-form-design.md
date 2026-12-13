# Owners, Payees, and Compact Project Forms Design

## Goal

Add reliable multi-owner payment attribution, support subcontractors in the existing vendor directory, and bring New Project and every project transaction form into BuildTrack's compact slate-and-white accounting design. Preserve existing financial calculations, transaction categories, navigation locations, and historical data.

## Data Model and API

Add a `ProjectOwner` record belonging to `Project` with `id`, `project_id`, required `name`, optional `phone`, optional `email`, and `created_at`. Add nullable owner foreign keys to `OwnerPayment` and `OwnerDirectPayment`. Existing rows remain unassigned. New projects require at least one owner; existing projects with no owners can continue accepting unassigned payments until owners are added.

Add a `kind` field to `Vendor` with exactly `supplier`, `subcontractor`, or `both`, defaulting existing records to `supplier`. Add a nullable vendor foreign key to `SubcontractorPayment`. Deleting a vendor keeps transactions but clears their vendor link. Linked owners cannot be deleted through the application; removing them must not erase historical attribution.

Project create/edit accepts owner rows. Editing supports adding owners, changing details, and removing only owners with no linked payments. Project reads include owners and payer/payee relations. Owner payment and owner-direct create/update accept `owner_id`; subcontractor create/update accepts `vendor_id`.

APIs validate positive amounts and dates, ownership of owner IDs by the current project, and vendor compatibility: material/miscellaneous expenses accept `supplier` or `both`; subcontractor payments accept `subcontractor` or `both`. When a project has one owner, the UI selects them by default. When it has multiple, the payer is required. Existing zero-owner projects may save with a null payer. All mutations retain audit logging.

## Project and Owner Experience

New Project and Edit Project use a flat bordered white panel, compact heading and description, and the existing project fields. An Owners / Investors subsection contains one compact row per owner with name, phone, email, and remove action, plus Add another owner. At least one valid owner name is required when creating a project. Actions use the existing primary/outline styling, aligned at the bottom-right on desktop and accessibly stacked on narrow screens.

Payment Received and Owner Direct Payments include an Owner selector. It defaults to the sole owner, presents a placeholder choice for multiple owners, and is omitted for legacy projects with no owners. Payment and owner-direct tables display the owner. Subcontractor Payments includes a Subcontractor selector alongside Labour / Labour+Material and Description. Material and Misc retain their vendor selectors with the newly filtered directory.

Owner and payee names also appear in All Transactions and generated PDF reports. Excel exports/backups include owner records and the new owner/vendor associations so the added data is recoverable.

## Shared Vendor Directory

Keep the existing Vendors page and navigation location. Its title and copy identify vendors and subcontractors. Add/edit forms provide name and Type (`Supplier`, `Subcontractor`, `Both`), and the list provides a type filter and Type column. Vendor totals and project usage include linked material, miscellaneous, and subcontractor payments. No separate subcontractor page or duplicate contact model is introduced.

## Compact Transaction Forms

PaymentForm and ExpenseForm share the same label sizing, input height, spacing, and action alignment. On desktop, fields and the Add/Update button align on one row whenever the active fields fit. On smaller screens, fields wrap into orderly two-column rows and buttons remain aligned with the final row; mobile may use full-width actions.

- Payment Received: Date, Amount, Owner when available, Add/Update.
- Owner Direct: Date, Amount, Description, Owner when available, Add/Update.
- Subcontractor: Date, Amount, Type, Subcontractor, Description, Add/Update.
- Material/Misc: Date, Amount, Description, Vendor, Paid/Credit control, Add/Update.
- Commission: Date, Amount, Add/Update.

Forms use thin borders and white surfaces rather than a heavy nested-card treatment. Existing form placement, tabs, tables, edit/cancel behavior, save states, and validation messages remain intact.

## Error Handling

Reject invalid or cross-project owner/vendor references with HTTP 400 and a readable message. Return HTTP 409 when attempting to remove an owner with linked payments. Do not silently clear an owner selection when editing. A failed save retains entered values and re-enables the submit button. Vendor type changes must not invalidate existing transaction links; if a type is narrowed, existing links remain readable, while new selections obey the type filter.

## Verification

Use an additive Prisma migration and verify existing production rows and totals before and after it. Add tests for sole-owner default selection, multi-owner requirements, zero-owner legacy behavior, owner/vendor API validation, project owner deletion protection, vendor filtering, unchanged `computeProjectStats` results, and export/report attribution.

Run the complete test suite, standard lint, and production build. Exercise creating/editing a multi-owner project, recording and editing both owner payment types, assigning a subcontractor, adding paid/credit supplier bills, and checking All Transactions, PDF, and Excel output. Inspect desktop and mobile layouts for aligned actions, wrapped fields, and no overflow. Deploy only after the migration and verification succeed.

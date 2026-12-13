import * as XLSX from 'xlsx';

interface ProjectRelation {
  name: string;
}

interface OwnerRelation {
  id: string;
  name: string;
}

interface VendorRelation {
  id: string;
  name: string;
}

interface ExportTransaction {
  id: string;
  project_id: string;
  project: ProjectRelation;
  date: Date | string;
  amount: number;
  description?: string | null;
}

interface OwnerTransaction extends ExportTransaction {
  owner_id: string | null;
  owner: OwnerRelation | null;
}

interface VendorTransaction extends ExportTransaction {
  vendor_id: string | null;
  vendor: VendorRelation | null;
}

interface PaidVendorTransaction extends VendorTransaction {
  paid: boolean;
}

interface SubcontractorTransaction extends VendorTransaction {
  type: string;
}

interface ExportOwner extends OwnerRelation {
  project_id: string;
  project: ProjectRelation;
  phone: string | null;
  email: string | null;
  created_at: Date | string;
}

interface ExportVendor extends VendorRelation {
  kind: string;
  created_at: Date | string;
}

export interface ExportWorkbookData {
  ownerPayments: OwnerTransaction[];
  subcontractorPayments: SubcontractorTransaction[];
  materialExpenses: PaidVendorTransaction[];
  ownerDirectPayments: OwnerTransaction[];
  miscellaneousExpenses: PaidVendorTransaction[];
  commissionPayouts: ExportTransaction[];
  owners: ExportOwner[];
  vendors: ExportVendor[];
}

function formatDate(value: Date | string): string {
  return (value instanceof Date ? value : new Date(value)).toISOString().split('T')[0];
}

function transactionColumns(transaction: ExportTransaction): (string | number)[] {
  return [
    transaction.id,
    transaction.project_id,
    transaction.project.name,
    formatDate(transaction.date),
    transaction.amount,
  ];
}

export function buildExportWorkbook(data: ExportWorkbookData): XLSX.WorkBook {
  const haris = [
    ['id', 'project_id', 'project_name', 'date', 'amount', 'owner_id', 'owner_name'],
    ...data.ownerPayments.map((payment) => [
      ...transactionColumns(payment),
      payment.owner_id || '',
      payment.owner?.name || '',
    ]),
  ];

  const joseph = [
    ['id', 'project_id', 'project_name', 'date', 'amount', 'type', 'description', 'vendor_id', 'vendor_name'],
    ...data.subcontractorPayments.map((payment) => [
      ...transactionColumns(payment),
      payment.type,
      payment.description || '',
      payment.vendor_id || '',
      payment.vendor?.name || '',
    ]),
  ];

  const expense = [
    ['id', 'project_id', 'project_name', 'date', 'amount', 'description', 'paid', 'vendor_id', 'vendor_name'],
    ...data.materialExpenses.map((expense) => [
      ...transactionColumns(expense),
      expense.description || '',
      expense.paid ? 'yes' : 'credit',
      expense.vendor_id || '',
      expense.vendor?.name || '',
    ]),
  ];

  const ownerDirect = [
    ['id', 'project_id', 'project_name', 'date', 'amount', 'description', 'owner_id', 'owner_name'],
    ...data.ownerDirectPayments.map((payment) => [
      ...transactionColumns(payment),
      payment.description || '',
      payment.owner_id || '',
      payment.owner?.name || '',
    ]),
  ];

  const misc = [
    ['id', 'project_id', 'project_name', 'date', 'amount', 'description', 'paid', 'vendor_id', 'vendor_name'],
    ...data.miscellaneousExpenses.map((expense) => [
      ...transactionColumns(expense),
      expense.description || '',
      expense.paid ? 'yes' : 'credit',
      expense.vendor_id || '',
      expense.vendor?.name || '',
    ]),
  ];

  const commission = [
    ['id', 'project_id', 'project_name', 'date', 'amount', 'description'],
    ...data.commissionPayouts.map((payment) => [
      ...transactionColumns(payment),
      payment.description || '',
    ]),
  ];

  const ownerRows = [
    ['id', 'project_id', 'project_name', 'name', 'phone', 'email', 'created_at'],
    ...data.owners.map((owner) => [
      owner.id,
      owner.project_id,
      owner.project.name,
      owner.name,
      owner.phone || '',
      owner.email || '',
      formatDate(owner.created_at),
    ]),
  ];

  const vendorProjects = new Map<string, Map<string, string>>();
  const transactions: VendorTransaction[] = [
    ...data.subcontractorPayments,
    ...data.materialExpenses,
    ...data.miscellaneousExpenses,
  ];
  for (const transaction of transactions) {
    if (!transaction.vendor_id) continue;
    const projects = vendorProjects.get(transaction.vendor_id) ?? new Map<string, string>();
    projects.set(transaction.project_id, transaction.project.name);
    vendorProjects.set(transaction.vendor_id, projects);
  }

  const vendorRows = [
    ['id', 'name', 'kind', 'created_at', 'project_ids', 'project_names'],
    ...data.vendors.map((vendor) => {
      const projects = Array.from(vendorProjects.get(vendor.id)?.entries() ?? []);
      return [
        vendor.id,
        vendor.name,
        vendor.kind,
        formatDate(vendor.created_at),
        JSON.stringify(projects.map(([id]) => id)),
        JSON.stringify(projects.map(([, name]) => name)),
      ];
    }),
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(haris), 'Haris');
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(joseph), 'Joseph');
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(expense), 'Expense');
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(ownerDirect), 'Owner Direct');
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(misc), 'Misc');
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(commission), 'Commission Payout');
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(ownerRows), 'Owners');
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(vendorRows), 'Vendors');
  return workbook;
}

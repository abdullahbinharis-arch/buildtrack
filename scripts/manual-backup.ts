import fs from 'fs';
import path from 'path';
import * as XLSX from 'xlsx';
import { prisma } from '../lib/prisma';
import { buildExportWorkbook } from '../lib/export-workbook';

async function main() {
  const ownerPayments = await prisma.ownerPayment.findMany({ include: { project: true, owner: true }, orderBy: { date: 'desc' } });
  const subcontractorPayments = await prisma.subcontractorPayment.findMany({ include: { project: true, vendor: true }, orderBy: { date: 'desc' } });
  const materialExpenses = await prisma.materialExpense.findMany({ include: { project: true, vendor: true }, orderBy: { date: 'desc' } });
  const ownerDirectPayments = await prisma.ownerDirectPayment.findMany({ include: { project: true, owner: true }, orderBy: { date: 'desc' } });
  const commissionPayouts = await prisma.commissionPayout.findMany({ include: { project: true }, orderBy: { date: 'desc' } });
  const miscellaneousExpenses = await prisma.miscellaneousExpense.findMany({ include: { project: true, vendor: true }, orderBy: { date: 'desc' } });
  const owners = await prisma.projectOwner.findMany({ include: { project: true }, orderBy: { created_at: 'asc' } });
  const vendors = await prisma.vendor.findMany({ orderBy: { created_at: 'asc' } });

  const workbook = buildExportWorkbook({
    ownerPayments,
    subcontractorPayments,
    materialExpenses,
    ownerDirectPayments,
    miscellaneousExpenses,
    commissionPayouts,
    owners,
    vendors,
  });
  const buf = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

  const dir = path.join(process.cwd(), 'data', 'backup');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `BuildTrack_Backup_${new Date().toISOString().replace(/[:.]/g, '-')}.xlsx`);
  fs.writeFileSync(file, buf);
  console.log(`Backup written: ${file} (${buf.length} bytes)`);

  const check = XLSX.read(fs.readFileSync(file));
  console.log('Sheets:', check.SheetNames.join(', '));
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());

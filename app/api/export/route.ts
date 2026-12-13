import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { buildExportWorkbook } from '@/lib/export-workbook';
import * as XLSX from 'xlsx';

export async function GET() {
  try {
    const ownerPayments = await prisma.ownerPayment.findMany({
      include: { project: true, owner: true },
      orderBy: { date: 'desc' },
    });
    const subcontractorPayments = await prisma.subcontractorPayment.findMany({
      include: { project: true, vendor: true },
      orderBy: { date: 'desc' },
    });
    const materialExpenses = await prisma.materialExpense.findMany({
      include: { project: true, vendor: true },
      orderBy: { date: 'desc' },
    });
    const ownerDirectPayments = await prisma.ownerDirectPayment.findMany({
      include: { project: true, owner: true },
      orderBy: { date: 'desc' },
    });
    const commissionPayouts = await prisma.commissionPayout.findMany({
      include: { project: true },
      orderBy: { date: 'desc' },
    });
    const miscellaneousExpenses = await prisma.miscellaneousExpense.findMany({
      include: { project: true, vendor: true },
      orderBy: { date: 'desc' },
    });
    const owners = await prisma.projectOwner.findMany({
      include: { project: true },
      orderBy: { created_at: 'asc' },
    });
    const vendors = await prisma.vendor.findMany({
      orderBy: { created_at: 'asc' },
    });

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

    return new NextResponse(buf, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="BuildTrack_Backup_${new Date().toISOString().split('T')[0]}.xlsx"`,
      },
    });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

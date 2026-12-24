import { prisma } from '../lib/prisma';

const VENDORS: { name: string; kind: string }[] = [
  { name: 'Joseph', kind: 'subcontractor' },
  { name: 'Sothish Painter', kind: 'subcontractor' },
  { name: 'Roshan', kind: 'subcontractor' },
  { name: 'Azeez Tiles', kind: 'subcontractor' },
  { name: 'Hitachi Land Cleaning', kind: 'subcontractor' },
  { name: 'Water Well', kind: 'subcontractor' },
  { name: 'Shinu Joy', kind: 'subcontractor' },
  { name: 'Kuriyil Stores', kind: 'supplier' },
  { name: 'KVP Steel Company', kind: 'supplier' },
  { name: 'Navas', kind: 'supplier' },
  { name: 'Ideal Trade Center', kind: 'supplier' },
  { name: 'Madassery Agencies', kind: 'supplier' },
  { name: 'Traders United', kind: 'supplier' },
  { name: 'Megha Agencies', kind: 'supplier' },
  { name: 'KSEB', kind: 'supplier' },
  { name: 'Madhav Hardware', kind: 'supplier' },
];

// Ordered: first match wins. Hitachi must be checked before Joseph ("Hitachi c/o joseph").
const RULES: { re: RegExp; vendor: string }[] = [
  { re: /hitachi/i, vendor: 'Hitachi Land Cleaning' },
  { re: /^joseph\b/i, vendor: 'Joseph' },
  { re: /^by joseph\b/i, vendor: 'Joseph' },
  { re: /^sothish\b/i, vendor: 'Sothish Painter' },
  { re: /^jyothish\b/i, vendor: 'Sothish Painter' },
  { re: /^roshan\b/i, vendor: 'Roshan' },
  { re: /azeez/i, vendor: 'Azeez Tiles' },
  { re: /^water well$/i, vendor: 'Water Well' },
  { re: /shinu/i, vendor: 'Shinu Joy' },
  { re: /kuriyil/i, vendor: 'Kuriyil Stores' },
  { re: /^navas\b/i, vendor: 'Navas' },
  { re: /ideal/i, vendor: 'Ideal Trade Center' },
  { re: /kvp/i, vendor: 'KVP Steel Company' },
  { re: /traders united/i, vendor: 'Traders United' },
  { re: /madassery/i, vendor: 'Madassery Agencies' },
  { re: /megha/i, vendor: 'Megha Agencies' },
  { re: /^kseb$/i, vendor: 'KSEB' },
  { re: /madhav/i, vendor: 'Madhav Hardware' },
];

function firstSegment(description: string | null): string {
  return (description ?? '').split(' — ')[0].trim();
}

async function main() {
  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.vendor.findMany();
    const byName = new Map(existing.map((v) => [v.name.toLowerCase(), v]));
    const created: string[] = [];
    const reused: string[] = [];

    for (const v of VENDORS) {
      if (!byName.has(v.name.toLowerCase())) {
        const row = await tx.vendor.create({ data: v });
        byName.set(v.name.toLowerCase(), row);
        created.push(v.name);
        await tx.auditLog.create({
          data: { actor: 'Admin (setup)', action: 'create', entity: 'vendor', entity_id: row.id, summary: `Added vendor "${row.name}" (${row.kind})` },
        });
      } else {
        reused.push(v.name);
      }
    }

    const activeProjects = await tx.project.findMany({ where: { archived: false }, select: { id: true } });
    const activeIds = activeProjects.map((p) => p.id);

    const linkCounts = new Map<string, number>();
    type LinkedRow = { id: string; description: string | null };
    type LinkDelegate = {
      findMany(args: { where: { vendor_id: null; project_id: { in: string[] } }; select: { id: true; description: true } }): Promise<LinkedRow[]>;
      update(args: { where: { id: string }; data: { vendor_id: string } }): Promise<unknown>;
    };
    const link = async (table: 'materialExpense' | 'miscellaneousExpense' | 'subcontractorPayment') => {
      const delegate = tx[table] as unknown as LinkDelegate;
      const rows = await delegate.findMany({
        where: { vendor_id: null, project_id: { in: activeIds } },
        select: { id: true, description: true },
      });
      for (const row of rows) {
        const seg = firstSegment(row.description);
        if (!seg) continue;
        const rule = RULES.find((r) => r.re.test(seg));
        if (!rule) continue;
        const vendor = byName.get(rule.vendor.toLowerCase());
        if (!vendor) continue;
        await delegate.update({ where: { id: row.id }, data: { vendor_id: vendor.id } });
        linkCounts.set(rule.vendor, (linkCounts.get(rule.vendor) ?? 0) + 1);
      }
    };

    await link('materialExpense');
    await link('miscellaneousExpense');
    await link('subcontractorPayment');

    const totalLinked = Array.from(linkCounts.values()).reduce((a, b) => a + b, 0);
    await tx.auditLog.create({
      data: {
        actor: 'Admin (setup)', action: 'update', entity: 'vendor', entity_id: null,
        summary: `Backfilled vendor links: created ${created.length} vendors, linked ${totalLinked} transactions across active projects`,
      },
    });

    return { created, reused, linkCounts, totalLinked };
  }, { timeout: 120000 });

  console.log('Vendors created:', result.created.join(', ') || '(none)');
  console.log('Vendors reused (already existed):', result.reused.join(', ') || '(none)');
  console.log('Transactions linked:');
  for (const [name, count] of Array.from(result.linkCounts.entries()).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${name}: ${count}`);
  }
  console.log('Total linked:', result.totalLinked);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());

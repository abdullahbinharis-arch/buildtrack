import VendorsClient from './VendorsClient';

export const dynamic = 'force-dynamic';

export default function VendorsPage() {
  return (
    <div className="relative min-h-screen bg-slate-50">
      <main className="page-container animate-fade-in">
        <VendorsClient />
      </main>
    </div>
  );
}

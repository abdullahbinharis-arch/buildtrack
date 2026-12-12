import LiabilitiesClient from './LiabilitiesClient';

export const dynamic = 'force-dynamic';

export default function LiabilitiesPage() {
  return (
    <div className="relative min-h-screen bg-slate-50">
      <main className="page-container animate-fade-in">
        <LiabilitiesClient />
      </main>
    </div>
  );
}

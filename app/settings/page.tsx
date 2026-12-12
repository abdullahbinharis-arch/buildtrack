import SettingsClient from './SettingsClient';

export const dynamic = 'force-dynamic';

export default function SettingsPage() {
  return (
    <div className="relative min-h-screen bg-slate-50">
      <main className="page-container animate-fade-in">
        <SettingsClient />
      </main>
    </div>
  );
}

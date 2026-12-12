import TransactionsClient from './TransactionsClient';

export const dynamic = 'force-dynamic';

export default function TransactionsPage() {
  return (
    <div className="relative min-h-screen bg-slate-50">
      <main className="page-container animate-fade-in">
        <TransactionsClient />
      </main>
    </div>
  );
}

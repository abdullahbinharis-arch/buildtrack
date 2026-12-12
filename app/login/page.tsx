'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { HardHat, ShieldAlert, UserRound } from 'lucide-react';

interface PersonOption {
  id: string;
  name: string;
  role: string;
}

export default function LoginPage() {
  const [key, setKey] = useState('');
  const [error, setError] = useState('');
  const router = useRouter();

  const [people, setPeople] = useState<PersonOption[]>([]);
  const [personId, setPersonId] = useState('');
  const [pin, setPin] = useState('');
  const [step, setStep] = useState<'key' | 'person'>('key');
  const [busy, setBusy] = useState(false);

  const handleKeySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!key.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/projects', { headers: { 'x-api-key': key.trim() } });
      if (!res.ok) {
        setError('Invalid key');
        return;
      }
      sessionStorage.setItem('buildtrack_key', key.trim());

      // If people are configured, ask who is logging in so changes are attributed
      const peopleRes = await fetch('/api/people', { headers: { 'x-api-key': key.trim() } });
      const list = await peopleRes.json();
      if (Array.isArray(list) && list.length > 0) {
        setPeople(list);
        setStep('person');
      } else {
        router.push('/');
      }
    } catch {
      setError('Connection failed');
    } finally {
      setBusy(false);
    }
  };

  const handlePersonSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!personId || !pin.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/people/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': key.trim() },
        body: JSON.stringify({ personId, pin: pin.trim() }),
      });
      if (!res.ok) {
        setError('Wrong PIN');
        return;
      }
      const person = await res.json();
      sessionStorage.setItem('buildtrack_person', person.name);
      sessionStorage.setItem('buildtrack_role', person.role);
      router.push('/');
    } catch {
      setError('Connection failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <form
        onSubmit={step === 'key' ? handleKeySubmit : handlePersonSubmit}
        className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-sm ring-1 ring-slate-200/80"
      >
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white">
            <HardHat className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-semibold text-slate-900">BuildTrack</h1>
          <p className="mt-1 text-sm text-slate-500">
            {step === 'key' ? 'Enter access key to continue' : 'Select your name and enter your PIN'}
          </p>
        </div>

        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        {step === 'key' ? (
          <>
            <input
              type="password"
              value={key}
              onChange={(e) => { setKey(e.target.value); setError(''); }}
              placeholder="Enter API key"
              className="mb-4 w-full rounded-md border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-400"
              autoFocus
            />
            <button
              type="submit"
              disabled={!key.trim() || busy}
              className="w-full rounded-md bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-700 disabled:opacity-50"
            >
              {busy ? 'Checking…' : 'Continue'}
            </button>
          </>
        ) : (
          <>
            <div className="mb-4">
              <label htmlFor="login-person" className="mb-1.5 block text-sm font-medium text-slate-700">Your name</label>
              <select
                id="login-person"
                value={personId}
                onChange={(e) => { setPersonId(e.target.value); setError(''); }}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-400"
                required
              >
                <option value="">— Select —</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}{p.role === 'admin' ? ' (Admin)' : ''}</option>
                ))}
              </select>
            </div>
            <div className="mb-4">
              <label htmlFor="login-pin" className="mb-1.5 block text-sm font-medium text-slate-700">PIN</label>
              <div className="relative">
                <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-pin"
                  type="password"
                  inputMode="numeric"
                  value={pin}
                  onChange={(e) => { setPin(e.target.value); setError(''); }}
                  placeholder="Your PIN"
                  className="w-full rounded-md border border-slate-300 bg-white py-2.5 pl-9 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-400"
                  autoFocus
                  required
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={!personId || !pin.trim() || busy}
              className="w-full rounded-md bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-700 disabled:opacity-50"
            >
              {busy ? 'Checking…' : 'Sign in'}
            </button>
            <button
              type="button"
              onClick={() => { setStep('key'); setError(''); setPin(''); }}
              className="mt-3 w-full text-center text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              Back to access key
            </button>
          </>
        )}
      </form>
    </div>
  );
}

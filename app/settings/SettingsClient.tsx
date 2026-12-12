'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { DataTable } from '@/components/DataTable';
import { Card, CardTitle, CardDescription } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { DeleteConfirm } from '@/components/DeleteConfirm';
import { Toast } from '@/components/ui/Toast';
import { apiFetch } from '@/lib/fetch-client';
import { ArrowLeft, Plus, ShieldCheck, History } from 'lucide-react';

interface Person {
  id: string;
  name: string;
  role: string;
}

interface AuditEntry {
  id: string;
  actor: string;
  action: string;
  entity: string;
  summary: string;
  created_at: string;
}

export default function SettingsClient() {
  const router = useRouter();
  const [people, setPeople] = useState<Person[]>([]);
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [role, setRole] = useState('staff');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<Person | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [adminAuthed, setAdminAuthed] = useState(false);
  const [adminId, setAdminId] = useState('');
  const [adminPin, setAdminPin] = useState('');
  const [adminError, setAdminError] = useState(false);
  const [logs, setLogs] = useState<AuditEntry[]>([]);

  const fetchPeople = () => {
    apiFetch('/api/people')
      .then((r) => r.json())
      .then((data) => { if (Array.isArray(data)) setPeople(data); })
      .catch(() => {});
  };

  useEffect(() => {
    fetchPeople();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !pin.trim() || saving) return;
    setSaving(true);
    try {
      await apiFetch('/api/people', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), pin: pin.trim(), role }),
      });
      setName('');
      setPin('');
      setRole('staff');
      setToast('Person added');
      fetchPeople();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    await apiFetch(`/api/people/${deleting.id}`, { method: 'DELETE' });
    setDeleting(null);
    setToast('Person removed');
    fetchPeople();
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(false);
    const res = await apiFetch('/api/audit', {
      headers: { 'x-admin-id': adminId, 'x-admin-pin': adminPin },
    });
    if (res.ok) {
      const data = await res.json();
      setLogs(Array.isArray(data) ? data : []);
      setAdminAuthed(true);
    } else {
      setAdminError(true);
    }
  };

  return (
    <>
      <div className="mb-3 flex items-center gap-1">
        <button
          onClick={() => router.push('/')}
          className="flex min-h-[44px] items-center gap-1.5 pl-0 text-sm font-medium text-slate-500 transition-colors hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
      </div>

      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Settings</h1>
        <p className="text-xs text-slate-500">Manage who uses BuildTrack and review the activity log</p>
      </div>

      {/* People */}
      <Card className="mt-5">
        <CardTitle>People</CardTitle>
        <CardDescription>Each person picks their name and PIN at login, so every change is recorded against them.</CardDescription>
        <form onSubmit={handleAdd} className="mt-4 grid gap-3 sm:grid-cols-4">
          <Input label="Name" placeholder="e.g. Haris" value={name} onChange={(e) => setName(e.target.value)} required />
          <Input label="PIN" placeholder="4-digit PIN" value={pin} onChange={(e) => setPin(e.target.value)} required />
          <Select label="Role" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="staff">Staff</option>
            <option value="admin">Admin</option>
          </Select>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={saving}
              className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-slate-700 disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              {saving ? 'Adding…' : 'Add Person'}
            </button>
          </div>
        </form>
      </Card>

      <Card className="mt-4 overflow-hidden p-0">
        <div className="p-4 sm:p-5">
          <DataTable
            columns={[
              { key: 'name', label: 'Name' },
              {
                key: 'role',
                label: 'Role',
                render: (p) => (
                  <span className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-medium ring-1 ${p.role === 'admin' ? 'bg-slate-900 text-white ring-slate-900' : 'bg-slate-100 text-slate-600 ring-slate-200'}`}>
                    {p.role === 'admin' ? 'Admin' : 'Staff'}
                  </span>
                ),
              },
            ]}
            rows={people}
            onDelete={(p) => setDeleting(p)}
          />
          {people.length === 0 && (
            <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
              <p className="text-sm font-medium text-slate-900">No people yet</p>
              <p className="mt-1 text-xs text-slate-500">Add yourself as Admin first, then your staff. The login screen will ask for name + PIN once people exist.</p>
            </div>
          )}
        </div>
      </Card>

      {/* Activity log — admin only */}
      <Card className="mt-6">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-slate-400" />
          <CardTitle>Activity Log</CardTitle>
        </div>
        <CardDescription>Who added, edited, or deleted what. Only admins can see this.</CardDescription>

        {!adminAuthed ? (
          <form onSubmit={handleAdminLogin} className="mt-4 max-w-sm space-y-3">
            <Select label="Your admin account" value={adminId} onChange={(e) => setAdminId(e.target.value)} required>
              <option value="">— Select —</option>
              {people.filter((p) => p.role === 'admin').map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </Select>
            <Input label="Your PIN" type="password" value={adminPin} onChange={(e) => setAdminPin(e.target.value)} required />
            {adminError && <p className="text-xs text-rose-600">Wrong admin account or PIN.</p>}
            <button
              type="submit"
              className="flex min-h-[40px] items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-slate-700"
            >
              <ShieldCheck className="h-4 w-4" />
              View Activity
            </button>
          </form>
        ) : (
          <div className="mt-4 space-y-2">
            {logs.length === 0 && (
              <p className="text-sm text-slate-500">No activity recorded yet. Actions from now on will appear here.</p>
            )}
            {logs.map((l) => (
              <div key={l.id} className="flex items-start justify-between gap-3 rounded-md border border-slate-100 bg-slate-50 px-3 py-2">
                <div className="min-w-0">
                  <p className="text-sm text-slate-800">{l.summary}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    <span className="font-medium text-slate-700">{l.actor}</span> · {l.action} · {l.entity}
                  </p>
                </div>
                <span className="shrink-0 text-xs tabular-nums text-slate-400">
                  {new Date(l.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>

      {toast && <Toast message={toast} onDone={() => setToast(null)} />}
      {deleting && (
        <DeleteConfirm
          title={`Remove ${deleting.name}? They will no longer be able to log in.`}
          onConfirm={handleDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </>
  );
}

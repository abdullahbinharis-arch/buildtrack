import { useState } from 'react';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { HardHat, Plus, Trash2 } from 'lucide-react';

export interface ProjectOwnerFormRow {
  id?: string;
  name: string;
  phone: string;
  email: string;
}

export interface ProjectFormData {
  name: string;
  estimated_value: number;
  commission_rate: number;
  owners: ProjectOwnerFormRow[];
}

export interface ProjectFormProps {
  onSubmit: (data: ProjectFormData) => Promise<void>;
  onCancel?: () => void;
  initial?: Partial<ProjectFormData>;
  submitLabel?: string;
}

export function ProjectForm({ onSubmit, onCancel, initial, submitLabel = 'Create' }: ProjectFormProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [estimatedValue, setEstimatedValue] = useState(
    initial?.estimated_value !== undefined ? String(initial.estimated_value) : ''
  );
  const [commissionRate, setCommissionRate] = useState(
    initial?.commission_rate !== undefined ? String(initial.commission_rate) : '10'
  );
  const [owners, setOwners] = useState<ProjectOwnerFormRow[]>(() =>
    initial?.owners
      ? initial.owners.map((owner) => ({ ...owner }))
      : [{ name: '', phone: '', email: '' }]
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateOwner = (index: number, field: 'name' | 'phone' | 'email', value: string) => {
    setOwners((current) => current.map((owner, i) => i === index ? { ...owner, [field]: value } : owner));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedOwners = owners.map((owner) => ({
      ...owner,
      name: owner.name.trim(),
      phone: owner.phone.trim(),
      email: owner.email.trim(),
    }));
    if (!initial && trimmedOwners.length === 0) {
      setError('At least one owner is required');
      return;
    }
    if (trimmedOwners.some((owner) => !owner.name)) {
      setError('Owner name is required');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        name,
        estimated_value: Number(estimatedValue),
        commission_rate: Number(commissionRate),
        owners: trimmedOwners,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex items-center gap-2.5">
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-slate-100 text-slate-600 ring-1 ring-slate-200">
          <HardHat className="h-4 w-4" />
        </div>
        <div>
          <h3 className="text-base font-semibold text-slate-900">{initial ? 'Edit Project' : 'New Project'}</h3>
          <p className="text-xs text-slate-500">Project details and the people who fund it</p>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Input compact label="Project name" placeholder="e.g., Kaloor Site" value={name} onChange={(e) => setName(e.target.value)} required />
        <Input compact type="number" label="Contract value" placeholder="Contract value" value={estimatedValue} onChange={(e) => setEstimatedValue(e.target.value)} required />
        <Input compact type="number" step="0.01" label="Commission rate (%)" placeholder="10" value={commissionRate} onChange={(e) => setCommissionRate(e.target.value)} required />
      </div>

      <section className="border-t border-slate-200 pt-4" aria-labelledby="project-owners-heading">
        <div className="mb-3">
          <h4 id="project-owners-heading" className="text-sm font-semibold text-slate-900">Owners / Investors</h4>
          <p className="text-xs text-slate-500">Add the people who can make or receive project payments.</p>
        </div>
        <div className="space-y-3">
          {owners.map((owner, index) => (
            <div
              key={owner.id ?? `new-owner-${index}`}
              className="grid gap-3 border-b border-slate-100 pb-3 last:border-0 last:pb-0 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end"
            >
              <Input
                compact
                label={`Owner ${index + 1} name`}
                value={owner.name}
                onChange={(e) => updateOwner(index, 'name', e.target.value)}
                placeholder="Full name"
                required
              />
              <Input
                compact
                label="Phone"
                value={owner.phone}
                onChange={(e) => updateOwner(index, 'phone', e.target.value)}
                placeholder="Optional"
              />
              <Input
                compact
                type="email"
                label="Email"
                value={owner.email}
                onChange={(e) => updateOwner(index, 'email', e.target.value)}
                placeholder="Optional"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={() => setOwners((current) => current.filter((_, i) => i !== index))}
                aria-label={`Remove owner ${index + 1}`}
                className="min-h-[44px] w-full border-slate-300 text-slate-600 sm:min-h-10 sm:w-auto"
              >
                <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                Remove
              </Button>
            </div>
          ))}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={saving}
          onClick={() => setOwners((current) => [...current, { name: '', phone: '', email: '' }])}
          className="mt-3 min-h-[44px] w-full border-slate-300 sm:min-h-10 sm:w-auto"
        >
          <Plus className="mr-1.5 h-3.5 w-3.5" />
          Add another owner
        </Button>
      </section>

      {error && <p role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
      <div className="flex flex-col gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
        {onCancel && <Button type="button" variant="outline" disabled={saving} onClick={onCancel} className="min-h-[44px] w-full border-slate-300 sm:min-h-10 sm:w-auto">Cancel</Button>}
        <Button type="submit" isLoading={saving} className="min-h-[44px] w-full sm:min-h-10 sm:w-auto">{saving ? 'Saving…' : submitLabel}</Button>
      </div>
    </form>
  );
}

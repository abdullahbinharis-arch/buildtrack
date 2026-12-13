import { useEffect, useState } from 'react';
import { Input } from './ui/Input';
import { Select } from './ui/Select';
import { apiFetch } from '@/lib/fetch-client';
import {
  initialOwnerId,
  ownerSelectionError,
  vendorSelectionError,
  visibleVendors,
  type OwnerOption,
  type VendorOption,
} from '@/lib/owners-payees';

export interface ExpenseFormData {
  amount: number;
  date: string;
  description?: string | null;
  paid?: boolean;
  vendor_id?: string | null;
  owner_id?: string | null;
}

export interface ExpenseFormInput {
  amount?: string | number | null;
  date?: string | Date | null;
  description?: string | null;
  paid?: boolean | null;
  vendor_id?: string | null;
  vendor?: VendorOption | null;
  owner_id?: string | null;
}

interface ExpenseFormProps {
  initial?: ExpenseFormInput | null;
  owners?: OwnerOption[];
  onSubmit: (data: ExpenseFormData) => void | Promise<void>;
  onCancel?: () => void;
  hideDescription?: boolean;
  /** Shows a Paid / Credit (pay later) toggle for bill-style expenses. */
  showPaidToggle?: boolean;
  /** Shows a vendor dropdown (material / misc bills). */
  showVendorSelect?: boolean;
}

export function ExpenseForm({ initial, owners = [], onSubmit, onCancel, hideDescription, showPaidToggle, showVendorSelect }: ExpenseFormProps) {
  const [amount, setAmount] = useState<string | number>(initial?.amount ?? '');
  const [date, setDate] = useState<string>(
    initial?.date ? new Date(initial.date).toISOString().split('T')[0] : ''
  );
  const [description, setDescription] = useState<string>(initial?.description ?? '');
  const [paid, setPaid] = useState<boolean>(initial?.paid ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [vendorId, setVendorId] = useState<string>(initial?.vendor_id ?? '');
  const [vendors, setVendors] = useState<VendorOption[]>([]);
  const [ownerId, setOwnerId] = useState(() => initialOwnerId(owners, initial?.owner_id, Boolean(initial)));

  useEffect(() => {
    if (!showVendorSelect) return;
    apiFetch('/api/vendors')
      .then((res) => res.json())
      .then((data) => { if (Array.isArray(data)) setVendors(data); })
      .catch(() => {});
  }, [showVendorSelect]);

  const vendorOptions = visibleVendors(vendors, 'material', initial?.vendor);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);
    const ownerError = ownerSelectionError(owners, ownerId || null);
    if (ownerError) {
      setError(ownerError);
      return;
    }
    setSaving(true);
    try {
      await onSubmit({
        amount: Number(amount),
        date,
        description: hideDescription ? undefined : description,
        paid: showPaidToggle ? paid : undefined,
        vendor_id: showVendorSelect ? (vendorId || null) : undefined,
        owner_id: owners.length > 0 ? (ownerId || null) : undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="glass-strong space-y-4 p-4 sm:p-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Input type="date" label="Date" value={date} onChange={(e) => setDate(e.target.value)} required />
        <Input type="number" label="Amount" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        {!hideDescription && (
          <Input label="Description" placeholder="What was purchased?" value={description} onChange={(e) => setDescription(e.target.value)} />
        )}
        {owners.length > 0 && (
          <Select label="Owner" value={ownerId} onChange={(e) => setOwnerId(e.target.value)} required={owners.length > 1}>
            <option value="">Select owner</option>
            {owners.map((owner) => (
              <option key={owner.id} value={owner.id}>{owner.name}</option>
            ))}
          </Select>
        )}
        {showVendorSelect && (
          <Select label="Vendor (optional)" value={vendorId} onChange={(e) => setVendorId(e.target.value)}>
            <option value="">— None —</option>
            {vendorOptions.map((vendor) => {
              const legacy = vendorSelectionError(vendor, 'material') !== null;
              return (
                <option key={vendor.id} value={vendor.id} disabled={legacy}>
                  {vendor.name}{legacy ? ' (legacy)' : ''}
                </option>
              );
            })}
          </Select>
        )}
      </div>
      {showPaidToggle && (
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-slate-500">Payment</span>
          <div className="flex rounded-md border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setPaid(true)}
              className={`min-h-[32px] rounded px-3 text-xs font-medium transition-colors ${
                paid ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Paid
            </button>
            <button
              type="button"
              onClick={() => setPaid(false)}
              className={`min-h-[32px] rounded px-3 text-xs font-medium transition-colors ${
                !paid ? 'bg-amber-600 text-white' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Credit (pay later)
            </button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={saving}
          className="min-h-[40px] rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? 'Saving…' : initial ? 'Update' : 'Add'}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[40px] rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

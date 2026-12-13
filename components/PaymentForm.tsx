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

export type PaymentType = 'Labour' | 'Labour+Material';

export interface BasePaymentFormData {
  amount: number;
  date: string;
  owner_id?: string | null;
}

export interface SubcontractorPaymentFormData extends BasePaymentFormData {
  type: PaymentType;
  description: string;
  vendor_id: string | null;
}

export type PaymentFormData = BasePaymentFormData | SubcontractorPaymentFormData;

export interface PaymentFormInput {
  amount?: string | number | null;
  date?: string | Date | null;
  type?: PaymentType;
  description?: string | null;
  owner_id?: string | null;
  vendor_id?: string | null;
  vendor?: VendorOption | null;
}

interface PaymentFormProps {
  initial?: PaymentFormInput | null;
  owners?: OwnerOption[];
  showType?: boolean;
  onSubmit: (data: PaymentFormData) => void | Promise<void>;
  onCancel?: () => void;
}

export function PaymentForm({ initial, owners = [], showType = false, onSubmit, onCancel }: PaymentFormProps) {
  const [amount, setAmount] = useState<string | number>(initial?.amount ?? '');
  const [date, setDate] = useState<string>(
    initial?.date ? new Date(initial.date).toISOString().split('T')[0] : ''
  );
  const [type, setType] = useState<PaymentType>(initial?.type ?? 'Labour');
  const [description, setDescription] = useState<string>(initial?.description ?? '');
  const [ownerId, setOwnerId] = useState(() => initialOwnerId(owners, initial?.owner_id, Boolean(initial)));
  const [vendorId, setVendorId] = useState(initial?.vendor_id ?? '');
  const [vendors, setVendors] = useState<VendorOption[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!showType) return;
    apiFetch('/api/vendors')
      .then((res) => res.json())
      .then((data) => { if (Array.isArray(data)) setVendors(data); })
      .catch(() => {});
  }, [showType]);

  const vendorOptions = visibleVendors(vendors, 'subcontractor', initial?.vendor);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);
    const ownerError = showType ? null : ownerSelectionError(owners, ownerId || null);
    if (ownerError) {
      setError(ownerError);
      return;
    }
    setSaving(true);
    try {
      const payload: PaymentFormData = showType
        ? { amount: Number(amount), date, type: type as PaymentType, description, vendor_id: vendorId || null }
        : { amount: Number(amount), date, owner_id: owners.length > 0 ? (ownerId || null) : undefined };
      await onSubmit(payload);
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
        {!showType && owners.length > 0 && (
          <Select label="Owner" value={ownerId} onChange={(e) => setOwnerId(e.target.value)} required={owners.length > 1}>
            <option value="">Select owner</option>
            {owners.map((owner) => (
              <option key={owner.id} value={owner.id}>{owner.name}</option>
            ))}
          </Select>
        )}
        {showType && (
          <>
            <Select label="Type" value={type} onChange={(e) => setType(e.target.value as PaymentType)}>
              <option value="Labour">Labour</option>
              <option value="Labour+Material">Labour+Material</option>
            </Select>
            <Select label="Subcontractor" value={vendorId} onChange={(e) => setVendorId(e.target.value)}>
              <option value="">— None —</option>
              {vendorOptions.map((vendor) => {
                const legacy = vendorSelectionError(vendor, 'subcontractor') !== null;
                return (
                  <option key={vendor.id} value={vendor.id} disabled={legacy}>
                    {vendor.name}{legacy ? ' (legacy)' : ''}
                  </option>
                );
              })}
            </Select>
          </>
        )}
      </div>
      {showType && (
        <Input label="Description" placeholder="Optional description" value={description} onChange={(e) => setDescription(e.target.value)} />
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

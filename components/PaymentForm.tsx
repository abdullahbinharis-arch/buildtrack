import { useEffect, useState } from 'react';
import { Input } from './ui/Input';
import { Select } from './ui/Select';
import { VendorAutocomplete } from './VendorAutocomplete';
import { apiFetch } from '@/lib/fetch-client';
import {
  initialOwnerId,
  ownerSelectionError,
  resolveVendorInput,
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
  const [vendorInput, setVendorInput] = useState<string>(initial?.vendor?.name ?? '');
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
  const desktopGridClass = showType
    ? 'xl:grid-cols-[minmax(130px,0.8fr)_minmax(110px,0.7fr)_minmax(150px,1fr)_minmax(160px,1fr)_minmax(180px,1.2fr)_auto]'
    : owners.length > 0
      ? 'lg:grid-cols-[repeat(3,minmax(0,1fr))_auto]'
      : 'lg:grid-cols-[repeat(2,minmax(0,1fr))_auto]';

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
      const vendorResolution = showType
        ? resolveVendorInput(vendors, 'subcontractor', vendorId, vendorInput, initial?.vendor)
        : { vendorId: null, error: null };
      if (vendorResolution.error) {
        setError(vendorResolution.error);
        return;
      }
      const payload: PaymentFormData = showType
        ? { amount: Number(amount), date, type: type as PaymentType, description, vendor_id: vendorResolution.vendorId }
        : { amount: Number(amount), date, owner_id: owners.length > 0 ? (ownerId || null) : undefined };
      await onSubmit(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="border-b border-slate-200 bg-white pb-4">
      <div className={`grid grid-cols-1 items-end gap-3 sm:grid-cols-2 ${desktopGridClass}`}>
        <Input compact type="date" label="Date" value={date} onChange={(e) => setDate(e.target.value)} required />
        <Input compact type="number" label="Amount" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        {!showType && owners.length > 0 && (
          <Select compact label="Owner" value={ownerId} onChange={(e) => setOwnerId(e.target.value)} required={owners.length > 1}>
            <option value="">Select owner</option>
            {owners.map((owner) => (
              <option key={owner.id} value={owner.id}>{owner.name}</option>
            ))}
          </Select>
        )}
        {showType && (
          <>
            <Select compact label="Type" value={type} onChange={(e) => setType(e.target.value as PaymentType)}>
              <option value="Labour">Labour</option>
              <option value="Labour+Material">Labour+Material</option>
            </Select>
            <VendorAutocomplete
              compact
              label="Subcontractor"
              vendors={vendorOptions}
              usage="subcontractor"
              value={vendorId}
              inputValue={vendorInput}
              currentVendor={initial?.vendor}
              onChange={({ vendorId: nextVendorId, inputValue: nextInputValue }) => {
                setVendorId(nextVendorId);
                setVendorInput(nextInputValue);
              }}
              onClearError={() => setError(null)}
            />
            <Input compact label="Description" placeholder="Optional description" value={description} onChange={(e) => setDescription(e.target.value)} />
          </>
        )}
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          <button
            type="submit"
            disabled={saving}
            className="h-11 w-full rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:h-10 sm:w-auto"
          >
            {saving ? 'Saving…' : initial ? 'Update' : 'Add'}
          </button>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="h-11 w-full rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2 sm:h-10 sm:w-auto"
            >
              Cancel
            </button>
          )}
        </div>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
    </form>
  );
}

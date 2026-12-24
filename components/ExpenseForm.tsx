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
  /** Shows a vendor autocomplete input (material / misc bills). */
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
  const [vendorInput, setVendorInput] = useState<string>(initial?.vendor?.name ?? '');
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
  const desktopGridClass = showVendorSelect
    ? 'xl:grid-cols-[minmax(130px,0.8fr)_minmax(110px,0.7fr)_minmax(160px,1fr)_minmax(150px,1fr)_auto_auto]'
    : hideDescription
      ? owners.length > 0
        ? 'lg:grid-cols-[repeat(3,minmax(0,1fr))_auto]'
        : 'lg:grid-cols-[repeat(2,minmax(0,1fr))_auto]'
      : owners.length > 0
        ? 'lg:grid-cols-[minmax(140px,0.8fr)_minmax(110px,0.7fr)_minmax(180px,1.2fr)_minmax(150px,1fr)_auto]'
        : 'lg:grid-cols-[repeat(3,minmax(0,1fr))_auto]';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);
    const ownerError = ownerSelectionError(owners, ownerId || null);
    if (ownerError) {
      setError(ownerError);
      return;
    }
    const vendorResolution = showVendorSelect
      ? resolveVendorInput(vendors, 'material', vendorId, vendorInput, initial?.vendor)
      : { vendorId: null, error: null };
    if (vendorResolution.error) {
      setError(vendorResolution.error);
      return;
    }
    setSaving(true);
    try {
      await onSubmit({
        amount: Number(amount),
        date,
        description: hideDescription ? undefined : description,
        paid: showPaidToggle ? paid : undefined,
        vendor_id: showVendorSelect ? vendorResolution.vendorId : undefined,
        owner_id: owners.length > 0 ? (ownerId || null) : undefined,
      });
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
        {!hideDescription && (
          <Input compact label="Description" placeholder="What was purchased?" value={description} onChange={(e) => setDescription(e.target.value)} />
        )}
        {owners.length > 0 && (
          <Select compact label="Owner" value={ownerId} onChange={(e) => setOwnerId(e.target.value)} required={owners.length > 1}>
            <option value="">Select owner</option>
            {owners.map((owner) => (
              <option key={owner.id} value={owner.id}>{owner.name}</option>
            ))}
          </Select>
        )}
        {showVendorSelect && (
          <VendorAutocomplete
            compact
            label="Vendor (optional)"
            vendors={vendorOptions}
            usage="material"
            value={vendorId}
            inputValue={vendorInput}
            currentVendor={initial?.vendor}
            onChange={({ vendorId: nextVendorId, inputValue: nextInputValue }) => {
              setVendorId(nextVendorId);
              setVendorInput(nextInputValue);
            }}
            onClearError={() => setError(null)}
          />
        )}
        {showPaidToggle && (
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-700">Payment</span>
            <div className="flex">
              <button
                type="button"
                onClick={() => setPaid(true)}
                className={`h-11 min-w-0 flex-1 rounded-l-md border px-3 text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2 sm:h-10 ${
                  paid ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-500 hover:text-slate-900'
                }`}
              >
                Paid
              </button>
              <button
                type="button"
                onClick={() => setPaid(false)}
                className={`-ml-px h-11 min-w-0 flex-1 rounded-r-md border px-3 text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2 sm:h-10 ${
                  !paid ? 'border-amber-600 bg-amber-600 text-white' : 'border-slate-300 bg-white text-slate-500 hover:text-slate-900'
                }`}
              >
                Credit (pay later)
              </button>
            </div>
          </div>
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

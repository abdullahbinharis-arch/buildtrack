import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  filterVendorSuggestions,
  vendorSelectionError,
  type VendorOption,
  type VendorUsage,
} from '@/lib/owners-payees';

interface VendorAutocompleteProps {
  label: string;
  vendors: VendorOption[];
  usage: VendorUsage;
  value: string;
  inputValue: string;
  currentVendor?: VendorOption | null;
  placeholder?: string;
  compact?: boolean;
  onChange: (next: { vendorId: string; inputValue: string }) => void;
  onClearError?: () => void;
}

function renderHighlightedName(name: string, query: string) {
  const trimmed = query.trim();
  if (!trimmed) return name;
  const idx = name.toLowerCase().indexOf(trimmed.toLowerCase());
  if (idx === -1) return name;
  return (
    <>
      {name.slice(0, idx)}
      <span className="font-semibold text-slate-900">{name.slice(idx, idx + trimmed.length)}</span>
      {name.slice(idx + trimmed.length)}
    </>
  );
}

function findNextEnabledIndex(
  items: VendorOption[],
  usage: VendorUsage,
  start: number,
  direction: 1 | -1,
): number {
  if (items.length === 0) return -1;
  for (let step = 1; step <= items.length; step += 1) {
    const idx = (start + direction * step + items.length) % items.length;
    if (vendorSelectionError(items[idx], usage) === null) return idx;
  }
  return -1;
}

export function VendorAutocomplete({
  label,
  vendors,
  usage,
  value,
  inputValue,
  currentVendor,
  placeholder = 'None — type to search',
  compact = false,
  onChange,
  onClearError,
}: VendorAutocompleteProps) {
  const generatedId = useId();
  const inputId = `${generatedId}-input`;
  const listboxId = `${generatedId}-listbox`;
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const selectedVendor = useMemo(() => {
    if (!value) return null;
    return vendors.find((v) => v.id === value) ?? (currentVendor?.id === value ? currentVendor : null);
  }, [value, vendors, currentVendor]);

  const isLegacySelected = Boolean(
    selectedVendor && vendorSelectionError(selectedVendor, usage) !== null
  );

  const isFiltering = useMemo(() => {
    const trimmed = inputValue.trim().toLowerCase();
    if (!trimmed) return false;
    if (selectedVendor && selectedVendor.name.trim().toLowerCase() === trimmed) return false;
    return true;
  }, [inputValue, selectedVendor]);

  const suggestions = useMemo(
    () => filterVendorSuggestions(vendors, inputValue, { selectedVendorName: selectedVendor?.name }),
    [vendors, inputValue, selectedVendor],
  );

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [open]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const activeEl = document.getElementById(`${listboxId}-option-${activeIndex}`);
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex, listboxId]);

  const handleSelect = (vendor: VendorOption) => {
    if (vendorSelectionError(vendor, usage) !== null) return;
    onChange({ vendorId: vendor.id, inputValue: vendor.name });
    onClearError?.();
    setOpen(false);
    setActiveIndex(-1);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextText = e.target.value;
    const matchesSelected = Boolean(
      selectedVendor && selectedVendor.name.trim().toLowerCase() === nextText.trim().toLowerCase()
    );
    const nextVendorId = matchesSelected ? selectedVendor!.id : '';
    const nextSuggestions = filterVendorSuggestions(vendors, nextText, {
      selectedVendorName: matchesSelected ? selectedVendor?.name : null,
    });
    const nextIsFiltering = nextText.trim().length > 0 && !matchesSelected;
    onChange({ vendorId: nextVendorId, inputValue: nextText });
    onClearError?.();
    setOpen(true);
    setActiveIndex(
      nextIsFiltering
        ? nextSuggestions.findIndex((v) => vendorSelectionError(v, usage) === null)
        : -1
    );
  };

  const handleClear = () => {
    onChange({ vendorId: '', inputValue: '' });
    onClearError?.();
    setOpen(true);
    setActiveIndex(-1);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(findNextEnabledIndex(suggestions, usage, -1, 1));
      } else {
        setActiveIndex((prev) => findNextEnabledIndex(suggestions, usage, prev, 1));
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(findNextEnabledIndex(suggestions, usage, suggestions.length, -1));
      } else {
        setActiveIndex((prev) => findNextEnabledIndex(suggestions, usage, prev < 0 ? 0 : prev, -1));
      }
      return;
    }
    if (e.key === 'Enter' && open) {
      const candidate = activeIndex >= 0 ? suggestions[activeIndex] : undefined;
      if (candidate && vendorSelectionError(candidate, usage) === null) {
        e.preventDefault();
        handleSelect(candidate);
      }
      return;
    }
    if (e.key === 'Escape' && open) {
      e.preventDefault();
      setOpen(false);
      setActiveIndex(-1);
    }
  };

  const handleBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    const nextFocus = e.relatedTarget as Node | null;
    if (nextFocus && !containerRef.current?.contains(nextFocus)) {
      setOpen(false);
      setActiveIndex(-1);
    }
  };

  const activeOptionId =
    open && activeIndex >= 0 && activeIndex < suggestions.length
      ? `${listboxId}-option-${activeIndex}`
      : undefined;

  return (
    <div ref={containerRef} onBlur={handleBlur} className="relative space-y-1.5">
      <label
        htmlFor={inputId}
        className={cn(
          'flex items-center gap-1.5',
          compact ? 'text-xs font-medium text-slate-700' : 'text-sm font-medium text-slate-700'
        )}
      >
        <span>{label}</span>
        {isLegacySelected && (
          <span className="font-normal text-amber-700">(legacy)</span>
        )}
      </label>
      <div className="relative">
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-activedescendant={activeOptionId}
          autoComplete="off"
          placeholder={placeholder}
          value={inputValue}
          onChange={handleInputChange}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          data-vendor-id={value || undefined}
          data-vendor-legacy={isLegacySelected ? 'true' : undefined}
          className={cn(
            'glass-input w-full pr-8',
            compact ? 'min-h-[44px] sm:h-10 sm:min-h-0' : 'min-h-[44px] sm:min-h-0'
          )}
        />
        {inputValue ? (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleClear}
            aria-label="Clear vendor"
            className="absolute inset-y-0 right-0 flex w-8 items-center justify-center rounded-r-md text-slate-400 transition-colors hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-400"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 flex w-8 items-center justify-center text-slate-400"
          >
            <Search className="h-3.5 w-3.5" />
          </span>
        )}
      </div>
      {open && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute left-0 right-0 top-full z-30 mt-1 max-h-56 overflow-auto rounded-md border border-slate-200 bg-white py-1 shadow-lg"
        >
          {suggestions.length === 0 ? (
            <li role="presentation" className="px-3 py-2 text-xs text-slate-500">
              {vendors.length === 0 ? 'No suppliers added yet' : 'No matching vendors'}
            </li>
          ) : (
            suggestions.map((vendor, index) => {
              const legacy = vendorSelectionError(vendor, usage) !== null;
              const selected = vendor.id === value;
              const active = index === activeIndex && !legacy;
              return (
                <li
                  key={vendor.id}
                  id={`${listboxId}-option-${index}`}
                  role="option"
                  aria-selected={selected}
                  aria-disabled={legacy || undefined}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => { if (!legacy) setActiveIndex(index); }}
                  onClick={() => handleSelect(vendor)}
                  className={cn(
                    'flex min-h-[44px] items-center justify-between gap-2 px-3 py-2 text-sm sm:min-h-0 sm:py-1.5',
                    legacy
                      ? 'cursor-not-allowed text-slate-400'
                      : 'cursor-pointer text-slate-700',
                    active && 'bg-slate-100 text-slate-900',
                    !active && !legacy && 'hover:bg-slate-50',
                    selected && !legacy && 'font-medium text-slate-900'
                  )}
                >
                  <span className="truncate">
                    {isFiltering ? renderHighlightedName(vendor.name, inputValue) : vendor.name}
                    {legacy ? ' (legacy)' : ''}
                  </span>
                  {selected && <Check className="h-3.5 w-3.5 shrink-0 text-slate-600" />}
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}

import { useId, forwardRef } from 'react';
import { cn } from '@/lib/utils';

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  helper?: string;
  compact?: boolean;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  function Select({ label, error, helper, compact = false, className, id, children, ...props }, ref) {
    const generatedId = useId();
    const selectId = id ?? generatedId;

    return (
      <div className={cn('space-y-1.5', className)}>
        {label && (
          <label
            htmlFor={selectId}
            className={compact
              ? 'block text-xs font-medium text-slate-700'
              : 'block text-sm font-medium text-slate-700'}
          >
            {label}
          </label>
        )}
        <select
          ref={ref}
          id={selectId}
          className={cn(
            'glass-select w-full',
            compact && 'min-h-[44px] sm:h-10 sm:min-h-0',
            error &&
              'border-red-300 bg-red-50/40 focus:border-red-500 focus:ring-red-500/30'
          )}
          {...props}
        >
          {children}
        </select>
        {error && <p className="text-xs text-red-600">{error}</p>}
        {helper && !error && <p className="text-xs text-slate-500">{helper}</p>}
      </div>
    );
  }
);

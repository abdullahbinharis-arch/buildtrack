export type CategoryKey =
  | 'Owner Payment'
  | 'Owner Direct'
  | 'Subcontractor'
  | 'Material'
  | 'Misc'
  | 'Commission Payout';

export interface CategoryStyle {
  /** Tailwind classes for the category pill/badge */
  badgeClass: string;
  /** Tailwind classes for the desktop table row accent (left border) */
  rowClass: string;
  /** Text color class for the amount */
  amountClass: string;
  /** Sign prefix for the amount ('+' income, '-' expense) */
  sign: '+' | '-';
}

/*
 * Accounting-tool palette: category badges are neutral slate (colour carries no
 * meaning), and colour is reserved for money direction — income is green,
 * outgoings and balances use slate/red only where the sign matters.
 */
export const CATEGORY_STYLES: Record<CategoryKey, CategoryStyle> = {
  'Owner Payment': {
    badgeClass: 'bg-slate-100/80 text-slate-600',
    rowClass: '',
    amountClass: 'text-emerald-700',
    sign: '+',
  },
  'Owner Direct': {
    badgeClass: 'bg-slate-100/80 text-slate-600',
    rowClass: '',
    amountClass: 'text-slate-800',
    sign: '-',
  },
  Subcontractor: {
    badgeClass: 'bg-slate-100/80 text-slate-600',
    rowClass: '',
    amountClass: 'text-slate-800',
    sign: '-',
  },
  Material: {
    badgeClass: 'bg-slate-100/80 text-slate-600',
    rowClass: '',
    amountClass: 'text-slate-800',
    sign: '-',
  },
  Misc: {
    badgeClass: 'bg-slate-100/80 text-slate-600',
    rowClass: '',
    amountClass: 'text-slate-800',
    sign: '-',
  },
  'Commission Payout': {
    badgeClass: 'bg-slate-100/80 text-slate-600',
    rowClass: '',
    amountClass: 'text-slate-800',
    sign: '-',
  },
};

const BADGE_BASE =
  'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-slate-200/60';

/** Full class list for a category pill, matching the mobile card badges. */
export function categoryBadgeClass(category: CategoryKey): string {
  return `${BADGE_BASE} ${CATEGORY_STYLES[category].badgeClass}`;
}

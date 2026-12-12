import { cn } from '@/lib/utils';

interface TabNavProps {
  tabs: string[];
  active: string;
  onChange: (tab: string) => void;
  /** Optional per-tab entry counts, shown as a small badge. */
  counts?: Record<string, number>;
}

export function TabNav({ tabs, active, onChange, counts }: TabNavProps) {
  return (
    <nav className="flex gap-1 overflow-x-auto scrollbar-none snap-x snap-mandatory">
      {tabs.map((tab) => {
        const count = counts?.[tab];
        const isActive = active === tab;
        return (
          <button
            key={tab}
            onClick={() => onChange(tab)}
            className={cn(
              'snap-start shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
              isActive
                ? 'bg-slate-900 text-white'
                : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
            )}
          >
            {tab}
            {count !== undefined && (
              <span
                className={cn(
                  'ml-1.5 text-[10px] tabular-nums',
                  isActive ? 'text-slate-300' : 'text-slate-400'
                )}
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}

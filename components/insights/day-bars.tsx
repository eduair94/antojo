import { count } from '@/lib/format';
import { dayLabel } from '@/lib/admin/view';

/**
 * One column per day, one series, from zero. The tallest and the last day carry
 * their number; every other one says it on hover, and the figure's table has them all.
 */
export function DayBars({ days, label }: { days: { day: string; value: number }[]; label: string }) {
  const top = Math.max(...days.map(({ value }) => value), 1);
  const peak = days.findIndex(({ value }) => value === top);
  const last = days.length - 1;
  return (
    <div role="img" aria-label={label}>
      <div className="flex h-40 items-end gap-0.5 border-b border-border pt-5">
        {days.map(({ day, value }, index) => (
          <div key={day} title={`${dayLabel(day)}: ${count(value)}`} className="group relative flex h-full min-w-0 flex-1 items-end hover:bg-muted">
            <div className="relative mx-auto w-full max-w-6 rounded-t-[4px] bg-chart-2" style={{ height: value ? `max(${((value / top) * 100).toFixed(2)}%, 2px)` : 0 }}>
              {value > 0 && (index === peak || index === last) ? (
                <span className={`tabular absolute bottom-full mb-0.5 text-xs font-semibold text-foreground ${index > last / 2 ? 'right-0' : 'left-0'}`}>{count(value)}</span>
              ) : null}
            </div>
          </div>
        ))}
      </div>
      <div className="tabular mt-1 flex justify-between text-xs text-muted-foreground">
        <span>{days[0] ? dayLabel(days[0].day) : ''}</span>
        <span>{days[last] ? dayLabel(days[last].day) : ''}</span>
      </div>
    </div>
  );
}

import { ArrowUpDown } from 'lucide-react';
import type { ComponentProps } from 'react';
import { NativeSelect } from '@/components/ui/native-select';
import { cn } from '@/lib/utils';

/**
 * The order of a list, always in view beside "Filtros" as the delivery apps
 * show it. One look for every list of the site; the phone's own picker opens.
 * Controlled (`value`, `onChange`) or as a form field (`name`, `defaultValue`).
 */
export function SortSelect<T extends string>({
  id,
  options,
  className,
  wrapperClassName,
  ...props
}: Omit<ComponentProps<'select'>, 'id' | 'children'> & { id: string; options: readonly { value: T; label: string }[]; wrapperClassName?: string }) {
  return (
    <div className={cn('relative', wrapperClassName)}>
      <label className="sr-only" htmlFor={id}>
        Ordenar por
      </label>
      <ArrowUpDown className="pointer-events-none absolute top-1/2 left-3 z-10 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <NativeSelect id={id} className={cn('truncate pl-9 font-medium', className)} {...props}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}

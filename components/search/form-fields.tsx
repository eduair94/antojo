import type { ReactNode } from 'react';

/** Labelled form field with an optional hint, for the plain GET filter forms. */
export function Field({ id, label, children, hint }: { id: string; label: string; children: ReactNode; hint?: string }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** Checkbox sending name=1 when ticked; 40 px tall for touch. */
export function Check({ id, name, label, checked }: { id: string; name: string; label: string; checked: boolean }) {
  return (
    <label htmlFor={id} className="flex min-h-10 cursor-pointer items-center gap-3 text-sm">
      <input id={id} type="checkbox" name={name} value="1" defaultChecked={checked} className="size-4 accent-primary" />
      {label}
    </label>
  );
}

/**
 * On/off option as a switch row (label left, switch right), sending name=1
 * when on. With `onCheckedChange` it is controlled by `checked` (lists
 * filtered in the browser).
 */
export function Toggle({
  id,
  name,
  label,
  hint,
  checked,
  onCheckedChange,
}: {
  id: string;
  name?: string;
  label: string;
  hint?: string;
  checked: boolean;
  onCheckedChange?: (checked: boolean) => void;
}) {
  return (
    <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm">
      <span>
        <span className="font-medium">{label}</span>
        {hint ? <span className="block text-xs text-muted-foreground">{hint}</span> : null}
      </span>
      <input
        id={id}
        type="checkbox"
        role="switch"
        name={name}
        value="1"
        {...(onCheckedChange ? { checked, onChange: (event) => onCheckedChange(event.target.checked) } : { defaultChecked: checked })}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="relative h-6 w-10 shrink-0 rounded-full bg-input transition-colors peer-checked:bg-primary peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-card after:shadow-sm after:transition-transform peer-checked:after:translate-x-4"
      />
    </label>
  );
}

export interface Choice {
  value: string;
  label: string;
  /** Decorative icon before the label. */
  icon?: ReactNode;
}

/**
 * One choice among a few, as pills (radio buttons underneath, so the form
 * still works without JavaScript). The first option usually means "any"
 * and has an empty value. With `onValueChange` the pills are controlled by
 * `value` (forms that live in React state, like the feedback dialog).
 */
export function ChoicePills({
  name,
  legend,
  options,
  value,
  className,
  onValueChange,
}: {
  name: string;
  legend: string;
  options: Choice[];
  value: string;
  className?: string;
  onValueChange?: (value: string) => void;
}) {
  return (
    <fieldset className={className}>
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-sm font-medium transition-colors hover:border-primary/40 hover:bg-muted has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50 [&_svg]:size-4 [&_svg]:shrink-0"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              {...(onValueChange ? { checked: option.value === value, onChange: () => onValueChange(option.value) } : { defaultChecked: option.value === value })}
              className="sr-only"
            />
            {option.icon}
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** One choice among several as a list of radio rows, like the delivery apps' "Ordenar por". */
export function ChoiceList({ name, legend, options, value }: { name: string; legend: string; options: Choice[]; value: string }) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium">{legend}</legend>
      <div className="flex flex-col">
        {options.map((option) => (
          <label key={option.value} className="flex min-h-10 cursor-pointer items-center gap-3 rounded-md text-sm has-checked:font-semibold">
            <input type="radio" name={name} value={option.value} defaultChecked={option.value === value} className="size-4 accent-primary" />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

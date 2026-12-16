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

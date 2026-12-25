import { Heart } from 'lucide-react';

/** Eduardo's words at the foot of the rankings he made for someone (`dedicated` in lib/tops/foods.ts). The text is his: do not edit it. */
export function Dedication({ to }: { to: true | string }) {
  return (
    <aside aria-label="Dedicatoria" className="mx-auto mb-4 max-w-xl border-t border-border pt-8 text-center">
      <Heart className="mx-auto size-5 fill-ember text-ember" aria-hidden="true" />
      <p className="mt-3 font-heading text-lg leading-relaxed text-pretty italic">
        {to === true ? 'De Eduardo, pensando en su amada T, si algún día lo ves, espero sepas que estos tops los construí pensando en ti.' : `Dedicado a ${to}.`}
      </p>
    </aside>
  );
}

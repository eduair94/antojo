import { Bike, CircleHelp, ShoppingBag, Smartphone, Store, type LucideIcon } from 'lucide-react';
import type { Dish } from '@/lib/dish';
import type { ExplorerChannel } from '@/lib/dish-filter';
import { cn } from '@/lib/utils';

/** The same icons for the filters that choose by channel. */
export const CHANNEL_ICON: Record<ExplorerChannel, LucideIcon> = { delivery: Bike, fuera: Store };

function Channel({ icon: Icon, label, on }: { icon: LucideIcon; label: string; on: boolean }) {
  return (
    <li className={cn('flex items-center gap-1.5', on ? 'font-medium text-primary' : 'text-muted-foreground')}>
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      {label}
    </li>
  );
}

/**
 * How a dish can be had anywhere in the country: whether somebody sells it on
 * PedidosYa and whether somebody delivers it. A dish only on restaurants' own
 * menus has no source for deliveries, so it says that instead of "no".
 */
export function DishChannels({ dish, className }: { dish: Pick<Dish, 'vendors' | 'appVendors' | 'delivers'>; className?: string }) {
  if (dish.vendors === 0) return null;
  return (
    <ul className={cn('flex flex-wrap gap-x-3 gap-y-1 text-xs', className)}>
      {dish.appVendors > 0 ? <Channel icon={Smartphone} label="En PedidosYa" on /> : <Channel icon={Store} label="Fuera de PedidosYa" on={false} />}
      {dish.delivers ? (
        <Channel icon={Bike} label="Con delivery" on />
      ) : dish.delivers === false ? (
        <Channel icon={ShoppingBag} label="Solo retiro" on={false} />
      ) : (
        <Channel icon={CircleHelp} label="Envío sin confirmar" on={false} />
      )}
    </ul>
  );
}

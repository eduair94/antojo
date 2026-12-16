'use client';

import type { ComponentProps } from 'react';
import { track } from '@/lib/analytics';

/** GET form that reports which filters were applied (names only, never values such as coordinates). */
export function TrackedFilterForm(props: ComponentProps<'form'>) {
  return (
    <form
      {...props}
      onSubmit={(event) => {
        const data = new FormData(event.currentTarget);
        const used = [...new Set([...data.entries()].filter(([name, value]) => value !== '' && name !== 'q' && name !== 'lat' && name !== 'lng').map(([name]) => name))];
        track({ name: 'filter_apply', params: { filters: used.sort().join(',') || 'none' } });
      }}
    />
  );
}

'use client';

import Link from 'next/link';
import { createContext, useContext, type ComponentProps } from 'react';

/** What a list of previews offers the cards inside it. */
export const PreviewContext = createContext<{ has: (id: string) => boolean; open: (id: string, element: HTMLElement) => void } | null>(null);

/**
 * The link of a card: inside a list with previews a tap opens the quick view.
 * It stays a link to the page, so a new tab, a crawler and a browser without
 * JavaScript go there, and outside such a list it is a plain one.
 */
export function PreviewLink({ previewId, ...props }: Omit<ComponentProps<typeof Link>, 'onClick'> & { previewId: string }) {
  const previews = useContext(PreviewContext);
  if (!previews?.has(previewId)) return <Link {...props} />;
  return (
    <Link
      {...props}
      data-preview=""
      data-preview-id={previewId}
      aria-haspopup="dialog"
      onClick={(event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        previews.open(previewId, event.currentTarget);
      }}
    />
  );
}

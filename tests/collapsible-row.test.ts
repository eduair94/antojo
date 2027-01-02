import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CollapsibleRow } from '@/components/layout/collapsible-row';

const html = renderToStaticMarkup(createElement(CollapsibleRow, { label: 'Lo más buscado', children: createElement('li', null, 'Asado') }));
const classesOf = (marker: string) => [...html.matchAll(/class="([^"]*)"/g)].map((match) => match[1].split(' ')).find((classes) => classes.includes(marker)) ?? [];

describe('CollapsibleRow', () => {
  // "+5" narrower than "+4" let one more pill fit, which made it "+4", which pushed the pill out again: both flickered without end.
  it('gives every "+N" the same width, so the count never changes the room it was measured with', () => {
    expect(classesOf('collapsible-row-toggle')).toContain('tabular-nums');
  });

  // With reduced motion every property has a 0.01 ms transition (globals.css): a width just reset still read as the old one.
  it('measures the row with no transition of its width', () => {
    expect(classesOf('collapsible-row')).toContain('transition-none');
  });
});

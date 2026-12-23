import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AdSense } from '@/components/ads/adsense';

describe('AdSense', () => {
  it('is not in the HTML of the server: before hydration it breaks the page (React error #418)', () => {
    expect(renderToStaticMarkup(createElement(AdSense))).toBe('');
  });
});

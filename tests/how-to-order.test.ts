import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { HowToOrder } from '@/components/vendor/how-to-order';
import type { Handover } from '@/lib/delivery';

// The delivery check needs the browser's address book; what leads to it is what is tested.
vi.mock('@/components/vendor/delivery-check', () => ({ DeliveryCheck: () => null }));

const point = { lat: -34.9, lng: -56.16 };
const card = (handover: Handover, at: typeof point | null = point) =>
  renderToStaticMarkup(createElement(HowToOrder, { contactId: '649888', name: 'Prado Burger', point: at, hours: null, handover, area: null, order: null }));
/** The ways of getting the food, one entry per <li>. */
const ways = (html: string) =>
  html
    .match(/aria-label="Formas de entrega">([\s\S]*?)<\/ul>/)![1]
    .split('<li')
    .slice(1);

describe('how to order', () => {
  it('takes a tap on delivery to the check of the address, on the same page', () => {
    const html = card({ delivery: true, pickup: false });
    const [delivery] = ways(html);
    expect(delivery).toContain('Envío a domicilio');
    const target = delivery.match(/<a href="#([\w-]+)"/)?.[1];
    expect(target).toBeTruthy();
    expect(html).toContain(`<h3 id="${target}"`);
  });

  it('takes a tap on pickup to the way there', () => {
    const [, pickup] = ways(card({ delivery: true, pickup: true }));
    expect(pickup).toContain('Retiro en el local');
    expect(pickup).toContain('href="https://www.google.com/maps/dir/?api=1&amp;destination=-34.9%2C-56.16"');
  });

  it('draws as plain text what leads nowhere: no border, no link', () => {
    for (const html of [card({ delivery: false, pickup: false }), card({ delivery: true, pickup: true }, null)])
      for (const way of ways(html)) {
        expect(way).not.toContain('<a ');
        expect(way).not.toContain('border');
      }
  });
});

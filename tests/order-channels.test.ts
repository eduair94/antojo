import { describe, expect, it } from 'vitest';
import { orderChannels } from '@/lib/contacts';
import { orderLinks, parseChannels, shortOrder } from '@/lib/order-channels';

const contact = { branch: 'Bar Tito', osmName: 'Bar Tito' };

describe('order buttons', () => {
  it('put the place before the app, and the first one says what it does', () => {
    const links = orderLinks({ app: 'https://www.pedidosya.com.uy/x', web: 'https://tito.uy', whatsapp: '+59899123456', phone: '+59826192230' });
    expect(links.map((link) => link.label)).toEqual(['Llamar al 2619 2230', 'WhatsApp', 'Sitio web', 'PedidosYa']);
    expect(links.map((link) => link.href)).toEqual(['tel:+59826192230', 'https://wa.me/59899123456', 'https://tito.uy', 'https://www.pedidosya.com.uy/x']);
    expect(orderLinks({ app: 'https://www.pedidosya.com.uy/x' })[0].label).toBe('Pedir en PedidosYa');
    expect(orderLinks({ web: 'https://tito.uy' })[0].label).toBe('Ir a su sitio web');
    expect(orderLinks({})).toEqual([]);
  });
});

describe('where only two buttons fit', () => {
  const app = 'https://www.pedidosya.com.uy/x';

  it('keep the best way of the place and the delivery app', () => {
    expect(shortOrder({ phone: '+59826192230', whatsapp: '+59899123456', web: 'https://tito.uy', app })).toEqual({ phone: '+59826192230', app });
    expect(shortOrder({ whatsapp: '+59899123456', web: 'https://tito.uy' })).toEqual({ whatsapp: '+59899123456' });
    expect(shortOrder({ app })).toEqual({ app });
    expect(shortOrder({})).toEqual({});
  });

  it('still say whose the contact is', () => {
    expect(shortOrder({ web: 'https://tito.uy', host: 'Columbia Market' }).host).toBe('Columbia Market');
    expect(shortOrder({ app, host: 'Columbia Market' })).toEqual({ app });
  });
});

describe('channels of a place', () => {
  it('take its contacts and its page on the app, and say whose they are', () => {
    expect(
      orderChannels({ kind: 'direct', contact: { ...contact, phone: '+59826192230', website: 'http://tito.uy', host: true, osmName: 'Columbia Market' } }, 'https://app/x'),
    ).toEqual({
      phone: '+59826192230',
      web: 'http://tito.uy',
      app: 'https://app/x',
      host: 'Columbia Market',
    });
  });

  it('do not call a social page or a delivery app its website', () => {
    for (const website of [
      'https://www.instagram.com/tito',
      'https://www.facebook.com/tito',
      'https://fb.com/tito',
      'https://www.pedidosya.com.uy/tito',
      'https://linktr.ee/tito',
      'https://www.google.com/url?q=https://instagram.com/tito',
      'https://10f.org',
    ]) {
      expect(orderChannels({ kind: 'direct', contact: { ...contact, website } }), website).toEqual({});
    }
    expect(orderChannels({ kind: 'direct', contact: { ...contact, website: 'https://sites.google.com/view/tito' } }).web).toBe('https://sites.google.com/view/tito');
  });

  it('keep only the app for a brand that sells only there', () => {
    expect(orderChannels({ kind: 'app-only', brand: 'X', note: '' }, 'https://app/x')).toEqual({ app: 'https://app/x' });
    expect(orderChannels(null, null)).toEqual({});
  });
});

describe('stored channels', () => {
  it('only let phone numbers and web addresses through', () => {
    expect(parseChannels({ phone: '+59826192230', whatsapp: 'javascript:alert(1)', web: 'javascript:alert(1)', app: 'https://app.uy/x', host: 3 })).toEqual({
      phone: '+59826192230',
      app: 'https://app.uy/x',
    });
    expect(parseChannels('x')).toEqual({});
  });
});

import { describe, expect, it } from 'vitest';
import { products } from '../scripts/tops/products';

const by = (...names: string[]) => names.map((product, index) => ({ product, person: `p${index}` }));

describe('what people order at a place', () => {
  it('counts one product however it is written', () => {
    expect(products(by('de nieve', 'Alfajor de nieve', 'nieve', 'de nieve'), 'alfajor')).toEqual([{ name: 'De nieve', people: 4 }]);
    expect(products(by('Yo-yo', 'yoyo', 'yo yo'), 'alfajor')).toHaveLength(1);
    expect(products(by('Massini', 'mazzini', 'el masini'), 'torta')).toEqual([{ name: 'Massini', people: 3 }]);
    expect(products(by('sundae de doce de leite', 'sundae de dulce de leche'), 'helado')).toEqual([{ name: 'Sundae de dulce de leche', people: 2 }]);
  });

  it('says nothing of the food itself, or of what one person names', () => {
    expect(products(by('hamburguesa', 'la hamburguesa', 'hamburguesas'), 'hamburguesa')).toEqual([]);
    expect(products([...by('Tekken'), { product: 'Tekken', person: 'p0' }], 'hamburguesa')).toEqual([]);
  });

  it('keeps different products apart', () => {
    expect(products(by('chocolate blanco', 'chocolate blanco', 'chocolate negro', 'chocolate negro'), 'alfajor')).toHaveLength(2);
  });
});

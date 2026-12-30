import { describe, expect, it } from 'vitest';
import { offerLook, photoContradicts, photoId, photoWords, showsFood, type PhotoInsight } from '@/lib/photo-insight';

const seen = (patch: Partial<PhotoInsight>): PhotoInsight => ({
  kind: 'foto',
  matches: true,
  seen: 'porción de tiramisú',
  appeal: 4,
  serving: 'plato',
  portion: 'individual',
  pieces: null,
  ingredients: [],
  ...patch,
});

describe('photoId', () => {
  it('is the file name of the CDN path, without extension or query', () => {
    expect(photoId('https://pedidosya.dhmedia.io/image/pedidosya/products/c9d20d5c-3eec.jpg?quality=90&width=384')).toBe('c9d20d5c-3eec');
    expect(photoId('no es una url')).toBeNull();
  });
});

describe('photoWords', () => {
  it('says what a real photo of the line shows, and nothing for any other picture', () => {
    expect(photoWords(seen({ seen: 'ensalada con queso', ingredients: ['lechuga', 'queso'] }))).toBe('ensalada con queso, lechuga, queso');
    expect(photoWords(seen({ matches: false }))).toBeNull();
    expect(photoWords(seen({ kind: 'generica' }))).toBeNull();
    expect(photoWords(undefined)).toBeNull();
  });
});

describe('photoContradicts', () => {
  // Cases from the pilot of 2026-12-21 (178 photos).
  it('drops a line whose photo shows another dish and shares no word with it', () => {
    expect(photoContradicts(seen({ matches: false, seen: 'pizza de cheddar con panceta' }), 'Tiramisú')).toBe(true);
    expect(photoContradicts(seen({ matches: false, seen: 'milanesas napolitanas con ensalada' }), 'Tiramisú')).toBe(true);
    expect(photoContradicts(seen({ matches: false, seen: 'roll de canela y café' }), 'Rolls de sushi')).toBe(true);
    expect(photoContradicts(seen({ matches: false, seen: 'rollo dulce de canela glaseado' }), 'Rolls de sushi')).toBe(true);
  });

  it('keeps it when the description names the dish, whatever the model said', () => {
    expect(photoContradicts(seen({ matches: false, seen: 'porción de pastafrola con dulce' }), 'Pastafrola')).toBe(false);
    expect(photoContradicts(seen({ matches: false, seen: 'medialuna rellena de jamón y queso' }), 'Medialunas de jamón y queso')).toBe(false);
    expect(photoContradicts(seen({ matches: false, seen: 'donas rellenas de crema de limón' }), 'Dona rellena de limón')).toBe(false);
  });

  it('keeps it when the model saw a match, saw no food, or never looked', () => {
    expect(photoContradicts(seen({ matches: true, seen: 'pizza' }), 'Tiramisú')).toBe(false);
    expect(photoContradicts(seen({ matches: false, kind: 'logo', seen: 'logo de Coca Cola' }), 'Gaseosa cola')).toBe(false);
    expect(photoContradicts(undefined, 'Tiramisú')).toBe(false);
  });

  // Cases from the full run of 2026-12-21 (12-17 catalog, 286 lines cut before these rules).
  it('leaves brand packages and drawings alone: they show what is sold under the brand words', () => {
    expect(photoContradicts(seen({ matches: false, kind: 'generica', seen: 'fideos secos al huevo en envoltorio' }), 'Nido')).toBe(false);
    expect(photoContradicts(seen({ matches: false, kind: 'ilustracion', seen: 'dibujo de una hamburguesa' }), 'Tiramisú')).toBe(false);
  });

  it('counts short words, so a hot dog bun still matches "Pancho al pan"', () => {
    expect(photoContradicts(seen({ matches: false, seen: 'pan de hot dog con salchicha' }), 'Pancho al pan')).toBe(false);
    expect(photoContradicts(seen({ matches: false, seen: 'taza de café oscuro' }), 'Chocolate')).toBe(true);
  });
});

describe('what a row keeps', () => {
  it('drops logos and pictures without food, keeps the rest with appeal, portion and ingredients', () => {
    expect(showsFood(seen({ kind: 'logo' }))).toBe(false);
    expect(showsFood(undefined)).toBe(true);
    expect(offerLook(seen({ kind: 'sin_comida' }))).toBeNull();
    expect(offerLook(seen({ kind: 'generica', appeal: 2, portion: 'para_compartir', ingredients: ['queso'] }))).toEqual({
      kind: 'generica',
      appeal: 2,
      shared: true,
      ingredients: ['queso'],
    });
  });
});

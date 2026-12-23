import { describe, expect, it } from 'vitest';
import { isMostlyNames, nameSet, unread } from '../scripts/tops/unread';

const names = nameSet(['Rudy Burgers', 'Estudio Café', 'The Lab Coffee', 'Culto', 'Franca', 'Oro del Rhin', 'HDP']);

describe('answers that only name places', () => {
  it('are one name or a list of them, however they are written', () => {
    expect(isMostlyNames('rudy burgers!!', names)).toBe(true);
    expect(isMostlyNames('Centro:\nFranca,\nCulto\n\nParque Rodo:\nThe Lab Coffee (en el MNAV),\nEstudio café (frente a fadu)', names)).toBe(true);
  });

  it('are not a comment about something else that names one', () => {
    expect(isMostlyNames('Fui el sábado con mi novia a Culto y estaba lleno, así que terminamos tomando mate en la rambla', names)).toBe(false);
    expect(isMostlyNames('Ni idea, yo me hago el café en casa', names)).toBe(false);
    expect(isMostlyNames('', names)).toBe(false);
  });

  it('leave out names so short that they are also words', () => expect(names.has('hdp')).toBe(false));

  it('count as unread only without an opinion', () => {
    const comment = (id: string, text: string) => ({ id, text, parent: null, author: id, score: 1, at: '2026-01-01' });
    const vote = { food: 'cafe', name: 'Culto', kind: 'local', product: null, stance: 'bueno', where: null, comment: 'a', author: 'a', score: 1, at: '2026-01-01' } as const;
    expect(unread({ comments: [comment('a', 'Culto'), comment('b', 'Oro del Rhin'), comment('c', 'gracias')] }, { votes: [vote] }, names)).toEqual(['b']);
  });
});

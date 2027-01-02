import { describe, expect, it } from 'vitest';
import { branchesIn, deeperBatches, idBatches, searchesThatFit, type AppBranch } from '@/lib/branch-search';

const branch = (id: string, city: string, lat: number | null, lng: number | null): AppBranch => ({ id, name: id, city, lat, lng });
// 0.01 degrees of latitude are 1.1 km.
const ALL = [branch('1', 'montevideo', -34.9, -56.15), branch('2', 'montevideo', -34.95, -56.15), branch('3', 'maldonado', -34.91, -54.95), branch('4', 'montevideo', null, null)];
const POCITOS = { id: 'montevideo/pocitos', lat: -34.905, lng: -56.15 };
const ids = (branches: AppBranch[] | null) => branches?.map(({ id }) => id);

describe('branchesIn', () => {
  it('takes a city, or the circle around a barrio or a point', () => {
    expect(ids(branchesIn(ALL, { city: 'montevideo' }, []))).toEqual(['1', '2', '4']);
    expect(ids(branchesIn(ALL, { zone: POCITOS.id, radiusKm: 2 }, [POCITOS]))).toEqual(['1']);
    expect(ids(branchesIn(ALL, { lat: -34.95, lng: -56.15, radiusKm: 10 }, []))).toEqual(['1', '2']);
  });

  it('does not guess where an unknown barrio is', () => {
    expect(branchesIn(ALL, { zone: 'montevideo/nuevo', radiusKm: 2 }, [POCITOS])).toBeNull();
  });
});

describe('idBatches', () => {
  it('fills each list up to the 200 characters the catalog takes, and loses no id', () => {
    const many = Array.from({ length: 413 }, (_, index) => String(100_000 + index));
    const batches = idBatches(many);
    expect(batches.every((batch) => batch.length <= 200)).toBe(true);
    expect(batches[0]).toHaveLength(195);
    expect(batches.flatMap((batch) => batch.split(','))).toEqual(many);
    expect(batches).toHaveLength(15);
    expect(idBatches([])).toEqual([]);
  });

  it('reads every discounted branch of Montevideo in one search, not in many', () => {
    const batches = idBatches(Array.from({ length: 413 }, (_, index) => String(100_000 + index)));
    expect(searchesThatFit(batches)).toBe(1);
    expect(searchesThatFit(batches.slice(0, 3))).toBe(8);
    expect(searchesThatFit([...batches, ...batches])).toBe(0);
    expect(searchesThatFit([])).toBe(Infinity);
  });
});

describe('deeperBatches', () => {
  const lines = (id: string, ...names: string[]) => names.map((name) => ({ vendor: { id }, name }));
  const isDish = ({ name }: { name: string }) => name !== 'agua';

  it('reads deeper the branches whose first lines are all drinks, not those with a dish nor those read whole', () => {
    const read = [...lines('1', 'agua', 'agua', 'agua'), ...lines('2', 'agua', 'pizza', 'agua'), ...lines('3', 'agua')];
    expect(deeperBatches(read, isDish, 3, 5)).toEqual({ batches: ['1'], all: true });
  });

  it('asks for five at a time, and says when they are too many', () => {
    const read = Array.from({ length: 130 }, (_, index) => lines(`${index}`, 'agua')).flat();
    const { batches, all } = deeperBatches(read, isDish, 1, 5);
    expect(batches[0]).toBe('0,1,2,3,4');
    expect(batches).toHaveLength(24);
    expect(all).toBe(false);
  });
});

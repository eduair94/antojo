import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MenuOwner } from '@/lib/coeliac-menus';
import type { MenuWords } from '@/lib/taxonomy/diets';

const kitchensRead = vi.fn();
const renderAgainSoon = vi.fn();
vi.mock('@/lib/diet-lines', () => ({ kitchensRead }));
vi.mock('@/lib/render-again', () => ({ renderAgainSoon }));
const { dietsOnMenu } = await import('@/lib/data');
const { menuDiets } = await import('@/lib/menu');

const line = (name: string, description: string | null = null): MenuWords => ({ name, description, section: null });
const branch = (id: string) => ({ vendor: { id, name: `Local ${id}` } }) as unknown as MenuOwner;
const BROWNIE = line('Brownie sin gluten', 'Apto celíacos');
/** Words no menu has: what Claude guessed about a real line (data/taxonomy/diet-asks.json) changes with each refresh. */
const STEAK = line('Bife de chorizo', 'Línea inventada para esta prueba');

/** What the page of a menu says of its lines. */
async function menu(lines: MenuWords[], owners = [branch('1')]) {
  const dietsOf = await dietsOnMenu(lines, owners);
  return lines.map(dietsOf);
}

describe("a menu's own page", () => {
  beforeEach(() => {
    kitchensRead.mockReset().mockResolvedValue(({ vendor }: { vendor: { id: string } }) => (vendor.id === '2' ? 'warns' : 'clean'));
    renderAgainSoon.mockReset();
  });

  it('warns beside its gluten-free lines when another menu of the business does', async () => {
    const [brownie, steak] = await menu([BROWNIE, STEAK], [branch('1'), branch('2')]);
    expect(brownie).toMatchObject({ diets: ['sin-tacc'], coeliac: 'apto', kitchen: 'warns' });
    expect(steak).not.toHaveProperty('kitchen');
    expect(menuDiets([brownie, steak])).toEqual([{ diet: 'sin-tacc', count: 1, kitchen: 'warns' }]);
  });

  it('warns when a line that is not gluten free does', async () => {
    const [brownie] = await menu([BROWNIE, line('Pastas', 'Todo puede contener trazas de gluten')]);
    expect(brownie.kitchen).toBe('warns');
  });

  it('says nothing more when no menu of the business warns', async () => {
    const lines = await menu([BROWNIE, STEAK]);
    expect(lines[0].kitchen).toBe('clean');
    expect(menuDiets(lines)).toEqual([{ diet: 'sin-tacc', count: 1 }]);
    expect(renderAgainSoon).not.toHaveBeenCalled();
  });

  it('is unread, for a minute, when the catalog does not say who warns', async () => {
    kitchensRead.mockResolvedValue(() => 'unread');
    expect((await menu([BROWNIE]))[0].kitchen).toBe('unread');
    expect(renderAgainSoon).toHaveBeenCalledOnce();
  });

  it('asks the catalog nothing for a menu without gluten-free lines', async () => {
    await menu([STEAK]);
    expect(kitchensRead).not.toHaveBeenCalled();
  });
});

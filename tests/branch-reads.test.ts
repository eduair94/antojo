import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as catalog from '@/lib/catalog';
import { branchReads } from '@/lib/branch-reads';

vi.mock('@/lib/catalog', async (original) => ({
  ...(await original<typeof catalog>()),
  vendor: vi.fn(),
  fullMenu: vi.fn(),
  vendorPriceChanges: vi.fn(),
}));

const mocked = vi.mocked(catalog);
const menu = { items: [], page: 1, limit: 200 } as unknown as catalog.MenuPage;

describe('branchReads', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocked.fullMenu.mockResolvedValue(menu);
    mocked.vendorPriceChanges.mockResolvedValue({ items: [], total: 0, page: 1, limit: 100 });
  });

  it('asks for the menu and the price changes without waiting for the branch', async () => {
    let answer!: (detail: catalog.VendorDetail) => void;
    mocked.vendor.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const reads = branchReads('482482');
    expect(mocked.fullMenu).toHaveBeenCalledWith('482482');
    expect(mocked.vendorPriceChanges).toHaveBeenCalledWith('482482', { kind: 'price', limit: 100 });
    answer({ id: '482482' } as catalog.VendorDetail);
    expect(await reads).toMatchObject({ detail: { id: '482482' }, menu: { ok: true }, changes: { ok: true } });
  });

  it('answers null for a branch the catalog does not know, and asks nothing for an impossible id', async () => {
    mocked.vendor.mockRejectedValue(new catalog.CatalogError(404, 'not found'));
    mocked.fullMenu.mockRejectedValue(new catalog.CatalogError(404, 'not found'));
    expect(await branchReads('0')).toBeNull();
    mocked.fullMenu.mockClear();
    expect(await branchReads('../x')).toBeNull();
    expect(mocked.fullMenu).not.toHaveBeenCalled();
  });

  it('lets a catalog outage reach the error page, and keeps the branch when only its menu failed', async () => {
    mocked.vendor.mockRejectedValue(new catalog.CatalogError(502, 'down'));
    await expect(branchReads('1')).rejects.toThrow('down');
    mocked.vendor.mockResolvedValue({ id: '1' } as catalog.VendorDetail);
    mocked.fullMenu.mockRejectedValue(new catalog.CatalogError(502, 'down'));
    expect(await branchReads('1')).toMatchObject({ detail: { id: '1' }, menu: { ok: false } });
  });
});

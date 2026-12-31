import { businessName, isGenericName } from './business-name';
import type { Place, PlaceProductHit, ProductHit, Vendor } from './catalog';
import { placeAtDoor } from './same-door';
import { warnsCoeliacs } from './taxonomy/diets';
import { slugify } from './text';

/**
 * The menus that warn people with coeliac disease on some line ("puede
 * contener trazas", "no apto celíacos"): the kitchen is one, so nothing else
 * of that business is offered as gluten free either, whatever its line says.
 * Pure, tested in tests/coeliac-menus.test.ts; lib/diet-lines.ts reads them.
 *
 * The warning is often on one of the business's menus only: the app's and not
 * its own ("Yin Yang" and "YinYang Café", which the catalog does not link), or
 * one branch's and not another's.
 */
export interface WarnedMenus {
  /** Ids of app branches and of places on Google Maps. */
  ids: ReadonlySet<string>;
  /** Their business names, without the generic ones: two called "Panadería" are not one. */
  names: ReadonlySet<string>;
  branches: readonly Vendor[];
  places: readonly Place[];
}

/** Whose menu a line is on. */
export type MenuOwner = { vendor: Vendor } | { place: Place | null };

const nameOf = (name: string | null) => (name && !isGenericName(businessName(name)) ? slugify(businessName(name)) : null);

/** `lines` and `own`: whatever the searches for warnings found (COELIAC_WARNINGS); the ones that do warn are picked here. */
export function warnedMenus(lines: readonly ProductHit[], own: readonly PlaceProductHit[]): WarnedMenus {
  const branches = lines.filter(({ product }) => warnsCoeliacs(product)).map(({ vendor }) => vendor);
  const places = own.flatMap(({ product, place }) => (place && warnsCoeliacs(product) ? [place] : []));
  const once = <T extends { id: string }>(list: T[]) => [...new Map(list.map((item) => [item.id, item])).values()];
  return {
    ids: new Set([...branches.map(({ id }) => id), ...places.flatMap(({ id, vendorIds }) => [id, ...vendorIds])]),
    names: new Set([...branches, ...places].flatMap(({ name }) => nameOf(name) ?? [])),
    branches: once(branches),
    places: once(places),
  };
}

/** Whether a line is on the menu of a business that warns, on that menu or on another of its own. */
export function isWarnedMenu(warned: WarnedMenus, owner: MenuOwner): boolean {
  if ('vendor' in owner) {
    const { vendor } = owner;
    return warned.ids.has(vendor.id) || warned.names.has(nameOf(vendor.name) ?? '') || placeAtDoor(vendor, warned.places) !== null;
  }
  const { place } = owner;
  if (!place) return false;
  return (
    [place.id, ...place.vendorIds].some((id) => warned.ids.has(id)) ||
    warned.names.has(nameOf(place.name) ?? '') ||
    warned.branches.some((branch) => placeAtDoor(branch, [place]) !== null)
  );
}

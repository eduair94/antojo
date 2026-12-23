/**
 * Which place of the catalog a video talks about: the options, and the answer
 * when the video names the place's own Instagram. Pure, tested in
 * tests/creators-match.test.ts; Claude picks when there is no such account
 * (link.ts).
 */
import { normalize } from '../../lib/text';
import type { CatalogBranch, CatalogPlace, CatalogPlaces } from '../tops/common';
import { NameIndex, nameGroups } from '../tops/names';

/** A place with its delivery branches, or a branch no place is linked to. */
export interface Option {
  placeId: string | null;
  vendorIds: string[];
  name: string;
  /** For Claude: kind, street, city, reviews. */
  about: string;
  street: string;
  city: string;
}

const placeOption = (place: CatalogPlace): Option => ({
  placeId: place.id,
  vendorIds: place.vendorIds,
  name: place.name,
  about: [place.kind, place.street, place.city, `${place.ratingCount ?? 0} opiniones`, place.closed === 'permanent' && 'cerrado'].filter(Boolean).join(' · '),
  street: normalize(place.street ?? ''),
  city: normalize(place.city ?? ''),
});

const branchOption = (branch: CatalogBranch): Option => ({
  placeId: null,
  vendorIds: [branch.id],
  name: branch.name,
  about: ['solo en delivery', branch.city].filter(Boolean).join(' · '),
  street: '',
  city: normalize(branch.city ?? ''),
});

/** The one option at the address or in the city the video gives; all of them when it does not tell them apart. */
export function atPlace(options: readonly Option[], where: string | null): Option[] {
  if (!where || options.length < 2) return [...options];
  const said = ` ${normalize(where).replace(/[^a-z0-9ñ]+/g, ' ')} `;
  // "Av Italia 1234": the street's own words and the number, both.
  const sameStreet = options.filter(({ street }) => {
    const words = street.split(/[^a-z0-9ñ]+/).filter((word) => word.length > 3 || /^\d{2,}$/.test(word));
    return words.length >= 2 && words.some((word) => /^\d+$/.test(word)) && words.every((word) => said.includes(` ${word} `));
  });
  if (sameStreet.length > 0) return sameStreet;
  const sameCity = options.filter(({ city }) => city && said.includes(` ${city} `));
  return sameCity.length > 0 ? sameCity : [...options];
}

const handle = (account: string) => account.trim().replace(/^@/, '').toLowerCase();

export class Matcher {
  private readonly names: NameIndex;
  private readonly byId = new Map<string, Option>();
  private readonly byAccount = new Map<string, Option[]>();

  constructor(catalog: CatalogPlaces) {
    this.names = new NameIndex(nameGroups(catalog));
    for (const place of catalog.places) {
      const option = placeOption(place);
      this.byId.set(place.id, option);
      if (place.instagram) this.byAccount.set(handle(place.instagram), [...(this.byAccount.get(handle(place.instagram)) ?? []), option]);
    }
    for (const branch of catalog.vendors) this.byId.set(`v${branch.id}`, branchOption(branch));
  }

  /** The places whose Instagram the video names. */
  account(name: string | null): Option[] {
    return name ? (this.byAccount.get(handle(name)) ?? []) : [];
  }

  /** Places with a name like this one, likeliest first. */
  options(name: string, limit = 24): Option[] {
    return this.names
      .candidates(name, 10)
      .flatMap(({ placeIds, vendorIds }) => {
        const places = placeIds.flatMap((id) => this.byId.get(id) ?? []);
        const linked = new Set(places.flatMap((place) => place.vendorIds));
        return [...places, ...vendorIds.flatMap((id) => (linked.has(id) ? [] : (this.byId.get(`v${id}`) ?? [])))];
      })
      .slice(0, limit);
  }
}

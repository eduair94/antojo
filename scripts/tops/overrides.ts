import type { ResolvedName } from './common';

/**
 * What Claude got wrong in resolve.ts, by written name (lower case, without
 * accents). Checked by hand: say why next to each one.
 */
const MAYO: ResolvedName = { name: '25 de Mayo', status: 'local', placeIds: ['13244226578095142245'], vendorIds: ['572080', '138803'] };
const LA_PERDIZ = '6521080010262265178';
const ONCE_CATORCE: ResolvedName = { name: 'Once Catorce', status: 'local', placeIds: ['9323555669509940536'], vendorIds: [] };
const PORTEZUELO: ResolvedName = { name: 'Portezuelo', status: 'marca', placeIds: [], vendorIds: [] };
const PUNTA_BALLENA: ResolvedName = { name: 'Punta Ballena', status: 'marca', placeIds: [], vendorIds: [] };

export const OVERRIDES: Record<string, ResolvedName> = {
  // The bakery of Ciudad Vieja, read as the date.
  '25 de mayo': MAYO,
  '25 de mayo|dulce': MAYO,
  // The grill at Libertad 2436 writes its number in words and was called La Barra 1114.
  '1114': ONCE_CATORCE,
  '1114 parrillada': ONCE_CATORCE,
  '1114 la barra': ONCE_CATORCE,
  'la barra 1114': ONCE_CATORCE,
  'barra 1114': ONCE_CATORCE,
  // Not the one of Rivera, a namesake.
  'la perdiz': { name: 'La Perdiz', status: 'local', placeIds: [LA_PERDIZ], vendorIds: [] },
  // Three pizzerias of La Floresta, Montevideo and Maldonado, and a grill, each named by one to three people.
  'la barra': { name: 'La Barra', status: 'ninguno', placeIds: [], vendorIds: [] },
  // The dessert ("el masini de Carrera"), not the shop Casa Masini.
  'masini|dulce': { name: 'Massini', status: 'ninguno', placeIds: [], vendorIds: [] },
  // Lines of a brand, sold with both names ("Alfajor Portezuelo Black 3 Deseos", "Alfajor Surprise Punta Ballena").
  'black|dulce': { ...PORTEZUELO, line: 'Black' },
  'black de nieve|dulce': { ...PORTEZUELO, line: 'Black' },
  'surprise|dulce': { ...PUNTA_BALLENA, line: 'Surprise' },
  'surprise negro|dulce': { ...PUNTA_BALLENA, line: 'Surprise' },
  'triple de punta ballena|dulce': { ...PUNTA_BALLENA, line: 'Triple' },
};

/** Opinions that are true and do not belong in a list: food, then the name as names.json writes it. */
export const NOT_RANKED: Record<string, Record<string, string>> = {
  alfajor: {
    Vascolet: 'no longer made: people miss it',
    'Alejandro Vascolet': 'no longer made: people miss it',
    Conaprole: 'no longer made: people miss it',
    Yoyo: 'a kind of alfajor that Juanito, Salvador and many bakeries make',
    'Yo-Yo': 'a kind of alfajor that Juanito, Salvador and many bakeries make',
  },
  bizcochos: { 'Martín Fierro': 'a kind of bizcocho that many bakeries make, not the bakery of that name' },
  cafe: { 'Museo Casapueblo': 'Google has it as a café, and its score is the museum’s' },
  pancho: { 'Montevideo Bakery': 'sells the bun, not the hot dog' },
  shawarma: { 'Shawarma Barquisimeto': 'its nine opinions are the replies to one thread where the business presents itself' },
};

import { normalize } from '../text';
import type { CategorySlug, DrinkTypeSlug } from './schema';

/**
 * Kind of drink from its name ("Cappuccino frappé" → café, "Cerveza MBC Red"
 * → cervezas). Plain word rules, no model call: drink names are short and
 * brand-heavy, and the same rules run in the build and in the tests.
 * Rules are tried in order; the first family with a matching word wins.
 */

type Rule = readonly [DrinkTypeSlug, RegExp];

/** Word list → regular expression on whole words of the normalized name. */
const words = (...list: string[]) => new RegExp(`(?:^|[^a-z0-9])(?:${list.join('|')})(?=$|[^a-z0-9])`);

const NO_ALCOHOL: readonly Rule[] = [
  ['energizantes', words('red ?bull', 'monster', 'speed', 'energizantes?', 'energy', 'gatorade', 'powerade', 'isotonica?s?', 'burn')],
  // Before coffee: "Té chai latte", "Frappuccino de té matcha" are tea drinks.
  [
    'te',
    words(
      'te',
      'tes',
      'chai',
      'matcha',
      'earl grey',
      'english breakfast',
      'mate',
      'mate cocido',
      'infusion(es)?',
      'tisanas?',
      'kombucha',
      'bubble tea',
      'yerba',
      'manzanilla',
      'cedron',
      'tilo',
      'rooibos',
    ),
  ],
  [
    'cafe',
    words(
      'cafe',
      'cafes',
      'coffee',
      'cap+uc+h?ino',
      'capuchino',
      'latte',
      'lattes',
      'espress?o',
      'expres+o',
      'cortado',
      'americano',
      'macchiato',
      'mocc?h?a',
      'moka',
      'moc+ac+ino',
      'flat white',
      'cold brew',
      'frap+uc+ino',
      'lagrima',
      'long black',
      'ristretto',
      'affogato',
    ),
  ],
  ['licuados', words('licuados?', 'smoothies?', 'batidos?', 'milk ?shakes?', 'mc ?shakes?', 'shakes?', 'frappes?', 'yogur bebible', 'acai con')],
  [
    'jugos',
    words('jugos?', 'zumos?', 'exprimidos?', 'limonadas?', 'pomelada', 'naranjada', 'refresher', 'detox', 'agua de coco', 'agua de jamaica', 'aguas? frescas?', 'horchata', 'acai'),
  ],
  ['chocolate', words('chocolate', 'chocolatada', 'submarino', 'leche', 'bebida lactea', 'cacao', 'nesquik', 'cocoa')],
  // Tonic water is a soda, whatever its name says.
  ['gaseosas', words('agua tonica', 'tonica')],
  ['aguas', words('aguas?', 'soda', 'salus', 'nativa', 'matutina', 'vitale', 'sirte', 'dasani', 'aquarius', 'h2oh')],
  [
    'gaseosas',
    words(
      'coca',
      'coca ?cola',
      'pepsi',
      'sprite',
      'fanta',
      '7 ?up',
      'seven up',
      'mirinda',
      'paso de los toros',
      'pomelo',
      'pomelo light',
      'gaseosas?',
      'refrescos?',
      'cola',
      'malta',
      'ginger ale',
      'guarana',
      'schweppes',
      'nix',
    ),
  ],
  // Fruit alone ("Frutilla naranja", "Maracuyá"): a juice.
  [
    'jugos',
    words('naranja', 'frutilla', 'maracuya', 'durazno', 'manzana', 'anana', 'mango', 'kiwi', 'limon', 'banana', 'frutos rojos', 'frutas?', 'pera', 'sandia', 'melon', 'uva'),
  ],
];

const ALCOHOL: readonly Rule[] = [
  // Before beer and wine: "Gin tonic", "Clericó", "Fernet con coca" are mixed drinks.
  [
    'tragos',
    words(
      'tragos?',
      'cocteles?',
      'cocktails?',
      'caipi\\w*',
      'mojitos?',
      'fernandito',
      'fernet con',
      'gin tonic',
      'sours?',
      'spritz',
      'aperol',
      'negroni',
      'sangria',
      'clerico',
      'daiquiri',
      'margarita',
      'pina colada',
      'cuba libre',
      'destornillador',
      'frozen',
      'tequila sunrise',
      'cosmopolitan',
      'old fashioned',
      'mimosa',
      'michelada',
      'medio y medio',
    ),
  ],
  [
    'cervezas',
    words(
      'cervezas?',
      'birras?',
      'ipa',
      'apa',
      'lager',
      'stout',
      'porter',
      'pilsen',
      'pilsner',
      'pale ale',
      'golden',
      'patricia',
      'zillertal',
      'stella( artois)?',
      'heineken',
      'corona',
      'budweiser',
      'schneider',
      'mbc',
      'chiripa',
      'quilmes',
      'brahma',
      'miller',
      'nortena',
    ),
  ],
  [
    'vinos',
    words(
      'vinos?',
      'tannat',
      'cabernet',
      'malbec',
      'merlot',
      'chardonnay',
      'sauvignon',
      'pinot',
      'rosado',
      'albarino',
      'marselan',
      'syrah',
      'tempranillo',
      'torrontes',
      'moscatel',
      'espumantes?',
      'champagne',
      'champan',
      'prosecco',
      'cava',
      'sidras?',
      'blend',
    ),
  ],
  [
    'destilados',
    words(
      'whisky',
      'whiskey',
      'vodka',
      'gin',
      'ron',
      'rum',
      'tequila',
      'licor',
      'licores',
      'grappa',
      'grapa',
      'grappamiel',
      'cana',
      'sake',
      'pisco',
      'fernet',
      'aperitivo',
      'amargo',
      'campari',
      'jagermeister',
      'mezcal',
      'cachaca',
      'cognac',
      'brandy',
      'vermut',
      'vermouth',
      'baileys',
    ),
  ],
];

function firstMatch(name: string, rules: readonly Rule[]): DrinkTypeSlug | undefined {
  return rules.find(([, pattern]) => pattern.test(name))?.[0];
}

/**
 * Kind of drink for a name, given the category the classifier gave it. A drink
 * filed as alcoholic tries the alcoholic families first ("Batido de mango
 * frozen" is a cocktail), any other the families without alcohol first
 * ("Cerveza sin alcohol" still lands in beers through the second pass).
 */
export function drinkTypeOf(name: string, category: CategorySlug): DrinkTypeSlug {
  const text = normalize(name).replace(/[^a-z0-9ñ]+/g, ' ');
  const alcoholic = category === 'bebidas-alcoholicas';
  const order = alcoholic ? [ALCOHOL, NO_ALCOHOL] : [NO_ALCOHOL, ALCOHOL];
  for (const rules of order) {
    const type = firstMatch(text, rules);
    if (type) return type;
  }
  return alcoholic ? 'tragos' : 'otras';
}

/**
 * Kind of a whole drink entry: its name decides; when the name says nothing
 * ("Pura vida"), the most common kind among the menu names it groups.
 */
export function drinkTypeOfEntry(name: string, category: CategorySlug, memberNames: readonly string[]): DrinkTypeSlug {
  const fallback = category === 'bebidas-alcoholicas' ? 'tragos' : 'otras';
  const own = drinkTypeOf(name, category);
  if (own !== fallback) return own;
  const votes = new Map<DrinkTypeSlug, number>();
  for (const member of memberNames) {
    const type = drinkTypeOf(member, category);
    if (type !== fallback) votes.set(type, (votes.get(type) ?? 0) + 1);
  }
  return [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? fallback;
}

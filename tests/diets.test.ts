import { describe, expect, it } from 'vitest';
import { coeliacNote, dietSearches, warnsCoeliacs, lineDiets, statedDiets, statesDiets } from '@/lib/taxonomy/diets';

describe('statedDiets', () => {
  it('reads diets the menu states in words', () => {
    expect(statedDiets('Hamburguesa vegana de lentejas')).toEqual(['vegano', 'vegetariano']);
    expect(statedDiets('Pizza sin TACC')).toEqual(['sin-tacc']);
    expect(statedDiets('Torta apta celíacos')).toEqual(['sin-tacc']);
    expect(statedDiets('Fainá S.T.A.C.C. / sin T.A.C.C.')).toEqual(['sin-tacc']);
    expect(statedDiets('Brownie gluten-free')).toEqual(['sin-tacc']);
    expect(statedDiets('Rolls veggies (8)')).toEqual(['vegetariano']);
    expect(statedDiets('Burger plant based')).toEqual(['vegano', 'vegetariano']);
  });

  it('never guesses from ingredients', () => {
    expect(statedDiets('Coca-Cola 600 ml')).toEqual([]);
    expect(statedDiets('Ensalada de rúcula y tomate')).toEqual([]);
  });

  it.each([
    'Alfajor de maicena. No apto celíacos',
    'Tarta. No apto para celiacos.',
    'Pan. No es apto para personas celíacas',
    'Pizza. No recomendado para celíacos',
    'Torta. No es 100% apta para celíacos',
    'Pan. No es sin gluten',
  ])('does not take a denial for the diet: %s', (text) => {
    expect(statedDiets(text)).toEqual([]);
  });

  it('keeps "sin gluten" when the same line warns people with coeliac disease', () => {
    expect(statedDiets('Brownie sin gluten. No apto celíacos')).toEqual(['sin-tacc']);
  });

  it('does not take the denial of another thing for the one of the diet', () => {
    expect(statedDiets('No contiene harina de trigo, apto celíacos')).toEqual(['sin-tacc']);
    expect(statedDiets('Bowl. No incluye bebida. Vegano')).toEqual(['vegano', 'vegetariano']);
  });

  it('reads that a dish is not vegan or vegetarian', () => {
    expect(statedDiets('Salsa no vegana')).toEqual([]);
    expect(statedDiets('Ravioles. No es apto vegetarianos')).toEqual([]);
  });
});

describe('a gluten-free bread', () => {
  const states = (name: string, description: string) => statesDiets({ name, description }, ['sin-tacc']);

  it('speaks for what is served on it, not for something breaded beside it', () => {
    expect(states('Areburger clásica', 'Pan de maíz sin gluten, hamburguesa, lechuga, tomate y huevo.')).toBe(true);
    expect(states('Areburger mixta', 'Pan de maíz sin gluten, hamburguesa, croqueta de pollo, lechuga, tomate y huevo.')).toBe(false);
    expect(states('Milanesa al pan', 'Pan sin gluten, lechuga, tomate y mayonesa.')).toBe(false);
    expect(states('Milanesa con papas fritas', 'Milanesa de carne o pollo acompañada con papas fritas. Sin gluten')).toBe(true);
  });
});

describe('a section of the menu', () => {
  const inSection = (section: string) => lineDiets({ name: 'Medialuna', section }).diets ?? [];

  it.each([
    'Sin gluten',
    'Entradas (sin gluten)',
    'Desayuno/merienda - sin gluten',
    'Alimentos sin gluten (productos horneados y congelados)',
    'Dulces congelados - Gluten-free',
    'Celíacos',
  ])('speaks for its lines: %s', (section) => expect(inSection(section)).toEqual(['sin-tacc']));

  it.each([
    'Espacio Dulce & Sin Gluten',
    'Sin tacc o sin azúcar',
    'Hamburguesas al pan (carne o vegetarianas)',
    'Chivitos al plato (carne, pollo o vegetariano)',
    'Rolls veggie / california',
  ])('that mixes kinds says nothing of one line: %s', (section) => expect(inSection(section)).toEqual([]));

  it.each(['Entradas (veganas y vegetarianas)', 'Veganos/Vegetarianos', 'Vegetariano-Vegano', 'Vegetarian & vegan'])('of two diets promises the wider one: %s', (section) =>
    expect(inSection(section)).toEqual(['vegetariano']),
  );

  it('keeps its warning', () => {
    expect(lineDiets({ name: 'Brownie', section: 'Sin gluten (no apto celíacos)' })).toEqual({ diets: ['sin-tacc'], coeliac: 'no-apto' });
  });
});

describe('a gluten-free option', () => {
  const diets = (name: string, description?: string, section?: string) => lineDiets({ name, description, section }).diets ?? [];

  it.each([
    ['Pan de molde', 'Harina de trigo, integral o sin TACC'],
    ['Hamburguesa clásica', 'Si desea pan sin gluten debe pedirlo'],
    ['Pizza muzzarella', 'Disponible también sin gluten'],
    ['Pizza muzzarella', 'Opción sin gluten'],
    ['Tarta de manzana', 'Consultá por la versión sin TACC'],
    ['Milanesa', 'Tenemos opciones para celíacos'],
    ['Empanada', 'Sin gluten a pedido'],
    ['Pizza (opción sin gluten)', undefined],
    ['Hamburguesa con pan común o sin gluten', undefined],
    ['Tostadas', 'Pan integral con mix de semillas y dips (con pan sin gluten $ 240)'],
    ['Tostada con queso fundido', 'Pan blanco con huevo revuelto (con pan sin gluten $ 385)'],
    ['Hamburguesa', 'Pan sin gluten +$60'],
    ['Hamburguesa', 'Con pan sin gluten $50 más'],
    ['Hamburguesa', 'Extra pan sin gluten $60'],
    ['Pizza', 'Masa sin gluten: $80 extra'],
    ['Hamburguesa', 'Reemplazá por pan sin gluten'],
    ['Pizza', 'Cambiá la masa por masa sin gluten'],
    ['Hamburguesa', 'Elige pan sin gluten'],
    ['Hamburguesa', 'Carne y cheddar. Sumá pan sin gluten'],
    ['Hamburguesa', 'Pan sin gluten: sumá $60'],
    ['Hamburguesa', 'Pan sin gluten a $60'],
    ['Hamburguesa', 'Pan sin gluten (60 pesos más)'],
    ['Pizza', 'Muzzarella, opc. sin gluten'],
    ['Sándwich', 'Pan: blanco / integral / sin gluten'],
    ['Sándwich', 'Pan de campo, queso, pan sin gluten'],
    ['Pizza (sin gluten +$80)', undefined],
    ['Ñoquis (sin gluten: consultar)', undefined],
    ['Tarta de verduras', 'Harina de trigo. Apta para celíacos: consultar'],
  ])('on request does not make the dish gluten free: %s / %s', (name, description) => expect(diets(name, description)).toEqual([]));

  it.each([
    ['Merienda para dos', '2 cafés, 2 medialunas, alfajor sin gluten'],
    ['Box desayuno', 'Tostadas, jugo, granola sin gluten y yogur'],
    ['Combo hamburguesa', 'Hamburguesa, papas y brownie sin gluten'],
    ['Café + alfajor sin gluten', undefined],
  ])('among several things does not make the set gluten free: %s / %s', (name, description) => expect(diets(name, description)).toEqual([]));

  it('as an ingredient says nothing of the dish', () => {
    expect(diets('Yogur con frutas', 'Yogur natural, frutas de estación, granola sin gluten')).toEqual([]);
  });

  it('is the dish when it is said of all of it or of what it is made on', () => {
    expect(diets('Opciones sin gluten')).toEqual(['sin-tacc']);
    expect(diets('Pizza muzzarella', 'Masa sin gluten, salsa de tomate y muzzarella')).toEqual(['sin-tacc']);
    expect(diets('Brownie', 'Chocolate y nueces. Sin gluten')).toEqual(['sin-tacc']);
    expect(diets('Combo milanesa', 'Milanesas, papas y dips. Sin gluten.')).toEqual(['sin-tacc']);
    expect(diets('Medialuna', undefined, 'Opciones sin gluten')).toEqual(['sin-tacc']);
  });

  it('a choice of fillings is not a vegetarian dish', () => {
    expect(diets('Empanadas', 'Pollo, vegetariana, carne')).toEqual([]);
    expect(diets('Wok', 'Con pollo o vegetariano')).toEqual([]);
    expect(diets('Ensalada', 'Vegana o vegetariana')).toEqual(['vegetariano']);
    expect(diets('Yakisoba', 'Con pollo o lomo de res, opc. veggie')).toEqual([]);
    expect(diets('24 tequeños', 'Elige entre nuestros sabores veggie, fiambre, queso y bacon')).toEqual([]);
    expect(diets('Arma tu power wrap', 'Eligiendo tus bases, proteína, veggies')).toEqual([]);
    expect(diets('Gyozas', 'Cerdo - Camarón y Queso - Vegetarianas')).toEqual([]);
    expect(diets('Mr. Veggie y chiken')).toEqual([]);
    expect(diets('Tacos vegetarianos x3 (y opc vegana)')).toEqual(['vegetariano']);
    expect(diets('Hamburguesa de lentejas', 'Sin carne, vegana')).toEqual(['vegano', 'vegetariano']);
  });
});

it('reads a text that repeats itself without getting stuck', () => {
  const started = performance.now();
  lineDiets({ name: `Pizza, ${'sin gluten '.repeat(200)}rica`, description: `${'sin tacc sin gluten vegana '.repeat(200)}y rica` });
  expect(performance.now() - started).toBeLessThan(1000);
});

describe('a description that says no', () => {
  it.each([
    'No es un producto apto para celíacos',
    'No apto para diabéticos ni celíacos',
    'No apto para veganos ni celíacos',
    'No apto para los celíacos',
    'No aptas p/celíacos',
    'No lo recomendamos para celíacos',
    'No está libre de gluten',
    'Contiene gluten, los celíacos no deben consumirlo',
    'Contiene gluten',
  ])('states no diet, in the name nor in the description: %s', (denial) => {
    expect(lineDiets({ name: 'Alfajor', description: denial })).toEqual({});
    expect(lineDiets({ name: `Alfajor. ${denial}` })).toEqual({});
  });

  it.each(['No apto para diabéticos ni celíacos', 'No aptas p/celíacos', 'No lo recomendamos para celíacos', 'Contiene gluten'])(
    'warns when the name says "sin gluten": %s',
    (description) => expect(lineDiets({ name: 'Alfajor sin gluten', description }).coeliac).toBe('no-apto'),
  );
});

describe('warnsCoeliacs', () => {
  it('reads the warnings about the kitchen, as menus write them', () => {
    for (const line of [
      { name: 'Toston sin gluten', description: 'Toston sin gluten (no apto para celiacos)' },
      { name: 'Alfajor de maicena sin gluten', section: 'Sin gluten (no apto celíacos)' },
      { name: 'Maicena', description: 'Alfajor de maicena, es elaborado sin gluten (puede contener contaminación cruzada)' },
      { name: 'Brownie sin harina', description: 'Delicioso brownie libre de harina. nuestra planta manipula tacc.' },
      { name: 'Chipá chato', description: 'Chipá, pan de queso de mandioca, sin harina de trigo. no apto para celíacos' },
    ])
      expect(warnsCoeliacs(line), line.name).toBe(true);
  });

  it('not one ordinary product that is not for them, nor a kitchen that is', () => {
    for (const line of [
      { name: 'Pinta cookies & cream', description: 'Pinta de 375 g de helado de cookies & cream. no apto para celiacos.' },
      { name: 'Cookies avena y pasas', description: 'Masa de vainilla de avena con pasas de uva (contiene trigo).' },
      { name: 'Pizza sin gluten', description: 'Apta para celíacos, sin contaminación cruzada' },
      { name: 'Papas fritas' },
    ])
      expect(warnsCoeliacs(line), line.name).toBe(false);
  });
});

describe('coeliacNote', () => {
  it('tells what a line says to people with coeliac disease', () => {
    const note = (description: string) => coeliacNote({ name: 'Budín sin gluten', description });
    expect(note('Apto para celíacos')).toBe('apto');
    expect(note('No apto para celíacos')).toBe('no-apto');
    expect(note('Puede contener trazas de gluten')).toBe('trazas');
    expect(note('Posible contaminación cruzada')).toBe('trazas');
    expect(note('En nuestra cocina puede existir contaminación cruzada')).toBe('trazas');
    expect(note('Elaborado en espacio donde también se manipulan productos con gluten')).toBe('trazas');
    expect(note('Puede contener trazas de maní y trigo')).toBe('trazas');
    expect(note('Nuestra planta manipula TACC')).toBe('trazas');
    expect(note('Puede contener algún microgramo de gluten')).toBe('trazas');
    expect(note('Solo manipulamos productos sin TACC')).not.toBe('trazas');
    expect(note('Con limón')).toBeNull();
    expect(note('Cocina exclusiva, sin contaminación cruzada')).toBeNull();
    expect(note('Puede contener trazas de frutos secos')).toBeNull();
  });

  it.each(['No, apto celíacos', 'Celíacos: no apto', 'Celíacos abstenerse', 'Prohibido para celíacos', 'No apto para alérgicos, celíacos'])(
    'reads every way of saying it is not for them: %s',
    (description) => {
      expect(coeliacNote({ name: 'Budín sin gluten', description })).toBe('no-apto');
      expect(lineDiets({ name: 'Budín', description })).toEqual({});
    },
  );

  it.each([
    'No podemos evitar contaminación cruzada',
    'No garantizamos ausencia de trazas',
    'No está libre de contaminación cruzada',
    'Elaborado en cocina con harina de trigo',
    'Se elabora en el mismo lugar que productos con gluten',
    'Existe riesgo de contacto con gluten',
  ])('reads a kitchen with flour: %s', (description) => expect(coeliacNote({ name: 'Budín sin gluten', description })).toBe('trazas'));

  it('promises nothing without a certificate, nor warns where there is no flour', () => {
    for (const description of [
      'Sin certificación para celíacos',
      'Cocina libre de gluten',
      'Local 100% gluten free',
      'Harina de trigo sarraceno',
      'Evitamos el contacto con gluten',
    ])
      expect(coeliacNote({ name: 'Budín sin gluten', description }), description).toBeNull();
  });

  it.each([
    'Sin gluten pero puede contener trazas de gluten',
    'Sin TACC con riesgo de contaminación cruzada',
    'Libre de gluten - se manipula trigo',
    'Sin harina puede contener contaminación cruzada',
    'Sin gluten y sin lactosa puede contener trazas de gluten',
    'Sin gluten ni lactosa pero puede contener trazas de gluten',
  ])('keeps a kitchen warning after an ingredient claim even without punctuation: %s', (description) => {
    const line = { name: 'Brownie apto para celíacos', description };
    expect(coeliacNote(line)).toBe('trazas');
    expect(warnsCoeliacs(line)).toBe(true);
  });

  it.each([
    'Sin gluten ni trazas de gluten',
    'Sin gluten ni riesgo de contaminación cruzada',
    'Sin gluten ni lactosa ni trazas de gluten',
    'Sin gluten y sin riesgo de contaminación cruzada',
    'Libre de gluten sin contaminación cruzada',
    'No puede contener trazas de gluten',
  ])('keeps an explicit denial of traces: %s', (description) => expect(warnsCoeliacs({ name: 'Brownie', description })).toBe(false));

  it('a warning wins over a promise', () => {
    expect(coeliacNote({ name: 'Pizza sin gluten', description: 'Apta para celíacos. Puede existir contaminación cruzada' })).toBe('trazas');
  });

  it('goes only with a gluten-free line, and a line with nothing to say has no fields', () => {
    expect(lineDiets({ name: 'Brownie sin gluten', description: 'No apto celíacos' })).toEqual({ diets: ['sin-tacc'], coeliac: 'no-apto' });
    expect(lineDiets({ name: 'Wok vegano', description: 'No apto celíacos' })).toEqual({ diets: ['vegano', 'vegetariano'] });
    expect(lineDiets({ name: 'Milanesa' })).toEqual({});
  });
});

describe('statesDiets', () => {
  it('asks for every diet at once, in the name, the section or the description', () => {
    const line = { name: 'Pizza muzzarella', section: 'Sin gluten', description: 'Vegetariana' };
    expect(statesDiets(line, ['sin-tacc', 'vegetariano'])).toBe(true);
    expect(statesDiets(line, ['sin-tacc', 'vegano'])).toBe(false);
    expect(statesDiets({ name: 'Pizza', section: null, description: null }, [])).toBe(true);
  });
});

describe('dietSearches', () => {
  it('writes the diet the ways menus do, after the words typed', () => {
    expect(dietSearches(['sin-tacc'], 'pizza').slice(0, 2)).toEqual(['pizza sin gluten', 'pizza sin tacc']);
    expect(dietSearches([])).toEqual([]);
  });

  it('searches the rarest of several diets', () => {
    expect(dietSearches(['vegetariano', 'sin-tacc'])).toEqual(dietSearches(['sin-tacc']));
  });
});

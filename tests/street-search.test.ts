import { describe, expect, it } from 'vitest';
import { areaNamed, matchingPlaces, rowPlace, streetQuery, streetReadings, type StreetRow } from '@/lib/street-search';

const CITIES = ['Montevideo', 'Salto', 'Las Piedras', 'Punta del Este', 'Rivera', 'Canelones', 'Maldonado', 'Florida', 'Artigas', 'Treinta y Tres'];

const door = (nomVia: string, portalNumber: number, localidad = 'MONTEVIDEO', departamento = localidad, lat = -34.89, lng = -56.16): StreetRow => ({
  type: 'CALLEyPORTAL',
  address: `${nomVia} ${portalNumber}`,
  nomVia,
  portalNumber,
  localidad,
  departamento,
  lat,
  lng,
});

describe('streetQuery', () => {
  it('leaves out the flat, which no map knows', () => {
    for (const typed of ['26 de marzo 1100 apto 302', '26 de marzo 1100, ap. 3', '26 de marzo 1100 piso 2', '26 de marzo 1100 apto. 3 B'.replace(' B', 'B')])
      expect(streetQuery(typed)).toMatchObject({ street: '26 de marzo 1100', door: 1100, city: null });
    expect(streetQuery('26 de marzo 1100 apto 302, Montevideo')).toMatchObject({ street: '26 de marzo 1100', city: 'Montevideo' });
  });

  it('reads a corner however it is written, but not a street with "y" in its name and a door', () => {
    for (const typed of [
      'Ellauri y 21 de setiembre',
      'Ellauri esq. 21 de setiembre',
      'Ellauri esquina 21 de setiembre',
      'Ellauri / 21 de setiembre',
      'Ellauri casi 21 de setiembre',
    ])
      expect(streetQuery(typed)).toMatchObject({ street: 'Ellauri esquina 21 de setiembre', corner: true });
    expect(streetQuery('José Batlle y Ordóñez 2500')).toMatchObject({ street: 'José Batlle y Ordóñez 2500', door: 2500 });
  });

  it('takes the city after a comma or at the end, not the street named after one', () => {
    expect(streetQuery('Sarandí 700 Salto', CITIES)).toEqual({ street: 'Sarandí 700', city: 'Salto', door: 700, corner: false });
    expect(streetQuery('Artigas 550 las piedras', CITIES)).toMatchObject({ street: 'Artigas 550', city: 'Las Piedras', door: 550 });
    expect(streetQuery('Gorlero 800, Punta del Este', CITIES)).toMatchObject({ street: 'Gorlero 800', city: 'Punta del Este', door: 800 });
    expect(streetQuery('Rivera 2010', CITIES)).toMatchObject({ street: 'Rivera 2010', city: null, door: 2010 });
    expect(streetQuery('Rivera', CITIES)).toMatchObject({ street: 'Rivera', city: null });
  });
});

describe('streets of Montevideo named after a city', () => {
  it('keeps the corner', () => {
    for (const [typed, street] of [
      ['Soca y Rivera', 'Soca esquina Rivera'],
      ['Ejido y Canelones', 'Ejido esquina Canelones'],
      ['Yaguarón esq. Maldonado', 'Yaguarón esquina Maldonado'],
      ['Sarandi y Treinta y Tres', 'Sarandi esquina Treinta y Tres'],
      ['Batlle y Ordóñez y Rivera', 'Batlle y Ordóñez esquina Rivera'],
      ['Rivera e Ibicuy', 'Rivera esquina Ibicuy'],
    ])
      expect(streetReadings(typed, CITIES)).toEqual([{ street, city: null, door: null, corner: true }]);
  });

  it('reads a corner that may also close with a city both ways, the street first', () => {
    expect(streetReadings('Soca y Fructuoso Rivera', CITIES).map(({ street, city }) => [street, city])).toEqual([
      ['Soca esquina Fructuoso Rivera', null],
      ['Soca esquina Fructuoso', 'Rivera'],
    ]);
  });

  it('does not take the name of the street for the city', () => {
    for (const typed of ['Bulevar Artigas', 'Avenida Rivera', 'Fructuoso Rivera']) expect(streetReadings(typed, CITIES)).toMatchObject([{ street: typed, city: null }]);
    expect(streetQuery('Avenida Italia 4500 esquina Rivera', CITIES)).toMatchObject({ street: 'Avenida Italia 4500', city: null, door: 4500 });
  });
});

it('asks for a corner the way the service answers fast: no "avenida", and a street that starts with a number second', () => {
  expect(streetQuery('Av. Rivera y Arocena')).toMatchObject({ street: 'Rivera esquina Arocena', corner: true });
  expect(streetQuery('Bulevar Artigas y Rivera')).toMatchObject({ street: 'Artigas esquina Rivera', corner: true });
  expect(streetQuery('18 de Julio y Río Branco')).toMatchObject({ street: 'Río Branco esquina 18 de Julio', corner: true });
});

describe('everyday ways to write the door', () => {
  it('reads them all as the same address', () => {
    for (const typed of [
      '8 de octubre nro 2700',
      '8 de octubre nro. 2700',
      '8 de octubre n° 2700',
      '8 de octubre #2700',
      '8 de octubre 2700/302',
      '8 de octubre 2700 esquina Garibaldi',
    ])
      expect(streetQuery(typed)).toMatchObject({ street: '8 de octubre 2700', door: 2700, corner: false });
    expect(streetQuery('8 de octubre 2700, Montevideo, Uruguay')).toMatchObject({ street: '8 de octubre 2700', city: 'Montevideo', door: 2700 });
    expect(streetQuery('Br. Artigas 1454')).toMatchObject({ street: 'Bulevar Artigas 1454', door: 1454 });
    for (const typed of ['Calle 20 / 27', 'Calle 20 y 27', 'Calle 20 esq. 27']) expect(streetQuery(typed)).toMatchObject({ street: 'Calle 20 esquina 27', corner: true });
  });
});

describe('matchingPlaces', () => {
  // What the service answered on 2026-12-25 for "8 de octubre 2700, Montevideo" and for the whole country.
  const october = [
    door('AVENIDA 8 DE OCTUBRE', 2699),
    door('28 DE OCTUBRE', 402),
    door('12 DE OCTUBRE', 5409),
    door('8 DE OCTUBRE', 3145, 'SALTO', 'SALTO', -31.387, -57.933),
    door('8 DE OCTUBRE', 1053, 'DOLORES', 'SORIANO', -33.878, -57.368),
  ];

  it('keeps the street asked for where its numbers get that far, with the number as typed', () => {
    expect(matchingPlaces(october, streetQuery('8 de octubre 2700'))).toEqual([{ line: 'Avenida 8 de Octubre 2700', area: 'Montevideo', lat: -34.89, lng: -56.16 }]);
  });

  it('forgives a missing letter and reads short forms', () => {
    expect(matchingPlaces([door('JOSE ELLAURI', 350), door('SAN JOSE', 762)], streetQuery('jose elauri 350')).map((place) => place.line)).toEqual(['Jose Ellauri 350']);
    expect(matchingPlaces([door('AVENIDA GENERAL FLORES', 3200), door('LAS FLORES', 4152)], streetQuery('gral flores 3200')).map((place) => place.line)).toEqual([
      'Avenida General Flores 3200',
    ]);
    expect(matchingPlaces([door('BULEVAR ESPAÑA', 2499), door('ESPADAÑA', 5616)], streetQuery('Bv España 2500')).map((place) => place.line)).toEqual(['Bulevar España 2500']);
  });

  it('reads an initial as the name it stands for, so the avenue of Montevideo is not lost to another town', () => {
    const rows = [door('AVENIDA DOCTOR LUIS ALBERTO DE HERRERA', 1248), door('JUAN DE HERRERA', 1248), door('LUIS A. DE HERRERA', 1248, 'TRINIDAD', 'FLORES', -33.52, -56.9)];
    for (const typed of ['Luis A. de Herrera 1248', 'L. A. de Herrera 1248'])
      expect(matchingPlaces(rows, streetQuery(typed)).map(({ line }) => line)).toEqual(['Avenida Doctor Luis Alberto de Herrera 1248', 'Luis A. de Herrera 1248']);
  });

  it('shows the number the street has when none is near the one asked for', () => {
    expect(matchingPlaces([door('26 DE MARZO', 1099)], streetQuery('26 de marzo 9000')).map((place) => place.line)).toEqual(['26 de Marzo 1099']);
  });

  it('answers a corner, and says the department of a town', () => {
    const corner: StreetRow = {
      type: 'ESQUINA',
      address: 'JOSE ELLAURI ESQ 21 DE SETIEMBRE, MONTEVIDEO, MONTEVIDEO',
      nomVia: 'JOSE ELLAURI',
      localidad: 'MONTEVIDEO',
      departamento: 'MONTEVIDEO',
      portalNumber: 0,
      lat: -34.9189,
      lng: -56.156,
    };
    expect(matchingPlaces([corner], streetQuery('Ellauri y 21 de setiembre'))[0]).toMatchObject({ line: 'Jose Ellauri esq. 21 de Setiembre', area: 'Montevideo' });
    expect(rowPlace(door('AVENIDA ARTIGAS', 552, 'LAS PIEDRAS', 'CANELONES'))).toMatchObject({ line: 'Avenida Artigas 552', area: 'Las Piedras, Canelones' });
  });

  it('trusts a corner found by the old name of one of its streets', () => {
    const row: StreetRow = { ...door('DOCTOR AQUILES R. LANZA', 0), type: 'ESQUINA', address: 'DOCTOR AQUILES R. LANZA ESQ MALDONADO, MONTEVIDEO, MONTEVIDEO' };
    expect(matchingPlaces([row], streetQuery('Yaguarón y Maldonado'))).toMatchObject([{ line: 'Doctor Aquiles R. Lanza esq. Maldonado' }]);
    expect(matchingPlaces([row], streetQuery('Ejido y Colonia'))).toEqual([]);
    expect(matchingPlaces([row], streetQuery('Yaguarón y Maldonado Salto'))).toEqual([]);
  });

  it('never answers a point of interest, a place without a point or one out of the country', () => {
    const rows: StreetRow[] = [
      { ...door('RIVERA', 2010), type: 'POI' },
      { ...door('RIVERA', 2010), lat: 0, lng: 0 },
      door('RIVERA', 2010, 'BUENOS AIRES', 'BUENOS AIRES', -34.6, -58.9),
    ];
    expect(matchingPlaces(rows, streetQuery('Rivera 2010'))).toEqual([]);
  });
});

describe('areaNamed', () => {
  const area = (name: string, city: string, kind = 'barrio') => ({ name, city, kind, lat: -34.8, lng: -56 });
  const AREAS = [
    area('Montevideo', 'montevideo', 'city'),
    area('Centro', 'maldonado'),
    area('Centro', 'montevideo'),
    area('Pocitos', 'montevideo'),
    area('Ciudad de la Costa', 'ciudad-de-la-costa', 'city'),
    area('Solymar', 'ciudad-de-la-costa'),
    area('Lomas de Solymar', 'ciudad-de-la-costa'),
    area('Canelones', 'canelones', 'city'),
    area('Maldonado', 'maldonado', 'city'),
    area('Parque del Plata', 'costa-de-oro'),
  ];
  const named = (typed: string) => {
    const found = areaNamed(typed, AREAS);
    return found && `${found.name}/${found.city}`;
  };

  it('reads the barrio or town that closes the line, or follows a comma', () => {
    expect(named('Manzana 15 solar 3 Solymar')).toBe('Solymar/ciudad-de-la-costa');
    expect(named('Calle 22 esquina 19, Solymar')).toBe('Solymar/ciudad-de-la-costa');
    expect(named('calle 9 y H, parque del plata, Uruguay')).toBe('Parque del Plata/costa-de-oro');
  });

  it('prefers the longer name, the barrio to its city, and the city written', () => {
    expect(named('Calle 2 M 40 S 5 Lomas de Solymar')).toBe('Lomas de Solymar/ciudad-de-la-costa');
    expect(named('Calle 22, Solymar, Ciudad de la Costa')).toBe('Solymar/ciudad-de-la-costa');
    expect(named('Pasaje nuevo 12, Centro')).toBe('Centro/montevideo');
    expect(named('Pasaje nuevo 12, Centro, Maldonado')).toBe('Centro/maldonado');
  });

  it('does not take the second street of a corner for a city', () => {
    expect(named('Ejido y Canelones')).toBeNull();
    expect(named('Yaguarón esquina Maldonado')).toBeNull();
    expect(named('18 de Julio 2200, esquina Maldonado')).toBeNull();
    expect(named('Manzana 4 entre Rivera y Canelones')).toBeNull();
    expect(named('Soca y Artigas Canelones')).toBe('Canelones/canelones');
    expect(named('Pasaje nuevo 12, Canelones')).toBe('Canelones/canelones');
    expect(named('Manzana 4 solar 3 Canelones')).toBe('Canelones/canelones');
  });

  it('does not take a street for a city, nor a word inside another', () => {
    expect(named('Canelones 1234')).toBeNull();
    expect(named('Maldonado')).toBeNull();
    expect(named('Calle inventada 123')).toBeNull();
    expect(named('Pasaje 3, Microcentro')).toBeNull();
  });
});

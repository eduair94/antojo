# Vista mapa: plan

**Objetivo:** una tercera vista «Mapa» en platos, bebidas, plato en un barrio y `/buscar`, con pantalla completa y los mismos filtros de la lista.

**Diseño:** `docs/superpowers/specs/2027-01-02-vista-mapa-design.md`

**Arquitectura:** `ResultsMap` recibe las filas que la lista ya tiene (`OfferRow`) y las dibuja con `MapCanvas`, el mismo mapa de `/mapa`. Vive en un nodo propio que pasa de la página al `<body>` al ampliar, así el mapa no se vuelve a cargar. Cada página pone sus filtros, sus chips y su forma de buscar en otra zona.

## Lo que más puede fallar

- Atrás cierra dos capas juntas, o sale de la página.
- Un local lejano aleja el mapa de todos los demás.
- Dos locales en el mismo punto: solo se puede tocar uno.
- Los filtros se pierden al entrar o salir de la pantalla completa.
- Un filtro que no deja ningún lugar: el mapa queda vacío sin decir por qué.

## Tareas

- [ ] 1. Reglas puras con pruebas. `lib/map.ts`: `pinsFromRows`, `pinsFrame`. `lib/offer-table.ts`: `mapa` en los filtros y `offerChips`. `lib/search.ts`: `vista`.
- [ ] 2. `lib/use-overlay-back.ts`: una capa sigue abierta cuando la página cambia de filtros debajo.
- [ ] 3. `ViewToggle` con el tercer botón, y los eventos en `lib/analytics.ts`.
- [ ] 4. `MapCanvas`: encuadre por locales, dos dedos, puntos chicos, un toque con margen.
- [ ] 5. `ResultsMap`: marco, pantalla completa, barra, tarjeta, lista al lado.
- [ ] 6. Platos: `OfferTable` con el mapa y «Buscar en esta zona».
- [ ] 7. `/buscar`: hasta 100 lugares y el mapa en lugar de la lista.
- [ ] 8. Documentos, medición con datos reales, revisión visual a 360, 390 y 1280 px, revisor independiente.

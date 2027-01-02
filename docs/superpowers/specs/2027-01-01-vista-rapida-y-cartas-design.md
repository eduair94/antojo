# Vista rápida y cartas

Pedido del dueño (2027-01-01): un toque en un plato abre una vista previa antes de la ficha. La lista también se recorre con cartas, como en Tinder. Las dos cosas se miden con GA4. La referencia es Cambio Uruguay (`docs/app/MODO_REPASO.md` de ese repositorio).

## Qué hace

- Un toque en un plato, un lugar o una línea de una carta abre la vista rápida. El enlace a la ficha sigue: una pestaña nueva, un buscador y un navegador sin JavaScript van a la página.
- La vista muestra lo que alcanza para decidir. Plato: fotos, precio mediano, descripción y los tres lugares más baratos. Lugar: fotos, puntaje, si está abierto, si llega y cómo pedir.
- «Elegir deslizando» abre la misma lista como cartas. A la derecha, «Me tienta» guarda en favoritos. A la izquierda, «Paso» saca la carta del mazo y no la saca de la lista.
- Al final, o al tocar «N elegidos», aparece lo elegido con su enlace.

## Opciones

| Opción                                   | A favor                                                               | En contra                                            |
| ---------------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------- |
| Ficha al tocar y cartas aparte (elegida) | El toque hace lo esperado. El mazo no estorba a quien busca un precio | El mazo necesita su botón                            |
| Cartas al tocar                          | El mazo se ve siempre                                                 | Quien quiere un plato recibe un juego                |
| Página propia para el mazo               | Dirección que se comparte                                             | No usa los filtros de la lista donde está la persona |

## Decisiones

- El gesto nunca es la única forma: hay botones con palabras y teclas (WCAG 2.5.1 y 2.5.7).
- «Paso» dura lo que dura la página abierta. No querer sushi hoy no dice nada de mañana.
- Con los favoritos llenos (100) el mazo no borra el más viejo.
- La foto de `/buscar` abría la galería. Ahora abre la vista rápida, que recorre las mismas fotos con su precio.
- Quedan fuera las líneas de la carta de un local, el mapa, los tops y `/favoritos`: ya tienen su propia vista.

## Qué se mide

`quick_view_open`, `quick_view_navigate`, `quick_view_go`, `quick_view_layout`, `deck_swipe`, `deck_undo`, `deck_close` y el `favorite` que ya existía. Van el tipo y la sección, nunca cuál.

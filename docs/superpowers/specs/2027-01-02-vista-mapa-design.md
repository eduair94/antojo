# Vista mapa

Pedido del dueño (2027-01-02): una tercera opción «Mapa» junto a «Tarjetas | Lista», cómoda en el teléfono y sobre OpenStreetMap. A pantalla completa tiene que tener los filtros y los demás controles, como los mapas de Cambio Uruguay. El dueño aprobó el diseño y el alcance: platos, bebidas, plato en un barrio y `/buscar`.

## Qué hace

- «Mapa» abre el mapa en el lugar de la lista, con los mismos locales y los mismos filtros. Cambiar un filtro no sale del mapa.
- Un botón lo pasa a pantalla completa. Ahí arriba están «Filtros (n)», la cantidad de lugares, «Lista» y «Salir», y debajo cada filtro puesto, con su cruz.
- Un toque en un precio abre una tarjeta abajo, con foto, local, precio y distancia. «Ver y pedir» abre la vista rápida de siempre.
- Hay un botón para ir a mi ubicación. Al mover el mapa aparece «Buscar en esta zona».
- En la computadora, a pantalla completa, la lista va al lado del mapa.
- Atrás cierra de a una capa: filtros, tarjeta, pantalla completa.

## Opciones

| Opción                                         | A favor                                                   | En contra                                                   |
| ---------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------- |
| Mapa dentro de la página, con pantalla completa (elegida) | Conserva los filtros y el lugar en la página | El mapa tiene que pasar de un tamaño al otro sin recargarse |
| Enlace a `/mapa`                               | Ya existe                                                 | Pierde los filtros de la lista                              |
| Siempre a pantalla completa                    | Un solo tamaño                                            | Saca a la persona de la página sin aviso                    |

## Decisiones

- La vista va en el enlace (`vista=mapa`) y no se recuerda en todo el sitio. El mapa pesa: solo se baja cuando alguien lo pide.
- La portada sigue con dos opciones: muestra pocos lugares.
- Dentro de la página, el mapa se mueve con dos dedos. A pantalla completa, con uno.
- En `/buscar` el mapa pide hasta 100 lugares de la misma búsqueda, no los 20 de la página. Si hay más, lo dice.
- El encuadre deja afuera los puntos muy lejanos, así un local en otro departamento no aleja el mapa de todos.
- Donde no entra el precio se ve un punto chico: el lugar existe aunque no haya espacio para su número.
- Un local sin ubicación no se dibuja. El mapa dice cuántos faltan.

## De dónde salen las ideas

- Uber Eats: tarjeta con foto al tocar un punto, «buscar en esta zona», puntos chicos donde no entra la etiqueta.
- Cambio Uruguay: el mismo mapa pasa de la página a la pantalla completa, con la barra de filtros y la lista adentro.
- PedidosYa no muestra un mapa de locales a sus clientes. 21st.dev solo tiene mapas genéricos.

## Qué se mide

`view_mode` con `mapa`, `map_fullscreen` al entrar y salir, y los eventos del mapa que ya existen. Nunca coordenadas.

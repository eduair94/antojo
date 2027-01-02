# Novedades y respuesta al rechazo de AdSense

Fecha: 2027-01-01. Decidido por el dueño ese día, en cuatro respuestas.

## Por qué

AdSense rechazó antojate.uy por «contenido de poco valor». Medido el 2027-01-01:

- El dominio responde desde el 2026-12-24. Search Console (datos del 27-12): 2.720 páginas indexadas, 25.441 descubiertas sin visitar, 774 visitadas y sin indexar.
- El catálogo tiene 17.491 lugares. 14.747 no tienen carta propia ni PedidosYa. Sus páginas estaban en el sitemap y llevaban anuncios.
- `/acerca`, `/contacto` y `/terminos` respondían 404.
- Google no admite anuncios en contenido automático sin revisión humana: https://support.google.com/publisherpolicies/answer/11112688

Google no dice qué páginas miró. Las causas de arriba son una inferencia.

## Qué se decidió

1. **Nota semanal** en `/novedades/<fecha>` y datos del día en `/novedades`.
2. **La nota sale sola.** La escribe Claude, otra lectura la controla y se publica.
3. **Las fichas sin precios** quedan fuera del sitemap y sin anuncios. Siguen abiertas, enlazadas e indexables.
4. **Firma** Eduardo Airaudo, con admin@antojate.uy como contacto.

## Consecuencias que fijó el constructor

- La nota dice que la preparó una IA y que Eduardo Airaudo responde por el sitio. Nunca dice que él la escribió ni que la revisó.
- `/novedades` y sus notas no llevan anuncios: nadie las revisa antes de publicarlas.
- El código elige los hechos con reglas probadas. Claude sólo redacta. Una cifra que no está en los hechos frena la nota.
- «Nuevo en PedidosYa» no es «recién abierto»: ninguna fuente dice cuándo abrió un local.
- Un descuento de la app y una baja de precio se muestran aparte.

## Opciones descartadas

- Una nota por día: más volumen, más riesgo de otro rechazo.
- Aprobación del dueño por WhatsApp: es lo que pide la política. El dueño prefirió que salga sola.
- `noindex` en las fichas sin precios: se pierden las búsquedas por el nombre del local.

## Cómo corre

`scripts/weekly/build.ts` (`npm run weekly`) corre después de los videos, en la tarea semanal `Antojo-Tops`. Escribe `data/weekly/<fecha>.json` y `data/weekly/seen.json`.

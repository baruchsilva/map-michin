# Mapa interactivo · Acuario Michin CDMX

Mapa de consulta y ubicación de las 69 actividades del Acuario Michin Ciudad de México, distribuidas en tres niveles y ocho categorías. Fase 1: cada marcador devuelve nivel, categoría y nombre.

**En vivo:** https://baruchsilva.github.io/map-michin/

## Cómo funciona

Sitio estático sin build ni dependencias. Se abre directo, incluso por `file://`, porque los datos se cargan desde `datos.js` en lugar de un `fetch`.

```
index.html            markup y metadatos
mapa.css              estilos
mapa.js               gestos, marcadores, filtros, búsqueda
datos.js              datos embebidos — generado a partir de mapa.json
mapa.json             fuente canónica de datos
sw.js                 service worker, funciona sin señal
manifest.webmanifest  instalable como app
assets/               planos por nivel en WebP con canal alfa
```

## Datos

`mapa.json` es la única fuente que se edita a mano. `datos.js` se regenera a partir de ella:

```bash
python3 -c "import json;d=json.load(open('mapa.json'));open('datos.js','w').write('window.MAPA='+json.dumps(d,ensure_ascii=False,separators=(',',':'))+';')"
```

Cada POI lleva `id`, `nivel`, `categoria`, `numero`, `nombre` y coordenadas `x`/`y` normalizadas de 0 a 1 respecto al asset de su nivel. El modelo admite campos opcionales de `descripcion`, `horarios` e `indicaciones` sin necesidad de refactor.

Tras cualquier cambio de contenido hay que subir el número de versión en `sw.js` (`const V`), o los clientes seguirán sirviendo la copia en caché.

## Decisiones de diseño

**Umbral de activación táctil.** Los marcadores no son objetivos táctiles a cualquier escala. `mapa.js` calcula al cargar la distancia mínima entre pares de cada nivel y deriva la escala a la que la separación alcanza 26 px, cumpliendo el mínimo de 24×24 de WCAG 2.2 SC 2.5.8. Por debajo de ese umbral los marcadores se dibujan como puntos inertes y tocar el plano acerca a ese punto. El valor se recalcula solo si se recalibran coordenadas.

**Paleta.** Los colores provienen del arte original, pero cuatro de las ocho categorías no alcanzaban 4.5:1 con numeral blanco. Se invirtió el numeral a oscuro donde hacía falta y se oscurecieron dos rellenos. Mar Abierto se reasignó a `#B3197A` porque su azul original era indistinguible del de Arrecife. Mínimo actual: 4.97:1. Todos los marcadores llevan anillo blanco de 2 px para garantizar 3:1 contra el fondo variable del plano.

**Jerarquía de énfasis.** Actividad seleccionada al 100 %, resto del nivel al 30 %, fuera de la categoría filtrada al 15 %.

## Enlaces directos

`?poi=pb-selva-3` abre el nivel correspondiente, centra el punto y despliega su detalle.

## Pendientes

- Capa de servicios: sanitarios, escaleras, elevador, tobogán, taquilla, entrada, salida y tienda. Existen en el arte pero no como datos, así que no se pueden buscar ni filtrar.
- Verificación en sitio de que cada número corresponda al del plano impreso.
- Dos erratas heredadas del original por confirmar con el cliente: «Rana Asombrosas» en Selva 5, y Tortugas Sulcatas / Capibaras, que el legend impreso presenta como una sola entrada.

## Créditos

Arte de los planos: Acuario Michin Ciudad de México. Desarrollo del visor: Baruch A. Silva.

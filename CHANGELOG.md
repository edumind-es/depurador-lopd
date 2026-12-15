# Registro de cambios

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y
[versión semántica](https://semver.org/lang/es/).

- **Mayor**: cambia cómo se usa la app.
- **Menor**: una función nueva.
- **Parche**: un arreglo.

Cada cambio se anota en «Sin publicar» en su propio PR. Al desplegar,
`npm run version:subir -- parche|menor|mayor` sube el número en todos los
sitios y sella esa sección con la versión y la fecha.

## [Sin publicar]

## [2.1.0] — 2026-12-15

### Añadido
- **Tanda de pruebas** (`npm test`), igual que en MiClase: nombres y registro
  CSV, guardado en carpeta sin pisar nada, enderezar hoja, candado de
  privacidad, versión y licencia, y la app de punta a punta en el navegador
  con las cabeceras de producción.
- **Integración continua en GitHub**, plantillas de issues y PR, Dependabot y
  ganchos de git.
- Prueba del **aspecto Lámina**: falla si vuelven las esquinas redondeadas,
  las sombras, los degradados o los emoji, o si un texto baja de 4,5:1.

### Cambiado
- **Aspecto EDUmind-Lámina**, el del resto de EDUmind: papel y tinta, franja
  de los cinco mundos, filetes en vez de tarjetas y el paso o la opción
  elegida en tinta invertida. Letra Outfit e IBM Plex Mono, servidas desde la
  propia app (sin Google Fonts). El pie oficial, en papel y tinta y sin emoji.

## [2.0.0] — 2026-12-12

Renovación completa del MVP: de «depurador» a **Cámara de evidencias LOPD**.

### Añadido
- Flujo guiado en tres pasos: contexto, capturar y revisar y guardar.
- Detección de caras en el propio dispositivo (YuNet, OpenCV) y pixelado en
  un toque, con segunda búsqueda automática.
- «Enderezar hoja»: corrección de perspectiva marcando las cuatro esquinas.
- Destinos: carpeta o USB (sin pisar archivos y con número correlativo),
  Compartir del sistema y descarga en ZIP, siempre con registro CSV sin datos
  personales.
- «Recordar» curso, área y carpeta en el dispositivo (nunca fotos).
- Pie oficial de EDUmind con autoría, licencia y enlace al código fuente.
- Licencia AGPL-3.0-or-later o EUPL-1.2, como el resto de EDUmind.

### Cambiado
- La IA antigua (Transformers.js + DETR, unos 40 MB) se sustituye por YuNet
  (232 KB de modelo).
- La política de seguridad solo permite conexiones a este mismo servidor
  (`connect-src 'self'`).

### Corregido
- El motor de detección no cargaba en producción porque `.mjs` se servía
  como `application/octet-stream`.

## [1.0.0] — 2026-07-03

Primera versión publicada (MVP): aislar el trabajo, tapar zonas y guardar la
imagen limpia en el navegador.

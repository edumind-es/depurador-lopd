# Privacidad y protección de datos — Cámara de evidencias LOPD

Este documento describe **qué hace la aplicación con las fotos, dónde quedan y
quién puede verlas**. Está escrito para tres lectores: el docente que la usa,
la persona responsable de protección de datos de un centro que se plantee
adoptarla y quien vaya a leer o auditar el código.

No es asesoramiento jurídico: es la descripción técnica de cómo funciona el
programa, para que quien tenga que tomar la decisión legal lo haga con datos
ciertos. Todo lo que se afirma aquí se puede comprobar en el código fuente
(AGPL-3.0-or-later / EUPL-1.2), y lo marcado con 🔒 lo vigilan las pruebas
automáticas de `pruebas/` en cada cambio.

Última revisión: 15 de diciembre de 2026 (versión 2.0.0).

---

## 1. El principio de diseño

**Las fotos no salen del dispositivo.**

No es una política que prometemos cumplir: es cómo está hecha la app. Todo el
trabajo (capturar, detectar caras, pixelar, enderezar, recortar, guardar) se
hace en el navegador, con JavaScript y Canvas. El servidor solo reparte los
ficheros de la aplicación; no existe ninguna dirección que reciba imágenes.

- 🔒 La política de seguridad del navegador (`connect-src 'self'`) **bloquea**
  cualquier conexión a otro servidor, aunque alguien la intentara añadir.
  (`pruebas/privacidad.test.mjs`)
- 🔒 El código no tiene ninguna forma de enviar datos: ni formularios, ni
  `XMLHttpRequest`, ni `sendBeacon`, ni `WebSocket`. Los únicos `fetch` son
  para descargar el propio detector y para la caché sin conexión, del mismo
  servidor. (`pruebas/privacidad.test.mjs`)
- 🔒 Usando la app de principio a fin no se produce ni una petición a otro
  servidor. (todas las pruebas de interfaz)

## 2. Qué datos maneja y dónde quedan

| Dato | Dónde vive | Cuánto tiempo |
|---|---|---|
| Fotos originales | Memoria del navegador | Hasta cerrar o recargar la app. No se guardan en la galería. |
| Fotos anonimizadas | El destino que elige el docente: carpeta o USB, menú Compartir o Descargas | Lo que decida el docente o el centro |
| Curso, área y actividad | Memoria; en el nombre de cada archivo y en el registro CSV | Ídem |
| Curso, área y carpeta elegida | IndexedDB del navegador, **solo si se marca «Recordar»** | Hasta desmarcar la casilla |

- 🔒 «Recordar» guarda solo curso, área y el acceso a la carpeta. **Nunca
  imágenes.** (`pruebas/flujo-ui.test.mjs`)
- No se usa `localStorage`, ni cookies, ni analítica.
- El service worker guarda en caché solo los ficheros de la aplicación, para
  que funcione sin conexión. Nunca fotos.

## 3. Las imágenes que se guardan

- 🔒 **Sin metadatos.** Cada imagen se vuelve a dibujar en un lienzo nuevo y se
  exporta desde ahí: no conserva EXIF, XMP ni IPTC (ni ubicación GPS, ni
  fecha de la cámara, ni modelo del dispositivo). La prueba mete una foto con
  ubicación y comprueba que sale sin ella. (`pruebas/flujo-ui.test.mjs`)
- 🔒 **Sin nombres de alumnado.** El nombre del archivo se forma con fecha,
  curso, área y actividad (`2026-12-10_5A_EF_Situacion3Saltos_001.jpg`). El
  nombre original de la foto no se conserva. (`pruebas/nombres-registro.test.mjs`)
- 🔒 **Revisión obligatoria.** Ninguna foto se puede guardar sin que el docente
  marque que la ha revisado y no muestra caras, nombres ni otros datos
  personales. (`pruebas/flujo-ui.test.mjs`)
- 🔒 **Sin pisar nada.** En una carpeta o USB, la numeración sigue tras las
  evidencias que ya hay y nunca se sobrescribe un archivo existente.
  (`pruebas/carpeta.test.mjs`, `pruebas/carpeta-ui.test.mjs`)

## 4. El registro CSV

Cada guardado añade una fila por foto a `registro_evidencias.csv`: fecha,
hora, curso, área, actividad, nombre del archivo y la marca de revisada. 🔒 No
tiene columnas para datos del alumnado. (`pruebas/nombres-registro.test.mjs`)

## 5. Detección de caras

- Usa **YuNet** (OpenCV Zoo, licencia MIT, 232 KB) con ONNX Runtime Web (MIT).
  🔒 Los dos se sirven desde el propio servidor de la app; la foto se analiza en
  el dispositivo y no se envía a ningún servicio. (`pruebas/caras-ui.test.mjs`)
- La primera vez se descargan unos 13 MB (el motor); después funciona sin
  conexión.
- **Es una ayuda, no una garantía.** Puede no ver una cara de perfil, muy
  pequeña o tapada. Por eso la revisión del docente es obligatoria antes de
  guardar.

## 6. Lo que la app no puede garantizar

- **Que la carpeta elegida sea una memoria USB.** El navegador no lo dice.
- **Qué pasa con la foto después de guardarla.** Si se comparte a Drive u
  OneDrive, queda sujeta a la política de ese servicio y del centro.
- **Que no se escape nada en la revisión.** La responsabilidad final de qué se
  guarda es del docente.

## 7. Para auditar

- Código fuente: https://github.com/edumind-es/depurador-lopd
- Cabeceras de seguridad: `deploy/security-headers.conf`
- Pruebas que respaldan este documento: `pruebas/` (`npm test`)
- Fallos de seguridad o privacidad: ver [SECURITY.md](SECURITY.md)

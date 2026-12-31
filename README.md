# Cámara de evidencias LOPD (Depurador LOPD Escolar)

PWA local-first para capturar evidencias de aprendizaje ya anonimizadas, sin subirlas al servidor. Todo el trabajo se hace en el navegador con JavaScript, Canvas y APIs locales.

## Uso: 3 pasos (multidispositivo)

1. **Contexto.** Curso, área y actividad. Con ellos se forma el nombre de cada archivo
   (`2026-12-10_5A_EF_Situacion3Saltos_001.jpg`). No se escriben nombres de alumnos.
   Se elige el destino; la app ofrece solo los que el navegador permite, el mejor primero:
   - **Carpeta o USB**: escritura directa (Chrome/Edge de escritorio, Chromebook).
   - **Compartir**: menú Compartir del sistema → Archivos, USB, Drive, OneDrive (iPad, iPhone, Android).
   - **Descargar**: siempre disponible (una imagen suelta o un ZIP si son varias).
2. **Capturar.** En tablet y móvil se abre la cámara del sistema; en ordenador, la cámara en directo.
   También se pueden añadir fotos existentes. Las fotos forman un lote en memoria; no van a la galería.
3. **Revisar y guardar.** Para cada foto:
   - Al abrirla se **buscan caras automáticamente** (en el dispositivo) y se marcan en rojo;
     **Pixelar N caras** las tapa de un toque y se vuelve a buscar por si quedó alguna.
   - **Aislar trabajo** (conserva solo lo seleccionado), **Tapar zona** (pixelado o gris, libre o rectángulo)
     y **Enderezar hoja** (se tocan las 4 esquinas y se corrige la perspectiva).
   - Marcar *"He comprobado que esta imagen no muestra caras, nombres ni otros datos personales"*.
     Cualquier edición posterior obliga a confirmar de nuevo. Solo las fotos revisadas se guardan.

Con cada guardado se añade un registro CSV sin datos personales (fecha, hora, curso, área, actividad, archivo).
En carpeta se acumula en `registro_evidencias.csv`; al compartir o descargar va junto a las imágenes.

Limitación técnica: la PWA no puede certificar que la carpeta elegida sea físicamente una memoria USB.

## Privacidad

- Las imagenes no se envian al servidor.
- No se usan formularios ni APIs externas para procesar imagenes.
- Los originales solo viven en memoria durante la sesion del navegador.
- No se usa localStorage. IndexedDB solo se usa si se marca **Recordar**: guarda el curso, el área y el acceso
  a la carpeta elegida (nunca fotos). Al desmarcar la casilla se borra.
- Sin **Recordar**, el contexto y la carpeta destino viven solo en memoria; al recargar hay que elegirlos otra vez.
- La exportacion desde Canvas crea un archivo nuevo sin conservar EXIF, XMP ni IPTC.
- Los nombres originales no se conservan; se generan a partir del contexto (`fecha_curso_area_actividad_NNN`).
- Al guardar en carpeta nunca se sobrescriben archivos existentes: la numeración continúa tras los que ya hay y, si aun así coincide, se añade `_2`, `_3`...
- Cada imagen exige confirmar expresamente que no contiene datos personales antes de poder guardarse.
- La detección de caras usa **YuNet** (OpenCV Zoo, licencia MIT, 232 KB) con ONNX Runtime Web (MIT), ambos
  servidos desde este mismo servidor (`/models/`, `/assets/`). La app no se conecta a ningún servicio externo:
  la CSP limita `connect-src` a `'self'`.
- La primera vez se descargan unos 13 MB (motor WASM); el service worker los guarda para uso sin conexión.
- La detección es una ayuda: puede omitir alguna cara (de perfil, muy pequeña o tapada) o marcar falsos positivos.

Aviso: esta herramienta ayuda a minimizar datos personales, pero la revision final corresponde al usuario.

## Desarrollo

```bash
npm install
npm run dev
```

## Pruebas

Mismo patrón que EDUmind MiClase: un solo comando y un resumen al final.

```bash
npm test              # tanda completa (rápidas + la app compilada en el navegador)
npm run test:rapido   # solo lo que no necesita navegador (segundos)
npm run test:prod     # comprobación contra https://cam.edumind.es
```

Incluye un **candado de privacidad** que falla si alguien añade una conexión a
otro servidor o una forma de enviar datos. GitHub pasa la tanda completa en
cada PR. Detalles en [CONTRIBUTING.md](CONTRIBUTING.md).

## Documentación

- [PRIVACIDAD.md](PRIVACIDAD.md): qué hace la app con las fotos, comprobable en el código y en las pruebas.
- [CONTRIBUTING.md](CONTRIBUTING.md): cómo colaborar, con o sin programar.
- [SECURITY.md](SECURITY.md): cómo avisar de un fallo de seguridad.
- [CHANGELOG.md](CHANGELOG.md): registro de cambios por versión.

## Produccion estatica

Puede servirse directamente como archivos estaticos desde esta carpeta. Tambien se puede generar una build con:

```bash
npm run build
```

El `service-worker.js` cachea la aplicacion para que funcione offline tras la primera carga correcta.

El detector de caras se descarga del propio servidor la primera vez que se usa; después funciona sin conexión.

## Produccion Docker

La app esta preparada para ejecutarse como contenedor Nginx estatico:

```bash
docker compose up -d --build
curl http://127.0.0.1:3211/healthz
```

El contenedor escucha solo en `127.0.0.1:3211`. Para publicarlo, ponlo detrás del proxy
inverso de tu servidor (Nginx, Caddy…) con HTTPS: la cámara y el acceso a carpetas
del navegador solo funcionan en un origen seguro. La configuración concreta del
servidor de EDUmind no se incluye en este repositorio.

## Licencia

Código: AGPL-3.0-or-later o EUPL-1.2, a elegir (ver `LICENSE`). Puedes usar la app y compartirla gratis con su nombre y su logo, sin pedir permiso. Si publicas una versión modificada, ponle otro nombre y otro logo. Para usar la marca con fines comerciales, pide permiso: ver `TRADEMARKS.md`.

Componentes de terceros incluidos, con su propia licencia: ONNX Runtime Web (MIT, Microsoft), JSZip (MIT o GPLv3) y el modelo YuNet de OpenCV Zoo (MIT, `public/models/YUNET_LICENSE.txt`).

EDUMIND® · LUIS VILELA ACUÑA

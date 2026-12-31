# Cámara de evidencias

[![Cámara de evidencias. Enseña el trabajo. No las caras.](docs/capturas/portada.jpg)](https://cam.edumind.es)

Haz fotos de los trabajos de clase y tapa las caras y los nombres antes de guardarlas.
Es gratis, no pide cuenta y las fotos no salen de tu aparato.

**[Abrir Cámara](https://cam.edumind.es)** · [Tus datos](#dónde-están-los-datos) · [Escribir a Luis](mailto:contacto@edumind.es)

## De la foto al trabajo

![La app marca dos caras en rojo, las pixela, se tapa el nombre del mural y se deja solo el trabajo sobre fondo blanco](docs/capturas/caras-nombre-trabajo.gif)

La app busca las caras y las pixela con un botón. El nombre lo tapas tú. Después puedes quedarte solo con el trabajo.
En la imagen va acelerado.

## Así es por dentro

| | |
|---|---|
| [![Dos caras dibujadas, marcadas en rojo, y el botón para pixelarlas](docs/capturas/caras.png)](docs/capturas/caras.png)<br>**Busca las caras**<br>Las marca en rojo al abrir la foto. | [![Las caras y el nombre del mural, pixelados](docs/capturas/nombre-tapado.png)](docs/capturas/nombre-tapado.png)<br>**Tapa el nombre**<br>Arrastra encima y aplica. |
| [![El mural solo, sobre fondo blanco](docs/capturas/trabajo.png)](docs/capturas/trabajo.png)<br>**Aísla el trabajo**<br>El resto de la foto queda en blanco. | [![Una hoja torcida sobre la mesa con las cuatro esquinas marcadas](docs/capturas/enderezar.png)](docs/capturas/enderezar.png)<br>**Endereza la hoja**<br>Toca las cuatro esquinas. |
| [![Formulario con curso, área, actividad y destino](docs/capturas/contexto.png)](docs/capturas/contexto.png)<br>**Pon el contexto**<br>Curso, área y actividad dan nombre al archivo. | [![La hoja ya recta y sin nombre, con dos fotos revisadas listas para descargar](docs/capturas/guardar.png)](docs/capturas/guardar.png)<br>**Revisa y guarda**<br>Solo se guardan las fotos que has revisado. |

Los nombres y los datos de las capturas son inventados. Las personas son dibujos.

## Qué más hace

- **Guarda donde elijas:** en una carpeta o un USB, con el menú Compartir o en Descargas. Solo te ofrece lo que admite tu navegador.
- **Nombra los archivos sola,** con fecha, curso, área y actividad. Sin nombres de alumnado.
- **Quita la información oculta de la foto,** como el lugar donde se hizo.
- **Añade una lista de lo guardado,** que se abre con una hoja de cálculo.
- **Funciona sin conexión** después de haber buscado caras una vez con internet.

## Antes de usarlo en clase

**Mira cada foto antes de marcarla como revisada.** El detector puede saltarse una cara de perfil, pequeña o medio tapada, y no busca nombres. Una cara tapada tampoco lo resuelve todo: la ropa, un cartel o el lugar también pueden decir quién es.

La primera vez descarga unos 13 MB. Ábrela con wifi y prueba una foto antes de ir al aula.

En el móvil se usa la cámara del propio aparato. Haz una foto de prueba y mira si la galería ha guardado una copia.

Las fotos sin guardar se pierden al cerrar o recargar la app.

## Dónde están los datos

- **Mientras trabajas**, las fotos están solo en la memoria de tu aparato. La app no las envía a ningún servidor.
- **Al guardar**, quedan donde tú elijas.
- **Si marcas «Recordar»**, tu navegador guarda el curso, el área y la carpeta. Nunca las fotos.

El riesgo está después de guardar. Si envías la foto a Drive, a OneDrive o a un grupo, ya depende de ese servicio y de quien la reciba. También se guarda lo que hayas dejado sin tapar.

La app ayuda a mostrar menos datos, pero no sustituye las normas de tu centro ni los permisos de las familias. El detalle está en [Privacidad](PRIVACIDAD.md).

## ¿Qué necesitas?

| Tu caso | Ve aquí |
|---|---|
| Quiero probarla ahora | [Abre Cámara](https://cam.edumind.es) con una foto en la que no salga nadie |
| Quiero guardar en un USB | Usa Chrome o Edge en un ordenador |
| Tengo que explicarla en el centro | [Privacidad](PRIVACIDAD.md) |
| Algo falla o no se entiende | [Cuéntalo aquí](https://github.com/edumind-es/depurador-lopd/issues), sin fotos de alumnado |

## ¿Puedo usarla en mi clase?

Sí. Es gratis y no tienes que pedir permiso. Úsala con tu alumnado y compártela con tu claustro y con quien quieras.

**¿Puedo adaptarla?** También. Si publicas tu versión, mantén la misma licencia libre y cita el original.

**¿Y el logo de EDUmind?** Déjalo tal cual. Puedes usar la app y compartirla gratis con su nombre y su logo, sin pedir permiso ni deber nada. Si la modificas y publicas tu versión, ponle [otro nombre y otro logo](TRADEMARKS.md), para que se sepa que es tuya. Si quieres vender algo con la marca EDUmind, escríbeme antes.

Cámara de evidencias es un proyecto personal, no un producto oficial de ninguna administración.

**EDUmind® · Luis Vilela Acuña**

<sub>[Software libre](LICENSE): AGPL-3.0 o posterior, o EUPL-1.2, a tu elección. EDUmind® es marca registrada; puedes compartir gratis la app original con su nombre y su logo.</sub>

<details>
<summary><b>Para quien programa</b></summary>

Versión del código: 2.1.1 · [Cambios](CHANGELOG.md) · [Privacidad](PRIVACIDAD.md) · [Seguridad](SECURITY.md) · [Colaborar](CONTRIBUTING.md)

JavaScript sin framework, Canvas y ONNX Runtime Web, compilado con Vite. No tiene servidor: son archivos estáticos.

### Uso: 3 pasos (multidispositivo)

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

### Privacidad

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

### Desarrollo

```bash
npm install
npm run dev
```

### Pruebas

Mismo patrón que EDUmind MiClase: un solo comando y un resumen al final.

```bash
npm test              # tanda completa (rápidas + la app compilada en el navegador)
npm run test:rapido   # solo lo que no necesita navegador (segundos)
npm run test:prod     # comprobación contra https://cam.edumind.es
```

Incluye un **candado de privacidad** que falla si alguien añade una conexión a
otro servidor o una forma de enviar datos. GitHub pasa la tanda completa en
cada PR. Detalles en [CONTRIBUTING.md](CONTRIBUTING.md).

### Documentación

- [PRIVACIDAD.md](PRIVACIDAD.md): qué hace la app con las fotos, comprobable en el código y en las pruebas.
- [CONTRIBUTING.md](CONTRIBUTING.md): cómo colaborar, con o sin programar.
- [SECURITY.md](SECURITY.md): cómo avisar de un fallo de seguridad.
- [CHANGELOG.md](CHANGELOG.md): registro de cambios por versión.

### Produccion estatica

Puede servirse directamente como archivos estaticos desde esta carpeta. Tambien se puede generar una build con:

```bash
npm run build
```

El `service-worker.js` cachea la aplicacion para que funcione offline tras la primera carga correcta.

El detector de caras se descarga del propio servidor la primera vez que se usa; después funciona sin conexión.

### Produccion Docker

La app esta preparada para ejecutarse como contenedor Nginx estatico:

```bash
docker compose up -d --build
curl http://127.0.0.1:3211/healthz
```

El contenedor escucha solo en `127.0.0.1:3211`. Para publicarlo, ponlo detrás del proxy
inverso de tu servidor (Nginx, Caddy…) con HTTPS: la cámara y el acceso a carpetas
del navegador solo funcionan en un origen seguro. La configuración concreta del
servidor de EDUmind no se incluye en este repositorio.

### Material de terceros

ONNX Runtime Web (MIT, Microsoft), JSZip (MIT o GPLv3) y el modelo YuNet de OpenCV Zoo (MIT, `public/models/YUNET_LICENSE.txt`). Tipografías con licencia OFL (`public/fonts/OFL.txt`).

</details>

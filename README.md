# Depurador LOPD Escolar

PWA local-first para anonimizar imagenes escolares sin subirlas al servidor. Todo el trabajo se hace en el navegador con JavaScript, Canvas y APIs locales.

## Uso

1. Abre la aplicacion en el navegador.
2. Pulsa **Cargar imagenes** y elige JPG, JPEG, PNG o HEIC/HEIF si tu navegador lo soporta.
   Tambien puedes usar **Cargar carpeta** en navegadores de escritorio compatibles.
3. Usa **Modo aislar trabajo** para conservar solo el interior de una seleccion.
4. Usa **Modo tapar zona** para cubrir una zona con un bloque gris.
5. Elige seleccion **Libre** o **Rectangular**.
6. Pulsa **Cerrar seleccion** para aplicar el cambio.
7. Opcionalmente pulsa **Activar IA local** para descargar el modelo de deteccion en el navegador.
   La app mostrara una barra de progreso, comprobacion de conexion/espacio y mensajes de cache.
8. Usa **Detectar riesgos**, **Sugerir trabajo** o **Preseleccion lote** como ayuda editable.
9. Revisa visualmente la miniatura generada con **Guardar imagen limpia**.
10. Cuando todas esten revisadas, pulsa **Descargar ZIP**.

## Modo camara centro/USB

1. Pulsa **Elegir USB/carpeta centro** y selecciona la carpeta de la memoria/documentacion del centro.
2. Pulsa **Modo camara centro**.
3. Captura la imagen. La captura se pasa a memoria del navegador y no se guarda en la galeria.
4. Depura la imagen con las mismas herramientas.
5. Pulsa **Guardar imagen limpia** para escribir el archivo limpio directamente en la carpeta elegida.

Limitacion tecnica: la PWA no puede certificar que la carpeta elegida sea fisicamente una memoria USB. El navegador solo concede acceso a una carpeta seleccionada por la persona usuaria. En navegadores sin File System Access API, este modo no puede escribir directamente a carpeta y se mantiene la descarga normal.

## Privacidad

- Las imagenes no se envian al servidor.
- No se usan formularios ni APIs externas para procesar imagenes.
- Los originales solo viven en memoria durante la sesion del navegador.
- No se usa IndexedDB ni localStorage.
- El destino de camara/USB se mantiene solo en memoria durante la sesion; al recargar hay que seleccionarlo otra vez.
- La exportacion desde Canvas crea un archivo nuevo sin conservar EXIF, XMP ni IPTC.
- Los nombres originales no se conservan; se generan nombres como `evidencia_2026-12-09_001.png`.
- Al guardar en carpeta nunca se sobrescriben archivos existentes: si el nombre ya existe se añade `_2`, `_3`...
- Guardar una imagen sin ninguna zona tapada o aislada exige confirmar que no contiene datos personales.
- La IA descarga un modelo y binarios WASM para ejecutarse localmente. Transformers.js usa Cache API cuando el navegador lo permite, pero el sistema puede purgar esa cache si falta espacio.
- La IA es solo una preseleccion: puede omitir datos personales o marcar falsos positivos.

Aviso: esta herramienta ayuda a minimizar datos personales, pero la revision final corresponde al usuario.

## Desarrollo

```bash
npm install
npm run dev
```

## Produccion estatica

Puede servirse directamente como archivos estaticos desde esta carpeta. Tambien se puede generar una build con:

```bash
npm run build
```

El `service-worker.js` cachea la aplicacion para que funcione offline tras la primera carga correcta.

La IA necesita una primera activacion con conexion para descargar el modelo desde Hugging Face. Despues intenta reutilizar la cache local del navegador.

## Produccion Docker

La app esta preparada para ejecutarse como contenedor Nginx estatico:

```bash
docker compose up -d --build
curl http://127.0.0.1:3211/healthz
```

Para publicar `cam.edumind.es` en el Nginx del host y emitir certificado si falta, ejecutar como root:

```bash
# script de instalación propio del servidor (no incluido en el repositorio)
```

El contenedor escucha solo en `127.0.0.1:3211`; el TLS publico queda en el Nginx frontal del servidor.

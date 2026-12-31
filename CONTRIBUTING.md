# Cómo colaborar en la Cámara de evidencias LOPD

Gracias por querer echar una mano. Este proyecto lo mantiene un maestro en
activo, así que se agradece tanto el código como el "esto en mi aula no
funciona".

Todo el proyecto —código, comentarios, commits e issues— está **en español**.

---

## Se puede colaborar sin programar

- **Probarlo en el aula real** —tablets Android, iPad, Chromebook, la memoria
  USB del centro— y contar qué se rompe o qué no se entiende.
- **Contar fotos difíciles**: grupos a contraluz, caras de perfil, trabajos con
  nombres escritos. Descríbelas; **nunca las adjuntes**.
- **Revisar los textos** de la app: si algo no lo entendería un compañero sin
  experiencia con la tecnología, es un fallo.

## Montar el entorno

Requiere **Node 22** (el mismo que la imagen de Docker y el CI).

```bash
git clone https://github.com/edumind-es/depurador-lopd.git
cd depurador-lopd
npm install
npm run dev
```

No hay backend ni base de datos: es una app estática. Para la cámara en un
móvil hace falta HTTPS (o `localhost`).

## Pruebas

```bash
npm test              # tanda completa: rápidas + la app compilada en el navegador
npm run test:rapido   # solo lo que no necesita navegador (segundos)
npm run test:prod     # comprobación contra https://cam.edumind.es
npm test -- --solo=caras --conservar   # una suite, conservando sus temporales
```

Las pruebas de interfaz usan Playwright: `npx playwright install chromium`.
Corren contra la app **compilada** y servida con las cabeceras de producción
(CSP incluida). La prueba de caras descarga la foto de ejemplo del modelo
YuNet a una carpeta temporal: nunca se guarda en el repositorio.

**Para fusionar un PR, `npm test` tiene que pasar**: lo corre GitHub en cada
PR. Los ganchos de [`.githooks/`](.githooks/) pasan las rápidas antes de cada
commit y cada subida (`COMPLETA=1 git push` pasa la tanda entera). Para
activarlos:

```bash
git config core.hooksPath .githooks
```

## Flujo de trabajo

1. Haz un fork y una rama descriptiva: `git checkout -b arreglo-usb-ipad`.
2. Commits **en español**, en imperativo y con prefijo de tipo:
   `fix(carpeta): no pisar la evidencia 001 al reinsertar el USB`.
   Tipos en uso: `feat`, `fix`, `docs`, `test`, `refactor`, `chore`.
3. Cambios **incrementales**: mejor varios PR pequeños que uno enorme.
4. Anota el cambio en [CHANGELOG.md](CHANGELOG.md), sección «Sin publicar».
5. Abre el PR contra `main` explicando **qué problema de aula resuelve**.

## La línea roja: las fotos no salen del dispositivo

Es la promesa central del proyecto, explicada en [PRIVACIDAD.md](PRIVACIDAD.md)
y vigilada en cada commit por `pruebas/privacidad.test.mjs`.

Un PR **no se acepta** si:

- Sube imágenes (originales o anonimizadas) o datos del aula a cualquier
  servidor, propio o de terceros.
- Añade analítica, telemetría, fuentes, scripts o modelos cargados de otro
  dominio. Todo se sirve desde la propia app.
- Relaja la política `connect-src 'self'` de `deploy/security-headers.conf`.
- Guarda fotos en el dispositivo más allá de la sesión (IndexedDB, caché,
  localStorage). «Recordar» solo guarda curso, área y carpeta.
- Pone fotos o nombres reales de alumnado en pruebas, issues o capturas.

Si tu idea parece necesitar romper esto, abre un issue antes de escribir
código: casi siempre hay otra forma.

## Nada de secretos en el repositorio

No subas `.env`, claves, tokens ni la configuración del servidor de
producción. La configuración propia de cam.edumind.es vive solo en el
servidor (está en `.gitignore`).

## Licencia de lo que aportas

Al enviar un PR aceptas que tu contribución se publique bajo la licencia doble
del proyecto, **AGPL-3.0-or-later** *o* **EUPL-1.2** (ver [LICENSE](LICENSE)).

Puedes compartir gratis el proyecto con el nombre y el logo de EDUmind®. Una versión modificada
que publiques por tu cuenta lleva los tuyos: ver [TRADEMARKS.md](TRADEMARKS.md).

## Dudas

Abre un [issue](https://github.com/edumind-es/depurador-lopd/issues). Si es
una idea grande, pregunta antes de invertir horas.

/**
 * Lo común a todas las pruebas: navegador, puertos, procesos y un servidor
 * que reparte la app compilada igual que producción.
 *
 * Mismo patrón que EDUmind MiClase (pruebas/lib/entorno.mjs): Playwright es
 * dependencia de desarrollo del proyecto y los puertos se piden libres al
 * sistema, para que dos tandas a la vez —o un servidor viejo que se quedó
 * vivo— no se pisen sin avisar.
 */
import { spawn } from 'node:child_process'
import { readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { createServer as servidorTcp } from 'node:net'
import { dirname, extname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

/** Marcador de prueba fallida o correcta, igual en todas las suites. */
export function contador() {
  const estado = { fallos: 0 }
  estado.ok = (condicion, mensaje, extra = '') => {
    console.log(`${condicion ? '  ✓' : '  ✗ FALLO'} ${mensaje}${extra ? ' — ' + extra : ''}`)
    if (!condicion) estado.fallos++
  }
  estado.terminar = () => {
    if (estado.fallos) console.log(`\n${estado.fallos} comprobación(es) fallida(s)`)
    process.exit(estado.fallos ? 1 : 0)
  }
  return estado
}

// ─── Navegador ───────────────────────────────────────────────────────────

/** Chromium de Playwright. Sin `npm install` lo dice claro, sin un error de módulo. */
export async function navegadorChromium() {
  let mod
  try {
    mod = await import('playwright')
  } catch {
    throw new Error('No se encuentra Playwright. Ejecuta `npm install` en la raíz del proyecto.')
  }
  return mod.chromium.launch()
}

/**
 * Página nueva que apunta cualquier petición a otro origen y cualquier error.
 * La app promete no conectarse a nada externo: toda prueba de interfaz lo
 * vigila, no solo una.
 */
export async function paginaVigilada(navegador, base, opciones = {}) {
  const contexto = await navegador.newContext({ acceptDownloads: true, ...opciones })
  const pagina = await contexto.newPage()
  const origen = new URL(base).origin
  const externas = []
  const errores = []
  pagina.on('request', (r) => {
    const url = r.url()
    if (!url.startsWith(origen) && !url.startsWith('data:') && !url.startsWith('blob:')) externas.push(url)
  })
  pagina.on('pageerror', (e) => errores.push(e.message))
  pagina.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()) })
  return { contexto, pagina, externas, errores }
}

// ─── Puertos ─────────────────────────────────────────────────────────────

/** Un puerto que el sistema da por libre en este instante. */
export function puertoLibre() {
  return new Promise((listo, fallo) => {
    const s = servidorTcp()
    s.on('error', fallo)
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address()
      s.close(() => listo(port))
    })
  })
}

// ─── Servidor como el de producción ──────────────────────────────────────

// Los mismos tipos que el Nginx del contenedor. `.mjs` como JavaScript: sin
// eso el detector de caras no arranca (pasó en producción el 10/12/2026).
const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
}

/** Las cabeceras de seguridad de producción, leídas de deploy/security-headers.conf. */
export function cabecerasDeProduccion() {
  const texto = readFileSync(join(RAIZ, 'deploy/security-headers.conf'), 'utf8')
  const cabeceras = {}
  for (const [, nombre, valor] of texto.matchAll(/add_header\s+([\w-]+)\s+"([^"]*)"/g)) cabeceras[nombre] = valor
  return cabeceras
}

/**
 * Reparte `dist/` con las cabeceras y los tipos de producción (CSP incluida).
 * Así las pruebas ven lo mismo que un docente en cam.edumind.es.
 */
export async function servirCompilado(carpeta = join(RAIZ, 'dist')) {
  const cabeceras = cabecerasDeProduccion()
  const puerto = await puertoLibre()
  const servidor = createServer((peticion, respuesta) => {
    const ruta = decodeURIComponent(new URL(peticion.url, 'http://x').pathname)
    let fichero = normalize(join(carpeta, ruta === '/' ? 'index.html' : ruta))
    if (!fichero.startsWith(carpeta)) fichero = join(carpeta, '__fuera__')
    try {
      if (statSync(fichero).isDirectory()) fichero = join(fichero, 'index.html')
      const cuerpo = readFileSync(fichero)
      respuesta.writeHead(200, { ...cabeceras, 'Content-Type': TIPOS[extname(fichero)] || 'application/octet-stream' })
      respuesta.end(cuerpo)
    } catch {
      respuesta.writeHead(404, { ...cabeceras, 'Content-Type': 'text/plain' })
      respuesta.end('no encontrado')
    }
  })
  await new Promise((listo) => servidor.listen(puerto, '127.0.0.1', listo))
  return { base: `http://127.0.0.1:${puerto}`, cerrar: () => new Promise((r) => servidor.close(r)) }
}

// ─── Procesos ────────────────────────────────────────────────────────────

const enMarcha = []

/** Arranca un proceso hijo y lo apunta para poder pararlo al terminar. */
export function arrancar(nombre, comando, args, opciones = {}) {
  const hijo = spawn(comando, args, {
    cwd: opciones.cwd ? resolve(RAIZ, opciones.cwd) : RAIZ,
    env: { ...process.env, ...(opciones.env || {}) },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const registro = { nombre, hijo, salida: [] }
  const guardar = (b) => {
    registro.salida.push(b.toString())
    if (registro.salida.length > 200) registro.salida.shift()
  }
  hijo.stdout.on('data', guardar)
  hijo.stderr.on('data', guardar)
  enMarcha.push(registro)
  return registro
}

/** Para todo lo arrancado. Se llama pase lo que pase. */
export async function pararTodo() {
  for (const { hijo } of enMarcha) {
    try { hijo.kill('SIGTERM') } catch { /* ya no está */ }
  }
  enMarcha.length = 0
  await new Promise((r) => setTimeout(r, 200))
}

// ─── Pasos de la app ─────────────────────────────────────────────────────

/** Rellena el paso 1 y entra en «Capturar». */
export async function rellenarContexto(p, { curso = '5A', area = 'EF', actividad = 'Situación 3 - Saltos', destino = 'descarga' } = {}) {
  await p.fill('#courseInput', curso)
  await p.selectOption('#areaSelect', area)
  await p.fill('#activityInput', actividad)
  await p.check(`input[name="destino"][value="${destino}"]`)
  await p.click('#startButton')
  await p.locator('#step2').waitFor({ state: 'visible' })
}

/** Añade fotos al lote por «Añadir fotos existentes». `fotos`: [{ name, mimeType, buffer }] o rutas. */
export async function anadirFotos(p, fotos) {
  const antes = Number(await p.textContent('#batchCount'))
  await p.setInputFiles('#imageInput', fotos)
  await p.waitForFunction((n) => Number(document.querySelector('#batchCount').textContent) === n, antes + fotos.length)
}

/**
 * Una foto sintética hecha en el propio navegador: una hoja blanca con
 * texto sobre fondo gris. Sin personas: nunca hay datos reales en las pruebas.
 */
export async function fotoDeHoja(p, { ancho = 1600, alto = 1200, nombre = 'hoja.png' } = {}) {
  const base64 = await p.evaluate(({ ancho, alto }) => {
    const c = document.createElement('canvas')
    c.width = ancho
    c.height = alto
    const g = c.getContext('2d')
    g.fillStyle = '#777'
    g.fillRect(0, 0, ancho, alto)
    g.fillStyle = '#fff'
    g.beginPath()
    g.moveTo(ancho * 0.2, alto * 0.15)
    g.lineTo(ancho * 0.85, alto * 0.1)
    g.lineTo(ancho * 0.9, alto * 0.85)
    g.lineTo(ancho * 0.15, alto * 0.9)
    g.closePath()
    g.fill()
    g.fillStyle = '#123'
    g.font = `${Math.round(alto / 20)}px sans-serif`
    g.fillText('Ficha de trabajo', ancho * 0.3, alto * 0.4)
    return c.toDataURL('image/png').split(',')[1]
  }, { ancho, alto })
  return { name: nombre, mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') }
}

/** Espera a que el aviso de caras de la foto abierta deje de decir «buscando». */
export async function esperarCaras(p, timeout = 120000) {
  await p.waitForFunction(() => {
    const barra = document.querySelector('#faceBar')
    const texto = document.querySelector('#faceText')?.textContent || ''
    return barra && !barra.hidden && texto && !/buscando/i.test(texto)
  }, null, { timeout })
  return p.textContent('#faceText')
}

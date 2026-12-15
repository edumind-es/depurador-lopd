/**
 * Candado de privacidad.
 *
 * La app promete que las fotos nunca salen del dispositivo. No es una
 * política: es cómo está hecho el código, y esta prueba lo vigila en cada
 * commit. Falla si alguien añade:
 *
 *  · una conexión a otro servidor (en el código, en la CSP o en index.html);
 *  · una forma de enviar datos (XMLHttpRequest, sendBeacon, WebSocket,
 *    FormData, POST...);
 *  · un `fetch` nuevo sin pasar por aquí a explicarlo.
 *
 * Si de verdad hace falta un `fetch` nuevo, se añade a PETICIONES_PERMITIDAS
 * con el motivo al lado. Nunca para subir imágenes sin anonimizar.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { RAIZ, cabecerasDeProduccion, contador } from './lib/entorno.mjs'

const { ok, terminar } = contador()
const leer = (f) => readFileSync(join(RAIZ, f), 'utf8')

// Cada `fetch(` que existe hoy, por fichero, y por qué
const PETICIONES_PERMITIDAS = {
  'src/ai.js': 1, // descarga el motor del detector (.wasm) de este mismo servidor, con barra de progreso
  'service-worker.js': 2, // caché sin conexión, solo para peticiones del mismo origen
}

const codigo = [
  ...readdirSync(join(RAIZ, 'src')).filter((f) => f.endsWith('.js')).map((f) => `src/${f}`),
  'service-worker.js',
]

console.log('Política de seguridad (CSP) de producción')
const cabeceras = cabecerasDeProduccion()
const csp = cabeceras['Content-Security-Policy'] || ''
const directiva = (nombre) => csp.split(';').map((d) => d.trim()).find((d) => d.startsWith(nombre + ' ')) || ''
ok(directiva('connect-src') === "connect-src 'self'", "connect-src 'self': el navegador bloquea cualquier conexión a otro servidor", directiva('connect-src'))
ok(directiva('default-src') === "default-src 'self'", "default-src 'self'")
ok(!/https?:|\*/.test(csp), 'ninguna directiva admite otro dominio ni comodines')
ok(directiva('form-action') === '' || directiva('form-action').includes("'self'"), 'ningún formulario puede enviarse fuera')
ok(/camera=\(self\)/.test(cabeceras['Permissions-Policy'] || ''), 'la cámara solo para esta app', cabeceras['Permissions-Policy'])
ok(/microphone=\(\)/.test(cabeceras['Permissions-Policy'] || '') && /geolocation=\(\)/.test(cabeceras['Permissions-Policy'] || ''), 'sin micrófono ni ubicación')
ok(cabeceras['Referrer-Policy'] === 'strict-origin-when-cross-origin', 'los enlaces externos no llevan la ruta de la app')

console.log('\nNada se envía a ningún sitio')
for (const fichero of codigo) {
  const texto = leer(fichero)
  const prohibidos = ['XMLHttpRequest', 'sendBeacon', 'new WebSocket', 'new EventSource', 'new FormData', 'method:']
    .filter((p) => texto.includes(p))
  ok(prohibidos.length === 0, `${fichero}: sin formas de enviar datos`, prohibidos.join(', '))
  ok(!/["'`]https?:\/\//.test(texto), `${fichero}: sin direcciones de otros servidores`)
  const fetches = (texto.match(/\bfetch\(/g) || []).length
  ok(fetches === (PETICIONES_PERMITIDAS[fichero] || 0), `${fichero}: ${fetches} fetch, los permitidos`, `se esperaban ${PETICIONES_PERMITIDAS[fichero] || 0}`)
}
ok(/url\.origin !== self\.location\.origin/.test(leer('service-worker.js')), 'el service worker no guarda ni toca peticiones a otros orígenes')

console.log('\nindex.html no carga nada de fuera')
const html = leer('index.html')
const recursos = [...html.matchAll(/<(script|link|img|iframe|video|audio|source)\b[^>]*\b(src|href)="([^"]+)"/g)].map((m) => m[3])
const externos = recursos.filter((u) => /^(https?:)?\/\//.test(u))
ok(externos.length === 0, `${recursos.length} recursos, todos de este mismo servidor`, externos.join(', '))
ok(!/<form[^>]*action=/.test(html), 'ningún formulario con action (no hay envío)')
const enlaces = [...html.matchAll(/<a\b[^>]*href="(https?:[^"]+)"[^>]*>/g)]
ok(enlaces.every(([etiqueta]) => /target="_blank"/.test(etiqueta) && /rel="noopener noreferrer"/.test(etiqueta)), `los ${enlaces.length} enlaces externos (pie) se abren aparte y sin referer`)

console.log('\nDespliegue')
ok(/text\/javascript\s+mjs/.test(leer('deploy/container-nginx.conf')), 'el Nginx del contenedor sirve .mjs como JavaScript (sin esto no hay detector de caras)')

terminar()

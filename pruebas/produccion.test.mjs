/**
 * Comprobación contra producción: https://cam.edumind.es
 *
 *   npm run test:prod
 *
 * Solo lee: no guarda nada ni deja rastro. Se pasa después de desplegar.
 * Comprueba las cabeceras de seguridad, que el detector de caras se sirve con
 * los tipos correctos (el fallo del .mjs del 10/12/2026) y que la app abre
 * sin errores ni conexiones a otros servidores.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { RAIZ, contador, navegadorChromium, paginaVigilada } from './lib/entorno.mjs'

const { ok, terminar } = contador()
const BASE = process.env.PROD_URL || 'https://cam.edumind.es'
const local = JSON.parse(readFileSync(join(RAIZ, 'package.json'), 'utf8')).version

const pedir = async (ruta) => {
  const r = await fetch(new URL(ruta, BASE), { signal: AbortSignal.timeout(20000) })
  return { r, tipo: r.headers.get('content-type') || '', texto: async () => r.text(), bytes: async () => Buffer.from(await r.arrayBuffer()) }
}

console.log(`Servidor (${BASE})`)
const portada = await pedir('/')
const html = await portada.texto()
ok(portada.r.status === 200 && portada.tipo.startsWith('text/html'), 'la portada responde', `${portada.r.status} ${portada.tipo}`)
ok(html.includes('<title>Cámara de evidencias LOPD</title>'), 'es la Cámara de evidencias LOPD')
const csp = portada.r.headers.get('content-security-policy') || ''
ok(/connect-src 'self'/.test(csp), "CSP connect-src 'self': nada puede conectarse fuera", csp.match(/connect-src[^;]*/)?.[0])
ok(portada.r.headers.get('x-content-type-options') === 'nosniff', 'nosniff')
ok(/max-age=\d+/.test(portada.r.headers.get('strict-transport-security') || ''), 'HTTPS obligatorio (HSTS)')
const sw = await pedir('/service-worker.js')
ok(sw.r.status === 200 && /no-cache/.test(sw.r.headers.get('cache-control') || ''), 'el service worker se sirve sin caché (las actualizaciones llegan)')
ok((await pedir('/manifest.json')).r.status === 200, 'manifest.json para instalar la app')

console.log('\nDetector de caras')
const modelo = await pedir('/models/face_detection_yunet_2023mar.onnx')
const tamanoModelo = (await modelo.bytes()).length
ok(modelo.r.status === 200 && tamanoModelo === 232589, 'el modelo YuNet está y está entero', `${tamanoModelo} bytes`)
const indice = html.match(/\/assets\/index-[\w-]+\.js/)?.[0]
const codigo = indice ? await (await pedir(indice)).texto() : ''
// El índice carga el trozo de la IA de forma relativa: «./ai-XXXX.js»
const trozoIa = codigo.match(/ai-[\w-]+\.js/)?.[0]
const ia = trozoIa ? await (await pedir('/assets/' + trozoIa)).texto() : ''
const motor = ia.match(/ort-wasm-simd-threaded-[\w-]+\.mjs/)?.[0]
const wasm = ia.match(/ort-wasm-simd-threaded-[\w-]+\.wasm/)?.[0]
ok(Boolean(motor && wasm), 'encuentra el motor del detector en el código publicado', `${motor} · ${wasm}`)
if (motor) {
  const m = await pedir('/assets/' + motor)
  ok(m.r.status === 200 && /javascript/.test(m.tipo), '.mjs servido como JavaScript', m.tipo)
}
if (wasm) {
  const w = await pedir('/assets/' + wasm)
  ok(w.r.status === 200 && w.tipo === 'application/wasm', '.wasm servido como application/wasm', w.tipo)
}

console.log('\nVersión publicada')
// El pie importa la versión del package.json: queda en el código como "x.y.z"
const publicada = codigo.match(/"(\d+\.\d+\.\d+)"/)?.[1]
ok(Boolean(publicada), 'la app publicada lleva su número de versión', publicada)
if (publicada && publicada !== local) console.log(`  ⚠ aviso: producción tiene la ${publicada} y main la ${local} (normal si aún no se ha desplegado)`)

console.log('\nEn el navegador')
const navegador = await navegadorChromium()
try {
  const { pagina: p, externas, errores } = await paginaVigilada(navegador, BASE)
  await p.goto(BASE, { waitUntil: 'networkidle' })
  ok(await p.isVisible('#contextForm'), 'abre en el paso 1')
  ok(await p.isVisible('footer.edumind-footer'), 'con el pie de EDUmind')
  ok(externas.length === 0, 'ni una petición a otro servidor', externas.slice(0, 5).join(', '))
  ok(errores.length === 0, 'sin errores en la consola', errores.slice(0, 3).join(' | '))
} finally {
  await navegador.close()
}

terminar()

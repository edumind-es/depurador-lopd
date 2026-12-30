/**
 * Lanza todas las pruebas con un solo comando (mismo patrón que EDUmind MiClase).
 *
 *   npm test              todo: rápidas, compilar y la app en el navegador
 *   npm run test:rapido   solo lo que no necesita navegador (unos segundos)
 *   npm run test:prod     comprobación contra https://cam.edumind.es
 *   npm test -- --solo=<nombre> --conservar   una suite, y guarda sus temporales
 *   npm test -- --veces=10                    repetir, para cazar pruebas inestables
 *
 * Las pruebas con navegador corren contra la app COMPILADA (`dist/`) servida
 * con las cabeceras de producción, en un puerto libre que se cierra al
 * terminar. Al final da un resumen, no un muro de texto.
 */
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { RAIZ, pararTodo, servirCompilado } from './lib/entorno.mjs'

const argumentos = new Set(process.argv.slice(2))
const soloRapidas = argumentos.has('--rapido')
const soloProduccion = argumentos.has('--produccion')
const soloEste = [...argumentos].find((a) => a.startsWith('--solo='))?.slice(7)
const conservar = argumentos.has('--conservar')
const veces = Number([...argumentos].find((a) => a.startsWith('--veces='))?.slice(8) || 1)

const scratch = mkdtempSync(join(tmpdir(), 'depurador-pruebas-'))
mkdirSync(join(scratch, 'tiros'), { recursive: true })
process.env.SCRATCH = scratch
const resultados = []

const color = (c, t) => (process.stdout.isTTY ? `\x1b[${c}m${t}\x1b[0m` : t)
const verde = (t) => color(32, t)
const rojo = (t) => color(31, t)
const gris = (t) => color(90, t)

/** Ejecuta un comando y devuelve si ha ido bien, guardando la salida. */
function correr(comando, args, env = {}) {
  return new Promise((listo) => {
    const hijo = spawn(comando, args, { cwd: RAIZ, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] })
    let salida = ''
    hijo.stdout.on('data', (b) => { salida += b })
    hijo.stderr.on('data', (b) => { salida += b })
    hijo.on('close', (codigo) => listo({ bien: codigo === 0, salida }))
  })
}

/** ¿Entra esta suite en la selección? Comparación laxa, sin tildes ni mayúsculas. */
function seleccionada(nombre) {
  if (!soloEste) return true
  const plano = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  return plano(nombre).includes(plano(soloEste))
}

async function suite(nombre, comando, args, env = {}) {
  if (!seleccionada(nombre)) return true
  let todoBien = true
  for (let i = 1; i <= veces; i++) {
    const etiqueta = veces > 1 ? `${nombre} (${i}/${veces})` : nombre
    process.stdout.write(gris(`  ${etiqueta}… `))
    const inicio = Date.now()
    const { bien, salida } = await correr(comando, args, env)
    const seg = ((Date.now() - inicio) / 1000).toFixed(1)
    console.log(bien ? verde(`✓ ${seg}s`) : rojo(`✗ ${seg}s`))
    resultados.push({ nombre: etiqueta, bien, salida, seg })
    if (!bien) todoBien = false
  }
  return todoBien
}

async function principal() {
  console.log(`\nPruebas de la Cámara de evidencias LOPD ${gris(`(temporales en ${scratch})`)}\n`)

  // ── Lo que no necesita navegador ───────────────────────────────────
  if (!soloProduccion) {
    console.log('Sin navegador')
    await suite('nombres de archivo y registro CSV', 'node', ['pruebas/nombres-registro.test.mjs'])
    await suite('guardar en carpeta o USB sin pisar nada', 'node', ['pruebas/carpeta.test.mjs'])
    await suite('enderezar hoja: esquinas y homografía', 'node', ['pruebas/perspectiva.test.mjs'])
    await suite('candado de privacidad', 'node', ['pruebas/privacidad.test.mjs'])
    await suite('versión, autoría y licencia', 'node', ['pruebas/version-licencia.test.mjs'])
    await suite('aspecto Lámina: papel, tinta y contraste', 'node', ['pruebas/lamina.test.mjs'])
  }

  // ── La app compilada, en el navegador ──────────────────────────────
  const conNavegador = [
    ['de punta a punta: contexto, revisar, enderezar y ZIP', 'pruebas/flujo-ui.test.mjs'],
    ['carpeta o USB desde la interfaz', 'pruebas/carpeta-ui.test.mjs'],
    ['detección y pixelado de caras', 'pruebas/caras-ui.test.mjs'],
    ['el pixelado no deja leer lo tapado', 'pruebas/pixelado-ui.test.mjs'],
    ['móvil y tablet: nada se sale de la pantalla', 'pruebas/movil-ui.test.mjs'],
  ]
  if (!soloRapidas && !soloProduccion && conNavegador.some(([nombre]) => seleccionada(nombre))) {
    console.log('\nCon navegador (app compilada, cabeceras de producción)')
    // Siempre se compila antes, también con --solo: probar un dist/ viejo
    // daría por bueno código anterior a los cambios. Si falla, se para aquí.
    process.stdout.write(gris('  compilar… '))
    const compilado = await correr('npm', ['run', 'build'])
    console.log(compilado.bien ? verde('✓') : rojo('✗'))
    if (!compilado.bien) {
      resultados.push({ nombre: 'compilar', bien: false, salida: compilado.salida })
      return
    }
    const servidor = await servirCompilado()
    console.log(gris(`  web ${servidor.base}`))
    try {
      for (const [nombre, fichero] of conNavegador) await suite(nombre, 'node', [fichero], { BASE: servidor.base })
    } finally {
      await servidor.cerrar()
    }
  }

  // ── Contra producción ──────────────────────────────────────────────
  if (soloProduccion) {
    console.log('Contra producción')
    await suite('cam.edumind.es responde como debe', 'node', ['pruebas/produccion.test.mjs'])
  }
}

let salida = 0
try {
  await principal()
} catch (e) {
  console.log(rojo(`\n✗ No se han podido lanzar las pruebas: ${e.message}`))
  salida = 1
} finally {
  await pararTodo()
}

const fallidas = resultados.filter((r) => !r.bien)
if (fallidas.length) {
  console.log(rojo(`\n${'─'.repeat(60)}`))
  for (const f of fallidas) {
    console.log(rojo(`\n✗ ${f.nombre}`))
    console.log(f.salida.trimEnd().split('\n').slice(-(Number(process.env.LINEAS) || 40)).join('\n'))
  }
}

const total = resultados.length
const bien = total - fallidas.length
console.log(
  fallidas.length || salida
    ? rojo(`\n${bien}/${total} suites correctas · ${fallidas.map((f) => f.nombre).join(', ')}`)
    : verde(`\n${bien}/${total} suites correctas`))

if (fallidas.length || salida || conservar) {
  console.log(gris(`\nCapturas y temporales en ${scratch}`))
} else {
  rmSync(scratch, { recursive: true, force: true })
}
process.exit(fallidas.length || salida ? 1 : 0)

/**
 * Detección y pixelado de caras con una foto de grupo real.
 *
 * La foto es la de ejemplo del propio modelo YuNet (OpenCV Zoo, MIT). Tiene
 * caras de personas reales, así que NO entra en el repositorio: se descarga
 * al probar y se guarda solo en una carpeta temporal del sistema.
 *
 * Sin red, la prueba se salta con aviso; en GitHub (CI=true) falla, para que
 * no pase en verde sin haber probado nada.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { anadirFotos, contador, esperarCaras, navegadorChromium, paginaVigilada, rellenarContexto } from './lib/entorno.mjs'

const { ok, terminar } = contador()
const BASE = process.env.BASE
if (!BASE) throw new Error('Falta BASE: lanza las pruebas con `npm test`.')

// Fijada a una revisión: si el archivo cambiara, la prueba no cambiaría con él
const FOTO_URL = 'https://huggingface.co/opencv/face_detection_yunet/resolve/3cc26e7f1014a5ee5d74a42acee58bafc9d0a310/example_outputs/largest_selfie.jpg'
const CARPETA = join(tmpdir(), 'depurador-lopd-pruebas-cache')
const FOTO = join(CARPETA, 'grupo-yunet.jpg')
const MINIMO_CARAS = 100 // la foto tiene más de 150 caras; el detector encontraba 158

async function conseguirFoto() {
  if (existsSync(FOTO)) return readFileSync(FOTO)
  const r = await fetch(FOTO_URL, { signal: AbortSignal.timeout(30000) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  const bytes = Buffer.from(await r.arrayBuffer())
  mkdirSync(CARPETA, { recursive: true })
  writeFileSync(FOTO, bytes)
  return bytes
}

let foto
try {
  foto = await conseguirFoto()
} catch (e) {
  const motivo = `No se pudo descargar la foto de ejemplo (${e.message}).`
  if (process.env.CI) {
    console.log(`  ✗ FALLO ${motivo}`)
    process.exit(1)
  }
  console.log(`  ⚠ SALTADA: ${motivo} Sin red no se puede probar la detección con caras reales.`)
  process.exit(0)
}

const navegador = await navegadorChromium()
try {
  const { pagina: p, contexto, externas, errores } = await paginaVigilada(navegador, BASE, { viewport: { width: 1280, height: 1000 } })
  await p.goto(BASE)
  await rellenarContexto(p)
  await anadirFotos(p, [{ name: 'grupo.jpg', mimeType: 'image/jpeg', buffer: foto }])
  await p.click('#toReviewButton')

  console.log('Búsqueda automática al abrir la foto')
  const texto = await esperarCaras(p, 180000)
  const encontradas = Number(texto.match(/^(\d+) cara/)?.[1] || 0)
  ok(encontradas >= MINIMO_CARAS, `encuentra las caras del grupo (al menos ${MINIMO_CARAS})`, texto)
  const boton = await p.textContent('#pixelateFacesButton')
  ok(boton === `Pixelar ${encontradas} cara(s)`, 'ofrece pixelarlas todas de un toque', boton)
  ok(await p.isDisabled('#saveBatchButton'), 'mientras, no se puede guardar')

  console.log('\nPixelar')
  const antes = await p.evaluate(() => {
    const c = document.querySelector('#editorCanvas')
    return Array.from(c.getContext('2d').getImageData(0, 0, c.width, c.height).data.filter((_, i) => i % 97 === 0)).join(',')
  })
  // Con bloques gruesos, al tapar unas caras el detector puede ver alguna más
  // entre ellas: la app vuelve a buscar sola y ofrece taparlas. Se repite hasta
  // que no quede ninguna, con un tope para no dar vueltas sin fin.
  let pasadas = 0
  let tras = ''
  do {
    await p.click('#pixelateFacesButton')
    await p.waitForFunction(() => /(pixelada\(s\)\. No se detectan más|detectada\(s\), marcadas)/.test(document.querySelector('#faceText').textContent), null, { timeout: 180000 })
    tras = await p.textContent('#faceText')
    pasadas++
  } while (!tras.includes('No se detectan más') && pasadas < 3)
  const pixeladas = Number(tras.match(/^(\d+) cara\(s\) pixelada\(s\)/)?.[1] || 0)
  ok(pixeladas >= encontradas, 'las pixela todas', `${tras} (${pasadas} pasada(s))`)
  ok(tras.includes('No se detectan más'), 'la búsqueda automática de después ya no encuentra ninguna más')
  const despues = await p.evaluate(() => {
    const c = document.querySelector('#editorCanvas')
    return Array.from(c.getContext('2d').getImageData(0, 0, c.width, c.height).data.filter((_, i) => i % 97 === 0)).join(',')
  })
  ok(antes !== despues, 'la imagen ha cambiado de verdad')
  ok(await p.isHidden('#pixelateFacesButton'), 'ya no queda nada que pixelar')

  console.log('\nDeshacer')
  await p.click('#undoButton')
  const otraVez = await esperarCaras(p, 180000)
  ok(/^\d+ cara\(s\) detectada/.test(otraVez), 'al deshacer, vuelve a buscar y las marca otra vez', otraVez)

  // Hasta la 2.1.0, sin red la app ni lo intentaba aunque tuviera el detector guardado
  console.log('\nSin conexión, con el detector ya usado')
  await p.reload() // segunda carga con red: el service worker ya guarda la app entera
  await p.waitForFunction(() => navigator.serviceWorker.controller !== null)
  await p.waitForLoadState('networkidle')
  await contexto.setOffline(true)
  await p.reload()
  ok(await p.evaluate(() => navigator.onLine) === false, 'el navegador está de verdad sin red')
  await rellenarContexto(p)
  await anadirFotos(p, [{ name: 'grupo.jpg', mimeType: 'image/jpeg', buffer: foto }])
  await p.click('#toReviewButton')
  const sinRed = await esperarCaras(p, 180000)
  ok(Number(sinRed.match(/^(\d+) cara\(s\) detectada/)?.[1] || 0) >= MINIMO_CARAS, 'busca y encuentra las caras sin red', sinRed)
  await contexto.setOffline(false)

  console.log('\nNada sale del dispositivo')
  ok(externas.length === 0, 'ni una petición a otro servidor (el modelo se sirve desde la propia app)', externas.slice(0, 5).join(', '))
  ok(errores.length === 0, 'sin errores en la consola', errores.slice(0, 3).join(' | '))
} finally {
  await navegador.close()
}

terminar()

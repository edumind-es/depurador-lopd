/**
 * La app de punta a punta, como la usa un docente: contexto, capturar,
 * revisar, enderezar una hoja y descargar el lote en ZIP con su registro.
 *
 * Corre contra la app COMPILADA y servida con las cabeceras de producción
 * (CSP incluida), así que lo que pasa aquí es lo que pasa en cam.edumind.es.
 *
 * Además de que funcione, vigila tres promesas de privacidad:
 *  · las fotos salen sin metadatos: una foto con EXIF (GPS) sale limpia;
 *  · «Recordar» guarda curso, área y carpeta, nunca imágenes;
 *  · ni una sola petición a otro servidor.
 */
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { RAIZ, anadirFotos, contador, esperarCaras, fotoDeHoja, navegadorChromium, paginaVigilada, rellenarContexto } from './lib/entorno.mjs'

const { ok, terminar } = contador()
const BASE = process.env.BASE
if (!BASE) throw new Error('Falta BASE: lanza las pruebas con `npm test`.')
const scratch = process.env.SCRATCH || mkdtempSync(join(tmpdir(), 'depurador-pruebas-'))
const version = JSON.parse(readFileSync(join(RAIZ, 'package.json'), 'utf8')).version
const MARCA_GPS = 'GPS-PRUEBA-LOPD-42.43N-8.64W'

const navegador = await navegadorChromium()
try {
  const { pagina: p, externas, errores } = await paginaVigilada(navegador, BASE, { viewport: { width: 1280, height: 1000 } })
  await p.goto(BASE)

  console.log('Paso 1: contexto')
  await p.click('#startButton')
  ok((await p.textContent('#contextError')).includes('curso'), 'sin curso ni actividad no deja empezar y lo explica')
  await p.fill('#courseInput', '5º A')
  await p.fill('#activityInput', 'Situación 3 - Saltos')
  const ejemplo = await p.textContent('#namePreview')
  ok(/^\d{4}-\d{2}-\d{2}_5A_EF_Situacion3Saltos_001\.jpg$/.test(ejemplo), 'el ejemplo de nombre se actualiza al escribir', ejemplo)
  const destinos = await p.$$eval('input[name="destino"]', (rs) => rs.map((r) => r.value))
  ok(destinos.includes('descarga'), 'Descargar está siempre disponible', destinos.join(', '))
  await p.check('#rememberCheck')
  await rellenarContexto(p, { curso: '5º A', actividad: 'Situación 3 - Saltos', destino: 'descarga' })
  ok((await p.textContent('#contextSummary')).includes('5º A · EF'), 'el paso 2 resume el contexto elegido')

  console.log('\nPaso 2: capturar')
  const hoja1 = await fotoDeHoja(p, { nombre: 'hoja1.png' })
  const hoja2 = await fotoDeHoja(p, { nombre: 'hoja2.png', ancho: 1200, alto: 900 })
  // Una foto JPG con un bloque EXIF que lleva una «ubicación» reconocible
  const conExif = await p.evaluate((marca) => {
    const c = document.createElement('canvas')
    c.width = 800
    c.height = 600
    const g = c.getContext('2d')
    g.fillStyle = '#fff'
    g.fillRect(0, 0, 800, 600)
    g.fillStyle = '#246'
    g.fillRect(100, 100, 300, 200)
    const jpg = Uint8Array.from(atob(c.toDataURL('image/jpeg', 0.9).split(',')[1]), (ch) => ch.charCodeAt(0))
    const carga = Uint8Array.from('Exif\0\0MM\0\x2A\0\0\0\x08\0\0' + marca, (ch) => ch.charCodeAt(0))
    const largo = carga.length + 2
    const app1 = Uint8Array.from([0xff, 0xe1, largo >> 8, largo & 255, ...carga])
    const todo = new Uint8Array(2 + app1.length + jpg.length - 2)
    todo.set([0xff, 0xd8])
    todo.set(app1, 2)
    todo.set(jpg.subarray(2), 2 + app1.length)
    let bin = ''
    todo.forEach((b) => { bin += String.fromCharCode(b) })
    return btoa(bin)
  }, MARCA_GPS)
  const fotoExif = { name: 'movil.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(conExif, 'base64') }
  ok(fotoExif.buffer.includes(MARCA_GPS), 'la foto de prueba lleva de verdad el EXIF con la ubicación')
  await anadirFotos(p, [hoja1, hoja2, fotoExif])
  ok((await p.textContent('#cameraStatus')).includes('No se ha enviado nada'), 'avisa de que no se ha enviado nada')
  ok(await p.isEnabled('#toReviewButton'), '«Revisar el lote» se activa con fotos')
  await p.click('#toReviewButton')
  await p.locator('#step3').waitFor({ state: 'visible' })

  console.log('\nPaso 3: revisar')
  const caras = await esperarCaras(p)
  ok(/No se han detectado caras/.test(caras), 'el detector se carga y no inventa caras en una hoja', caras)
  ok(await p.isDisabled('#saveBatchButton'), 'no se puede guardar nada sin revisar')
  ok(await p.isDisabled('#markReviewedButton'), '«Revisada» exige marcar antes la casilla de comprobación')

  // Enderezar: las cuatro esquinas de la hoja blanca, tocadas en desorden
  await p.click('#straightenMode')
  // El lienzo entero a la vista: un toque fuera de la ventana no llega
  await p.locator('#editorCanvas').scrollIntoViewIfNeeded()
  const caja = await p.locator('#editorCanvas').boundingBox()
  for (const [fx, fy] of [[0.9, 0.85], [0.2, 0.15], [0.15, 0.9], [0.85, 0.1]]) {
    await p.mouse.click(caja.x + caja.width * fx, caja.y + caja.height * fy)
  }
  ok((await p.textContent('#statusMessage')).includes('4 esquinas'), 'cuenta las cuatro esquinas')
  await p.click('#closeSelection')
  const enderezada = await p.evaluate(() => {
    const c = document.querySelector('#editorCanvas')
    const g = c.getContext('2d')
    const pixel = (x, y) => [...g.getImageData(x, y, 1, 1).data.slice(0, 3)].join(',')
    return { ancho: c.width, alto: c.height, esquinas: [pixel(4, 4), pixel(c.width - 5, 4), pixel(c.width - 5, c.height - 5), pixel(4, c.height - 5)] }
  })
  ok(enderezada.ancho !== 1600 && enderezada.ancho > 900 && enderezada.alto > 700, 'la hoja enderezada tiene su propio tamaño', `${enderezada.ancho}x${enderezada.alto}`)
  ok(enderezada.esquinas.every((c) => c.split(',').every((v) => Number(v) > 235)), 'las cuatro esquinas son de la hoja (blancas): no queda fondo', enderezada.esquinas.join(' | '))
  await p.click('#undoButton')
  const deshecha = await p.$eval('#editorCanvas', (c) => `${c.width}x${c.height}`)
  ok(deshecha === '1600x1200', '«Deshacer» devuelve la foto original', deshecha)

  for (let i = 1; i <= 3; i++) {
    await p.check('#confirmCheck')
    await p.click('#markReviewedButton')
    await p.waitForFunction((n) => document.querySelector('#reviewCount').textContent.startsWith(`${n}/`), i)
  }
  ok(await p.textContent('#reviewCount') === '3/3', 'las tres fotos revisadas')
  const boton = await p.textContent('#saveBatchButton')
  ok(boton === 'Descargar 3 foto(s)', 'el botón dice qué va a pasar', boton)

  console.log('\nDescarga')
  const [descarga] = await Promise.all([p.waitForEvent('download'), p.click('#saveBatchButton')])
  const nombreZip = descarga.suggestedFilename()
  ok(/^evidencias_\d{4}-\d{2}-\d{2}\.zip$/.test(nombreZip), 'un ZIP con la fecha', nombreZip)
  const rutaZip = join(scratch, nombreZip)
  await descarga.saveAs(rutaZip)
  const contenido = await p.evaluate(async ({ b64, marca }) => {
    const zip = await window.JSZip.loadAsync(b64, { base64: true })
    const nombres = Object.keys(zip.files).sort()
    const fotos = []
    for (const n of nombres.filter((n) => n.endsWith('.jpg'))) {
      const bytes = await zip.file(n).async('uint8array')
      const texto = Array.from(bytes.subarray(0, 4096), (b) => String.fromCharCode(b)).join('')
      fotos.push({ n, exif: texto.includes('Exif'), gps: texto.includes(marca) })
    }
    const csv = await zip.file('registro_evidencias.csv')?.async('string')
    return { nombres, fotos, csv }
  }, { b64: readFileSync(rutaZip).toString('base64'), marca: MARCA_GPS })
  const fotosZip = contenido.nombres.filter((n) => n.endsWith('.jpg'))
  ok(fotosZip.length === 3 && fotosZip.every((n, i) => n.endsWith(`_5A_EF_Situacion3Saltos_00${i + 1}.jpg`)), 'tres fotos numeradas 001, 002 y 003', fotosZip.join(', '))
  ok(contenido.nombres.includes('registro_evidencias.csv'), 'lleva el registro CSV')
  ok(contenido.csv?.split('\n').filter(Boolean).length === 4, 'el CSV tiene cabecera y una fila por foto')
  ok(contenido.fotos.every((f) => !f.exif && !f.gps), 'ninguna foto sale con EXIF: la ubicación de la foto original no viaja')
  ok((await p.textContent('#statusMessage')).includes('ZIP descargado'), 'confirma la descarga')

  console.log('\nRecordar en este dispositivo')
  const recordado = await p.evaluate(() => new Promise((listo) => {
    const abrir = indexedDB.open('depurador-lopd')
    abrir.onsuccess = () => {
      const peticion = abrir.result.transaction('preferencias').objectStore('preferencias').get('recordado')
      peticion.onsuccess = () => {
        const v = peticion.result || {}
        listo({ claves: Object.keys(v).sort(), hayImagen: Object.values(v).some((x) => x instanceof Blob || x instanceof ArrayBuffer) })
      }
    }
  }))
  ok(recordado.claves.join(',') === 'area,carpeta,curso', 'guarda solo curso, área y carpeta', recordado.claves.join(','))
  ok(!recordado.hayImagen, 'nunca guarda una imagen')
  await p.reload()
  await p.waitForFunction(() => document.querySelector('#courseInput').value !== '')
  ok(await p.inputValue('#courseInput') === '5º A' && await p.inputValue('#areaSelect') === 'EF', 'al volver, el curso y el área están puestos')
  ok(await p.isChecked('#rememberCheck'), 'y la casilla «Recordar» sigue marcada')

  console.log('\nPie: autoría, licencia y código fuente')
  ok(await p.textContent('[data-pie-version]') === `v${version} · Beta`, 'la versión sale del package.json', await p.textContent('[data-pie-version]'))
  ok(await p.getAttribute('.edumind-footer__license a[href*="github.com"]', 'href') === 'https://github.com/edumind-es/depurador-lopd', 'enlace al código fuente')

  console.log('\nNada sale del dispositivo')
  ok(externas.length === 0, 'ni una petición a otro servidor', externas.slice(0, 5).join(', '))
  ok(errores.length === 0, 'sin errores en la consola', errores.slice(0, 3).join(' | '))
} finally {
  await navegador.close()
}

terminar()

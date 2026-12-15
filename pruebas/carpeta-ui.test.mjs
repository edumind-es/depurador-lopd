/**
 * Guardar en una carpeta o USB desde la interfaz.
 *
 * La carpeta es real: el sistema de archivos privado del navegador (OPFS),
 * que se porta como la carpeta que el docente elige con «Elegir carpeta o
 * USB». En ella ya hay una evidencia de otro día con el mismo nombre: la app
 * tiene que seguir la numeración sin tocarla, y el registro CSV tiene que ir
 * creciendo en vez de rehacerse.
 */
import { anadirFotos, contador, fotoDeHoja, navegadorChromium, paginaVigilada, rellenarContexto } from './lib/entorno.mjs'

const { ok, terminar } = contador()
const BASE = process.env.BASE
if (!BASE) throw new Error('Falta BASE: lanza las pruebas con `npm test`.')

const navegador = await navegadorChromium()
try {
  const { pagina: p, externas, errores } = await paginaVigilada(navegador, BASE)
  // «Elegir carpeta» devuelve una carpeta USB dentro del almacenamiento privado del navegador
  await p.addInitScript(() => {
    window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('USB', { create: true })
  })
  await p.goto(BASE)

  // La carpeta ya tiene la 001 de hoy y un registro de otro docente
  const prefijo = await p.evaluate(async () => {
    const raiz = await navigator.storage.getDirectory()
    try { await raiz.removeEntry('USB', { recursive: true }) } catch { /* no existía */ }
    const usb = await raiz.getDirectoryHandle('USB', { create: true })
    const d = new Date()
    const hoy = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const prefijo = `${hoy}_5A_EF_Saltos`
    const escribir = async (nombre, texto) => {
      const w = await (await usb.getFileHandle(nombre, { create: true })).createWritable()
      await w.write(texto)
      await w.close()
    }
    await escribir(`${prefijo}_001.jpg`, 'evidencia del martes')
    await escribir('registro_evidencias.csv', '﻿fecha;hora;curso;area;actividad;archivo;revisada_sin_datos_personales\nfila de otro docente\n')
    return prefijo
  })

  const leerUsb = () => p.evaluate(async () => {
    const usb = await (await navigator.storage.getDirectory()).getDirectoryHandle('USB')
    const ficheros = {}
    for await (const [nombre, h] of usb.entries()) {
      const f = await h.getFile()
      ficheros[nombre] = nombre.endsWith('.jpg') && f.size > 100 ? `imagen de ${f.size} bytes` : await f.text()
    }
    return ficheros
  })

  console.log('Elegir la carpeta')
  const destinos = await p.$$eval('input[name="destino"]', (rs) => rs.map((r) => r.value))
  ok(destinos[0] === 'carpeta', 'con acceso a carpetas, «Carpeta o USB» sale primero', destinos.join(', '))
  await p.check('input[name="destino"][value="carpeta"]')
  await p.click('#chooseFolderButton')
  await p.waitForFunction(() => document.querySelector('#folderLabel').textContent.includes('USB'))
  ok((await p.textContent('#folderLabel')).includes('Carpeta: USB'), 'muestra la carpeta elegida')
  await rellenarContexto(p, { curso: '5A', actividad: 'Saltos', destino: 'carpeta' })

  console.log('\nGuardar dos fotos')
  await anadirFotos(p, [await fotoDeHoja(p, { nombre: 'a.png' }), await fotoDeHoja(p, { nombre: 'b.png' })])
  await p.click('#toReviewButton')
  for (let i = 1; i <= 2; i++) {
    await p.check('#confirmCheck')
    await p.click('#markReviewedButton')
    await p.waitForFunction((n) => document.querySelector('#reviewCount').textContent.startsWith(`${n}/`), i)
  }
  ok(await p.textContent('#saveBatchButton') === 'Guardar 2 foto(s)', 'el botón dice cuántas va a guardar')
  await p.click('#saveBatchButton')
  await p.waitForFunction(() => /guardada\(s\) en la carpeta/.test(document.querySelector('#statusMessage').textContent))
  let usb = await leerUsb()
  ok(usb[`${prefijo}_001.jpg`] === 'evidencia del martes', 'la 001 que ya estaba queda intacta')
  ok(/^imagen/.test(usb[`${prefijo}_002.jpg`] || '') && /^imagen/.test(usb[`${prefijo}_003.jpg`] || ''), 'las nuevas siguen la numeración: 002 y 003', Object.keys(usb).sort().join(', '))
  let registro = (usb['registro_evidencias.csv'] || '').trim().split('\n')
  ok(registro.length === 4 && registro[1] === 'fila de otro docente', 'el registro conserva lo que había y añade dos filas', `${registro.length} líneas`)
  ok(registro.slice(2).every((f) => f.includes(`${prefijo}_00`) && f.endsWith(';si')), 'cada fila lleva su archivo y la marca de revisada')
  ok(await p.isDisabled('#saveBatchButton'), 'lo ya guardado no se vuelve a guardar')

  console.log('\nOtra foto más tarde, en la misma sesión')
  await p.click('#moreCapturesButton')
  await anadirFotos(p, [await fotoDeHoja(p, { nombre: 'c.png' })])
  await p.click('#toReviewButton')
  await p.waitForFunction(() => !document.querySelector('#confirmCheck').disabled)
  await p.check('#confirmCheck')
  await p.click('#markReviewedButton')
  await p.waitForFunction(() => document.querySelector('#reviewCount').textContent === '3/3')
  await p.click('#saveBatchButton')
  await p.waitForFunction(() => /^1 foto\(s\) guardada/.test(document.querySelector('#statusMessage').textContent))
  usb = await leerUsb()
  ok(/^imagen/.test(usb[`${prefijo}_004.jpg`] || ''), 'la nueva es la 004', Object.keys(usb).sort().join(', '))
  registro = (usb['registro_evidencias.csv'] || '').trim().split('\n')
  ok(registro.length === 5, 'el registro crece una fila más, sin repetir las anteriores', `${registro.length} líneas`)
  ok(Object.keys(usb).length === 5, 'en la carpeta no aparece nada más', Object.keys(usb).length)

  console.log('\nNada sale del dispositivo')
  ok(externas.length === 0, 'ni una petición a otro servidor', externas.slice(0, 5).join(', '))
  ok(errores.length === 0, 'sin errores en la consola', errores.slice(0, 3).join(' | '))
} finally {
  await navegador.close()
}

terminar()

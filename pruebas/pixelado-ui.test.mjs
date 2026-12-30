/**
 * El pixelado no deja leer lo que tapa.
 *
 * Un nombre escrito en grande (cartel) y otro en pequeño (cuaderno) se tapan
 * con «Pixelado» y se mira la foto EXPORTADA, no la vista previa: en cada
 * zona no puede quedar el contraste de los trazos ni más de unos pocos
 * bloques a lo ancho. Hasta la 2.1.0 el bloque salía del lado corto de la
 * zona y una línea de texto pixelada se seguía leyendo.
 */
import { anadirFotos, contador, esperarCaras, navegadorChromium, paginaVigilada, rellenarContexto } from './lib/entorno.mjs'

const { ok, terminar } = contador()
const BASE = process.env.BASE
if (!BASE) throw new Error('Falta BASE: lanza las pruebas con `npm test`.')
const BLOQUES_MAXIMOS = 4 // igual que PIXEL_BLOCKS en src/canvas.js

const navegador = await navegadorChromium()
try {
  const { pagina: p, externas, errores } = await paginaVigilada(navegador, BASE, { viewport: { width: 1400, height: 1500 } })
  await p.goto(BASE)
  await rellenarContexto(p, { curso: '6A', actividad: 'Mural', destino: 'descarga' })

  // Nombres inventados: nunca hay datos reales en las pruebas
  const { b64, zonas } = await p.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 2400
    c.height = 1800
    const g = c.getContext('2d')
    g.fillStyle = '#f7f1e3'
    g.fillRect(0, 0, c.width, c.height)
    const zonas = []
    for (const [texto, fuente, y] of [['MARTA EJEMPLO', 'bold 200px sans-serif', 400], ['Nombre: Marta Ejemplo Prueba', '32px sans-serif', 700]]) {
      g.font = fuente
      g.fillStyle = '#222'
      g.fillText(texto, 120, y)
      const m = g.measureText(texto)
      zonas.push({ texto, x: 100, y: Math.round(y - m.actualBoundingBoxAscent - 12), w: Math.round(m.width + 40), h: Math.round(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent + 24) })
    }
    return { b64: c.toDataURL('image/png').split(',')[1], zonas }
  })
  await anadirFotos(p, [{ name: 'mural.png', mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') }])
  await p.click('#toReviewButton')
  await p.locator('#step3').waitFor({ state: 'visible' })
  await esperarCaras(p)

  console.log('Tapar con Pixelado')
  await p.click('#coverMode')
  await p.click('#rectangleShape')
  await p.selectOption('#coverStyleSelect', 'pixel')
  for (const z of zonas) {
    await p.locator('#editorCanvas').scrollIntoViewIfNeeded()
    const caja = await p.locator('#editorCanvas').boundingBox()
    const escala = caja.width / 2400
    await p.mouse.move(caja.x + z.x * escala, caja.y + z.y * escala)
    await p.mouse.down()
    await p.mouse.move(caja.x + (z.x + z.w) * escala, caja.y + (z.y + z.h) * escala, { steps: 4 })
    await p.mouse.up()
    await p.click('#closeSelection')
  }
  await p.check('#confirmCheck')
  await p.click('#markReviewedButton')
  await p.waitForFunction(() => document.querySelector('#reviewCount').textContent.startsWith('1/'))
  const [descarga] = await Promise.all([p.waitForEvent('download'), p.click('#saveBatchButton')])
  const exportada = (await (await import('node:fs/promises')).readFile(await descarga.path())).toString('base64')

  console.log('\nLa foto exportada')
  const medidas = await p.evaluate(async ({ exportada, zonas }) => {
    const bytes = Uint8Array.from(atob(exportada), (ch) => ch.charCodeAt(0))
    const imagen = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }))
    const c = document.createElement('canvas')
    c.width = imagen.width
    c.height = imagen.height
    const g = c.getContext('2d')
    g.drawImage(imagen, 0, 0)
    return zonas.map((z) => {
      // Interior de la zona, con margen para no medir el borde con el papel
      const d = g.getImageData(z.x + 10, z.y + 10, z.w - 20, z.h - 20)
      const luz = (i) => 0.299 * d.data[i] + 0.587 * d.data[i + 1] + 0.114 * d.data[i + 2]
      let minimo = 255
      let maximo = 0
      for (let i = 0; i < d.data.length; i += 4) {
        minimo = Math.min(minimo, luz(i))
        maximo = Math.max(maximo, luz(i))
      }
      // Bloques a lo ancho en la fila central: saltos de luz, juntando los pegados (ruido del JPG)
      const fila = Math.floor(d.height / 2) * d.width * 4
      let saltos = 0
      let ultimo = -100
      for (let x = 1; x < d.width; x++) {
        if (Math.abs(luz(fila + x * 4) - luz(fila + (x - 1) * 4)) > 3) {
          if (x - ultimo > 16) saltos++
          ultimo = x
        }
      }
      return { ancho: imagen.width, contraste: Math.round(maximo - minimo), bloques: saltos + 1 }
    })
  }, { exportada, zonas })
  ok(medidas[0].ancho === 2400, 'se exporta a resolución completa', `${medidas[0].ancho} px de ancho`)
  zonas.forEach((z, i) => {
    const m = medidas[i]
    ok(m.contraste < 60, `«${z.texto}»: no queda el contraste de los trazos`, `diferencia de luz ${m.contraste} (el texto sin tapar pasa de 150)`)
    ok(m.bloques <= BLOQUES_MAXIMOS, `«${z.texto}»: la zona queda en ${BLOQUES_MAXIMOS} bloques o menos a lo ancho`, `${m.bloques} bloque(s)`)
  })

  console.log('\nNada sale del dispositivo')
  ok(externas.length === 0, 'ni una petición a otro servidor', externas.slice(0, 5).join(', '))
  ok(errores.length === 0, 'sin errores en la consola', errores.slice(0, 3).join(' | '))
} finally {
  await navegador.close()
}

terminar()

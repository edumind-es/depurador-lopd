/**
 * Móvil y tablet: nada se sale de la pantalla.
 *
 * La app se usa sobre todo en la tablet o el móvil del aula. Aquí se recorren
 * los tres pasos en una pantalla de móvil y otra de tablet, táctiles, y se
 * comprueba que no aparece barra de desplazamiento horizontal (un campo o un
 * botón que se sale) y que «Hacer foto» usa la cámara del sistema.
 */
import { anadirFotos, contador, fotoDeHoja, navegadorChromium, paginaVigilada, rellenarContexto } from './lib/entorno.mjs'

const { ok, terminar } = contador()
const BASE = process.env.BASE
if (!BASE) throw new Error('Falta BASE: lanza las pruebas con `npm test`.')

const PANTALLAS = [
  { nombre: 'móvil', viewport: { width: 375, height: 740 } },
  { nombre: 'tablet', viewport: { width: 820, height: 1180 } },
]

const desborda = (p) => p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)
const loQueSeSale = (p) => p.evaluate(() => [...document.querySelectorAll('body *')]
  .filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1 && e.offsetParent)
  .slice(0, 3)
  .map((e) => e.id || e.className || e.tagName)
  .join(', '))

const navegador = await navegadorChromium()
try {
  for (const { nombre, viewport } of PANTALLAS) {
    console.log(`${nombre} (${viewport.width}×${viewport.height}, táctil)`)
    const { pagina: p, externas, errores } = await paginaVigilada(navegador, BASE, { viewport, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
    await p.goto(BASE)
    ok(!(await desborda(p)), 'paso 1 sin desbordes', await loQueSeSale(p))

    await rellenarContexto(p)
    ok(await p.textContent('#takePhotoButton') === 'Hacer foto', '«Hacer foto» listo')
    ok((await p.textContent('#cameraStatus')).includes('cámara del dispositivo'), 'usa la cámara del sistema, que enfoca mejor y no guarda en la galería')
    const [selector] = await Promise.all([p.waitForEvent('filechooser'), p.click('#takePhotoButton')])
    ok(!selector.isMultiple(), '«Hacer foto» abre la cámara para una foto')
    await selector.setFiles([await fotoDeHoja(p, { nombre: 'camara.png', ancho: 1200, alto: 1600 })])
    await p.waitForFunction(() => document.querySelector('#batchCount').textContent === '1')
    await anadirFotos(p, [await fotoDeHoja(p, { nombre: 'apaisada.png' })])
    ok(!(await desborda(p)), 'paso 2 sin desbordes', await loQueSeSale(p))

    await p.click('#toReviewButton')
    await p.locator('#step3').waitFor({ state: 'visible' })
    const lienzo = await p.locator('#editorCanvas').boundingBox()
    ok(lienzo && lienzo.width <= viewport.width, 'la foto cabe a lo ancho', lienzo ? `${Math.round(lienzo.width)} px` : 'sin lienzo')
    ok(!(await desborda(p)), 'paso 3 sin desbordes', await loQueSeSale(p))

    await p.locator('footer.edumind-footer').scrollIntoViewIfNeeded()
    ok(await p.isVisible('footer.edumind-footer a[href="https://github.com/edumind-es/depurador-lopd"]'), 'el pie con el código fuente se ve')
    ok(!(await desborda(p)), 'el pie no se sale', await loQueSeSale(p))

    ok(externas.length === 0, 'ni una petición a otro servidor', externas.slice(0, 5).join(', '))
    ok(errores.length === 0, 'sin errores en la consola', errores.slice(0, 3).join(' | '))
    await p.context().close()
    console.log('')
  }
} finally {
  await navegador.close()
}

terminar()

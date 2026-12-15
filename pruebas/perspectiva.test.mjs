/**
 * «Enderezar hoja»: el orden de las esquinas y la homografía.
 *
 * El docente toca las 4 esquinas en el orden que quiera. Si se ordenaran mal,
 * la hoja saldría girada o en espejo; si la homografía fallara, deformada.
 */
import { homografia, ordenarEsquinas } from '../src/perspectiva.js'
import { contador } from './lib/entorno.mjs'

const { ok, terminar } = contador()

const hoja = [
  { x: 320, y: 180 }, // arriba-izquierda
  { x: 1360, y: 120 }, // arriba-derecha
  { x: 1440, y: 1020 }, // abajo-derecha
  { x: 240, y: 1080 }, // abajo-izquierda
]
const igual = (a, b) => a.length === b.length && a.every((p, i) => p.x === b[i].x && p.y === b[i].y)

console.log('Orden de las esquinas')
const ordenes = [
  [0, 1, 2, 3], [3, 2, 1, 0], [2, 0, 3, 1], [1, 3, 0, 2], [3, 0, 1, 2],
]
for (const orden of ordenes) {
  const tocadas = orden.map((i) => hoja[i])
  ok(igual(ordenarEsquinas(tocadas), hoja), `tocadas en orden ${orden.join('-')} → arriba-izq, arriba-der, abajo-der, abajo-izq`)
}

console.log('\nHomografía')
const destino = [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 700 }, { x: 0, y: 700 }]
const h = homografia(hoja, destino)
const proyectar = ({ x, y }) => {
  const w = h[6] * x + h[7] * y + 1
  return { x: (h[0] * x + h[1] * y + h[2]) / w, y: (h[3] * x + h[4] * y + h[5]) / w }
}
const error = Math.max(...hoja.map((p, i) => {
  const q = proyectar(p)
  return Math.hypot(q.x - destino[i].x, q.y - destino[i].y)
}))
ok(h.length === 8 && error < 1e-6, 'lleva cada esquina a su sitio del rectángulo', `error máximo ${error.toExponential(2)} px`)

const identidad = homografia(destino, destino)
ok(identidad.every((v, i) => Math.abs(v - [1, 0, 0, 0, 1, 0, 0, 0][i]) < 1e-9), 'una hoja ya recta no se toca (identidad)')

let degenerada = null
try { homografia([{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 20, y: 20 }, { x: 30, y: 30 }], destino) } catch (e) { degenerada = e }
ok(degenerada?.message.includes('cuadrilátero'), 'cuatro puntos en línea: avisa en vez de devolver basura', degenerada?.message)

terminar()

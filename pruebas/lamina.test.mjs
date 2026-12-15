/**
 * Aspecto EDUmind-Lámina.
 *
 * Papel, tinta y filete, como el resto de EDUmind. Esta prueba falla si
 * vuelve algo que la Lámina prohíbe (esquinas redondeadas, sombras,
 * degradados, emoji, la paleta vieja), si un color de texto baja de 4,5:1
 * o si las fuentes dejan de servirse desde la propia app.
 *
 * El pie (src/footer.css) es copia del paquete @edumind/footer y no se
 * revisa aquí: se ajusta desde styles.css con sus variables.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { RAIZ, contador } from './lib/entorno.mjs'

const { ok, terminar } = contador()
const leer = (f) => readFileSync(join(RAIZ, f), 'utf8')
const css = leer('src/styles.css')
const html = leer('index.html')
const js = readdirSync(join(RAIZ, 'src')).filter((f) => f.endsWith('.js')).map((f) => `src/${f}`)

// Sin comentarios, para no contar lo que solo se menciona al explicar una regla
const sinComentarios = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '')
const reglas = sinComentarios(css)

console.log('Lo que la Lámina prohíbe')
const radios = [...reglas.matchAll(/border-radius\s*:\s*([^;}]+)[;}]/g)].map((m) => m[1].trim()).filter((v) => v !== '0')
ok(radios.length === 0, 'ninguna esquina redondeada', radios.join(', '))
const sombras = [...reglas.matchAll(/(?:box|text)-shadow\s*:\s*([^;}]+)[;}]/g)].map((m) => m[1].trim()).filter((v) => v !== 'none')
ok(sombras.length === 0, 'ninguna sombra', sombras.join(', '))
ok(!/gradient\s*\(/.test(reglas), 'ningún degradado')
const html_estilos = [...html.matchAll(/style="([^"]*)"/g)].map((m) => m[1])
ok(!html_estilos.some((s) => /radius|shadow|gradient/.test(s)), 'tampoco en estilos escritos en la página')

const PALETA_VIEJA = ['#10b981', '#3b82f6', '#f59e0b', '#ec4899', '#8b5cf6', '#335c67', '#e09f3e']
const viejos = PALETA_VIEJA.filter((c) => (reglas + html).toLowerCase().includes(c))
ok(viejos.length === 0, 'ni rastro de la paleta vieja ni del verde azulado anterior', viejos.join(', '))

// © ® ™ cuentan como pictográficos en Unicode, pero son texto de marca
const EMOJI = /(?![©®™])\p{Extended_Pictographic}/u
for (const f of ['index.html', 'src/styles.css', ...js]) {
  const linea = leer(f).split('\n').findIndex((l) => EMOJI.test(l))
  ok(linea === -1, `${f}: sin emoji`, linea === -1 ? '' : `línea ${linea + 1}`)
}

console.log('\nTransiciones cortas y solo de color')
const transiciones = [...reglas.matchAll(/transition\s*:\s*([^;}]+)[;}]/g)].map((m) => m[1])
for (const t of transiciones) {
  const ms = [...t.matchAll(/(\d+(?:\.\d+)?)(ms|s)\b/g)].map(([, n, u]) => (u === 's' ? Number(n) * 1000 : Number(n)))
  ok(ms.every((v) => v <= 180) && !/transform|width|height/.test(t), `transition: ${t.trim()}`)
}
ok(/prefers-reduced-motion/.test(reglas), 'respeta «reducir movimiento»')

console.log('\nColores de texto: 4,5:1 o más, calculado')
const tokens = Object.fromEntries([...reglas.matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{6})\b/g)].map((m) => [m[1], m[2].toLowerCase()]))
const luminancia = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contraste = (a, b) => {
  const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
const color = (n) => (n.startsWith('#') ? n : tokens[n])
// Texto sobre fondo, tal como se usan en styles.css
const PAREJAS = [
  ...['ink', 'ink-2', 'ink-3', 'ok', 'alert'].flatMap((t) => ['paper', 'card'].map((f) => [t, f])),
  ['ink', 'paper-2'], ['ink-2', 'paper-2'], ['ink-3', 'paper-2'], // botón desactivado, pestaña al pasar
  ['paper', 'ink'], ['#d9d5cb', 'ink'], // inversión de tinta
  ['#ffffff', 'ok'], ['#ffffff', 'alert'], // foto guardada, botón de pixelar
]
for (const [t, f] of PAREJAS) {
  const c = color(t) && color(f) ? contraste(color(t), color(f)) : 0
  ok(c >= 4.5, `${t} sobre ${f}`, c ? `${c.toFixed(2)}:1` : 'falta el color')
}
ok(tokens['ink-3'] !== '#7c7a74', '--ink-3 no es el #7c7a74 que no llega a 4,5:1')

console.log('\nFuentes desde la propia app')
const fuentes = [...reglas.matchAll(/url\("?\/fonts\/([^")]+)"?\)/g)].map((m) => m[1])
ok(fuentes.length >= 3, 'Outfit e IBM Plex Mono declaradas', fuentes.join(', '))
for (const f of fuentes) ok(existsSync(join(RAIZ, 'public/fonts', f)), `public/fonts/${f} existe`)
ok(!/fonts\.googleapis|fonts\.gstatic|@import/.test(reglas + html), 'nada de Google Fonts ni @import')
const ofl = existsSync(join(RAIZ, 'public/fonts/OFL.txt')) ? leer('public/fonts/OFL.txt') : ''
ok(/SIL OPEN FONT LICENSE Version 1\.1/.test(ofl) && /Outfit/.test(ofl) && /Plex/.test(ofl), 'la licencia OFL viaja con las fuentes')
ok(/Outfit/.test(leer('NOTICE')) && /IBM Plex Mono/.test(leer('NOTICE')), 'NOTICE las cita')
ok(/"\/fonts\/"/.test(leer('service-worker.js')), 'el service worker las guarda para usar sin conexión')

console.log('\nMarco')
ok((html.match(/class="worlds-bar"/g) || []).length === 2, 'franja de los cinco mundos arriba y al pie')
const papel = tokens.paper
ok(html.includes(`name="theme-color" content="${papel}"`), 'theme-color en papel', papel)
const manifiesto = JSON.parse(leer('public/manifest.json'))
ok(manifiesto.theme_color === papel && manifiesto.background_color === papel, 'el manifiesto, en papel')

terminar()

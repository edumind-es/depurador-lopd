/**
 * Versión, autoría y licencia.
 *
 * Para poder distribuir la app con AGPL, quien la usa tiene que ver quién la
 * hizo, con qué licencia y dónde está el código. Esta prueba falla si se
 * pierde algo de eso, o si la versión deja de cuadrar entre el package.json,
 * el package-lock, el CHANGELOG y lo que muestra la app.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { CHANGELOG, SEMVER, SIN_PUBLICAR, entradasChangelog, siguiente, versionActual, versionesEscritas } from '../scripts/version.mjs'
import { RAIZ, contador } from './lib/entorno.mjs'

const { ok, terminar } = contador()
const leer = (f) => readFileSync(join(RAIZ, f), 'utf8')
const REPO = 'https://github.com/edumind-es/depurador-lopd'
const AUTOR = 'Luis Vilela Acuña'

const version = versionActual()
console.log('Versión')
ok(SEMVER.test(version), 'la versión es mayor.menor.parche', version)
for (const [sitio, v] of Object.entries(versionesEscritas())) ok(v === version, sitio, v === version ? '' : `dice ${v}, debería decir ${version}`)
const log = leer(CHANGELOG)
const entradas = entradasChangelog()
ok(log.includes(SIN_PUBLICAR), `el CHANGELOG tiene «${SIN_PUBLICAR}»`)
ok(entradas[0]?.version === version, `la primera entrada del CHANGELOG es la ${version}`, entradas[0] ? `es la ${entradas[0].version}` : 'no hay ninguna')
ok(log.indexOf(SIN_PUBLICAR) < log.indexOf(`## [${version}]`), '«Sin publicar» va encima de la versión actual')
ok(siguiente('1.9.3', 'parche') === '1.9.4' && siguiente('1.9.3', 'menor') === '1.10.0' && siguiente('1.9.3', 'mayor') === '2.0.0', 'parche, menor y mayor suben lo que toca')

console.log('\nLa app la lee, no la escribe')
ok(/from "\.\.\/package\.json"/.test(leer('src/footer.js')), 'el pie toma la versión del package.json al compilar')
const fuentes = ['index.html', ...readdirSync(join(RAIZ, 'src')).filter((f) => f.endsWith('.js')).map((f) => `src/${f}`)]
// El número de la app (no el de librerías como «@edumind/footer v1.2.1»)
const aMano = fuentes.filter((f) => leer(f).includes(version))
ok(aMano.length === 0, 'ninguna pantalla lleva la versión escrita a mano', aMano.join(', '))

console.log('\nLicencia y autoría')
for (const f of ['LICENSE', 'LICENSE-AGPL-3.0-or-later.txt', 'LICENSE-EUPL-1.2.txt', 'TRADEMARKS.md', 'NOTICE']) ok(existsSync(join(RAIZ, f)), `${f} existe`)
ok(leer('LICENSE').startsWith('SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2'), 'LICENSE: AGPL-3.0-or-later o EUPL-1.2')
const paquete = JSON.parse(leer('package.json'))
ok(paquete.license === '(AGPL-3.0-or-later OR EUPL-1.2)', 'package.json declara la licencia')
ok(paquete.author?.startsWith(AUTOR), 'package.json declara la autoría', paquete.author)
ok(leer('NOTICE').includes(REPO), 'NOTICE enlaza al repositorio público')

console.log('\nEl pie de la app')
const html = leer('index.html')
const pie = html.slice(html.indexOf('<footer'), html.indexOf('</footer>'))
ok(pie.includes(AUTOR), 'muestra la autoría')
ok(pie.includes('AGPL-3.0-or-later') && pie.includes('EUPL-1.2'), 'muestra las dos licencias')
ok(pie.includes(`href="${REPO}"`), 'enlaza al código fuente (lo exige la AGPL en una app web)')
ok(pie.includes(`${REPO}/issues/new/choose`), '«Reportar incidencia» lleva a los issues del repositorio')
ok(pie.includes('EDUmind®'), 'nombra la marca registrada')

console.log('\nTerceros incluidos con su aviso')
ok(existsSync(join(RAIZ, 'public/models/YUNET_LICENSE.txt')), 'el modelo YuNet viaja con su licencia MIT')
ok(/Licensed under the MIT License/.test(leer('vendor/ort.wasm.min.mjs').slice(0, 400)), 'ONNX Runtime Web conserva su aviso MIT')
ok(/MIT license or GPLv3/.test(leer('vendor/jszip.min.js').slice(0, 400)), 'JSZip conserva su aviso de licencia')

terminar()

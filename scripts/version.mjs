/**
 * La versión de la app, en un solo sitio.
 *
 * Mismo protocolo que EDUmind MiClase. La fuente es `version` del
 * package.json; el package-lock la repite y el pie de la app la lee al
 * compilar (src/footer.js). Lo usan:
 *
 *   npm run version:subir -- parche|menor|mayor    sube el número y sella
 *                                                  «Sin publicar» en el CHANGELOG
 *   pruebas/version-licencia.test.mjs              comprueba que todo cuadra
 *
 * Regla de subida: mayor = cambia cómo se usa la app; menor = función nueva;
 * parche = arreglo.
 *
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
export const CHANGELOG = 'CHANGELOG.md'
export const SIN_PUBLICAR = '## [Sin publicar]'
export const SEMVER = /^\d+\.\d+\.\d+$/

const leer = (f) => readFileSync(join(RAIZ, f), 'utf8')
const escribir = (f, t) => writeFileSync(join(RAIZ, f), t)

/** La versión que manda: la del package.json. */
export const versionActual = () => JSON.parse(leer('package.json')).version

/** Dónde está escrita la versión y qué dice cada sitio. */
export function versionesEscritas() {
  const bloqueo = JSON.parse(leer('package-lock.json'))
  return {
    'package.json': versionActual(),
    'package-lock.json': bloqueo.version,
    'package-lock.json (paquete raíz)': bloqueo.packages?.['']?.version,
  }
}

/** Las entradas `## [x.y.z] — fecha` del CHANGELOG, de arriba abajo. */
export const entradasChangelog = () =>
  [...leer(CHANGELOG).matchAll(/^## \[(\d+\.\d+\.\d+)\] — (\d{4}-\d{2}-\d{2})$/gm)].map((m) => ({ version: m[1], fecha: m[2] }))

export function siguiente(version, tipo) {
  const [mayor, menor, parche] = version.split('.').map(Number)
  if (tipo === 'mayor') return `${mayor + 1}.0.0`
  if (tipo === 'menor') return `${mayor}.${menor + 1}.0`
  if (tipo === 'parche') return `${mayor}.${menor}.${parche + 1}`
  throw new Error(`Tipo de subida desconocido: «${tipo}». Usa parche, menor o mayor.`)
}

/** Cambia solo las primeras líneas de versión: el resto del fichero no se reescribe. */
function cambiarEnJson(fichero, vieja, nueva, veces) {
  let hechas = 0
  const t = leer(fichero).replace(new RegExp(`^(\\s*"version": )"${vieja.replaceAll('.', '\\.')}"`, 'gm'), (linea, antes) =>
    hechas++ < veces ? `${antes}"${nueva}"` : linea)
  if (hechas < veces) throw new Error(`${fichero}: no se encontró la versión ${vieja}`)
  escribir(fichero, t)
}

function subir(tipo) {
  const vieja = versionActual()
  const nueva = siguiente(vieja, tipo)
  const log = leer(CHANGELOG)
  if (!log.includes(SIN_PUBLICAR)) throw new Error(`El CHANGELOG no tiene la sección «${SIN_PUBLICAR}».`)
  const cuerpo = log.slice(log.indexOf(SIN_PUBLICAR) + SIN_PUBLICAR.length).split(/^## \[/m)[0].trim()
  if (!cuerpo) throw new Error(`«${SIN_PUBLICAR}» está vacío: anota qué cambia antes de subir la versión.`)

  cambiarEnJson('package.json', vieja, nueva, 1)
  // En el package-lock la versión del paquete sale dos veces, las dos primeras
  cambiarEnJson('package-lock.json', vieja, nueva, 2)
  const hoy = new Date().toLocaleDateString('sv') // AAAA-MM-DD, en hora local
  escribir(CHANGELOG, log.replace(SIN_PUBLICAR, `${SIN_PUBLICAR}\n\n## [${nueva}] — ${hoy}`))

  console.log(`Versión ${vieja} → ${nueva}`)
  console.log(`Queda por hacer: revisar el CHANGELOG y guardar con git commit -am "Versión ${nueva}"`)
}

// Solo actúa cuando se lanza como programa, no cuando se importa
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const [orden, tipo] = process.argv.slice(2)
    if (orden === 'subir') subir(tipo)
    else console.log(versionActual())
  } catch (e) {
    console.error(`✗ ${e.message}`)
    process.exit(1)
  }
}

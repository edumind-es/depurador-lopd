/**
 * Guardar en una carpeta o USB sin pisar nada.
 *
 * Es la promesa más delicada de la app: en la carpeta del centro puede haber
 * evidencias de otros días o de otros docentes. Se prueba con una carpeta
 * simulada que se porta como la File System Access API del navegador
 * (getFileHandle, keys, createWritable y permisos).
 */
import { REGISTRO_CABECERA, REGISTRO_NOMBRE, writeBlobToDirectory } from '../src/export.js'
import { anadirAlRegistroEnCarpeta, asegurarPermiso, siguienteNumeroEnCarpeta } from '../src/destinos.js'
import { contador } from './lib/entorno.mjs'

const { ok, terminar } = contador()

/** Carpeta en memoria con la misma forma que un FileSystemDirectoryHandle. */
function carpetaSimulada(inicial = {}, { permiso = 'granted', concede = 'granted' } = {}) {
  const ficheros = new Map(Object.entries(inicial))
  const peticiones = []
  const noEncontrado = () => Object.assign(new Error('no existe'), { name: 'NotFoundError' })
  return {
    name: 'USB',
    ficheros,
    peticiones,
    async queryPermission() { return permiso },
    async requestPermission(o) { peticiones.push(o); permiso = concede; return concede },
    async *keys() { yield* ficheros.keys() },
    async getFileHandle(nombre, { create = false } = {}) {
      if (!ficheros.has(nombre)) {
        if (!create) throw noEncontrado()
        ficheros.set(nombre, '')
      }
      return {
        async getFile() {
          const texto = ficheros.get(nombre)
          return { size: Buffer.byteLength(texto), text: async () => texto }
        },
        async createWritable({ keepExistingData = false } = {}) {
          let contenido = keepExistingData ? ficheros.get(nombre) : ''
          let posicion = keepExistingData ? 0 : 0
          return {
            async seek(n) { posicion = n },
            async write(dato) {
              const texto = typeof dato === 'string' ? dato : await dato.text()
              const antes = Buffer.from(contenido).subarray(0, posicion).toString()
              contenido = antes + texto
              posicion = Buffer.byteLength(contenido)
            },
            async close() { ficheros.set(nombre, contenido) },
          }
        },
      }
    },
  }
}

const foto = (t) => new Blob([t], { type: 'image/jpeg' })
const prefijo = '2026-12-10_5A_EF_Saltos'

console.log('Número siguiente en la carpeta')
const vacia = carpetaSimulada()
ok(await siguienteNumeroEnCarpeta(vacia, prefijo) === 1, 'carpeta vacía: empieza en 001')
const conFotos = carpetaSimulada({
  [`${prefijo}_001.jpg`]: 'a',
  [`${prefijo}_004.png`]: 'b',
  [`${prefijo}_002_2.jpg`]: 'c',
  '2026-12-10_5B_EF_Saltos_009.jpg': 'otro grupo',
  [`${prefijo}_notas.txt`]: 'no es una foto numerada',
})
ok(await siguienteNumeroEnCarpeta(conFotos, prefijo) === 5, 'sigue tras el número más alto de ESE contexto (004 → 005)')
ok(await siguienteNumeroEnCarpeta(carpetaSimulada({ '2026-12-10_5A_EF_Saltos.Extra_007.jpg': 'x' }), prefijo) === 1, 'un prefijo más largo no cuenta como el mismo contexto')

console.log('\nSin pisar archivos')
const usb = carpetaSimulada({ [`${prefijo}_001.jpg`]: 'del martes' })
const nombre = await writeBlobToDirectory(usb, foto('nueva'), `${prefijo}_001.jpg`)
ok(nombre === `${prefijo}_001_2.jpg`, 'si el nombre existe, guarda como _2', nombre)
ok(usb.ficheros.get(`${prefijo}_001.jpg`) === 'del martes', 'el archivo que ya estaba queda intacto')
const tercera = await writeBlobToDirectory(usb, foto('otra'), `${prefijo}_001.jpg`)
ok(tercera === `${prefijo}_001_3.jpg`, 'y la siguiente como _3', tercera)
const pisada = await writeBlobToDirectory(usb, foto('corregida'), `${prefijo}_001_2.jpg`, { overwrite: true })
ok(pisada === `${prefijo}_001_2.jpg` && usb.ficheros.get(pisada) === 'corregida', 'solo con overwrite explícito reemplaza su propio archivo')
let sinCarpeta = null
try { await writeBlobToDirectory(null, foto('x'), 'x.jpg') } catch (e) { sinCarpeta = e }
ok(sinCarpeta?.message.includes('carpeta'), 'sin carpeta avisa en vez de fallar a ciegas')

console.log('\nPermisos')
const caducada = carpetaSimulada({}, { permiso: 'prompt', concede: 'granted' })
await asegurarPermiso(caducada)
ok(caducada.peticiones.length === 1 && caducada.peticiones[0].mode === 'readwrite', 'si el permiso caducó (USB reinsertado) lo pide de nuevo, de escritura')
const denegada = carpetaSimulada({}, { permiso: 'prompt', concede: 'denied' })
let error = null
try { await writeBlobToDirectory(denegada, foto('x'), 'x.jpg') } catch (e) { error = e }
ok(error && denegada.ficheros.size === 0, 'con el permiso denegado no escribe nada y lo dice', error?.message)

console.log('\nRegistro CSV en la carpeta')
const centro = carpetaSimulada()
await anadirAlRegistroEnCarpeta(centro, REGISTRO_NOMBRE, REGISTRO_CABECERA, ['fila1', 'fila2'])
await anadirAlRegistroEnCarpeta(centro, REGISTRO_NOMBRE, REGISTRO_CABECERA, ['fila3'])
const registro = centro.ficheros.get(REGISTRO_NOMBRE)
ok(registro === `﻿${REGISTRO_CABECERA}\nfila1\nfila2\nfila3\n`, 'la cabecera va una sola vez y las filas se añaden al final', JSON.stringify(registro))
const previo = carpetaSimulada({ [REGISTRO_NOMBRE]: `﻿${REGISTRO_CABECERA}\nde otro docente\n` })
await anadirAlRegistroEnCarpeta(previo, REGISTRO_NOMBRE, REGISTRO_CABECERA, ['mía'])
ok(previo.ficheros.get(REGISTRO_NOMBRE).endsWith('de otro docente\nmía\n'), 'respeta el registro que ya había en la carpeta')

terminar()

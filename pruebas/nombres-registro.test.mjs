/**
 * Nombres de archivo y registro CSV.
 *
 * El nombre de cada evidencia se forma con el contexto (fecha, curso, área,
 * actividad) y nunca con datos del alumnado. Aquí se comprueba que el nombre
 * sale limpio para cualquier sistema de archivos (USB en FAT32 incluido) y
 * que el CSV se abre bien en Excel aunque la actividad lleve comas, comillas
 * o punto y coma.
 */
import {
  AREAS,
  REGISTRO_CABECERA,
  filaRegistro,
  limpiarParaNombre,
  nombreEvidencia,
  prefijoEvidencia,
  registroCompleto,
  todayStamp,
} from '../src/export.js'
import { contador } from './lib/entorno.mjs'

const { ok, terminar } = contador()
const dia = new Date(2026, 11, 10, 9, 5)

console.log('Texto seguro para el nombre')
ok(limpiarParaNombre('Situación 3 - Saltos') === 'Situacion3Saltos', 'quita tildes, espacios y guiones', limpiarParaNombre('Situación 3 - Saltos'))
ok(limpiarParaNombre('Año niño') === 'Anonino', 'la ñ pasa a n')
ok(limpiarParaNombre('a/b\\c:d*e?f"g<h>i|j') === 'abcdefghij', 'sin caracteres prohibidos en Windows ni en FAT32')
ok(limpiarParaNombre('x'.repeat(80)).length === 30, 'corta a 30 caracteres')
ok(limpiarParaNombre(null) === '' && limpiarParaNombre(undefined) === '', 'vacío si no hay texto')

console.log('\nPrefijo y número')
const contexto = { curso: '5º A', area: 'EF', actividad: 'Situación 3 - Saltos' }
const prefijo = prefijoEvidencia(contexto, todayStamp(dia))
ok(prefijo === '2026-12-10_5A_EF_Situacion3Saltos', 'fecha_curso_área_actividad', prefijo)
ok(prefijoEvidencia({ curso: '5A', area: 'EF', actividad: '' }, '2026-12-10') === '2026-12-10_5A_EF', 'sin actividad no deja guion bajo colgando')
ok(nombreEvidencia(prefijo, 1, 'image/jpeg').endsWith('_001.jpg'), 'número de tres cifras y .jpg')
ok(nombreEvidencia(prefijo, 12, 'image/png').endsWith('_012.png'), '.png para PNG')
ok(nombreEvidencia(prefijo, 1234, 'image/jpeg').endsWith('_1234.jpg'), 'más de 999 fotos no se cortan')
ok(todayStamp(new Date(2026, 0, 5)) === '2026-01-05', 'fecha con ceros a la izquierda')

console.log('\nÁreas')
ok(AREAS.length > 0 && AREAS.every((a) => /^[A-Z]{2,4}$/.test(a.codigo)), 'los códigos de área son cortos y sin símbolos')
ok(new Set(AREAS.map((a) => a.codigo)).size === AREAS.length, 'ningún código repetido')

console.log('\nRegistro CSV')
const fila = filaRegistro(contexto, `${prefijo}_001.jpg`, dia)
ok(fila === `2026-12-10;09:05;5º A;EF;Situación 3 - Saltos;${prefijo}_001.jpg;si`, 'una fila por foto, separada por punto y coma', fila)
const conComillas = filaRegistro({ curso: '5A', area: 'EF', actividad: 'Juego "pilla"; v2' }, 'x.jpg', dia)
ok(conComillas.includes('"Juego ""pilla""; v2"'), 'las comillas y el punto y coma van escapados', conComillas)
ok(REGISTRO_CABECERA.split(';').length === fila.split(';').length, 'tantas columnas como la cabecera')
ok(!/alumn|nombre_?alumno|dni|nia/i.test(REGISTRO_CABECERA), 'la cabecera no tiene columnas de datos personales', REGISTRO_CABECERA)
const csv = registroCompleto([fila, fila])
ok(csv.startsWith('﻿' + REGISTRO_CABECERA + '\n'), 'empieza con BOM para que Excel lea bien las tildes')
ok(csv.endsWith('\n') && csv.split('\n').length === 4, 'cabecera, dos filas y salto final')

terminar()

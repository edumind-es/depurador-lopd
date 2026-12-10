// Destinos de guardado según lo que permita el navegador (no según el "tipo" de aparato).
// - carpeta:   escritura directa en carpeta/USB (Chrome/Edge de escritorio, Chromebook)
// - compartir: hoja "Compartir" del sistema (iPad, iPhone, Android) → Archivos, Drive, OneDrive, USB...
// - descarga:  descarga normal (imagen suelta o ZIP), disponible siempre
import { buildZip, downloadBlob, ensureWritePermission, writeBlobToDirectory } from "./export.js";

export const DESTINOS = {
  carpeta: {
    id: "carpeta",
    titulo: "Carpeta o USB",
    detalle: "Se escriben directamente en la carpeta que elijas (memoria USB o carpeta del centro)."
  },
  compartir: {
    id: "compartir",
    titulo: "Compartir",
    detalle: "Al terminar se abre el menú Compartir del dispositivo: Guardar en Archivos, USB, Drive u OneDrive."
  },
  descarga: {
    id: "descarga",
    titulo: "Descargar",
    detalle: "Se descargan en la carpeta Descargas (varias imágenes van juntas en un ZIP)."
  }
};

// Devuelve los destinos disponibles en este navegador, el más recomendable primero
export function detectarDestinos() {
  const disponibles = [];
  if ("showDirectoryPicker" in window) {
    disponibles.push(DESTINOS.carpeta);
  }
  if (puedeCompartirArchivos()) {
    disponibles.push(DESTINOS.compartir);
  }
  disponibles.push(DESTINOS.descarga);
  return disponibles;
}

function puedeCompartirArchivos() {
  if (!navigator.share || !navigator.canShare) {
    return false;
  }
  try {
    const prueba = new File([new Blob(["x"], { type: "image/jpeg" })], "prueba.jpg", { type: "image/jpeg" });
    return navigator.canShare({ files: [prueba] });
  } catch {
    return false;
  }
}

// Dispositivos táctiles: mejor la cámara del sistema que la cámara en directo del navegador
export function usarCamaraDelSistema() {
  return window.matchMedia?.("(pointer: coarse)").matches ?? false;
}

export async function elegirCarpeta() {
  return window.showDirectoryPicker({
    id: "depurador-lopd-evidencias",
    mode: "readwrite",
    startIn: "documents"
  });
}

// Busca el siguiente número libre para un prefijo dentro de la carpeta
// (si hoy ya se guardaron 001-004 con ese contexto, empieza en 005)
export async function siguienteNumeroEnCarpeta(carpeta, prefijo) {
  let maximo = 0;
  const patron = new RegExp(`^${escaparRegExp(prefijo)}_(\\d{3,})(?:_\\d+)?\\.[a-z]+$`, "i");
  for await (const nombre of carpeta.keys()) {
    const coincidencia = patron.exec(nombre);
    if (coincidencia) {
      maximo = Math.max(maximo, Number(coincidencia[1]));
    }
  }
  return maximo + 1;
}

// Añade filas al registro CSV de la carpeta (lo crea con cabecera si no existe)
export async function anadirAlRegistroEnCarpeta(carpeta, nombreRegistro, cabecera, filas) {
  const manejador = await carpeta.getFileHandle(nombreRegistro, { create: true });
  const archivo = await manejador.getFile();
  const escritura = await manejador.createWritable({ keepExistingData: true });
  if (archivo.size === 0) {
    // BOM para que Excel abra bien los acentos
    await escritura.write("﻿" + cabecera + "\n");
  } else {
    await escritura.seek(archivo.size);
  }
  await escritura.write(filas.join("\n") + "\n");
  await escritura.close();
}

export async function guardarEnCarpeta(carpeta, blob, nombre, opciones) {
  return writeBlobToDirectory(carpeta, blob, nombre, opciones);
}

// Comparte imágenes + registro. Debe llamarse directamente desde un clic del usuario.
// Si el sistema no acepta el CSV, comparte solo las imágenes y devuelve csvCompartido = false.
export async function compartirArchivos(archivosImagen, archivoCsv) {
  let archivos = [...archivosImagen, archivoCsv];
  let csvCompartido = true;
  if (!navigator.canShare({ files: archivos })) {
    archivos = archivosImagen;
    csvCompartido = false;
  }
  if (!navigator.canShare({ files: archivos })) {
    throw new Error("El dispositivo no permite compartir estas imágenes.");
  }
  await navigator.share({ files: archivos, title: "Evidencias de aprendizaje" });
  return { csvCompartido };
}

// Una imagen: descarga directa. Varias: ZIP con imágenes y registro CSV.
export async function descargarLote(archivos, nombreZip) {
  if (archivos.length === 1) {
    await downloadBlob(archivos[0].blob, archivos[0].name);
    return { zip: false };
  }
  const zip = await buildZip(archivos);
  await downloadBlob(zip, nombreZip);
  return { zip: true };
}

function escaparRegExp(texto) {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Antes de leer o escribir en una carpeta recordada hay que volver a pedir permiso (requiere un clic)
export async function asegurarPermiso(carpeta) {
  await ensureWritePermission(carpeta);
}

// ===== Recordar carpeta y contexto (solo si la persona lo marca) =====
// Se guarda en IndexedDB SOLO: curso, área y el acceso a la carpeta. Nunca imágenes.
const DB_NOMBRE = "depurador-lopd";
const DB_ALMACEN = "preferencias";
const DB_CLAVE = "recordado";

function abrirDb() {
  return new Promise((resolve, reject) => {
    const peticion = indexedDB.open(DB_NOMBRE, 1);
    peticion.onupgradeneeded = () => peticion.result.createObjectStore(DB_ALMACEN);
    peticion.onsuccess = () => resolve(peticion.result);
    peticion.onerror = () => reject(peticion.error);
  });
}

async function operacionDb(modo, accion) {
  const db = await abrirDb();
  try {
    return await new Promise((resolve, reject) => {
      const transaccion = db.transaction(DB_ALMACEN, modo);
      const peticion = accion(transaccion.objectStore(DB_ALMACEN));
      transaccion.oncomplete = () => resolve(peticion.result);
      transaccion.onerror = () => reject(transaccion.error);
    });
  } finally {
    db.close();
  }
}

export async function leerRecordado() {
  try {
    return (await operacionDb("readonly", (almacen) => almacen.get(DB_CLAVE))) ?? null;
  } catch {
    return null; // navegación privada o almacenamiento bloqueado: simplemente no se recuerda
  }
}

export async function guardarRecordado({ curso, area, carpeta }) {
  try {
    await operacionDb("readwrite", (almacen) => almacen.put({ curso, area, carpeta: carpeta ?? null }, DB_CLAVE));
    return true;
  } catch {
    return false;
  }
}

export async function olvidarRecordado() {
  try {
    await operacionDb("readwrite", (almacen) => almacen.delete(DB_CLAVE));
  } catch {
    // nada que olvidar
  }
}

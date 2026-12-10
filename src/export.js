// Áreas habituales de Primaria (LOMLOE, Galicia). El código va en el nombre del archivo.
export const AREAS = [
  { codigo: "EF", nombre: "Educación Física" },
  { codigo: "MAT", nombre: "Matemáticas" },
  { codigo: "LCL", nombre: "Lengua Castellana" },
  { codigo: "LGL", nombre: "Lingua Galega" },
  { codigo: "ING", nombre: "Inglés" },
  { codigo: "CM", nombre: "Conocimiento del Medio" },
  { codigo: "EA", nombre: "Educación Artística" },
  { codigo: "VCE", nombre: "Valores Cívicos y Éticos" },
  { codigo: "REL", nombre: "Religión / Atención educativa" },
  { codigo: "TUT", nombre: "Tutoría / General" }
];

// Texto seguro para nombre de archivo: sin acentos, sin espacios, sin símbolos
export function limpiarParaNombre(texto, maximo = 30) {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ñ/gi, "n")
    .replace(/[^a-zA-Z0-9]+/g, "")
    .slice(0, maximo);
}

// Prefijo común del lote: 2026-12-10_5A_EF_situacion3
export function prefijoEvidencia(contexto, fecha = todayStamp()) {
  return [fecha, limpiarParaNombre(contexto.curso, 10), contexto.area, limpiarParaNombre(contexto.actividad)]
    .filter(Boolean)
    .join("_");
}

export function nombreEvidencia(prefijo, numero, mimeType) {
  const extension = mimeType === "image/jpeg" ? "jpg" : "png";
  return `${prefijo}_${String(numero).padStart(3, "0")}.${extension}`;
}

// Registro CSV sin datos personales: solo fecha, contexto y nombre de archivo
export const REGISTRO_NOMBRE = "registro_evidencias.csv";
export const REGISTRO_CABECERA = "fecha;hora;curso;area;actividad;archivo;revisada_sin_datos_personales";

export function filaRegistro(contexto, archivo, momento = new Date()) {
  const pad = (valor) => String(valor).padStart(2, "0");
  const hora = `${pad(momento.getHours())}:${pad(momento.getMinutes())}`;
  return [todayStamp(momento), hora, contexto.curso, contexto.area, contexto.actividad, archivo, "si"]
    .map(campoCsv)
    .join(";");
}

function campoCsv(valor) {
  const texto = String(valor ?? "");
  return /[;"\n\r]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

export function registroCompleto(filas) {
  return "\uFEFF" + REGISTRO_CABECERA + "\n" + filas.join("\n") + "\n";
}

export function todayStamp(now = new Date()) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function canvasToBlob(canvas, mimeType) {
  return new Promise((resolve, reject) => {
    const quality = mimeType === "image/jpeg" ? 0.92 : undefined;
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("No se pudo generar la imagen limpia."));
          return;
        }
        resolve(blob);
      },
      mimeType,
      quality
    );
  });
}

// Genera la imagen limpia (sin EXIF ni nombre original). El nombre se asigna al guardar.
export async function exportCleanImage(canvas, mimeType) {
  const exportCanvas = document.createElement("canvas");
  exportCanvas.width = canvas.width;
  exportCanvas.height = canvas.height;
  const context = exportCanvas.getContext("2d", { alpha: mimeType !== "image/jpeg" });

  if (mimeType === "image/jpeg") {
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
  }

  context.drawImage(canvas, 0, 0);
  const blob = await canvasToBlob(exportCanvas, mimeType);
  return {
    blob,
    mimeType,
    url: URL.createObjectURL(blob)
  };
}

export async function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Escribe en la carpeta elegida SIN pisar archivos existentes (salvo overwrite explícito).
// Devuelve el nombre final usado.
export async function writeBlobToDirectory(directoryHandle, blob, fileName, { overwrite = false } = {}) {
  if (!directoryHandle?.getFileHandle) {
    throw new Error("No hay carpeta destino disponible.");
  }

  await ensureWritePermission(directoryHandle);
  const finalName = overwrite ? fileName : await findFreeName(directoryHandle, fileName);
  const fileHandle = await directoryHandle.getFileHandle(finalName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(blob);
  await writable.close();
  return finalName;
}

// El permiso de la carpeta puede caducar (recarga, USB retirado y reinsertado...)
export async function ensureWritePermission(directoryHandle) {
  if (!directoryHandle.queryPermission) {
    return;
  }
  const options = { mode: "readwrite" };
  if ((await directoryHandle.queryPermission(options)) === "granted") {
    return;
  }
  if ((await directoryHandle.requestPermission(options)) !== "granted") {
    throw new Error("Sin permiso de escritura en la carpeta destino.");
  }
}

// Busca nombre libre: evidencia.png, evidencia_2.png, evidencia_3.png...
async function findFreeName(directoryHandle, fileName) {
  const dot = fileName.lastIndexOf(".");
  const base = dot > 0 ? fileName.slice(0, dot) : fileName;
  const extension = dot > 0 ? fileName.slice(dot) : "";
  for (let attempt = 1; attempt < 1000; attempt++) {
    const candidate = attempt === 1 ? fileName : `${base}_${attempt}${extension}`;
    try {
      await directoryHandle.getFileHandle(candidate);
    } catch (error) {
      if (error.name === "NotFoundError") {
        return candidate;
      }
      throw error;
    }
  }
  throw new Error("Demasiados archivos con el mismo nombre en la carpeta destino.");
}

// archivos: [{ name, blob }]
export async function buildZip(archivos) {
  if (!window.JSZip) {
    throw new Error("JSZip no esta disponible. Recarga la app una vez con conexion.");
  }

  const zip = new window.JSZip();
  archivos.forEach((archivo) => zip.file(archivo.name, archivo.blob));

  return zip.generateAsync({ type: "blob", compression: "DEFLATE" });
}

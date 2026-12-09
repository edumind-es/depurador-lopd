// Nombre con fecha para que las evidencias de días distintos no coincidan
export function makeCleanName(index, mimeType) {
  const extension = mimeType === "image/jpeg" ? "jpg" : "png";
  return `evidencia_${todayStamp()}_${String(index + 1).padStart(3, "0")}.${extension}`;
}

export function todayStamp() {
  const now = new Date();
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

export async function exportCleanImage(canvas, mimeType, index) {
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
    name: makeCleanName(index, mimeType),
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
async function ensureWritePermission(directoryHandle) {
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

export async function buildZip(items) {
  if (!window.JSZip) {
    throw new Error("JSZip no esta disponible. Recarga la app una vez con conexion.");
  }

  const zip = new window.JSZip();
  items.forEach((item) => {
    if (item.exported?.blob) {
      zip.file(item.exported.name, item.exported.blob);
    }
  });

  return zip.generateAsync({ type: "blob", compression: "DEFLATE" });
}

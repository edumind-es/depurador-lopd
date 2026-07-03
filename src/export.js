export function makeCleanName(index, mimeType) {
  const extension = mimeType === "image/jpeg" ? "jpg" : "png";
  return `trabajo_limpio_${String(index + 1).padStart(3, "0")}.${extension}`;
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

export async function writeBlobToDirectory(directoryHandle, blob, fileName) {
  if (!directoryHandle?.getFileHandle) {
    throw new Error("No hay carpeta destino disponible.");
  }

  const fileHandle = await directoryHandle.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(blob);
  await writable.close();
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

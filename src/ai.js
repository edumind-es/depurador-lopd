import { env, pipeline, RawImage } from "../vendor/transformers.web.min.js";
// Vite publica estos ficheros en /assets/ con hash; así la IA no depende de rutas fijas ni de CDN externos
import ortMjsUrl from "../vendor/ort-wasm-simd-threaded.asyncify.mjs?url";
import ortWasmUrl from "../vendor/ort-wasm-simd-threaded.asyncify.wasm?url";

const MODEL_ID = "Xenova/detr-resnet-50";
const ESTIMATED_DOWNLOAD_MB = 180;
const RISK_LABELS = new Set(["person", "cell phone", "laptop", "tv", "book", "backpack", "handbag", "suitcase"]);

env.allowRemoteModels = true;
env.allowLocalModels = false;
env.useBrowserCache = true;
// false: el runtime se importa directamente desde /assets/ (la CSP bloquea scripts blob:);
// la caché offline de esos ficheros la hace el service worker
env.useWasmCache = false;
env.cacheKey = "depurador-lopd-modelos";
env.backends.onnx.wasm.wasmPaths = {
  mjs: new URL(ortMjsUrl, window.location.href).href,
  wasm: new URL(ortWasmUrl, window.location.href).href
};

let detectorPromise = null;

export function getModelInfo() {
  return { id: MODEL_ID, cacheKey: env.cacheKey, estimatedDownloadMb: ESTIMATED_DOWNLOAD_MB };
}

export async function loadDetector(onProgress) {
  if (!detectorPromise) {
    detectorPromise = pipeline("object-detection", MODEL_ID, {
      dtype: "q8",
      progress_callback: (event) => {
        if (event.status === "progress_total" && Number.isFinite(event.progress)) {
          onProgress?.({
            phase: "download",
            percent: Math.round(event.progress),
            message: `Descargando modelo: ${Math.round(event.progress)}%`,
            detail: formatBytes(event.loaded, event.total)
          });
        } else if (event.status === "progress" && event.total) {
          const percent = Math.round((event.loaded / event.total) * 100);
          onProgress?.({
            phase: "download",
            percent,
            message: `Descargando ${event.file ?? "archivo del modelo"}: ${percent}%`,
            detail: formatBytes(event.loaded, event.total)
          });
        } else if (event.status === "ready") {
          onProgress?.({ phase: "ready", percent: 100, message: "Modelo cargado y listo." });
        } else if (event.status) {
          onProgress?.({
            phase: event.status === "initiate" ? "download" : "cache",
            message: `Preparando IA local: ${translateStatus(event.status)}`
          });
        }
      }
    });
  }
  return detectorPromise;
}

export async function detectRisks(canvas, onProgress) {
  const detector = await loadDetector(onProgress);
  // Se pasa el canvas directamente: una URL data: obligaría a hacer fetch, y la CSP lo bloquea
  const detections = await detector(RawImage.fromCanvas(canvas), { threshold: 0.55, percentage: false });
  return detections
    .filter((detection) => RISK_LABELS.has(detection.label))
    .map((detection) => ({
      label: translateLabel(detection.label),
      rawLabel: detection.label,
      score: detection.score,
      box: normalizeBox(detection.box, canvas)
    }));
}

export function suggestWorkArea(canvas) {
  const maxSide = 320;
  const scale = Math.min(1, maxSide / Math.max(canvas.width, canvas.height));
  const small = document.createElement("canvas");
  small.width = Math.max(1, Math.round(canvas.width * scale));
  small.height = Math.max(1, Math.round(canvas.height * scale));
  const context = small.getContext("2d", { willReadFrequently: true });
  context.drawImage(canvas, 0, 0, small.width, small.height);
  const { data } = context.getImageData(0, 0, small.width, small.height);

  let minX = small.width;
  let minY = small.height;
  let maxX = 0;
  let maxY = 0;
  let count = 0;

  for (let y = 0; y < small.height; y += 2) {
    for (let x = 0; x < small.width; x += 2) {
      const offset = (y * small.width + x) * 4;
      const r = data[offset];
      const g = data[offset + 1];
      const b = data[offset + 2];
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const saturation = max === 0 ? 0 : (max - min) / max;
      if ((luminance > 145 && saturation < 0.32) || (luminance < 120 && saturation < 0.7)) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
        count++;
      }
    }
  }

  const sampled = Math.ceil(small.width / 2) * Math.ceil(small.height / 2);
  if (count < sampled * 0.08) return null;

  const margin = Math.round(Math.min(small.width, small.height) * 0.035);
  minX = Math.max(0, minX - margin);
  minY = Math.max(0, minY - margin);
  maxX = Math.min(small.width, maxX + margin);
  maxY = Math.min(small.height, maxY + margin);

  const width = maxX - minX;
  const height = maxY - minY;
  if (width < small.width * 0.18 || height < small.height * 0.18) return null;

  return {
    x: minX / scale,
    y: minY / scale,
    width: width / scale,
    height: height / scale,
    label: "zona de trabajo sugerida",
    score: Math.min(0.95, count / sampled)
  };
}

function normalizeBox(box, canvas) {
  const xmin = clamp(box.xmin ?? box.x ?? 0, 0, canvas.width);
  const ymin = clamp(box.ymin ?? box.y ?? 0, 0, canvas.height);
  const xmax = clamp(box.xmax ?? xmin + (box.width ?? 0), 0, canvas.width);
  const ymax = clamp(box.ymax ?? ymin + (box.height ?? 0), 0, canvas.height);
  const margin = Math.round(Math.min(canvas.width, canvas.height) * 0.015);
  return {
    x: clamp(xmin - margin, 0, canvas.width),
    y: clamp(ymin - margin, 0, canvas.height),
    width: clamp(xmax - xmin + margin * 2, 0, canvas.width),
    height: clamp(ymax - ymin + margin * 2, 0, canvas.height)
  };
}

function translateLabel(label) {
  return {
    person: "persona",
    "cell phone": "telefono",
    laptop: "portatil",
    tv: "pantalla",
    book: "libro/cuaderno",
    backpack: "mochila",
    handbag: "bolso",
    suitcase: "maleta"
  }[label] ?? label;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function formatBytes(loaded, total) {
  if (!Number.isFinite(loaded) || !Number.isFinite(total) || total <= 0) {
    return "";
  }
  return `${toMb(loaded)} MB de ${toMb(total)} MB`;
}

function toMb(value) {
  return (value / 1024 / 1024).toFixed(value > 20 * 1024 * 1024 ? 0 : 1);
}

function translateStatus(status) {
  return {
    initiate: "iniciando descarga",
    download: "descargando",
    progress: "descargando",
    progress_total: "descargando",
    done: "archivo preparado",
    ready: "listo"
  }[status] ?? status;
}

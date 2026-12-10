// Detección local de CARAS con YuNet (OpenCV Zoo, licencia MIT, 232 KB).
// El modelo y el motor ONNX se sirven desde este mismo servidor: ninguna imagen ni petición sale fuera.
import * as ort from "../vendor/ort.wasm.min.mjs";
// Vite publica el motor en /assets/ con hash (el service worker lo guarda para uso sin conexión)
import ortMjsUrl from "../vendor/ort-wasm-simd-threaded.mjs?url";
import ortWasmUrl from "../vendor/ort-wasm-simd-threaded.wasm?url";

const MODEL_URL = new URL("models/face_detection_yunet_2023mar.onnx", document.baseURI).href;
const WASM_URL = new URL(ortWasmUrl, window.location.href).href;
const INPUT = 640; // el modelo exige entrada fija de 640x640
const STRIDES = [8, 16, 32];
// Umbral bajo a propósito: en privacidad es preferible un falso positivo que una cara sin tapar
const SCORE_THRESHOLD = 0.6;
const NMS_IOU = 0.3;

ort.env.wasm.wasmPaths = { mjs: new URL(ortMjsUrl, window.location.href).href, wasm: WASM_URL };
ort.env.wasm.numThreads = 1; // sin hilos: no requiere cabeceras COOP/COEP especiales
ort.env.wasm.proxy = false;

let sessionPromise = null;
let queue = Promise.resolve(); // la sesión ONNX no admite ejecuciones simultáneas

export function getModelInfo() {
  return { id: "YuNet (detector de caras)", estimatedDownloadMb: 13 };
}

export async function loadDetector(onProgress) {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      // Se descarga primero el motor con barra de progreso; después ort lo toma de la caché
      await prefetchWithProgress(WASM_URL, (percent, detail) =>
        onProgress?.({ phase: "download", percent, message: `Descargando motor de detección: ${percent}%`, detail })
      );
      onProgress?.({ phase: "cache", percent: 95, message: "Preparando el detector de caras." });
      const session = await ort.InferenceSession.create(MODEL_URL, { executionProviders: ["wasm"] });
      onProgress?.({ phase: "ready", percent: 100, message: "Detector de caras listo." });
      return session;
    })().catch((error) => {
      sessionPromise = null; // permite reintentar
      throw error;
    });
  }
  return sessionPromise;
}

// Devuelve las caras encontradas como zonas a tapar (con margen para pelo y orejas)
export async function detectRisks(canvas, onProgress) {
  const session = await loadDetector(onProgress);
  const run = queue.then(() => detectFaces(session, canvas));
  queue = run.catch(() => null);
  const faces = await run;
  return faces.map((face) => ({
    label: "cara",
    rawLabel: "face",
    score: face.score,
    box: expandBox(face, canvas)
  }));
}

async function detectFaces(session, canvas) {
  const found = [];
  for (const region of planRegions(canvas.width, canvas.height)) {
    found.push(...(await detectInRegion(session, canvas, region)));
  }
  return nonMaxSuppression(found);
}

// Pasada global (caras grandes) + mosaico solapado a más resolución (caras pequeñas del fondo)
function planRegions(width, height) {
  const longSide = Math.max(width, height);
  const regions = [{ x: 0, y: 0, size: longSide }];
  if (longSide <= 900) return regions;
  // Escala 1:1 en fotos normales; en fotos muy grandes se reduce para no tardar demasiado
  const size = Math.max(INPUT, Math.round(longSide / 3.2));
  const step = Math.round(size * 0.75);
  const starts = (total) => {
    if (total <= size) return [0];
    const list = [];
    for (let pos = 0; pos + size < total; pos += step) list.push(pos);
    list.push(total - size);
    return list;
  };
  for (const y of starts(height)) {
    for (const x of starts(width)) regions.push({ x, y, size });
  }
  return regions;
}

async function detectInRegion(session, canvas, region) {
  const scale = INPUT / region.size;
  const tile = document.createElement("canvas");
  tile.width = INPUT;
  tile.height = INPUT;
  const context = tile.getContext("2d", { willReadFrequently: true });
  context.fillStyle = "#000";
  context.fillRect(0, 0, INPUT, INPUT);
  const sw = Math.min(region.size, canvas.width - region.x);
  const sh = Math.min(region.size, canvas.height - region.y);
  context.drawImage(canvas, region.x, region.y, sw, sh, 0, 0, sw * scale, sh * scale);

  // Entrada del modelo: BGR, valores 0-255, formato [1, 3, 640, 640]
  const { data } = context.getImageData(0, 0, INPUT, INPUT);
  const plane = INPUT * INPUT;
  const input = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i++) {
    input[i] = data[i * 4 + 2];
    input[plane + i] = data[i * 4 + 1];
    input[2 * plane + i] = data[i * 4];
  }
  const outputs = await session.run({ input: new ort.Tensor("float32", input, [1, 3, INPUT, INPUT]) });

  // Decodificación igual que cv::FaceDetectorYN (OpenCV)
  const faces = [];
  for (const stride of STRIDES) {
    const cls = outputs[`cls_${stride}`].data;
    const obj = outputs[`obj_${stride}`].data;
    const bbox = outputs[`bbox_${stride}`].data;
    const cols = INPUT / stride;
    for (let idx = 0; idx < cls.length; idx++) {
      const score = Math.sqrt(clamp(cls[idx], 0, 1) * clamp(obj[idx], 0, 1));
      if (score < SCORE_THRESHOLD) continue;
      const row = Math.floor(idx / cols);
      const col = idx % cols;
      const cx = (col + bbox[idx * 4]) * stride;
      const cy = (row + bbox[idx * 4 + 1]) * stride;
      const w = Math.exp(bbox[idx * 4 + 2]) * stride;
      const h = Math.exp(bbox[idx * 4 + 3]) * stride;
      faces.push({
        x: region.x + (cx - w / 2) / scale,
        y: region.y + (cy - h / 2) / scale,
        width: w / scale,
        height: h / scale,
        score
      });
    }
  }
  return faces;
}

function nonMaxSuppression(boxes) {
  const sorted = [...boxes].sort((a, b) => b.score - a.score);
  const kept = [];
  for (const box of sorted) {
    if (kept.every((other) => iou(box, other) < NMS_IOU && !contains(other, box))) kept.push(box);
  }
  return kept;
}

function iou(a, b) {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  return inter / (a.width * a.height + b.width * b.height - inter);
}

// Una cara pequeña casi entera dentro de otra mayor es la misma (pasada global vs mosaico)
function contains(outer, inner) {
  const x1 = Math.max(outer.x, inner.x);
  const y1 = Math.max(outer.y, inner.y);
  const x2 = Math.min(outer.x + outer.width, inner.x + inner.width);
  const y2 = Math.min(outer.y + outer.height, inner.y + inner.height);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  return inter > 0.8 * inner.width * inner.height;
}

// Margen alrededor de la cara: pelo arriba, orejas a los lados, barbilla abajo
function expandBox(face, canvas) {
  const x = clamp(face.x - face.width * 0.25, 0, canvas.width);
  const y = clamp(face.y - face.height * 0.35, 0, canvas.height);
  const right = clamp(face.x + face.width * 1.25, 0, canvas.width);
  const bottom = clamp(face.y + face.height * 1.2, 0, canvas.height);
  return { x, y, width: right - x, height: bottom - y };
}

async function prefetchWithProgress(url, onProgress) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`No se pudo descargar el motor (${response.status}).`);
  const total = Number(response.headers.get("content-length")) || 0;
  if (!response.body || !total) {
    await response.arrayBuffer();
    onProgress(90, "");
    return;
  }
  const reader = response.body.getReader();
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    loaded += value.length;
    onProgress(Math.min(90, Math.round((loaded / total) * 90)), `${toMb(loaded)} MB de ${toMb(total)} MB`);
  }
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

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function toMb(value) {
  return (value / 1024 / 1024).toFixed(1);
}

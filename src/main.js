import { CanvasEditor } from "./canvas.js";
import { buildZip, downloadBlob, exportCleanImage, todayStamp, writeBlobToDirectory } from "./export.js";

const imageInput = document.querySelector("#imageInput");
const folderInput = document.querySelector("#folderInput");
const loadButton = document.querySelector("#loadButton");
const loadFolderButton = document.querySelector("#loadFolderButton");
const chooseEvidenceFolderButton = document.querySelector("#chooseEvidenceFolderButton");
const cameraModeButton = document.querySelector("#cameraModeButton");
const captureButton = document.querySelector("#captureButton");
const stopCameraButton = document.querySelector("#stopCameraButton");
const isolateMode = document.querySelector("#isolateMode");
const coverMode = document.querySelector("#coverMode");
const polygonShape = document.querySelector("#polygonShape");
const rectangleShape = document.querySelector("#rectangleShape");
const closeSelection = document.querySelector("#closeSelection");
const undoButton = document.querySelector("#undoButton");
const enableAiButton = document.querySelector("#enableAiButton");
const detectButton = document.querySelector("#detectButton");
const suggestWorkButton = document.querySelector("#suggestWorkButton");
const applySuggestionButton = document.querySelector("#applySuggestionButton");
const batchAiButton = document.querySelector("#batchAiButton");
const saveButton = document.querySelector("#saveButton");
const nextButton = document.querySelector("#nextButton");
const zipButton = document.querySelector("#zipButton");
const formatSelect = document.querySelector("#formatSelect");
const outsideSelect = document.querySelector("#outsideSelect");
const imageList = document.querySelector("#imageList");
const reviewGrid = document.querySelector("#reviewGrid");
const statusMessage = document.querySelector("#statusMessage");
const emptyState = document.querySelector("#emptyState");
const editorCanvas = document.querySelector("#editorCanvas");
const cameraPanel = document.querySelector("#cameraPanel");
const cameraPreview = document.querySelector("#cameraPreview");
const cameraStatus = document.querySelector("#cameraStatus");
const aiStatus = document.querySelector("#aiStatus");
const aiFindings = document.querySelector("#aiFindings");
const aiProgressWrap = document.querySelector("#aiProgressWrap");
const aiProgressBar = document.querySelector("#aiProgressBar");
const aiProgressLabel = document.querySelector("#aiProgressLabel");
const aiStepList = document.querySelector("#aiStepList");

const state = {
  items: [],
  currentIndex: 0,
  mode: "isolate",
  shape: "polygon",
  aiModule: null,
  aiReady: false,
  currentSuggestions: [],
  evidenceDirectory: null,
  cameraStream: null,
  cameraCount: 0
};

const editor = new CanvasEditor(editorCanvas, setStatus);

loadButton.addEventListener("click", () => imageInput.click());
loadFolderButton.addEventListener("click", () => folderInput.click());
chooseEvidenceFolderButton.addEventListener("click", chooseEvidenceFolder);
cameraModeButton.addEventListener("click", startCameraMode);
captureButton.addEventListener("click", captureFromCamera);
stopCameraButton.addEventListener("click", stopCameraMode);
imageInput.addEventListener("change", handleImageInput);
folderInput.addEventListener("change", handleImageInput);

async function handleImageInput(event) {
  const files = Array.from(event.target.files ?? []);
  if (files.length === 0) {
    return;
  }

  await loadFiles(files);
  event.target.value = "";
}

async function loadFiles(files) {
  setStatus("Cargando imagenes en memoria local...");
  const loaded = [];
  const imageFiles = files.filter(isSupportedImage);
  for (const file of imageFiles) {
    try {
      loaded.push(await loadImageFile(file, `Imagen ${state.items.length + loaded.length + 1}`));
    } catch (error) {
      const isHeic = isHeicFile(file);
      setStatus(
        isHeic
          ? `No se pudo abrir ${file.name}. Este navegador no parece soportar HEIC/HEIF.`
          : `No se pudo abrir ${file.name}. Usa JPG, JPEG o PNG.`
      );
      console.warn(error);
    }
  }

  if (loaded.length > 0) {
    state.items.push(...loaded);
    state.currentIndex = state.items.length - loaded.length;
    selectImage(state.currentIndex);
    setStatus(`${loaded.length} imagen(es) cargada(s). No se ha enviado nada al servidor.`);
  }
  if (files.length !== imageFiles.length) {
    setStatus(`${loaded.length} imagen(es) cargada(s). Se omitieron archivos no admitidos.`);
  }
}

isolateMode.addEventListener("click", () => setMode("isolate"));
coverMode.addEventListener("click", () => setMode("cover"));
polygonShape.addEventListener("click", () => setShape("polygon"));
rectangleShape.addEventListener("click", () => setShape("rectangle"));
closeSelection.addEventListener("click", () => {
  if (editor.closeSelection()) {
    renderList();
  }
});
outsideSelect.addEventListener("change", () => {
  editor.setOutside(outsideSelect.value);
  setStatus(outsideSelect.value === "white" ? "El exterior se dejara en blanco." : "El exterior se dejara transparente.");
});
undoButton.addEventListener("click", () => {
  editor.undo();
  renderList();
});
enableAiButton.addEventListener("click", enableAi);
detectButton.addEventListener("click", detectCurrentRisks);
suggestWorkButton.addEventListener("click", suggestCurrentWork);
applySuggestionButton.addEventListener("click", applyCurrentSuggestion);
batchAiButton.addEventListener("click", runBatchPreselection);
saveButton.addEventListener("click", saveCurrentImage);
nextButton.addEventListener("click", goNext);
zipButton.addEventListener("click", downloadZip);

function setMode(mode) {
  state.mode = mode;
  editor.setMode(mode);
  isolateMode.classList.toggle("is-active", mode === "isolate");
  coverMode.classList.toggle("is-active", mode === "cover");
  setStatus(mode === "isolate" ? "Modo aislar trabajo activo." : "Modo tapar zona activo.");
}

function setShape(shape) {
  state.shape = shape;
  editor.setShape(shape);
  polygonShape.classList.toggle("is-active", shape === "polygon");
  rectangleShape.classList.toggle("is-active", shape === "rectangle");
  setStatus(shape === "polygon" ? "Seleccion libre activa." : "Seleccion rectangular activa.");
}

async function loadImageFile(file, label) {
  if (!isSupportedImage(file)) {
    throw new Error("Formato no admitido.");
  }

  const url = URL.createObjectURL(file);
  try {
    const image = await decodeImage(url);
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth || image.width;
    canvas.height = image.naturalHeight || image.height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return {
      id: crypto.randomUUID(),
      label,
      canvas,
      context,
      history: [],
      dirty: false,
      exported: null
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function decodeImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("El navegador no pudo decodificar la imagen."));
    image.src = url;
  });
}

function selectImage(index) {
  if (!state.items[index]) {
    return;
  }
  state.currentIndex = index;
  state.currentSuggestions = state.items[index].suggestions ?? [];
  editor.loadItem(state.items[index]);
  editor.setSuggestions(state.currentSuggestions);
  emptyState.hidden = true;
  renderList();
  renderAiFindings();
  setStatus(`Editando ${state.items[index].label}.`);
}

function goNext() {
  if (state.items.length === 0) {
    setStatus("Carga imagenes antes de avanzar.");
    return;
  }
  selectImage((state.currentIndex + 1) % state.items.length);
}

async function saveCurrentImage() {
  const item = state.items[state.currentIndex];
  const canvas = editor.getCleanCanvas();
  if (!item || !canvas) {
    setStatus("No hay imagen activa para guardar.");
    return;
  }

  // Una imagen sin ningún cambio no se considera "limpia" sin confirmación explícita
  if (item.history.length === 0) {
    const confirmed = window.confirm(
      "Esta imagen no tiene ninguna zona tapada ni aislada.\n\n" +
        "¿Confirmas que la has revisado y no muestra caras, nombres ni otros datos personales?"
    );
    if (!confirmed) {
      setStatus("Guardado cancelado. Tapa o aísla las zonas con datos personales antes de guardar.");
      return;
    }
  }

  const exported = await exportCleanImage(canvas, formatSelect.value, state.currentIndex);
  if (state.evidenceDirectory) {
    // Si esta imagen ya se guardó en esta carpeta, se reemplaza su propio archivo (no se duplica)
    const previous = item.written;
    const reuseName =
      previous?.directory === state.evidenceDirectory && extensionOf(previous.name) === extensionOf(exported.name)
        ? previous.name
        : null;
    try {
      exported.name = await writeBlobToDirectory(state.evidenceDirectory, exported.blob, reuseName ?? exported.name, {
        overwrite: Boolean(reuseName)
      });
    } catch (error) {
      console.warn(error);
      URL.revokeObjectURL(exported.url);
      setCameraStatus("No se pudo escribir en la carpeta destino.");
      setStatus("No se pudo guardar en la carpeta centro/USB (¿USB retirado o permiso denegado?). Vuelve a elegir la carpeta y guarda de nuevo.");
      return;
    }
    item.written = { directory: state.evidenceDirectory, name: exported.name };
    setStatus(`${exported.name} guardada limpia en la carpeta centro/USB seleccionada.`);
  } else {
    await downloadBlob(exported.blob, exported.name);
    setStatus(`${exported.name} generada sin conservar metadatos ni nombre original.`);
  }

  if (item.exported?.url) {
    URL.revokeObjectURL(item.exported.url);
  }
  item.exported = exported;
  item.dirty = false;
  renderList();
  renderReview();
}

function extensionOf(fileName) {
  return fileName.slice(fileName.lastIndexOf(".") + 1);
}

async function chooseEvidenceFolder() {
  if (!("showDirectoryPicker" in window)) {
    setCameraStatus("Este navegador no permite escritura directa a carpeta. Usa Chrome/Edge de escritorio o descarga normal.");
    setStatus("Modo USB directo no disponible en este navegador.");
    return;
  }

  try {
    state.evidenceDirectory = await window.showDirectoryPicker({
      id: "depurador-lopd-evidencias",
      mode: "readwrite",
      startIn: "documents"
    });
    setCameraStatus("Carpeta destino seleccionada. Comprueba que corresponde a la memoria/documentacion del centro.");
    setStatus("Destino centro/USB preparado. Las imagenes limpias se escribiran ahi.");
  } catch (error) {
    if (error.name !== "AbortError") {
      console.warn(error);
    }
    setCameraStatus("No se selecciono carpeta destino.");
  }
}

async function startCameraMode() {
  if (!navigator.mediaDevices?.getUserMedia) {
    setCameraStatus("Este navegador no permite acceso a camara desde la PWA.");
    setStatus("Camara no disponible.");
    return;
  }

  if (!state.evidenceDirectory && "showDirectoryPicker" in window) {
    setCameraStatus("Selecciona primero la carpeta centro/USB para evitar guardar fuera del destino previsto.");
    setStatus("Elige una carpeta destino antes de capturar.");
    return;
  }

  if (!state.evidenceDirectory) {
    setCameraStatus("No hay escritura directa a carpeta en este navegador; la captura solo podra descargarse manualmente.");
  }

  try {
    stopCameraMode({ silent: true });
    state.cameraStream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: "environment" },
        width: { ideal: 1920 },
        height: { ideal: 1080 }
      },
      audio: false
    });
    cameraPreview.srcObject = state.cameraStream;
    cameraPanel.hidden = false;
    await cameraPreview.play();
    setCameraStatus("Camara activa. La imagen no se guarda en galeria; la captura pasa a memoria para depuracion.");
    setStatus("Modo camara centro activo.");
  } catch (error) {
    console.warn(error);
    setCameraStatus("No se pudo iniciar la camara. Revisa permisos o conexion HTTPS.");
    setStatus("No se pudo iniciar la camara.");
  }
}

function stopCameraMode(options = {}) {
  if (state.cameraStream) {
    state.cameraStream.getTracks().forEach((track) => track.stop());
    state.cameraStream = null;
  }
  cameraPreview.srcObject = null;
  cameraPanel.hidden = true;
  if (!options.silent) {
    setCameraStatus("Camara detenida.");
    setStatus("Modo camara detenido.");
  }
}

async function captureFromCamera() {
  if (!state.cameraStream || cameraPreview.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
    setCameraStatus("Activa la camara antes de capturar.");
    return;
  }

  const canvas = document.createElement("canvas");
  canvas.width = cameraPreview.videoWidth;
  canvas.height = cameraPreview.videoHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(cameraPreview, 0, 0, canvas.width, canvas.height);
  const item = {
    id: crypto.randomUUID(),
    label: `Captura centro ${String(++state.cameraCount).padStart(3, "0")}`,
    canvas,
    context,
    history: [],
    dirty: false,
    exported: null,
    source: "camera"
  };
  state.items.push(item);
  selectImage(state.items.length - 1);
  setCameraStatus("Captura recibida en memoria. Revisa, tapa o aisla antes de guardar limpia.");
  setStatus("Captura lista para depuracion. No se ha guardado el original.");
}

async function downloadZip() {
  const missing = state.items.filter((item) => !item.exported).length;
  if (state.items.length === 0) {
    setStatus("Carga y guarda al menos una imagen antes de crear el ZIP.");
    return;
  }
  if (missing > 0) {
    setStatus(`Faltan ${missing} imagen(es) por revisar y guardar antes del ZIP.`);
    return;
  }

  const blob = await buildZip(state.items);
  const zipName = `evidencias_${todayStamp()}.zip`;
  if (state.evidenceDirectory) {
    try {
      const savedName = await writeBlobToDirectory(state.evidenceDirectory, blob, zipName);
      setStatus(`${savedName} guardado en la carpeta centro/USB seleccionada.`);
    } catch (error) {
      console.warn(error);
      setStatus("No se pudo guardar el ZIP en la carpeta centro/USB. Vuelve a elegir la carpeta e inténtalo de nuevo.");
    }
  } else {
    await downloadBlob(blob, zipName);
    setStatus("ZIP descargado con las imagenes limpias revisadas.");
  }
}

async function enableAi() {
  if (state.aiReady) {
    setAiProgress({
      phase: "ready",
      percent: 100,
      message: "IA local ya preparada.",
      detail: "Puedes detectar riesgos o lanzar la preseleccion en lote.",
      state: "done"
    });
    return;
  }

  try {
    enableAiButton.disabled = true;
    setAiProgress({
      phase: "check",
      percent: 4,
      message: "Comprobando si el modelo puede descargarse en este dispositivo.",
      detail: "La primera activacion requiere conexion; despues se intentara usar la cache local."
    });
    const preflight = await checkAiDownloadReadiness();
    setAiProgress({
      phase: "check",
      percent: preflight.ok ? 12 : 8,
      state: preflight.ok ? "active" : "error",
      message: preflight.message,
      detail: preflight.detail
    });
    if (!preflight.ok) {
      setStatus("La IA local no parece viable ahora mismo.");
      return;
    }

    state.aiModule = state.aiModule ?? (await import("./ai.js"));
    const info = state.aiModule.getModelInfo();
    setAiProgress({
      phase: "download",
      percent: 18,
      message: `Preparando descarga del modelo ${info.id}.`,
      detail: `Descarga estimada: ${info.estimatedDownloadMb} MB. Runtime local ya incluido en la PWA.`
    });
    await state.aiModule.loadDetector((progress) => reportAiProgress(progress, info));
    state.aiReady = true;
    setAiProgress({
      phase: "ready",
      percent: 100,
      message: "IA local lista.",
      detail: `Modelo guardado en Cache API si el navegador lo permite: ${info.cacheKey}.`,
      state: "done"
    });
    setStatus("IA local preparada. Las imagenes siguen sin salir del dispositivo.");
  } catch (error) {
    console.warn(error);
    setAiProgress({
      phase: "download",
      percent: 100,
      message: "No se pudo activar la IA local.",
      detail: "Revisa conexion, espacio disponible o compatibilidad del navegador. Puedes seguir usando la edicion manual.",
      state: "error"
    });
    setStatus("IA local no disponible en este navegador/dispositivo.");
  } finally {
    enableAiButton.disabled = false;
  }
}

async function detectCurrentRisks() {
  const item = state.items[state.currentIndex];
  if (!item) {
    setStatus("Carga una imagen antes de detectar riesgos.");
    return;
  }
  await ensureAiReady();
  if (!state.aiReady) return;

  setAiProgress({ phase: "ready", percent: 100, message: "Analizando imagen en este dispositivo.", detail: "La inferencia se ejecuta localmente." });
  let detections;
  try {
    detections = await state.aiModule.detectRisks(item.canvas, (progress) => reportAiProgress(progress));
  } catch (error) {
    console.warn(error);
    setAiProgress({
      phase: "ready",
      percent: 100,
      message: "No se pudo analizar la imagen.",
      detail: "Puedes seguir tapando o aislando zonas manualmente.",
      state: "error"
    });
    return;
  }
  state.currentSuggestions = detections.map((detection) => ({ ...detection, type: "risk" }));
  item.suggestions = state.currentSuggestions;
  editor.setSuggestions(state.currentSuggestions);
  renderAiFindings();
  setAiProgress({
    phase: "ready",
    percent: 100,
    message: detections.length ? `${detections.length} posible(s) riesgo(s) detectado(s).` : "No se detectaron riesgos claros.",
    detail: "Revisa siempre visualmente antes de exportar."
  });
}

async function suggestCurrentWork() {
  const item = state.items[state.currentIndex];
  if (!item) {
    setStatus("Carga una imagen antes de sugerir una zona.");
    return;
  }
  state.aiModule = state.aiModule ?? (await import("./ai.js"));
  const suggestion = state.aiModule.suggestWorkArea(item.canvas);
  if (!suggestion) {
    setStatus("No se pudo sugerir una zona de trabajo fiable.");
    return;
  }
  state.currentSuggestions = [{ ...suggestion, type: "work", box: suggestion }];
  item.suggestions = state.currentSuggestions;
  editor.setSuggestions(state.currentSuggestions);
  editor.setRectSelection(suggestion);
  renderAiFindings();
  setStatus("Zona de trabajo sugerida. Puedes ajustarla o aplicar la sugerencia.");
}

function applyCurrentSuggestion() {
  const item = state.items[state.currentIndex];
  if (!item || state.currentSuggestions.length === 0) {
    setStatus("No hay sugerencias activas para aplicar.");
    return;
  }

  const work = state.currentSuggestions.find((suggestion) => suggestion.type === "work");
  const risks = state.currentSuggestions.filter((suggestion) => suggestion.type === "risk");
  let applied = false;
  if (work && state.mode === "isolate") {
    applied = editor.applyIsolateRect(work.box);
  } else if (risks.length > 0) {
    applied = editor.applyCoverBoxes(risks.map((suggestion) => suggestion.box));
  } else if (work) {
    applied = editor.applyCoverBoxes([work.box]);
  }

  if (applied) {
    item.suggestions = [];
    state.currentSuggestions = [];
    renderList();
    renderAiFindings();
  }
}

async function runBatchPreselection() {
  if (state.items.length === 0) {
    setStatus("Carga una carpeta o varias imagenes antes del lote.");
    return;
  }
  await ensureAiReady();
  if (!state.aiReady) return;

  let changed = 0;
  for (let index = 0; index < state.items.length; index++) {
    const item = state.items[index];
    setAiProgress({
      phase: "ready",
      percent: Math.round((index / state.items.length) * 100),
      message: `Preseleccionando ${index + 1}/${state.items.length}: ${item.label}`,
      detail: "Analisis local en lote."
    });
    let detections = [];
    try {
      detections = await state.aiModule.detectRisks(item.canvas, (progress) => reportAiProgress(progress));
    } catch (error) {
      // Si una imagen falla, el lote continúa con la siguiente
      console.warn(error);
    }
    if (detections.length > 0) {
      item.suggestions = detections.map((detection) => ({ ...detection, type: "risk" }));
      changed++;
    } else {
      const work = state.aiModule.suggestWorkArea(item.canvas);
      item.suggestions = work ? [{ ...work, type: "work", box: work }] : [];
      if (work) changed++;
    }
  }
  selectImage(state.currentIndex);
  setAiProgress({
    phase: "ready",
    percent: 100,
    message: `Preseleccion completada: ${changed}/${state.items.length} imagen(es) con sugerencias.`,
    detail: "Revisa cada imagen antes de guardar o descargar ZIP."
  });
}

async function ensureAiReady() {
  if (!state.aiReady) {
    await enableAi();
  }
}

function renderList() {
  imageList.innerHTML = "";
  state.items.forEach((item, index) => {
    const entry = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    const suggested = item.suggestions?.length ? " sugerida" : "";
    button.textContent = `${item.label} ${item.exported ? "guardada" : item.dirty ? "editada" : `pendiente${suggested}`}`;
    button.className = index === state.currentIndex ? "is-current" : "";
    button.addEventListener("click", () => selectImage(index));
    entry.append(button);
    imageList.append(entry);
  });
}

function renderAiFindings() {
  aiFindings.innerHTML = "";
  const suggestions = state.currentSuggestions;
  if (suggestions.length === 0) {
    const item = document.createElement("li");
    item.textContent = "Sin sugerencias activas.";
    aiFindings.append(item);
    return;
  }
  suggestions.forEach((suggestion) => {
    const item = document.createElement("li");
    const label = suggestion.type === "work" ? "Trabajo" : "Riesgo";
    item.textContent = `${label}: ${suggestion.label}${suggestion.score ? ` (${Math.round(suggestion.score * 100)}%)` : ""}`;
    aiFindings.append(item);
  });
}

function renderReview() {
  reviewGrid.innerHTML = "";
  state.items.forEach((item) => {
    const card = document.createElement("article");
    card.className = "review-card";
    if (item.exported) {
      const image = document.createElement("img");
      image.src = item.exported.url;
      image.alt = `Revision de ${item.exported.name}`;
      const caption = document.createElement("p");
      caption.textContent = item.exported.name;
      card.append(image, caption);
    } else {
      card.textContent = `${item.label}: pendiente`;
    }
    reviewGrid.append(card);
  });
}

function setStatus(message) {
  statusMessage.textContent = message;
}

function setCameraStatus(message) {
  cameraStatus.textContent = message;
}

function setAiStatus(message) {
  aiStatus.textContent = message;
}

function reportAiProgress(progress, info = null) {
  if (typeof progress === "string") {
    setAiProgress({ phase: "download", message: info ? `${progress} (${info.id})` : progress });
    return;
  }
  setAiProgress({
    phase: progress.phase ?? "download",
    percent: progress.percent,
    message: info ? `${progress.message} (${info.id})` : progress.message,
    detail: progress.detail,
    state: progress.state
  });
}

function setAiProgress({ phase, percent, message, detail = "", state = "active" }) {
  if (message) {
    aiStatus.textContent = message;
  }
  aiProgressLabel.textContent = detail || "Trabajando en local.";

  const normalized = Number.isFinite(percent) ? Math.max(0, Math.min(100, percent)) : null;
  if (normalized !== null) {
    aiProgressBar.style.width = `${normalized}%`;
    aiProgressWrap.setAttribute("aria-valuenow", String(Math.round(normalized)));
  }

  aiProgressWrap.classList.toggle("is-active", state === "active");
  aiProgressWrap.classList.toggle("is-error", state === "error");
  updateAiSteps(phase, state);
}

function updateAiSteps(phase, state) {
  const order = ["check", "download", "cache", "ready"];
  const currentIndex = Math.max(0, order.indexOf(phase));
  aiStepList.querySelectorAll("li").forEach((item) => {
    const index = order.indexOf(item.dataset.step);
    item.classList.toggle("is-current", index === currentIndex && state !== "done" && state !== "error");
    item.classList.toggle("is-done", index < currentIndex || state === "done");
    item.classList.toggle("is-error", index === currentIndex && state === "error");
  });
}

async function checkAiDownloadReadiness() {
  if (navigator.onLine === false) {
    return {
      ok: false,
      message: "No hay conexion para la primera descarga del modelo.",
      detail: "Si el modelo ya estuviera cacheado podria funcionar, pero este navegador no permite confirmarlo ahora."
    };
  }

  if (!("storage" in navigator) || !navigator.storage.estimate) {
    return {
      ok: true,
      message: "El navegador no permite estimar el espacio, se intentara la descarga.",
      detail: "Si falla, vuelve a intentarlo con conexion estable y espacio libre."
    };
  }

  const estimate = await navigator.storage.estimate();
  const quota = estimate.quota ?? 0;
  const usage = estimate.usage ?? 0;
  const available = quota - usage;
  const recommended = 260 * 1024 * 1024;
  if (available > 0 && available < recommended) {
    return {
      ok: false,
      message: "Parece que hay poco espacio de cache para el modelo.",
      detail: `Disponible aproximado: ${formatMb(available)} MB. Recomendado: 260 MB o mas.`
    };
  }

  return {
    ok: true,
    message: "Conexion y espacio local parecen adecuados.",
    detail: available > 0 ? `Disponible aproximado para cache: ${formatMb(available)} MB.` : "El navegador no informa del espacio libre exacto."
  };
}

function formatMb(bytes) {
  return Math.round(bytes / 1024 / 1024);
}

function isSupportedImage(file) {
  return /image\/(jpeg|jpg|png|heic|heif)/i.test(file.type) || /\.(jpe?g|png|heic|heif)$/i.test(file.name);
}

function isHeicFile(file) {
  return /image\/hei[cf]/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch((error) => {
      console.warn("No se pudo registrar el service worker.", error);
    });
  });
}

window.addEventListener("beforeunload", () => stopCameraMode({ silent: true }));

import { CanvasEditor } from "./canvas.js";
import { iniciarPie } from "./footer.js";
import {
  AREAS,
  REGISTRO_CABECERA,
  REGISTRO_NOMBRE,
  exportCleanImage,
  filaRegistro,
  nombreEvidencia,
  prefijoEvidencia,
  registroCompleto,
  todayStamp
} from "./export.js";
import {
  DESTINOS,
  anadirAlRegistroEnCarpeta,
  asegurarPermiso,
  compartirArchivos,
  descargarLote,
  detectarDestinos,
  elegirCarpeta,
  guardarEnCarpeta,
  guardarRecordado,
  leerRecordado,
  olvidarRecordado,
  siguienteNumeroEnCarpeta,
  usarCamaraDelSistema
} from "./destinos.js";

const $ = (selector) => document.querySelector(selector);

// Paso 1
const contextForm = $("#contextForm");
const courseInput = $("#courseInput");
const areaSelect = $("#areaSelect");
const activityInput = $("#activityInput");
const namePreview = $("#namePreview");
const destinationOptions = $("#destinationOptions");
const folderRow = $("#folderRow");
const chooseFolderButton = $("#chooseFolderButton");
const folderLabel = $("#folderLabel");
const formatSelect = $("#formatSelect");
const rememberCheck = $("#rememberCheck");
const contextError = $("#contextError");
const stepTabs = [$("#stepTab1"), $("#stepTab2"), $("#stepTab3")];
const stepSections = [$("#step1"), $("#step2"), $("#step3")];

// Paso 2
const contextSummary = $("#contextSummary");
const nativeCameraInput = $("#nativeCameraInput");
const imageInput = $("#imageInput");
const cameraPanel = $("#cameraPanel");
const cameraPreview = $("#cameraPreview");
const cameraStatus = $("#cameraStatus");
const takePhotoButton = $("#takePhotoButton");
const uploadButton = $("#uploadButton");
const stopCameraButton = $("#stopCameraButton");
const batchCount = $("#batchCount");
const captureStrip = $("#captureStrip");
const toReviewButton = $("#toReviewButton");

// Paso 3
const isolateMode = $("#isolateMode");
const coverMode = $("#coverMode");
const straightenMode = $("#straightenMode");
const coverStyleSelect = $("#coverStyleSelect");
const faceBar = $("#faceBar");
const faceText = $("#faceText");
const pixelateFacesButton = $("#pixelateFacesButton");
const autoFacesCheck = $("#autoFacesCheck");
const polygonShape = $("#polygonShape");
const rectangleShape = $("#rectangleShape");
const closeSelection = $("#closeSelection");
const undoButton = $("#undoButton");
const outsideSelect = $("#outsideSelect");
const editorCanvas = $("#editorCanvas");
const emptyState = $("#emptyState");
const confirmCheck = $("#confirmCheck");
const markReviewedButton = $("#markReviewedButton");
const removeButton = $("#removeButton");
const statusMessage = $("#statusMessage");
const reviewCount = $("#reviewCount");
const imageList = $("#imageList");
const saveBatchButton = $("#saveBatchButton");
const saveHint = $("#saveHint");
const moreCapturesButton = $("#moreCapturesButton");
const enableAiButton = $("#enableAiButton");
const detectButton = $("#detectButton");
const suggestWorkButton = $("#suggestWorkButton");
const applySuggestionButton = $("#applySuggestionButton");
const batchAiButton = $("#batchAiButton");
const aiStatus = $("#aiStatus");
const aiFindings = $("#aiFindings");
const aiProgressWrap = $("#aiProgressWrap");
const aiProgressBar = $("#aiProgressBar");
const aiProgressLabel = $("#aiProgressLabel");
const aiStepList = $("#aiStepList");

const state = {
  step: 1,
  contexto: null,
  destinos: detectarDestinos(),
  destino: null,
  carpeta: null,
  items: [],
  currentIndex: 0,
  contadores: {}, // numeración por prefijo en compartir/descarga
  mode: "isolate",
  shape: "polygon",
  aiModule: null,
  aiReady: false,
  currentSuggestions: [],
  cameraStream: null,
  camaraSistema: usarCamaraDelSistema()
};
state.destino = state.destinos[0].id;

const editor = new CanvasEditor(editorCanvas, setStatus);

// ===== Paso 1: contexto y destino =====

AREAS.forEach((area) => {
  const option = document.createElement("option");
  option.value = area.codigo;
  option.textContent = `${area.nombre} (${area.codigo})`;
  areaSelect.append(option);
});

renderDestinationOptions();
updateNamePreview();
[courseInput, areaSelect, activityInput, formatSelect].forEach((field) =>
  field.addEventListener("input", () => {
    contextError.textContent = "";
    updateNamePreview();
  })
);
chooseFolderButton.addEventListener("click", async () => {
  if (await chooseFolder()) rememberIfWanted();
});
rememberCheck.addEventListener("change", () => {
  if (rememberCheck.checked) {
    rememberIfWanted();
  } else {
    olvidarRecordado();
    state.carpetaRecordada = false;
    updateFolderRow();
  }
});
restoreRemembered();

// Recupera curso, área y carpeta si la persona pidió recordarlos en este dispositivo
async function restoreRemembered() {
  const recordado = await leerRecordado();
  if (!recordado) return;
  rememberCheck.checked = true;
  if (recordado.curso && !courseInput.value) courseInput.value = recordado.curso;
  if (recordado.area && AREAS.some((area) => area.codigo === recordado.area)) areaSelect.value = recordado.area;
  if (recordado.carpeta && state.destinos.some((destino) => destino.id === "carpeta")) {
    state.carpeta = recordado.carpeta;
    state.carpetaRecordada = true;
  }
  updateFolderRow();
  updateNamePreview();
}

function rememberIfWanted() {
  if (!rememberCheck.checked) return;
  const contexto = readContext();
  guardarRecordado({ curso: contexto.curso, area: contexto.area, carpeta: state.carpeta });
}
contextForm.addEventListener("submit", (event) => {
  event.preventDefault();
  startCapturing();
});
stepTabs.forEach((tab) => tab.addEventListener("click", () => goToStep(Number(tab.dataset.step))));

function renderDestinationOptions() {
  destinationOptions.innerHTML = "";
  state.destinos.forEach((destino, index) => {
    const label = document.createElement("label");
    label.className = "destination-option";
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "destino";
    radio.value = destino.id;
    radio.checked = destino.id === state.destino;
    radio.addEventListener("change", () => {
      state.destino = destino.id;
      updateFolderRow();
    });
    const title = document.createElement("strong");
    title.textContent = destino.titulo + (index === 0 ? " (recomendado aquí)" : "");
    const detail = document.createElement("small");
    detail.textContent = destino.detalle;
    label.append(radio, title, detail);
    destinationOptions.append(label);
  });
  updateFolderRow();
}

function updateFolderRow() {
  folderRow.hidden = state.destino !== "carpeta";
  folderLabel.textContent = state.carpeta
    ? `Carpeta: ${nombreCarpeta()}${state.carpetaRecordada ? " (recordada; al guardar se pedirá permiso)" : ""}`
    : "Ninguna carpeta elegida";
  folderLabel.classList.toggle("is-ready", Boolean(state.carpeta));
}

async function chooseFolder() {
  try {
    state.carpeta = await elegirCarpeta();
    state.carpetaRecordada = false;
    updateFolderRow();
    return true;
  } catch (error) {
    if (error.name !== "AbortError") {
      console.warn(error);
    }
    return false;
  }
}

function nombreCarpeta() {
  return state.carpeta?.name || "elegida";
}

function readContext() {
  return {
    curso: courseInput.value.trim(),
    area: areaSelect.value,
    actividad: activityInput.value.trim()
  };
}

function updateNamePreview() {
  const contexto = readContext();
  const preview = {
    curso: contexto.curso || "5A",
    area: contexto.area,
    actividad: contexto.actividad || "Actividad"
  };
  namePreview.textContent = nombreEvidencia(prefijoEvidencia(preview), 1, formatSelect.value);
}

function startCapturing() {
  const contexto = readContext();
  if (!contexto.curso || !contexto.actividad) {
    contextError.textContent = "Escribe el curso y la actividad para poder nombrar las evidencias.";
    (contexto.curso ? activityInput : courseInput).focus();
    return;
  }
  contextError.textContent = "";
  state.contexto = contexto;
  rememberIfWanted();
  const destino = DESTINOS[state.destino];
  contextSummary.textContent = `${contexto.curso} · ${contexto.area} · ${contexto.actividad} → ${destino.titulo}${
    state.destino === "carpeta" && state.carpeta ? ` (${nombreCarpeta()})` : ""
  }`;
  goToStep(2);
}

// ===== Navegación entre pasos =====

function goToStep(step) {
  if (step >= 2 && !state.contexto) return;
  if (step === 3 && state.items.length === 0) return;
  state.step = step;
  stepSections.forEach((section, index) => (section.hidden = index !== step - 1));
  stepTabs.forEach((tab, index) => {
    tab.classList.toggle("is-current", index === step - 1);
    tab.setAttribute("aria-current", index === step - 1 ? "step" : "false");
  });
  updateStepTabs();

  if (step === 2) {
    enterCaptureStep();
  } else {
    stopCamera();
  }
  if (step === 3) {
    // Se empieza por la primera foto sin revisar
    const firstPending = state.items.findIndex((item) => !item.exported);
    selectImage(firstPending !== -1 ? firstPending : Math.min(state.currentIndex, state.items.length - 1));
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function updateStepTabs() {
  stepTabs[1].disabled = !state.contexto;
  stepTabs[2].disabled = !state.contexto || state.items.length === 0;
}

// ===== Paso 2: captura =====

takePhotoButton.addEventListener("click", takePhoto);
uploadButton.addEventListener("click", () => imageInput.click());
stopCameraButton.addEventListener("click", () => {
  stopCamera();
  takePhotoButton.textContent = "Encender cámara";
});
nativeCameraInput.addEventListener("change", handleFileInput);
imageInput.addEventListener("change", handleFileInput);
toReviewButton.addEventListener("click", () => goToStep(3));
moreCapturesButton.addEventListener("click", () => goToStep(2));

async function enterCaptureStep() {
  renderThumbs();
  if (state.camaraSistema || !navigator.mediaDevices?.getUserMedia) {
    // Tablet/móvil: cámara del sistema (mejor enfoque y resolución, no va a la galería)
    takePhotoButton.textContent = "Hacer foto";
    setCameraStatus("Se abrirá la cámara del dispositivo. La foto queda solo en esta app, no en la galería.");
    return;
  }
  await startCamera();
}

async function startCamera() {
  try {
    stopCamera();
    state.cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      audio: false
    });
    cameraPreview.srcObject = state.cameraStream;
    cameraPanel.hidden = false;
    stopCameraButton.hidden = false;
    await cameraPreview.play();
    takePhotoButton.textContent = "Hacer foto";
    setCameraStatus("Cámara activa. Encuadra el trabajo y pulsa Hacer foto. No se guarda nada en la galería.");
    return true;
  } catch (error) {
    console.warn(error);
    stopCamera();
    takePhotoButton.textContent = "Elegir foto";
    setCameraStatus("No se pudo encender la cámara (sin cámara o sin permiso). Puedes añadir fotos existentes.");
    return false;
  }
}

function stopCamera() {
  if (state.cameraStream) {
    state.cameraStream.getTracks().forEach((track) => track.stop());
    state.cameraStream = null;
  }
  cameraPreview.srcObject = null;
  cameraPanel.hidden = true;
  stopCameraButton.hidden = true;
}

async function takePhoto() {
  if (state.camaraSistema) {
    nativeCameraInput.click();
    return;
  }
  if (!state.cameraStream) {
    if (!navigator.mediaDevices?.getUserMedia || !(await startCamera())) {
      imageInput.click();
    }
    return;
  }
  if (cameraPreview.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
    setCameraStatus("La cámara aún se está preparando. Vuelve a intentarlo en un momento.");
    return;
  }
  const canvas = document.createElement("canvas");
  canvas.width = cameraPreview.videoWidth;
  canvas.height = cameraPreview.videoHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(cameraPreview, 0, 0, canvas.width, canvas.height);
  addItem(createItem(canvas, context));
  flashCapture();
}

async function handleFileInput(event) {
  const files = Array.from(event.target.files ?? []);
  event.target.value = "";
  if (files.length === 0) return;

  let added = 0;
  for (const file of files) {
    if (!isSupportedImage(file)) {
      setCameraStatus(`${file.name} no es una imagen admitida (JPG, PNG o HEIC).`);
      continue;
    }
    try {
      const { canvas, context } = await decodeFile(file);
      addItem(createItem(canvas, context));
      added++;
    } catch (error) {
      console.warn(error);
      setCameraStatus(
        isHeicFile(file)
          ? `No se pudo abrir ${file.name}: este navegador no admite HEIC. Usa JPG.`
          : `No se pudo abrir ${file.name}.`
      );
    }
  }
  if (added > 0) {
    setCameraStatus(`${added} foto(s) añadida(s) al lote. No se ha enviado nada a ningún servidor.`);
  }
}

function createItem(canvas, context) {
  return {
    id: crypto.randomUUID(),
    canvas,
    context,
    contexto: { ...state.contexto },
    history: [],
    dirty: false,
    exported: null, // imagen revisada y limpia, lista para guardar
    saved: null // { name, exported, carpeta } de la última vez que se guardó
  };
}

function addItem(item) {
  state.items.push(item);
  state.currentIndex = state.items.length - 1;
  renderThumbs();
  updateStepTabs();
}

function flashCapture() {
  cameraPreview.animate?.([{ opacity: 0.3 }, { opacity: 1 }], { duration: 250 });
  setCameraStatus(`Foto ${state.items.length} añadida al lote.`);
}

async function decodeFile(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("El navegador no pudo decodificar la imagen."));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth || image.width;
    canvas.height = image.naturalHeight || image.height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return { canvas, context };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ===== Paso 3: revisar y guardar =====

isolateMode.addEventListener("click", () => setMode("isolate"));
coverMode.addEventListener("click", () => setMode("cover"));
straightenMode.addEventListener("click", () => setMode("straighten"));
coverStyleSelect.addEventListener("change", () => {
  editor.setCoverStyle(coverStyleSelect.value);
  updateFaceBar();
  setStatus(coverStyleSelect.value === "pixel" ? "Las zonas tapadas se pixelarán." : "Las zonas tapadas se cubrirán en gris.");
});
pixelateFacesButton.addEventListener("click", pixelateDetectedFaces);
autoFacesCheck.addEventListener("change", () => {
  if (autoFacesCheck.checked && state.items[state.currentIndex]) autoDetectFaces(state.items[state.currentIndex]);
});
polygonShape.addEventListener("click", () => setShape("polygon"));
rectangleShape.addEventListener("click", () => setShape("rectangle"));
closeSelection.addEventListener("click", () => {
  if (editor.closeSelection()) afterEdit();
});
undoButton.addEventListener("click", () => {
  const item = state.items[state.currentIndex];
  editor.undo();
  afterEdit();
  if (item) {
    // La foto vuelve a un estado anterior: el recuento de caras tapadas deja de valer
    item.facesCovered = 0;
    item.covered = null;
    rescanFaces(item);
  }
});
outsideSelect.addEventListener("change", () => {
  editor.setOutside(outsideSelect.value);
  setStatus(outsideSelect.value === "white" ? "El exterior se dejará en blanco." : "El exterior se dejará transparente (solo PNG).");
});
confirmCheck.addEventListener("change", updateReviewControls);
markReviewedButton.addEventListener("click", markReviewed);
removeButton.addEventListener("click", removeCurrent);
saveBatchButton.addEventListener("click", saveBatch);
enableAiButton.addEventListener("click", enableAi);
detectButton.addEventListener("click", detectCurrentRisks);
suggestWorkButton.addEventListener("click", suggestCurrentWork);
applySuggestionButton.addEventListener("click", applyCurrentSuggestion);
batchAiButton.addEventListener("click", runBatchPreselection);

// Al hacer doble clic el editor también aplica la selección
editorCanvas.addEventListener("dblclick", () => setTimeout(afterEdit, 0));

function setMode(mode) {
  state.mode = mode;
  editor.setMode(mode);
  isolateMode.classList.toggle("is-active", mode === "isolate");
  coverMode.classList.toggle("is-active", mode === "cover");
  straightenMode.classList.toggle("is-active", mode === "straighten");
  // La forma (libre/rectángulo) no se usa al enderezar: siempre son 4 esquinas
  polygonShape.disabled = rectangleShape.disabled = mode === "straighten";
  setStatus(
    {
      isolate: "Rodea el trabajo: lo de fuera se borrará.",
      cover: "Rodea lo que quieras tapar (caras, nombres...).",
      straighten: "Toca las 4 esquinas de la hoja y pulsa Aplicar: se corregirá la perspectiva."
    }[mode]
  );
}

function setShape(shape) {
  state.shape = shape;
  editor.setShape(shape);
  polygonShape.classList.toggle("is-active", shape === "polygon");
  rectangleShape.classList.toggle("is-active", shape === "rectangle");
  setStatus(shape === "polygon" ? "Selección libre: toca varios puntos y pulsa Aplicar." : "Selección rectangular: arrastra y pulsa Aplicar.");
}

// ===== Caras: búsqueda automática y pixelado en un toque =====

async function autoDetectFaces(item) {
  if (!autoFacesCheck.checked || item.facesChecked || item.facesChecking || state.step !== 3) return;
  item.facesChecking = true;
  updateFaceBar();
  try {
    await ensureAiReady();
    if (!state.aiReady) return;
    const detections = withoutCovered(item, await state.aiModule.detectRisks(item.canvas));
    item.facesChecked = true;
    // Se conservan otras sugerencias (zona de trabajo) y se sustituyen las de caras
    item.suggestions = [
      ...(item.suggestions ?? []).filter((suggestion) => suggestion.type !== "risk"),
      ...detections.map((detection) => ({ ...detection, type: "risk" }))
    ];
    if (state.items[state.currentIndex] === item) {
      state.currentSuggestions = item.suggestions;
      editor.setSuggestions(state.currentSuggestions);
      renderAiFindings();
    }
  } catch (error) {
    console.warn(error);
  } finally {
    item.facesChecking = false;
    updateFaceBar();
  }
}

function currentFaces() {
  return state.currentSuggestions.filter((suggestion) => suggestion.type === "risk");
}

function updateFaceBar() {
  const item = state.items[state.currentIndex];
  const faces = currentFaces();
  pixelateFacesButton.hidden = faces.length === 0;
  faceBar.classList.toggle("has-faces", faces.length > 0);
  if (!item || (!item.facesChecking && !item.facesChecked && faces.length === 0)) {
    faceBar.hidden = true;
    return;
  }
  faceBar.hidden = false;
  if (item.facesChecking) {
    faceText.textContent = "Buscando caras en esta foto…";
  } else if (faces.length > 0) {
    faceText.textContent = `${faces.length} cara(s) detectada(s), marcadas en rojo.`;
    pixelateFacesButton.textContent = `${coverStyleSelect.value === "pixel" ? "Pixelar" : "Tapar"} ${faces.length} cara(s)`;
  } else if (item.facesCovered) {
    const verbo = coverStyleSelect.value === "pixel" ? "pixelada(s)" : "tapada(s)";
    faceText.textContent = `${item.facesCovered} cara(s) ${verbo}. No se detectan más; revisa igualmente la foto.`;
  } else {
    faceText.textContent = "No se han detectado caras. Revisa igualmente la foto: el detector puede fallar.";
  }
}

// Descarta detecciones sobre zonas ya tapadas: un bloque pixelado puede parecer una cara
// y provocaría un bucle de "pixelar" sin fin
function withoutCovered(item, detections) {
  const covered = item.covered?.size === `${item.canvas.width}x${item.canvas.height}` ? item.covered.boxes : [];
  return detections.filter((detection) => !covered.some((box) => overlapRatio(detection.box, box) > 0.5));
}

function overlapRatio(inner, outer) {
  const width = Math.min(inner.x + inner.width, outer.x + outer.width) - Math.max(inner.x, outer.x);
  const height = Math.min(inner.y + inner.height, outer.y + outer.height) - Math.max(inner.y, outer.y);
  return width > 0 && height > 0 ? (width * height) / (inner.width * inner.height) : 0;
}

// Tras pixelar o deshacer se vuelve a buscar: al tapar unas caras pueden aflorar otras que estaban solapadas
function rescanFaces(item) {
  item.facesChecked = false;
  autoDetectFaces(item);
}

function pixelateDetectedFaces() {
  const item = state.items[state.currentIndex];
  const faces = currentFaces();
  if (!item || faces.length === 0) return;
  const boxes = faces.map((face) => face.box);
  if (editor.applyCoverBoxes(boxes)) {
    item.facesCovered = (item.facesCovered ?? 0) + faces.length;
    const size = `${item.canvas.width}x${item.canvas.height}`;
    item.covered = { size, boxes: [...(item.covered?.size === size ? item.covered.boxes : []), ...boxes] };
    item.suggestions = (item.suggestions ?? []).filter((suggestion) => suggestion.type !== "risk");
    state.currentSuggestions = item.suggestions;
    editor.setSuggestions(state.currentSuggestions);
    renderAiFindings();
    afterEdit();
    rescanFaces(item);
  }
}

function afterEdit() {
  // Cualquier cambio obliga a volver a confirmar la revisión
  if (!state.items[state.currentIndex]?.exported) confirmCheck.checked = false;
  renderThumbs();
  updateReviewControls();
  updateFaceBar();
}

function selectImage(index) {
  const item = state.items[index];
  if (!item) {
    emptyState.hidden = false;
    updateReviewControls();
    return;
  }
  state.currentIndex = index;
  state.currentSuggestions = item.suggestions ?? [];
  editor.loadItem(item);
  editor.setSuggestions(state.currentSuggestions);
  emptyState.hidden = true;
  // Cada foto empieza sin confirmar: la confirmación nunca pasa de una foto a otra
  confirmCheck.checked = Boolean(item.exported);
  renderThumbs();
  renderAiFindings();
  updateReviewControls();
  updateFaceBar();
  autoDetectFaces(item);
  setStatus(
    item.exported
      ? `Foto ${index + 1}: revisada.`
      : `Foto ${index + 1}: aísla el trabajo o tapa los datos personales y confirma la revisión.`
  );
}

function updateReviewControls() {
  const item = state.items[state.currentIndex];
  const reviewed = Boolean(item?.exported);
  confirmCheck.disabled = !item || reviewed;
  if (reviewed) confirmCheck.checked = true;
  markReviewedButton.disabled = !item || reviewed || !confirmCheck.checked;
  markReviewedButton.textContent = reviewed ? "Revisada ✓" : "Revisada, siguiente";
  removeButton.disabled = !item;
  updateSaveControls();
}

async function markReviewed() {
  const item = state.items[state.currentIndex];
  if (!item || !confirmCheck.checked) return;
  markReviewedButton.disabled = true;
  confirmCheck.disabled = true;
  // La imagen limpia se prepara ahora para que Compartir funcione al instante después
  item.exported = await exportCleanImage(item.canvas, formatSelect.value);
  item.dirty = false;

  const next = findNextPending(state.currentIndex);
  if (next === -1) {
    renderThumbs();
    updateReviewControls();
    setStatus("Todas las fotos están revisadas. Ya puedes guardar el lote.");
    saveBatchButton.focus();
  } else {
    selectImage(next);
  }
}

function findNextPending(from) {
  for (let offset = 1; offset <= state.items.length; offset++) {
    const index = (from + offset) % state.items.length;
    if (!state.items[index].exported) return index;
  }
  return -1;
}

function removeCurrent() {
  const item = state.items[state.currentIndex];
  if (!item) return;
  if (!window.confirm("¿Quitar esta foto del lote? Se borra de la memoria de la app.")) return;
  if (item.exported?.url) URL.revokeObjectURL(item.exported.url);
  state.items.splice(state.currentIndex, 1);
  updateStepTabs();
  if (state.items.length === 0) {
    goToStep(2);
    return;
  }
  selectImage(Math.min(state.currentIndex, state.items.length - 1));
}

function itemStatus(item) {
  if (!item.exported) return "pending";
  if (item.saved?.exported === item.exported) return "saved";
  return "reviewed";
}

function updateSaveControls() {
  const total = state.items.length;
  const reviewed = state.items.filter((item) => item.exported).length;
  const toSave = state.items.filter((item) => itemStatus(item) === "reviewed").length;
  const pending = total - reviewed;
  reviewCount.textContent = `${reviewed}/${total}`;

  const verbo = { carpeta: "Guardar", compartir: "Compartir", descarga: "Descargar" }[state.destino];
  saveBatchButton.textContent = toSave > 0 ? `${verbo} ${toSave} foto(s)` : verbo;
  saveBatchButton.disabled = toSave === 0;

  const hints = [];
  if (pending > 0) hints.push(`${pending} foto(s) sin revisar no se guardarán.`);
  if (state.destino === "carpeta") {
    hints.push(state.carpeta ? `Destino: carpeta ${nombreCarpeta()}.` : "Al guardar te pedirá la carpeta o USB.");
  } else if (state.destino === "compartir") {
    hints.push("Elige Guardar en Archivos, tu USB, Drive u OneDrive en el menú Compartir.");
  }
  hints.push("Se añade un registro CSV sin datos personales.");
  saveHint.textContent = hints.join(" ");
}

async function saveBatch() {
  const items = state.items.filter((item) => itemStatus(item) === "reviewed");
  if (items.length === 0) return;
  saveBatchButton.disabled = true;
  try {
    if (state.destino === "carpeta") {
      await saveToFolder(items);
    } else if (state.destino === "compartir") {
      await shareItems(items);
    } else {
      await downloadItems(items);
    }
  } finally {
    renderThumbs();
    updateReviewControls();
  }
}

async function saveToFolder(items) {
  if (!state.carpeta && !(await chooseFolder())) {
    setStatus("No se ha elegido carpeta. No se ha guardado nada.");
    return;
  }
  const carpeta = state.carpeta;
  const siguientes = {};
  const filas = [];
  let guardadas = 0;
  try {
    // Necesario con carpetas recordadas o si el permiso caducó (debe ir justo tras el clic)
    await asegurarPermiso(carpeta);
    state.carpetaRecordada = false;
    for (const item of items) {
      const extension = extensionFor(item.exported.mimeType);
      // Si esta foto ya se guardó aquí, se reemplaza su propio archivo (no se duplica)
      const reutilizar =
        item.saved?.carpeta === carpeta && item.saved.name.endsWith(`.${extension}`) ? item.saved.name : null;
      let nombre = reutilizar;
      if (!nombre) {
        const prefijo = prefijoEvidencia(item.contexto);
        siguientes[prefijo] ??= await siguienteNumeroEnCarpeta(carpeta, prefijo);
        nombre = nombreEvidencia(prefijo, siguientes[prefijo]++, item.exported.mimeType);
      }
      const final = await guardarEnCarpeta(carpeta, item.exported.blob, nombre, { overwrite: Boolean(reutilizar) });
      if (!reutilizar) filas.push(filaRegistro(item.contexto, final));
      item.saved = { name: final, exported: item.exported, carpeta };
      guardadas++;
    }
    if (filas.length > 0) {
      await anadirAlRegistroEnCarpeta(carpeta, REGISTRO_NOMBRE, REGISTRO_CABECERA, filas);
    }
    setStatus(`${guardadas} foto(s) guardada(s) en la carpeta ${nombreCarpeta()}, con su registro ${REGISTRO_NOMBRE}.`);
  } catch (error) {
    console.warn(error);
    setStatus(
      `Se guardaron ${guardadas} de ${items.length}. Falló la escritura (¿USB retirado o permiso denegado?). ` +
        "Vuelve a elegir la carpeta en el paso 1 y pulsa Guardar otra vez."
    );
  }
}

// Asigna nombre a las fotos que aún no lo tienen (numeración dentro de esta sesión)
function namesForSession(items) {
  return items.map((item) => {
    const extension = extensionFor(item.exported.mimeType);
    if (item.saved?.name?.endsWith(`.${extension}`) && !item.saved.carpeta) {
      return { item, name: item.saved.name, nuevo: false };
    }
    const prefijo = prefijoEvidencia(item.contexto);
    state.contadores[prefijo] = (state.contadores[prefijo] ?? 0) + 1;
    return { item, name: nombreEvidencia(prefijo, state.contadores[prefijo], item.exported.mimeType), nuevo: true };
  });
}

function csvFor(entries) {
  return registroCompleto(entries.map(({ item, name }) => filaRegistro(item.contexto, name)));
}

async function shareItems(items) {
  const entries = namesForSession(items);
  const files = entries.map(({ item, name }) => new File([item.exported.blob], name, { type: item.exported.mimeType }));
  const csv = new File([csvFor(entries)], `registro_${todayStamp()}.csv`, { type: "text/csv" });
  try {
    const { csvCompartido } = await compartirArchivos(files, csv);
    entries.forEach(({ item, name }) => (item.saved = { name, exported: item.exported, carpeta: null }));
    setStatus(
      `${files.length} foto(s) enviadas al menú Compartir.` +
        (csvCompartido ? " Incluye el registro CSV." : " Este dispositivo no permite compartir el CSV.")
    );
  } catch (error) {
    // Si se cancela, los números asignados se descartan para no dejar huecos
    entries.filter((entry) => entry.nuevo).forEach(({ item }) => (state.contadores[prefijoEvidencia(item.contexto)] -= 1));
    if (error.name === "AbortError") {
      setStatus("Compartir cancelado. No se ha guardado nada.");
    } else {
      console.warn(error);
      setStatus("No se pudo abrir el menú Compartir. Prueba con Descargar en el paso 1.");
    }
  }
}

async function downloadItems(items) {
  const entries = namesForSession(items);
  const files = entries.map(({ item, name }) => ({ name, blob: item.exported.blob }));
  if (files.length > 1) {
    files.push({ name: REGISTRO_NOMBRE, blob: new Blob([csvFor(entries)], { type: "text/csv" }) });
  }
  try {
    const { zip } = await descargarLote(files, `evidencias_${todayStamp()}.zip`);
    entries.forEach(({ item, name }) => (item.saved = { name, exported: item.exported, carpeta: null }));
    setStatus(zip ? `ZIP descargado con ${entries.length} foto(s) y el registro CSV.` : `${entries[0].name} descargada.`);
  } catch (error) {
    console.warn(error);
    setStatus("No se pudo generar la descarga. Recarga la app con conexión una vez e inténtalo de nuevo.");
  }
}

function extensionFor(mimeType) {
  return mimeType === "image/jpeg" ? "jpg" : "png";
}

// ===== Miniaturas del lote (pasos 2 y 3) =====

function renderThumbs() {
  batchCount.textContent = String(state.items.length);
  toReviewButton.disabled = state.items.length === 0;
  toReviewButton.textContent = state.items.length ? `Revisar el lote (${state.items.length})` : "Revisar el lote";
  renderStrip(captureStrip, false);
  renderStrip(imageList, true);
  updateSaveControls();
}

function renderStrip(list, selectable) {
  list.innerHTML = "";
  const etiquetas = { pending: "Sin revisar", reviewed: "Revisada", saved: "Guardada" };
  state.items.forEach((item, index) => {
    const entry = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    const status = itemStatus(item);
    button.className = `thumb is-${status}${selectable && index === state.currentIndex ? " is-current" : ""}`;
    button.setAttribute("aria-label", `Foto ${index + 1}: ${etiquetas[status]}`);
    button.append(makeThumbCanvas(item.canvas));
    const label = document.createElement("span");
    label.className = "thumb-state";
    label.textContent = `${index + 1} · ${etiquetas[status]}`;
    button.append(label);
    button.addEventListener("click", () => {
      if (state.step !== 3) goToStep(3);
      selectImage(index);
    });
    entry.append(button);
    list.append(entry);
  });
}

function makeThumbCanvas(source) {
  const thumb = document.createElement("canvas");
  const scale = 160 / Math.max(source.width, source.height);
  thumb.width = Math.max(1, Math.round(source.width * scale));
  thumb.height = Math.max(1, Math.round(source.height * scale));
  thumb.getContext("2d").drawImage(source, 0, 0, thumb.width, thumb.height);
  thumb.style.width = "100%";
  thumb.style.aspectRatio = "4 / 3";
  thumb.style.objectFit = "cover";
  thumb.style.maxHeight = "none";
  return thumb;
}

// ===== IA local (opcional) =====

async function enableAi() {
  if (state.aiReady) {
    setAiProgress({ phase: "ready", percent: 100, message: "Detector de caras listo.", detail: "Funciona sin conexión en este dispositivo.", state: "done" });
    return;
  }

  try {
    enableAiButton.disabled = true;
    setAiProgress({
      phase: "check",
      percent: 4,
      message: "Comprobando si el detector puede descargarse en este dispositivo.",
      detail: "La primera activación requiere conexión; después se intentará usar la caché local."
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
      message: `Preparando ${info.id}.`,
      detail: `Descarga desde este mismo servidor: unos ${info.estimatedDownloadMb} MB, solo la primera vez.`
    });
    await state.aiModule.loadDetector((progress) => reportAiProgress(progress));
    state.aiReady = true;
    setAiProgress({
      phase: "ready",
      percent: 100,
      message: "Detector de caras listo.",
      detail: "Queda guardado en el dispositivo para usarlo sin conexión.",
      state: "done"
    });
    setStatus("Detector de caras preparado. Las imágenes siguen sin salir del dispositivo.");
  } catch (error) {
    console.warn(error);
    // Sin red y sin el detector guardado: el aviso de siempre para la primera descarga
    const sinRed = navigator.onLine === false;
    setAiProgress({
      phase: "download",
      percent: 100,
      message: sinRed ? "No hay conexión para la primera descarga del detector." : "No se pudo preparar el detector de caras.",
      detail: sinRed
        ? "El detector aún no está guardado en este dispositivo. Tapa las caras a mano con Tapar zona, o conéctate una vez para descargarlo."
        : "Revisa conexión, espacio disponible o compatibilidad del navegador. Puedes seguir con la edición manual.",
      state: "error"
    });
    setStatus(sinRed ? "La IA local no parece viable ahora mismo." : "Detector de caras no disponible aquí. Tapa las caras manualmente con Tapar zona.");
  } finally {
    enableAiButton.disabled = false;
  }
}

async function detectCurrentRisks() {
  const item = state.items[state.currentIndex];
  if (!item) return;
  await ensureAiReady();
  if (!state.aiReady) return;

  setAiProgress({ phase: "ready", percent: 100, message: "Buscando caras en este dispositivo.", detail: "La foto no sale del dispositivo." });
  let detections;
  try {
    detections = withoutCovered(item, await state.aiModule.detectRisks(item.canvas, (progress) => reportAiProgress(progress)));
  } catch (error) {
    console.warn(error);
    setAiProgress({ phase: "ready", percent: 100, message: "No se pudo analizar la imagen.", detail: "Puedes seguir tapando o aislando zonas manualmente.", state: "error" });
    return;
  }
  item.facesChecked = true;
  state.currentSuggestions = detections.map((detection) => ({ ...detection, type: "risk" }));
  item.suggestions = state.currentSuggestions;
  editor.setSuggestions(state.currentSuggestions);
  renderAiFindings();
  updateFaceBar();
  setAiProgress({
    phase: "ready",
    percent: 100,
    message: detections.length ? `${detections.length} cara(s) detectada(s).` : "No se detectaron caras.",
    detail: "Revisa siempre visualmente antes de guardar."
  });
}

async function suggestCurrentWork() {
  const item = state.items[state.currentIndex];
  if (!item) return;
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
    editor.setSuggestions([]);
    renderAiFindings();
    afterEdit();
  }
}

async function runBatchPreselection() {
  if (state.items.length === 0) return;
  await ensureAiReady();
  if (!state.aiReady) return;

  let changed = 0;
  for (let index = 0; index < state.items.length; index++) {
    const item = state.items[index];
    setAiProgress({
      phase: "ready",
      percent: Math.round((index / state.items.length) * 100),
      message: `Buscando caras ${index + 1}/${state.items.length}`,
      detail: "Análisis local en lote."
    });
    let detections = [];
    try {
      detections = withoutCovered(item, await state.aiModule.detectRisks(item.canvas, (progress) => reportAiProgress(progress)));
    } catch (error) {
      // Si una imagen falla, el lote continúa con la siguiente
      console.warn(error);
    }
    item.facesChecked = true;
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
    message: `Lote revisado: ${changed}/${state.items.length} foto(s) con sugerencias.`,
    detail: "Revisa cada foto antes de guardar."
  });
}

async function ensureAiReady() {
  if (!state.aiReady) {
    await enableAi();
  }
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
    const label = suggestion.type === "work" ? "Trabajo" : "Cara";
    item.textContent = `${label}: ${suggestion.label}${suggestion.score ? ` (${Math.round(suggestion.score * 100)}%)` : ""}`;
    aiFindings.append(item);
  });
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

function setAiProgress({ phase, percent, message, detail = "", state: progressState = "active" }) {
  if (message) {
    aiStatus.textContent = message;
  }
  aiProgressLabel.textContent = detail || "Trabajando en local.";

  const normalized = Number.isFinite(percent) ? Math.max(0, Math.min(100, percent)) : null;
  if (normalized !== null) {
    aiProgressBar.style.width = `${normalized}%`;
    aiProgressWrap.setAttribute("aria-valuenow", String(Math.round(normalized)));
  }

  aiProgressWrap.classList.toggle("is-active", progressState === "active");
  aiProgressWrap.classList.toggle("is-error", progressState === "error");
  updateAiSteps(phase, progressState);
}

function updateAiSteps(phase, progressState) {
  const order = ["check", "download", "cache", "ready"];
  const currentIndex = Math.max(0, order.indexOf(phase));
  aiStepList.querySelectorAll("li").forEach((item) => {
    const index = order.indexOf(item.dataset.step);
    item.classList.toggle("is-current", index === currentIndex && progressState !== "done" && progressState !== "error");
    item.classList.toggle("is-done", index < currentIndex || progressState === "done");
    item.classList.toggle("is-error", index === currentIndex && progressState === "error");
  });
}

async function checkAiDownloadReadiness() {
  if (navigator.onLine === false) {
    // Sin red no se descarta: si el detector ya se usó aquí, el service worker lo tiene
    // guardado y carga igual. Si no lo tiene, la carga falla y enableAi() da el aviso.
    return {
      ok: true,
      message: "Sin conexión: se intentará con el detector guardado en este dispositivo.",
      detail: "Si nunca se ha usado aquí, hará falta conexión la primera vez."
    };
  }

  if (!("storage" in navigator) || !navigator.storage.estimate) {
    return {
      ok: true,
      message: "El navegador no permite estimar el espacio, se intentará la descarga.",
      detail: "Si falla, vuelve a intentarlo con conexión estable y espacio libre."
    };
  }

  const estimate = await navigator.storage.estimate();
  const available = (estimate.quota ?? 0) - (estimate.usage ?? 0);
  const recommended = 40 * 1024 * 1024;
  if (available > 0 && available < recommended) {
    return {
      ok: false,
      message: "Parece que hay poco espacio de caché para el detector.",
      detail: `Disponible aproximado: ${Math.round(available / 1024 / 1024)} MB. Recomendado: 40 MB o más.`
    };
  }

  return {
    ok: true,
    message: "Conexión y espacio local parecen adecuados.",
    detail: available > 0 ? `Disponible aproximado para caché: ${Math.round(available / 1024 / 1024)} MB.` : "El navegador no informa del espacio libre exacto."
  };
}

// ===== Utilidades =====

function setStatus(message) {
  statusMessage.textContent = message;
}

function setCameraStatus(message) {
  cameraStatus.textContent = message;
}

function isSupportedImage(file) {
  return /image\/(jpeg|jpg|png|heic|heif)/i.test(file.type) || /\.(jpe?g|png|heic|heif)$/i.test(file.name);
}

function isHeicFile(file) {
  return /image\/hei[cf]/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
}

// Aviso al cerrar si quedan fotos sin guardar (viven solo en memoria)
window.addEventListener("beforeunload", (event) => {
  stopCamera();
  if (state.items.some((item) => itemStatus(item) !== "saved")) {
    event.preventDefault();
    event.returnValue = "";
  }
});

iniciarPie();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch((error) => {
      console.warn("No se pudo registrar el service worker.", error);
    });
  });
}

import { enderezar, ordenarEsquinas } from "./perspectiva.js";

const COVER_COLOR = "#8f8f8f";
// Bloques que caben en el lado LARGO de la zona al pixelar. Antes eran 7 en el lado
// corto: una línea de texto quedaba en decenas de bloques diminutos y el nombre se leía.
// Con 4 en el lado largo, una línea queda en una sola fila de 4 bloques y una cara en 4x4.
const PIXEL_BLOCKS = 4;
// Lado mínimo de un bloque, en píxeles de la foto: las zonas muy pequeñas salen aún más gruesas
const PIXEL_BLOCK_MIN = 12;

export class CanvasEditor {
  constructor(canvas, onStatus) {
    this.canvas = canvas;
    this.context = canvas.getContext("2d", { willReadFrequently: true });
    this.onStatus = onStatus;
    this.item = null;
    this.mode = "isolate";
    this.shape = "polygon";
    this.outside = "white";
    this.coverStyle = "pixel"; // "pixel" (pixelado) o "gris" (bloque sólido)
    this.points = [];
    this.rect = null;
    this.suggestions = [];
    this.dragStart = null;
    this.pointerDown = false;

    this.canvas.addEventListener("pointerdown", this.handlePointerDown.bind(this));
    this.canvas.addEventListener("pointermove", this.handlePointerMove.bind(this));
    this.canvas.addEventListener("pointerup", this.handlePointerUp.bind(this));
    this.canvas.addEventListener("pointercancel", this.cancelPointer.bind(this));
    this.canvas.addEventListener("dblclick", () => this.closeSelection());
  }

  loadItem(item) {
    this.item = item;
    this.points = [];
    this.rect = null;
    this.dragStart = null;
    this.syncSize();
  }

  // El canvas visible adopta el tamaño de la imagen (cambia al enderezar o deshacer)
  syncSize() {
    this.canvas.width = this.item.canvas.width;
    this.canvas.height = this.item.canvas.height;
    this.render();
  }

  // En "enderezar" siempre se trabaja con 4 puntos, sea cual sea la forma elegida
  activeShape() {
    return this.mode === "straighten" ? "polygon" : this.shape;
  }

  setSuggestions(suggestions) {
    this.suggestions = suggestions ?? [];
    this.render();
  }

  setRectSelection(rect) {
    this.shape = "rectangle";
    this.points = [];
    this.rect = rect;
    this.render();
  }

  setMode(mode) {
    this.mode = mode;
    this.clearSelection();
  }

  setShape(shape) {
    this.shape = shape;
    this.clearSelection();
  }

  setOutside(outside) {
    this.outside = outside;
  }

  setCoverStyle(style) {
    this.coverStyle = style;
  }

  clearSelection() {
    this.points = [];
    this.rect = null;
    this.dragStart = null;
    this.render();
  }

  undo() {
    if (!this.item || this.item.history.length === 0) {
      this.onStatus("No hay cambios para deshacer.");
      return;
    }

    const previous = this.item.history.pop();
    // Si el cambio deshecho alteró el tamaño (enderezar), se recupera el tamaño anterior
    if (previous.width !== this.item.canvas.width || previous.height !== this.item.canvas.height) {
      this.item.canvas.width = previous.width;
      this.item.canvas.height = previous.height;
    }
    this.item.context.putImageData(previous, 0, 0);
    this.syncSize();
    // Deshacer también invalida la revisión hecha sobre la versión anterior
    this.markDirty();
    this.clearSelection();
    this.onStatus("Ultimo cambio deshecho.");
  }

  closeSelection() {
    if (!this.item) {
      this.onStatus("Carga una imagen antes de seleccionar.");
      return false;
    }

    if (this.mode === "straighten" && this.points.length !== 4) {
      this.onStatus("Toca las 4 esquinas de la hoja antes de aplicar.");
      return false;
    }

    if (this.activeShape() === "polygon" && this.points.length < 3) {
      this.onStatus("Anade al menos tres puntos para cerrar la seleccion libre.");
      return false;
    }

    if (this.activeShape() === "rectangle" && !this.rect) {
      this.onStatus("Dibuja un rectangulo antes de cerrar la seleccion.");
      return false;
    }

    try {
      this.applySelection();
    } catch (error) {
      console.warn(error);
      this.item.history.pop();
      this.onStatus("No se pudo aplicar: revisa que las esquinas formen la hoja.");
      return false;
    }
    this.clearSelection();
    this.onStatus(
      {
        isolate: "Trabajo aislado. Revisa el resultado.",
        cover: "Zona tapada. Revisa el resultado.",
        straighten: "Hoja enderezada. Revisa el resultado."
      }[this.mode]
    );
    return true;
  }

  getCleanCanvas() {
    return this.item?.canvas ?? null;
  }

  handlePointerDown(event) {
    if (!this.item) {
      return;
    }
    event.preventDefault();
    this.canvas.setPointerCapture(event.pointerId);
    const point = this.getCanvasPoint(event);
    this.pointerDown = true;

    if (this.activeShape() === "rectangle") {
      this.dragStart = point;
      this.rect = { x: point.x, y: point.y, width: 0, height: 0 };
      this.render();
      return;
    }

    if (this.mode === "straighten") {
      if (this.points.length < 4) {
        this.points.push(point);
      } else {
        // Con 4 esquinas puestas, tocar cerca de una la recoloca
        this.points[nearestIndex(this.points, point)] = point;
      }
      this.render();
      this.onStatus(
        this.points.length < 4
          ? `Esquina ${this.points.length} de 4 marcada.`
          : "4 esquinas marcadas. Toca cerca de una para ajustarla o pulsa Aplicar."
      );
      return;
    }

    this.points.push(point);
    this.render();
    this.onStatus("Punto añadido. Pulsa Aplicar selección cuando hayas rodeado la zona.");
  }

  handlePointerMove(event) {
    if (!this.item || !this.pointerDown || this.activeShape() !== "rectangle" || !this.dragStart) {
      return;
    }
    event.preventDefault();
    const point = this.getCanvasPoint(event);
    this.rect = normalizeRect(this.dragStart, point);
    this.render();
  }

  handlePointerUp(event) {
    if (this.activeShape() === "rectangle" && this.rect && Math.abs(this.rect.width) > 4 && Math.abs(this.rect.height) > 4) {
      this.onStatus("Rectangulo preparado. Usa Cerrar seleccion para aplicar.");
    }
    this.cancelPointer(event);
  }

  cancelPointer(event) {
    this.pointerDown = false;
    if (event?.pointerId !== undefined && this.canvas.hasPointerCapture(event.pointerId)) {
      this.canvas.releasePointerCapture(event.pointerId);
    }
  }

  getCanvasPoint(event) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * this.canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * this.canvas.height
    };
  }

  saveHistory() {
    if (!this.item) {
      return;
    }
    if (this.item.history.length > 12) {
      this.item.history.shift();
    }
    this.item.history.push(this.item.context.getImageData(0, 0, this.item.canvas.width, this.item.canvas.height));
  }

  applySelection() {
    this.saveHistory();

    if (this.mode === "isolate") {
      this.applyIsolate();
    } else if (this.mode === "straighten") {
      this.applyStraighten();
    } else {
      this.applyCover();
    }

    this.markDirty();
  }

  applyCoverBoxes(boxes) {
    if (!this.item || boxes.length === 0) {
      this.onStatus("No hay sugerencias para tapar.");
      return false;
    }

    this.saveHistory();
    boxes.forEach((box) => {
      const clamped = clampBox(box, this.item.canvas);
      this.coverArea(clamped, (context) => {
        context.beginPath();
        context.rect(clamped.x, clamped.y, clamped.width, clamped.height);
      });
    });
    this.markDirty();
    this.setSuggestions([]);
    this.onStatus(`${boxes.length} zona(s) ${this.coverStyle === "pixel" ? "pixelada(s)" : "tapada(s)"}. Revisa el resultado.`);
    return true;
  }

  applyIsolateRect(rect) {
    if (!this.item || !rect) {
      this.onStatus("No hay zona de trabajo sugerida.");
      return false;
    }

    this.saveHistory();
    const previousShape = this.shape;
    const previousRect = this.rect;
    this.shape = "rectangle";
    this.rect = rect;
    this.applyIsolate();
    this.shape = previousShape;
    this.rect = previousRect;
    this.markDirty();
    this.setSuggestions([]);
    this.onStatus("Zona de trabajo aislada. Revisa el resultado.");
    return true;
  }

  markDirty() {
    this.item.dirty = true;
    if (this.item.exported?.url) {
      URL.revokeObjectURL(this.item.exported.url);
    }
    this.item.exported = null;
  }

  applyIsolate() {
    const { canvas, context } = this.item;
    const result = document.createElement("canvas");
    result.width = canvas.width;
    result.height = canvas.height;
    const resultContext = result.getContext("2d");

    if (this.outside === "white") {
      resultContext.fillStyle = "#ffffff";
      resultContext.fillRect(0, 0, result.width, result.height);
    }

    resultContext.save();
    this.drawSelectionPath(resultContext);
    resultContext.clip();
    resultContext.drawImage(canvas, 0, 0);
    resultContext.restore();
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(result, 0, 0);
  }

  applyCover() {
    this.coverArea(clampBox(this.selectionBounds(), this.item.canvas), (context) => this.drawSelectionPath(context));
  }

  // Tapa una zona (definida por su contorno) con pixelado o con gris sólido
  coverArea(bounds, tracePath) {
    const { canvas, context } = this.item;
    if (bounds.width < 1 || bounds.height < 1) return;
    context.save();
    tracePath(context);
    context.clip();
    if (this.coverStyle === "pixel") {
      // Se reduce la zona a unos pocos bloques (media de color) y se amplía sin suavizar
      const block = Math.max(PIXEL_BLOCK_MIN, Math.ceil(Math.max(bounds.width, bounds.height) / PIXEL_BLOCKS));
      const small = document.createElement("canvas");
      small.width = Math.max(1, Math.round(bounds.width / block));
      small.height = Math.max(1, Math.round(bounds.height / block));
      const smallContext = small.getContext("2d");
      smallContext.imageSmoothingQuality = "high";
      smallContext.drawImage(canvas, bounds.x, bounds.y, bounds.width, bounds.height, 0, 0, small.width, small.height);
      context.imageSmoothingEnabled = false;
      context.drawImage(small, 0, 0, small.width, small.height, bounds.x, bounds.y, bounds.width, bounds.height);
    } else {
      context.fillStyle = COVER_COLOR;
      context.fill();
    }
    context.restore();
  }

  // Sustituye la imagen por la hoja enderezada (cambia el tamaño de la imagen)
  applyStraighten() {
    const result = enderezar(this.item.canvas, this.points);
    this.item.canvas.width = result.width;
    this.item.canvas.height = result.height;
    this.item.context.drawImage(result, 0, 0);
    this.syncSize();
  }

  selectionBounds() {
    if (this.activeShape() === "rectangle" && this.rect) {
      return { ...this.rect };
    }
    const xs = this.points.map((point) => point.x);
    const ys = this.points.map((point) => point.y);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
  }

  drawSelectionPath(context) {
    context.beginPath();
    if (this.activeShape() === "rectangle" && this.rect) {
      context.rect(this.rect.x, this.rect.y, this.rect.width, this.rect.height);
      return;
    }

    // En enderezar, las esquinas se unen en orden aunque se hayan tocado desordenadas
    const points = this.mode === "straighten" && this.points.length === 4 ? ordenarEsquinas(this.points) : this.points;
    points.forEach((point, index) => {
      if (index === 0) {
        context.moveTo(point.x, point.y);
      } else {
        context.lineTo(point.x, point.y);
      }
    });
    context.closePath();
  }

  render() {
    if (!this.item) {
      this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);
      return;
    }

    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.context.drawImage(this.item.canvas, 0, 0);
    this.drawSuggestions();
    this.drawOverlay();
  }

  drawSuggestions() {
    if (this.suggestions.length === 0) {
      return;
    }

    this.context.save();
    this.context.lineWidth = Math.max(2, Math.round(Math.min(this.canvas.width, this.canvas.height) * 0.004));
    this.context.font = `${Math.max(16, this.context.lineWidth * 5)}px system-ui, sans-serif`;
    this.suggestions.forEach((suggestion) => {
      const box = suggestion.box ?? suggestion;
      const isWork = suggestion.type === "work";
      this.context.strokeStyle = isWork ? "#4f7f58" : "#9e2a2b";
      this.context.fillStyle = isWork ? "rgba(79, 127, 88, 0.14)" : "rgba(158, 42, 43, 0.13)";
      this.context.fillRect(box.x, box.y, box.width, box.height);
      this.context.strokeRect(box.x, box.y, box.width, box.height);
      const label = suggestion.label ? `${suggestion.label}${suggestion.score ? ` ${Math.round(suggestion.score * 100)}%` : ""}` : "";
      if (label) {
        this.context.fillStyle = isWork ? "#2f5d38" : "#7b1e20";
        this.context.fillText(label, box.x + 6, Math.max(18, box.y - 8));
      }
    });
    this.context.restore();
  }

  drawOverlay() {
    const hasPolygon = this.activeShape() === "polygon" && this.points.length > 0;
    const hasRect = this.activeShape() === "rectangle" && this.rect;
    if (!hasPolygon && !hasRect) {
      return;
    }

    this.context.save();
    this.context.lineWidth = Math.max(2, Math.round(Math.min(this.canvas.width, this.canvas.height) * 0.004));
    this.context.strokeStyle = "#9e2a2b";
    this.context.fillStyle = "rgba(224, 159, 62, 0.22)";
    this.context.setLineDash([10, 7]);
    this.drawSelectionPath(this.context);
    this.context.fill();
    this.context.stroke();
    this.context.setLineDash([]);

    if (this.activeShape() === "polygon") {
      this.points.forEach((point) => {
        this.context.beginPath();
        this.context.arc(point.x, point.y, this.context.lineWidth * 2.2, 0, Math.PI * 2);
        this.context.fillStyle = "#ffffff";
        this.context.fill();
        this.context.strokeStyle = "#335c67";
        this.context.stroke();
      });
    }
    this.context.restore();
  }
}

function nearestIndex(points, target) {
  let best = 0;
  points.forEach((point, index) => {
    if (Math.hypot(point.x - target.x, point.y - target.y) < Math.hypot(points[best].x - target.x, points[best].y - target.y)) {
      best = index;
    }
  });
  return best;
}

function clampBox(box, canvas) {
  const x = Math.max(0, Math.floor(box.x));
  const y = Math.max(0, Math.floor(box.y));
  return {
    x,
    y,
    width: Math.max(0, Math.min(canvas.width, Math.ceil(box.x + box.width)) - x),
    height: Math.max(0, Math.min(canvas.height, Math.ceil(box.y + box.height)) - y)
  };
}

function normalizeRect(start, end) {
  const x = Math.min(start.x, end.x);
  const y = Math.min(start.y, end.y);
  return {
    x,
    y,
    width: Math.abs(end.x - start.x),
    height: Math.abs(end.y - start.y)
  };
}

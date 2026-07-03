const COVER_COLOR = "#8f8f8f";

export class CanvasEditor {
  constructor(canvas, onStatus) {
    this.canvas = canvas;
    this.context = canvas.getContext("2d", { willReadFrequently: true });
    this.onStatus = onStatus;
    this.item = null;
    this.mode = "isolate";
    this.shape = "polygon";
    this.outside = "white";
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
    this.canvas.width = item.canvas.width;
    this.canvas.height = item.canvas.height;
    this.render();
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
    this.item.context.putImageData(previous, 0, 0);
    this.item.dirty = true;
    this.clearSelection();
    this.onStatus("Ultimo cambio deshecho.");
  }

  closeSelection() {
    if (!this.item) {
      this.onStatus("Carga una imagen antes de seleccionar.");
      return false;
    }

    if (this.shape === "polygon" && this.points.length < 3) {
      this.onStatus("Anade al menos tres puntos para cerrar la seleccion libre.");
      return false;
    }

    if (this.shape === "rectangle" && !this.rect) {
      this.onStatus("Dibuja un rectangulo antes de cerrar la seleccion.");
      return false;
    }

    this.applySelection();
    this.clearSelection();
    this.onStatus(this.mode === "isolate" ? "Trabajo aislado. Revisa el resultado." : "Zona tapada. Revisa el resultado.");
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

    if (this.shape === "rectangle") {
      this.dragStart = point;
      this.rect = { x: point.x, y: point.y, width: 0, height: 0 };
      this.render();
      return;
    }

    this.points.push(point);
    this.render();
    this.onStatus("Punto anadido. Usa Cerrar seleccion para aplicar.");
  }

  handlePointerMove(event) {
    if (!this.item || !this.pointerDown || this.shape !== "rectangle" || !this.dragStart) {
      return;
    }
    event.preventDefault();
    const point = this.getCanvasPoint(event);
    this.rect = normalizeRect(this.dragStart, point);
    this.render();
  }

  handlePointerUp(event) {
    if (this.shape === "rectangle" && this.rect && Math.abs(this.rect.width) > 4 && Math.abs(this.rect.height) > 4) {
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
    const { context } = this.item;
    context.save();
    context.fillStyle = COVER_COLOR;
    boxes.forEach((box) => context.fillRect(box.x, box.y, box.width, box.height));
    context.restore();
    this.markDirty();
    this.setSuggestions([]);
    this.onStatus(`${boxes.length} zona(s) sugerida(s) tapada(s). Revisa el resultado.`);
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
    const { context } = this.item;
    context.save();
    this.drawSelectionPath(context);
    context.fillStyle = COVER_COLOR;
    context.fill();
    context.restore();
  }

  drawSelectionPath(context) {
    context.beginPath();
    if (this.shape === "rectangle" && this.rect) {
      context.rect(this.rect.x, this.rect.y, this.rect.width, this.rect.height);
      return;
    }

    this.points.forEach((point, index) => {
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
    const hasPolygon = this.shape === "polygon" && this.points.length > 0;
    const hasRect = this.shape === "rectangle" && this.rect;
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

    if (this.shape === "polygon") {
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

// Enderezar una hoja fotografiada en ángulo (corrección de perspectiva), sin librerías.
// Se marcan 4 esquinas y se proyectan sobre un rectángulo con una homografía.

const LADO_MAXIMO = 4000; // límite de tamaño de salida para no agotar memoria en tablets

// Ordena 4 puntos como [arriba-izq, arriba-der, abajo-der, abajo-izq], sin importar el orden de toque
export function ordenarEsquinas(puntos) {
  const cx = puntos.reduce((suma, p) => suma + p.x, 0) / puntos.length;
  const cy = puntos.reduce((suma, p) => suma + p.y, 0) / puntos.length;
  // Orden por ángulo alrededor del centro (sentido horario en pantalla)
  const ordenados = [...puntos].sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
  // Empieza por la esquina más cercana a arriba-izquierda
  let inicio = 0;
  ordenados.forEach((p, i) => {
    if (p.x + p.y < ordenados[inicio].x + ordenados[inicio].y) inicio = i;
  });
  return [...ordenados.slice(inicio), ...ordenados.slice(0, inicio)];
}

// Devuelve un canvas nuevo con la hoja enderezada
export function enderezar(origen, esquinas) {
  const [tl, tr, br, bl] = ordenarEsquinas(esquinas);
  let ancho = Math.max(distancia(tl, tr), distancia(bl, br));
  let alto = Math.max(distancia(tl, bl), distancia(tr, br));
  const escala = Math.min(1, LADO_MAXIMO / Math.max(ancho, alto));
  ancho = Math.max(1, Math.round(ancho * escala));
  alto = Math.max(1, Math.round(alto * escala));

  // Homografía destino (rectángulo) → origen (cuadrilátero): para cada píxel de salida, de dónde leer
  const h = homografia(
    [
      { x: 0, y: 0 },
      { x: ancho, y: 0 },
      { x: ancho, y: alto },
      { x: 0, y: alto }
    ],
    [tl, tr, br, bl]
  );

  const src = origen.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, origen.width, origen.height);
  const salida = document.createElement("canvas");
  salida.width = ancho;
  salida.height = alto;
  const ctx = salida.getContext("2d", { willReadFrequently: true });
  const dst = ctx.createImageData(ancho, alto);
  muestrear(src, dst, h);
  ctx.putImageData(dst, 0, 0);
  return salida;
}

// Interpolación bilineal: cada píxel de salida lee su posición proyectada en la foto original
function muestrear(src, dst, h) {
  const { width: sw, height: sh, data: s } = src;
  const { width: dw, height: dh, data: d } = dst;
  let o = 0;
  for (let v = 0; v < dh; v++) {
    for (let u = 0; u < dw; u++) {
      const w = h[6] * u + h[7] * v + 1;
      let x = (h[0] * u + h[1] * v + h[2]) / w;
      let y = (h[3] * u + h[4] * v + h[5]) / w;
      x = Math.min(sw - 1.001, Math.max(0, x));
      y = Math.min(sh - 1.001, Math.max(0, y));
      const x0 = x | 0;
      const y0 = y | 0;
      const fx = x - x0;
      const fy = y - y0;
      const i00 = (y0 * sw + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + sw * 4;
      const i11 = i01 + 4;
      for (let c = 0; c < 4; c++) {
        const arriba = s[i00 + c] + (s[i10 + c] - s[i00 + c]) * fx;
        const abajo = s[i01 + c] + (s[i11 + c] - s[i01 + c]) * fx;
        d[o + c] = arriba + (abajo - arriba) * fy;
      }
      o += 4;
    }
  }
}

// Resuelve los 8 coeficientes de la homografía que lleva los puntos "de" a los puntos "a"
export function homografia(de, a) {
  const m = [];
  const b = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = de[i];
    const { x: X, y: Y } = a[i];
    m.push([x, y, 1, 0, 0, 0, -x * X, -y * X]);
    b.push(X);
    m.push([0, 0, 0, x, y, 1, -x * Y, -y * Y]);
    b.push(Y);
  }
  return resolver(m, b);
}

// Eliminación gaussiana con pivote parcial (sistema 8x8)
function resolver(m, b) {
  const n = b.length;
  for (let col = 0; col < n; col++) {
    let pivote = col;
    for (let fila = col + 1; fila < n; fila++) {
      if (Math.abs(m[fila][col]) > Math.abs(m[pivote][col])) pivote = fila;
    }
    [m[col], m[pivote]] = [m[pivote], m[col]];
    [b[col], b[pivote]] = [b[pivote], b[col]];
    if (Math.abs(m[col][col]) < 1e-12) {
      throw new Error("Las esquinas no forman un cuadrilátero válido.");
    }
    for (let fila = col + 1; fila < n; fila++) {
      const factor = m[fila][col] / m[col][col];
      for (let k = col; k < n; k++) m[fila][k] -= factor * m[col][k];
      b[fila] -= factor * b[col];
    }
  }
  const x = new Array(n).fill(0);
  for (let fila = n - 1; fila >= 0; fila--) {
    let suma = b[fila];
    for (let k = fila + 1; k < n; k++) suma -= m[fila][k] * x[k];
    x[fila] = suma / m[fila][fila];
  }
  return x;
}

function distancia(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

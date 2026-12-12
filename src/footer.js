/*
 * Pie oficial de EDUmind, adaptado a JavaScript sin framework desde @edumind/footer v1.2.1
 * (EDUmindFooter.tsx), igual que en Forxa. La estructura y los textos están en index.html;
 * aquí solo se rellenan el año y la versión y se activa «Actualizar app».
 *
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 *
 * EDUmind® es una marca registrada en España (OEPM), titularidad de Luis Vilela Acuña.
 */
import { version } from "../package.json";

const ETAPA = "Beta";

export function iniciarPie() {
  const pie = document.querySelector(".edumind-footer");
  if (!pie) return;

  pie.querySelector("[data-pie-anio]").textContent = String(new Date().getFullYear());
  const insignia = pie.querySelector("[data-pie-version]");
  insignia.textContent = `v${version} · ${ETAPA}`;
  insignia.title = `Versión técnica: v${version} (${ETAPA})`;

  const actualizar = pie.querySelector("[data-pie-actualizar]");
  if (!("serviceWorker" in navigator)) {
    actualizar.hidden = true;
    return;
  }

  // «Actualizar app»: pide al navegador la versión nueva, la activa y recarga
  let actualizando = false;
  actualizar.addEventListener("click", async (evento) => {
    evento.preventDefault();
    if (actualizando) return;
    actualizando = true;
    actualizar.textContent = "Actualizando...";
    try {
      const registros = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        registros.map(async (registro) => {
          try {
            await registro.update();
          } catch {
            // sin red: se recarga igual
          }
        }),
      );
    } finally {
      const url = new URL(window.location.href);
      url.searchParams.set("app_update", String(Date.now()));
      window.location.replace(url.toString());
    }
  });
}

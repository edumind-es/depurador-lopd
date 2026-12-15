# Política de seguridad

## Cómo informar de un fallo

**No abras un issue público.** Escribe a **contacto@edumind.es** con el asunto `[Seguridad]`.

También puedes usar el aviso privado de GitHub: pestaña **Security → Report a vulnerability** de este repositorio.

Incluye, en la medida en que puedas: qué has encontrado, cómo reproducirlo, qué impacto crees que tiene y en qué versión o URL lo has visto.

## Qué puedes esperar

| | |
|---|---|
| Acuse de recibo | en 72 horas |
| Primera valoración | en 7 días naturales |
| Corrección de fallos graves | lo antes posible, con aviso a quien informó antes de publicarla |

Este proyecto lo mantiene una sola persona compaginándolo con la docencia. Los plazos son compromisos de buena fe, no un SLA contractual. Si un aviso queda sin respuesta, insiste: se habrá perdido, no ignorado.

## Divulgación responsable

Te pedimos que no hagas público el fallo hasta que exista una corrección o hayan pasado 90 días desde el aviso. A cambio, se te acredita en las notas de la versión salvo que prefieras el anonimato.

No hay programa de recompensas: es un proyecto educativo sin financiación.

## Fotos y datos de alumnado

Esta app existe para que las fotos del aula **no salgan del dispositivo**. Cualquier fallo que lo rompa —una imagen sin anonimizar que llega a un servidor, que se queda guardada donde no debe o que conserva sus metadatos— es **prioridad absoluta**. Dilo en la primera línea del correo.

Nunca incluyas fotos ni datos reales de alumnado en el aviso, ni siquiera como prueba del fallo: descríbelo, no lo adjuntes.

## Alcance

Este repositorio es una *release saneada*: no incluye la configuración del servidor de producción (cam.edumind.es). La carpeta `deploy/` solo trae la configuración del contenedor.

Si despliegas un fork, sírvelo siempre por HTTPS y conserva las cabeceras de `deploy/security-headers.conf`: la política `connect-src 'self'` es la que impide en el navegador cualquier conexión a otros servidores.

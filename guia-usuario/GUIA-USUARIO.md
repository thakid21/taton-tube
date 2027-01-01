# Taton Tube v1.4.0 — Guía Oficial de Usuario | BTechBoi Labs

Guía paso a paso pensada para cualquier creador —incluso sin conocimientos técnicos— en **Chrome, Brave y Edge**. Todas las capturas utilizan datos de demostración ficticios.

> **Versión visual interactiva / imprimible a PDF:** abre [`index.html`](index.html) en tu navegador y pulsa **Imprimir / Guardar PDF** (`Ctrl + P`).

---

## 1. ¿Qué es Taton Tube y qué incluye?

Taton Tube es una extensión local (Manifest V3) que se integra en tu navegador, en **YouTube**, en **Shorts** y en **YouTube Studio**. Funciona **100% local** y con permisos de **solo lectura**.

| Nivel | Qué incluye | ¿Requiere clave? |
| :--- | :--- | :--- |
| **Básico (incluido)** | Panel lateral en videos/Shorts, badges outlier en feeds, Keywords, Laboratorio SEO, Pre-test Miniaturas A/B/C, Horarios ENG/ESP (PRIME), Auditoría RSS, Productividad y CSV. | **No.** Funciona al instalar. |
| **Avanzado (opcional)** | Tracker VPH exacto, Outliers con media real del canal y **Analytics OAuth 2.0 privado** multi-canal. | Opcional (Google Cloud gratis). |
| **Estudio IA (opcional)** | AI Coach con tus datos, Daily Ideas, títulos/descripciones/tags, guionista y miniaturas con Nano Banana. | Opcional (Google AI Studio). |

---

## 2. Diccionario rápido (sin tecnicismos)

- **VPH (Vistas por hora):** velocidad actual de crecimiento de un video.
- **Outlier:** video que rinde muy por encima de la media habitual de su canal (ej. `3.2×`).
- **CTR:** porcentaje de personas que hacen clic al ver tu miniatura.
- **Retención (%):** porcentaje promedio del video visto antes de cerrar.
- **@Handle / ID UC...:** nombre corto (`@tucanal`) o código de 24 caracteres (`UC...`) del canal.
- **OAuth 2.0:** inicio de sesión oficial de Google para leer tus métricas privadas sin compartir contraseña.
- **Zona segura:** área donde YouTube pone la duración (`12:34`) o la interfaz de Shorts.

---

## 3. Instalación en 3 minutos (Chrome, Brave y Edge)

1. Extrae la carpeta `yt-pulse-ext` en una ubicación fija (ej. `Documentos\yt-pulse-ext`). **No la borres ni la muevas** después.
2. Abre `chrome://extensions`, `brave://extensions` o `edge://extensions`.
3. Activa **Modo de desarrollador** (esquina superior derecha).
4. Pulsa **Cargar descomprimida** y elige la carpeta `yt-pulse-ext` (la que contiene `manifest.json`).
5. Fija **Taton Tube** desde el icono de rompecabezas de tu navegador.

**Para actualizar:** reemplaza los archivos, pulsa **Recargar (↻)** en la extensión y presiona `F5` en YouTube.

---

## 4. Popup rápido y Dashboard ampliado

![Popup rápido de Taton Tube](capturas/01-popup-canales.png)

Desde el popup accedes al instante a **Analytics**, **Pre-test A/B**, **Outliers**, **AI Coach** y al selector de canal activo. Pulsa **⤢ Panel** para abrir la vista ampliada en una pestaña completa:

![Dashboard ampliado — Resumen general](capturas/02-resumen.png)

---

## 5. Mis canales (hasta 5 simultáneos)

![Mis canales en Taton Tube](capturas/04-canales.png)

1. Pulsa **+ Añadir canal**.
2. Introduce **Nombre**, `@handle` / ID `UC...` / URL, idioma (`es`, `en`, `pt`), formato principal y color.
3. Pulsa **Guardar canal**. Usa el selector **Canal activo** del lateral izquierdo para filtrar las demás vistas.

---

## 6. Analytics OAuth 2.0 privado

![Analytics OAuth consolidado](capturas/03-analytics.png)

Conecta cada canal una sola vez para ver vistas, horas vistas, retención media, suscriptores netos, comparativa multi-canal, fuentes de tráfico y Top videos/Shorts (últimos `7`, `28` o `90` días).

---

## 7. Tracker VPH y curva histórica

![Tracker VPH con curva SVG](capturas/05-tracker.png)

Pulsa **+ Seguir** desde YouTube, Analytics, Outliers o Competidores. Cada actualización guarda un snapshot (hasta 96 por video); pulsa **Curva** para visualizar el crecimiento en gráfica SVG.

---

## 8. Auditoría, Mapa 7×8 y Logros

![Auditoría, mapa de calor y logros](capturas/06-auditoria.png)

Pulsa **Ejecutar auditoría** para obtener tu score `0–100`, hallazgos accionables, el mapa de calor `7 días × 8 franjas` de tus propias subidas y barras de progreso hacia tus metas mensuales.

---

## 9. Horarios ENG / ESP y ventanas PRIME

![Panel Horarios ENG / ESP con ventanas PRIME](capturas/07-horarios.png)

- **Bloque ★ PRIME:** 4 ventanas de máximo solapamiento simultáneo (`ENG 16:9`, `ENG 9:16`, `ESP 16:9` y `ESP 9:16`), con hora local del usuario (`UTC-6`, etc.) y relojes simultáneos por mercado.
- **Tablas generales (sin selectores):** `ENG` (`EE.UU. ET/CA`, `EE.UU. PT`, `UK`, `Australia`) y `ESP` (`México`, `CO/PE/EC`, `AR/UY/CL`, `España`, `EE.UU. Hispano`).
- **Fuentes verificables:** **Buffer** (`https://buffer.com/resources/best-time-to-post-on-youtube/`) y **Metricool** (`https://metricool.com/es/mejor-hora-publicar-youtube/`).
- **Verificación real:** usa el botón **YouTube Studio → Audiencia ↗** para contrastar con la gráfica morada de tu canal (no expuesta en la API v2).

---

## 10. Buscador de Outliers

![Buscador de Outliers](capturas/08-outliers.png)

Busca un tema, filtra por **Todos**, **Largos** o **Shorts**, detecta multiplicadores `≥2×` y pulsa **+ Seguir** o **Estudio IA**.

---

## 11. Competidores

![Competidores y outliers recientes](capturas/09-competidores.png)

Sigue hasta **15 canales rivales** para comparar suscriptores, mediana reciente y detectar sus outliers (`≥1.8×`). Exportable a **CSV**.

---

## 12. Keywords

![Explorador de Keywords](capturas/10-keywords.png)

Consulta autocompletado real de YouTube, usa los chips (`+ cómo`, `+ tutorial`, `+ #shorts`, `+ 2026`), guarda listas por canal y envíalas al Laboratorio SEO o a CSV.

---

## 13. Laboratorio SEO

![Laboratorio SEO](capturas/11-seo.png)

Evalúa tu título, descripción, etiquetas y capítulos en modo **Video largo** o **Short**, con checklist pre-publicación sincronizada con YouTube Studio.

---

## 14. Pre-test de Miniaturas (A/B visual local)

![Pre-test de Miniaturas A/B/C](capturas/12-pretest.png)

1. Elige **16:9** o **9:16** y activa **Mostrar zona segura**.
2. Arrastra hasta 3 imágenes locales (**A, B y C**) con sus títulos opcionales.
3. Revisa los chequeos automáticos (resolución mín. `1280×720`, aspecto, peso `< 2 MB`, contraste y saturación).
4. En el **Simulador de feed real**, pulsa **🔀 Mezclar posición** y prueba tema Oscuro/Claro y Escritorio/Móvil.
5. Pulsa **Abrir en YouTube Studio (Probar y comparar) ↗** para cargar las finalistas en la herramienta oficial de YouTube. *Sin rotación automática ni permisos de escritura.*

---

## 15. Taton AI Coach e Ideas Diarias (opcional)

![AI Coach e Ideas Diarias](capturas/13-ai-coach.png)

Chatea con **Taton**, tu gato estratega conectado a los datos reales de tu canal, y genera lotes diarios de ideas con ángulo, gancho, competencia y score.

---

## 16. Estudio IA (opcional)

![Estudio IA — Títulos y SEO](capturas/14-ai-studio.png)

Genera **Títulos y SEO**, **Guiones** (copia Markdown o descarga `.txt`) y conceptos de **Miniaturas** con Nano Banana (16:9 o 9:16).

---

## 17. Productividad y exportación CSV

![Productividad y CSV](capturas/15-productividad.png)

Descarga en CSV tu Tracker, Keywords, Analytics y Competidores; gestiona plantillas de comentarios y edita tus checklists pre-publicación sincronizadas con YouTube Studio.

---

## 18. Configuración y claves opcionales

![Configuración y claves protegidas](capturas/16-config.png)

Todos los campos sensibles incluyen botones **Ver / Copiar / Pegar** y se excluyen automáticamente al exportar backups JSON.

- **YouTube Data API v3 Key:** Google Cloud Console → *Biblioteca* → habilitar *YouTube Data API v3* → *Credenciales → Clave de API*.
- **OAuth 2.0 (Analytics privado):** habilita *YouTube Analytics API*, configura *Pantalla de consentimiento OAuth* como **Externo (Testing)** añadiendo los correos de tus canales en *Usuarios de prueba*, crea un **ID de cliente OAuth (Aplicación web)** y pega la **Redirect URI** que te muestra Taton Tube (si usas Chrome y Brave, añade ambas).
- **Gemini API Key:** créala en [Google AI Studio](https://aistudio.google.com/app/apikey) (la suscripción de consumidor *Google AI Pro* no incluye API Key).

---

## 19. Solución de problemas frecuentes

- **`Error 400: redirect_uri_mismatch`:** copia la Redirect URI exacta (con `/` final) desde Configuración y pégala en Google Cloud Console.
- **`Error 403: org_internal`:** cambia la pantalla de consentimiento OAuth de *Interno* a **Externo (Testing)** y añade tu correo en *Usuarios de prueba*.
- **No aparece el panel lateral:** verifica que esté activo en Configuración, recarga YouTube (`F5`) o pulsa el botón compacto **Taton Tube** en el borde derecho.
- **`429 RESOURCE_EXHAUSTED`:** espera al reinicio de cuota o cambia a un modelo más ligero (`gemini-3.5-flash-lite`).
- **¿Quién es Taton?** La mascota oficial de Taton Tube: un gato blanco de ojos amarillos que vive en el Dashboard, te acompaña en la esquina inferior derecha (haz clic para acariciarlo o minimízalo con `−`) y actúa como tu **Taton AI Coach**.
- **¿Privacidad?** Todo se guarda en `chrome.storage.local` con solo 4 permisos (`storage`, `alarms`, `clipboardWrite`, `identity`).

---
*Taton Tube — creada por BTechBoi Labs · Creada por BTechBoi Labs · Guía Oficial v1.4.0 · 2026*

# Taton Tube — por BTechBoi Labs (v1.4.0)

Extension local Manifest V3 para YouTube y Shorts, creada por **BTechBoi Labs**, con **Taton** (gato blanco de ojos amarillos) como mascota y asistente de IA. Sin dependencias externas ni compilacion, 100% local y con permisos de solo lectura. Funciona en **Chrome, Brave y Edge**.

> **Version interactiva e imprimible a PDF:** abre [`guia-usuario/index.html`](guia-usuario/index.html) en tu navegador y pulsa **Imprimir / Guardar PDF** (`Ctrl + P`).

---

## Tabla de contenidos

1. [Que es Taton Tube y que incluye](#1-que-es-taton-tube-y-que-incluye)
2. [Diccionario rapido](#2-diccionario-rapido)
3. [Instalacion en 3 minutos](#3-instalacion-en-3-minutos)
4. [Popup rapido y Dashboard ampliado](#4-popup-rapido-y-dashboard-ampliado)
5. [Mis canales (hasta 5 simultaneos)](#5-mis-canales-hasta-5-simultaneos)
6. [Analytics OAuth 2.0 privado](#6-analytics-oauth-20-privado)
7. [Tracker VPH y curva historica](#7-tracker-vph-y-curva-historica)
8. [Auditoria, Mapa 7x8 y Logros](#8-auditoria-mapa-7x8-y-logros)
9. [Horarios ENG / ESP y ventanas PRIME](#9-horarios-eng--esp-y-ventanas-prime)
10. [Buscador de Outliers](#10-buscador-de-outliers)
11. [Competidores](#11-competidores)
12. [Keywords](#12-keywords)
13. [Laboratorio SEO](#13-laboratorio-seo)
14. [Pre-test de Miniaturas (A/B visual local)](#14-pre-test-de-miniaturas-ab-visual-local)
15. [Taton AI Coach e Ideas Diarias (opcional)](#15-taton-ai-coach-e-ideas-diarias-opcional)
16. [Estudio IA (opcional)](#16-estudio-ia-opcional)
17. [Productividad y exportacion CSV](#17-productividad-y-exportacion-csv)
18. [Configuracion y claves opcionales](#18-configuracion-y-claves-opcionales)
19. [Solucion de problemas frecuentes](#19-solucion-de-problemas-frecuentes)
20. [Resumen de versiones](#20-resumen-de-versiones)

---

## 1. Que es Taton Tube y que incluye

Taton Tube es una extension local (Manifest V3) que se integra en tu navegador, en **YouTube** (`/watch`), en **Shorts** (`/shorts`) y en **YouTube Studio** (`/video/<id>/edit`).

| Nivel | Que incluye | Requiere clave |
| :--- | :--- | :--- |
| **Basico (incluido)** | Panel lateral en videos/Shorts, badges outlier en feeds, Keywords, Laboratorio SEO, Pre-test Miniaturas A/B/C, Horarios ENG/ESP (PRIME), Auditoria RSS, Productividad y CSV. | **No.** Funciona al instalar. |
| **Avanzado (opcional)** | Tracker VPH exacto, Outliers con media real del canal y **Analytics OAuth 2.0 privado** multi-canal. | Opcional (Google Cloud gratis). |
| **Estudio IA (opcional)** | Taton AI Coach con tus datos, Daily Ideas, titulos/descripciones/tags, guionista y miniaturas con Nano Banana. | Opcional (Google AI Studio). |

---

## 2. Diccionario rapido

- **VPH (Vistas por hora):** velocidad actual de crecimiento de un video.
- **Outlier:** video que rinde muy por encima de la media habitual de su canal (ej. `3.2x`).
- **CTR:** porcentaje de personas que hacen clic al ver tu miniatura.
- **Retencion (%):** porcentaje promedio del video visto antes de cerrar.
- **@Handle / ID UC...:** nombre corto (`@tucanal`) o codigo de 24 caracteres (`UC...`) del canal.
- **OAuth 2.0:** inicio de sesion oficial de Google para leer tus metricas privadas sin compartir contrasena.
- **Zona segura:** area donde YouTube muestra la duracion (`12:34`) o la interfaz de Shorts.

---

## 3. Instalacion en 3 minutos

1. Descarga o clona este repositorio en una ubicacion fija (por ejemplo `Documentos\taton-tube`). **No la borres ni la muevas** despues.
2. Abre `chrome://extensions`, `brave://extensions` o `edge://extensions`.
3. Activa **Modo de desarrollador** (esquina superior derecha).
4. Pulsa **Cargar descomprimida** y selecciona la carpeta que contiene `manifest.json`.
5. Fija **Taton Tube** desde el icono de extensiones de tu navegador.

**Para actualizar tras cambios:** reemplaza o haz `git pull`, pulsa **Recargar** en la tarjeta de **Taton Tube** y presiona `F5` en tus pestanas de YouTube y YouTube Studio.

---

## 4. Popup rapido y Dashboard ampliado

![Popup rapido de Taton Tube](guia-usuario/capturas/01-popup-canales.png)

El popup (`560px x 600px`) te da acceso inmediato a **Analytics**, **Pre-test A/B**, **Outliers**, **AI Coach**, selector de canal activo y 5 pestanas (`Canales`, `Tracker`, `Keywords`, `SEO` y `Config`). Pulsa **Panel** para abrir la vista ampliada en una pestana completa:

![Dashboard ampliado — Resumen general](guia-usuario/capturas/02-resumen.png)

Al entrar a cualquier video (`/watch`), Short (`/shorts`) o editor de **YouTube Studio**, Taton Tube monta automaticamente un panel lateral con metricas, etiquetas copiables, score SEO y checklist. Si YouTube oculta el lateral (modo teatro o ventana estrecha), se acopla como dock flotante minimizable.

---

## 5. Mis canales (hasta 5 simultaneos)

![Mis canales en Taton Tube](guia-usuario/capturas/04-canales.png)

1. Pulsa **+ Anadir canal**.
2. Introduce **Nombre**, `@handle` / ID `UC...` / URL, idioma (`es`, `en`, `pt`), formato principal (`mixto`, `long`, `short`) y color.
3. Pulsa **Guardar canal**. Usa el selector **Canal activo** del lateral izquierdo para filtrar las demas vistas.

---

## 6. Analytics OAuth 2.0 privado

![Analytics OAuth consolidado](guia-usuario/capturas/03-analytics.png)

Conecta cada canal una sola vez mediante `chrome.identity.launchWebAuthFlow` + PKCE `S256` (compatible con Chrome y Brave). Cada canal guarda su propio `refresh_token` independiente y se sincroniza en segundo plano sin cambiar de cuenta.

- Metricas de **YouTube Analytics API v2** (ultimos `7`, `28` o `90` dias): vistas, horas vistas, retencion media, duracion media, suscriptores netos, likes/comentarios/compartidos e impresiones/CTR cuando la API los expone.
- **Comparativa multi-canal** cuando seleccionas **Todos los canales**.
- Grafica SVG diaria de vistas, fuentes de trafico y **Top 10 videos/Shorts** con boton `+ Seguir` directo al Tracker VPH.
- **Fallback sin API Key:** si un canal esta conectado por OAuth, Taton Tube puede refrescar sus videos seguidos usando su token OAuth.

---

## 7. Tracker VPH y curva historica

![Tracker VPH con curva SVG](guia-usuario/capturas/05-tracker.png)

Pulsa **+ Seguir** desde YouTube, Analytics, Outliers o Competidores. Cada actualizacion guarda un snapshot (hasta 96 por video); pulsa **Curva** para visualizar el crecimiento en grafica SVG.

---

## 8. Auditoria, Mapa 7x8 y Logros

![Auditoria, mapa de calor y logros](guia-usuario/capturas/06-auditoria.png)

Pulsa **Ejecutar auditoria** para obtener tu score `0–100`, hallazgos accionables (titulos, descripciones, tags, capitulos, frecuencia y retencion OAuth), el mapa de calor `7 dias x 8 franjas` de tus propias subidas y barras de progreso hacia tus metas mensuales.

---

## 9. Horarios ENG / ESP y ventanas PRIME

![Panel Horarios ENG / ESP con ventanas PRIME](guia-usuario/capturas/07-horarios.png)

- **Bloque PRIME:** 4 ventanas de maximo solapamiento simultaneo (`ENG 16:9`, `ENG 9:16`, `ESP 16:9` y `ESP 9:16`), convertidas automaticamente a tu zona horaria local (`Intl.DateTimeFormat`) con relojes simultaneos por mercado.
- **Tablas generales (sin selectores):** `ENG` (`EE.UU. ET/CA`, `EE.UU. PT`, `UK`, `Australia`) y `ESP` (`Mexico`, `CO/PE/EC`, `AR/UY/CL`, `Espana`, `EE.UU. Hispano`).
- **Fuentes verificables:** **Buffer** (`https://buffer.com/resources/best-time-to-post-on-youtube/`) y **Metricool** (`https://metricool.com/es/mejor-hora-publicar-youtube/`).
- **Verificacion real:** usa el boton **YouTube Studio → Audiencia** para contrastar con la grafica de tu canal (no expuesta en la API v2).

---

## 10. Buscador de Outliers

![Buscador de Outliers](guia-usuario/capturas/08-outliers.png)

Busca un tema (con API v3 o en modo publico), filtra por **Todos**, **Largos** o **Shorts**, detecta multiplicadores `>= 2x` y pulsa **+ Seguir** o **Estudio IA**.

---

## 11. Competidores

![Competidores y outliers recientes](guia-usuario/capturas/09-competidores.png)

Sigue hasta **15 canales rivales** para comparar suscriptores, mediana reciente y detectar sus outliers (`>= 1.8x`). Exportable a **CSV**.

---

## 12. Keywords

![Explorador de Keywords](guia-usuario/capturas/10-keywords.png)

Consulta autocompletado real de YouTube, usa los chips (`+ como`, `+ tutorial`, `+ #shorts`, `+ 2026`), guarda listas por canal y envialas al Laboratorio SEO o a CSV.

---

## 13. Laboratorio SEO

![Laboratorio SEO](guia-usuario/capturas/11-seo.png)

Evalua tu titulo, descripcion, etiquetas y capitulos en modo **Video largo** o **Short**, con checklist pre-publicacion sincronizada con YouTube Studio (`SHORTS_CHECKLIST` dedicada para Shorts).

---

## 14. Pre-test de Miniaturas (A/B visual local)

![Pre-test de Miniaturas A/B/C](guia-usuario/capturas/12-pretest.png)

1. Elige **16:9** o **9:16** y activa **Mostrar zona segura**.
2. Arrastra hasta 3 imagenes locales (**A, B y C**) con sus titulos opcionales.
3. Revisa los chequeos automaticos en canvas (resolucion min. `1280x720`, aspecto, peso `< 2 MB`, contraste RMS y saturacion HSV).
4. En el **Simulador de feed real**, pulsa **Mezclar posicion** y prueba tema Oscuro/Claro y Escritorio/Movil.
5. Guarda checklist, notas y ganador local. Pulsa **Abrir en YouTube Studio (Probar y comparar)** para cargar las finalistas en la herramienta oficial de YouTube. *Sin rotacion automatica ni permisos de escritura.*

---

## 15. Taton AI Coach e Ideas Diarias (opcional)

![Taton AI Coach e Ideas Diarias](guia-usuario/capturas/13-ai-coach.png)

Chatea con **Taton**, tu gato estratega conectado a los datos reales de tu canal (stats, Analytics OAuth, auditoria y keywords), y genera lotes diarios de ideas con angulo, gancho, competencia estimada y score.

---

## 16. Estudio IA (opcional)

![Estudio IA — Titulos y SEO](guia-usuario/capturas/14-ai-studio.png)

Impulsado por Gemini API (Interactions API v1beta). Genera **Titulos y SEO** (tambien disponible dentro de YouTube Studio con el boton **Sugerencias IA**), **Guiones** estructurados (copia Markdown o descarga `.txt`) y conceptos de **Miniaturas** con Nano Banana (`16:9` o `9:16`) con simulador de feed.

---

## 17. Productividad y exportacion CSV

![Productividad y CSV](guia-usuario/capturas/15-productividad.png)

Descarga en CSV tu Tracker, Keywords, Analytics y Competidores; gestiona plantillas de comentarios y edita tus checklists pre-publicacion sincronizadas con YouTube Studio.

---

## 18. Configuracion y claves opcionales

![Configuracion y claves protegidas](guia-usuario/capturas/16-config.png)

Todos los campos sensibles incluyen botones **Ver / Copiar / Pegar** y se excluyen automaticamente al exportar backups JSON (`oauthTokensByChannel`, `settings.oauthClientSecret` y `settings.geminiApiKey`).

- **YouTube Data API v3 Key:** Google Cloud Console → *Biblioteca* → habilitar *YouTube Data API v3* → *Credenciales → Clave de API*.
- **OAuth 2.0 (Analytics privado):** puedes crear el proyecto en **otra cuenta de Google** distinta a la de tus canales. Habilita *YouTube Data API v3* y *YouTube Analytics API*, configura *Pantalla de consentimiento OAuth* como **Externo (Testing)** anadiendo los correos de tus canales en *Usuarios de prueba*, crea un **ID de cliente OAuth (Aplicacion web)** y pega la **Redirect URI** que te muestra Taton Tube (si usas Chrome y Brave, anade ambas). Luego pulsa **+ Conectar con Google** una vez por cada canal.
- **Gemini API Key:** creala en [Google AI Studio](https://aistudio.google.com/app/apikey) (la suscripcion de consumidor *Google AI Pro* no incluye API Key).

---

## 19. Solucion de problemas frecuentes

- **`Error 400: redirect_uri_mismatch`:** copia la Redirect URI exacta (con `/` final) desde Configuracion y pegala en Google Cloud Console.
- **`Error 403: org_internal`:** cambia la pantalla de consentimiento OAuth de *Interno* a **Externo (Testing)** y anade tu correo en *Usuarios de prueba*.
- **No aparece el panel lateral:** verifica que este activo en Configuracion, recarga YouTube (`F5`) o pulsa el boton compacto **Taton Tube** en el borde derecho.
- **`429 RESOURCE_EXHAUSTED`:** espera al reinicio de cuota o cambia a un modelo mas ligero (`gemini-3.5-flash-lite`).
- **Quien es Taton?** La mascota oficial de Taton Tube: un gato blanco de ojos amarillos que vive en el Dashboard, te acompana en la esquina inferior derecha (haz clic para acariciarlo o minimizalo con `-`) y actua como tu **Taton AI Coach**.
- **Privacidad:** todo se guarda en `chrome.storage.local` con solo 4 permisos (`storage`, `alarms`, `clipboardWrite`, `identity`).

---

## 20. Resumen de versiones

- **v1.4.0:** rebrand a **Taton Tube · BTechBoi Labs**, mascota animada **Taton** (5 poses SVG + companero interactivo), identidad visual AMOLED, panel independiente **Horarios ENG / ESP (PRIME)**, **Pre-test de Miniaturas A/B/C**, Competidores, Outliers, Auditoria `7x8`, Logros/Metas, curva historica VPH, Productividad/CSV, **Estudio IA opcional (Gemini)** y guia oficial con capturas.
- **v1.3.0:** OAuth 2.0 multi-canal (hasta 5 canales), vista **Analytics OAuth** (YouTube Analytics API v2), exportacion segura y fallback de Tracker sin API Key.
- **v1.2.0:** popup ampliado (`560x600`) y Dashboard completo en pestana (`src/dashboard/dashboard.html`) sincronizado via `chrome.storage.onChanged`.
- **v1.1.0:** panel lateral auto-acoplable (`/watch` y `/shorts`), gestion multi-canal y soporte completo para Shorts.

---

*Taton Tube — creada por BTechBoi Labs · Guia Oficial v1.4.0 · 2026*

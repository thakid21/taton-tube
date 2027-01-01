# Taton Tube — por BTechBoi Labs (v1.4.0)

Extensión local Manifest V3 para YouTube y Shorts, creada por **BTechBoi Labs**, con **Taton** como mascota y asistente de IA. Sin dependencias ni compilación. Funciona en Chrome, Brave y Edge cargándola directamente como extensión descomprimida desde:

`G:\Mi unidad\Proyectos\yt-pulse-ext`

## Novedades v1.4.0
### Funciones locales (gratis, sin servidores)
- **Competidores:** sigue hasta 15 canales rivales, compara suscriptores/mediana reciente y detecta sus *outliers* (≥1.8× su mediana).
- **Buscador de Outliers del nicho:** busca por tema o keyword (largos/Shorts) con API v3 o en modo público, con `+ Seguir` y envío directo a Estudio IA.
- **Auditoría de canal y Mejor hora para publicar:** score `0–100`, hallazgos accionables (títulos, descripciones, tags, capítulos, frecuencia y retención OAuth) y mapa de calor `7 días × 8 franjas`.
- **Horarios ENG / ESP (panel independiente):** ventanas **PRIME** de máxima cobertura simultánea por idioma y región (ENG y ESP, largos `16:9` y Shorts `9:16`) junto a tablas generales sin selector de mercado, convertidas automáticamente a tu zona horaria (`Intl.DateTimeFormat`) con fuentes verificables (**Buffer**, **Metricool**) y enlace directo a **YouTube Studio → Audiencia**.
- **Logros y Metas:** hitos desbloqueables (subs, vistas, videos, racha semanal) y metas mensuales editables por canal.
- **Curva histórica VPH:** botón `📈 Curva` en cada video/Short del Tracker (hasta 96 snapshots) con gráfica SVG.
- **Pre-test de Miniaturas (A/B visual):** módulo local en Dashboard (con acceso rápido `🖼️ Pre-test Miniaturas A/B (local)` desde YouTube Studio) para comparar hasta 3 miniaturas A/B/C por drag & drop, simular el feed real junto a competidores (oscuro/claro, escritorio/móvil, `16:9` o `9:16`, **Mezclar posición**), ejecutar chequeos locales en canvas (resolución, aspecto, peso `< 2 MB`, contraste RMS, saturación HSV y zona segura), guardar checklist/notas/ganador y abrir directamente **YouTube Studio → Probar y comparar** sin permisos de escritura.
- **Productividad:** plantillas de respuestas rápidas, editor de checklists pre-publicación (Video largo y Shorts, sincronizadas con YouTube Studio) y exportación **CSV** (Tracker, Keywords, Analytics y Competidores).

### Estudio IA opcional (Gemini API — Interactions API v1beta)
- **Configuración:** añade tu **Gemini API Key** opcional en **Configuración** (con controles Ver / Copiar / Pegar y botón `Probar Gemini Key`). La clave se excluye automáticamente al exportar backups JSON.
- **AI Coach:** chat estratégico que usa el contexto real de tu canal (stats, Analytics OAuth, auditoría y keywords).
- **Daily Ideas:** lote diario de ideas de videos/Shorts con ángulo, gancho, competencia estimada y score.
- **Estudio IA:** generador de **títulos, ganchos, descripción, capítulos y tags** (también disponible dentro de **YouTube Studio** con el botón `✨ Sugerencias IA`), **guionista estructurado** (copia Markdown / descarga `.txt`) y **generador de miniaturas con Nano Banana** (`16:9` / `9:16`) con **Simulador de Feed de YouTube** (claro/oscuro, escritorio/móvil y subida de imagen local).

## Novedades v1.3.0
- **OAuth 2.0 multi-canal (hasta 5 canales):** conecta cada canal una sola vez vía `chrome.identity.launchWebAuthFlow` + PKCE `S256` (compatible con **Chrome y Brave**). Cada canal guarda su propio `refresh_token` independiente y se sincroniza en paralelo en segundo plano sin cambiar de cuenta.
- **Vista `Analytics OAuth` en el Dashboard:**
  - Métricas privadas de **YouTube Analytics API v2** (últimos `7`, `28` o `90` días): vistas, horas vistas, retención media (`%`), duración media, suscriptores netos (`+`/`-`), likes/comentarios/compartidos e impresiones/CTR cuando la API los expone.
  - **Comparativa multi-canal** lado a lado cuando está seleccionado **Todos los canales**.
  - Gráfica SVG diaria de vistas, fuentes de tráfico y **Top 10 videos/Shorts** con botón `+ Seguir` directo al Tracker VPH.
- **Exportación segura:** los backups JSON omiten `oauthTokensByChannel` y vacían `settings.oauthClientSecret`.
- **Fallback Tracker sin API Key:** si un canal está conectado por OAuth, EZ Tube puede refrescar sus videos seguidos usando su token OAuth aunque no hayas configurado una API Key.

### Guía rápida de Google Cloud Console (OAuth 2.0)
1. Puedes crear el proyecto de Google Cloud y el **OAuth 2.0 Client ID** en **otra cuenta de Google** distinta a la de tus canales.
2. En **APIs y servicios → Biblioteca**, activa **YouTube Data API v3** y **YouTube Analytics API**.
3. En **Pantalla de consentimiento OAuth** (modo *Testing*, gratis y sin verificación), añade en **Usuarios de prueba (Test users)** los correos de Google de los canales que quieras conectar.
4. En **Credenciales → Crear credenciales → ID de cliente OAuth**, elige tipo **Aplicación web** y añade en **URIs de redireccionamiento autorizados** la *Redirect URI* que te muestra EZ Tube en **Configuración** (si usas Chrome y Brave, añade la URI de cada navegador).
5. Pega el **Client ID** y el **Client Secret** en EZ Tube → **Configuración** y guarda. Luego pulsa **+ Conectar con Google** una vez por cada canal.

## Novedades v1.2.0
- **Popup ampliado (`560px × 600px`):** tipografía, campos, miniaturas y botones más grandes y cómodos de leer.
- **Vista ampliada en pestaña completa (`src/dashboard/dashboard.html`):** botón **⤢ Vista ampliada** en la cabecera del popup y botón **⤢** en los paneles de YouTube, Shorts y YouTube Studio. Incluye menú lateral con selector de canal activo y vistas ordenadas con sincronización en tiempo real vía `chrome.storage.onChanged`.

## Novedades v1.1.0
- **Panel lateral auto-acoplable (`/watch` y `/shorts`):** si YouTube oculta la barra lateral (modo teatro, ventana estrecha o cambios de DOM) o estás viendo un **Short**, el panel se monta como dock flotante en el lateral derecho y puede minimizarse a un botón compacto (`EZ Tube`).
- **Gestión multi-canal (hasta 5 canales):** nueva pestaña **Canales** y barra superior de canal activo. Permite configurar hasta 5 canales con nombre, `@handle / UC... / URL`, idioma (`es`/`en`/`pt`), formato principal (`mixto`, `long`, `short`) y color; muestra estadísticas (API v3 o públicas), enlaces directos a Studio/canal, filtro en Tracker y keywords guardadas por canal.
- **Soporte completo para Shorts:**
  - Panel de métricas, etiquetas y SEO en `/shorts/<id>` con botón `+ Seguir Short` y `Abrir /watch`.
  - Badges `🔥 outlier` (y `⚡ VPH` cuando hay antigüedad) en tarjetas de Shorts en feeds y búsquedas.
  - Score SEO específico para Shorts y checklist pre-publicación dedicada (`SHORTS_CHECKLIST`) tanto en el popup como en YouTube Studio.

## Funcionalidades principales
1. **Panel lateral en `/watch` y `/shorts/<id>`:** vistas, VPH estimado, engagement, outlier vs media del canal (con API Key), score SEO local, etiquetas copiables y acciones rápidas.
2. **Badges en feeds y búsquedas:** calcula la mediana visible por separado para videos largos y Shorts para detectar outliers sin necesitar API Key.
3. **YouTube Studio (`/video/<id>/edit`):** botón flotante con selector de canal asignado, toggle **Video / Short**, score SEO en vivo y checklist persistida por video.
4. **Popup con 5 pestañas:** `Canales`, `Tracker`, `Keywords`, `SEO` y `Config`.
5. **Modo híbrido:** funciona con datos públicos de YouTube y admite opcionalmente una **YouTube Data API v3 Key** en `Config` para métricas exactas y actualización periódica automática.

## Actualizar la extensión tras cambios
1. Abre `chrome://extensions` o `brave://extensions`.
2. Pulsa el icono **Recargar (↻)** en **EZ Tube**.
3. Recarga la pestaña de YouTube o YouTube Studio con **F5**.

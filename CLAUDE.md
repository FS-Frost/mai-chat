# MAI Chat — guía para agentes

Chat con LLMs que corren 100% en el navegador (WebGPU) con `@mlc-ai/web-llm`. SvelteKit estático (`adapter-static`, `ssr = false`), Svelte 5 (runes), Tailwind v4 + daisyUI 5, Bun.

## Comandos

- `bun install` — dependencias.
- `bun dev` — servidor local (puerto 5000).
- `bun run check` — svelte-check (requiere svelte-check ≥ 4.7.8 por TypeScript 6).
- `bun run build` — build estático en `build/`.
- Despliegue: push a `main` → GitHub Actions publica `build/` en la rama `gh-pages`, servido bajo `/mai-chat/`.

## Vocabulario (pedido → código)

- "modelo cargado" → `ChatEngineState.engine` / `loadedModel` (en VRAM).
- "modelo descargado" → archivos de web-llm en Cache API (`cacheBackend: "cache"`, por defecto) o IndexedDB (`"indexeddb"`); se consultan con `hasModelInCache` / `deleteModelAllInfoInCache`.
- "eliminar modelo" → `ChatEngineState.deleteModel(id)`: `unload()` si está cargado + borrado en ambos backends.
- "idioma" → `Settings.language: "system" | "en" | "es"`; `system` = `navigator.language` (`es-*` → es, otro → en).
- "tema" → `Settings.theme: "system" | "light" | "dark"`; se aplica como `data-theme` + clase `.dark` en `<html>`.
- "burbuja de error" → `ChatMessage.error: true`.
- "respuesta" → `ChatMessage.content` de un mensaje `assistant`: Markdown original (las respuestas antiguas pueden ser HTML ya renderizado).
- "render de Markdown" → `renderMarkdown(md, { streaming })` en `src/lib/markdown/`: marked + highlight.js + DOMPurify; con `streaming` cierra temporalmente la sintaxis abierta solo para mostrar.
- "conversación" → `ChatSession` en `localStorage["maichat.sessions"]`.
- "modelo" (catálogo) → una entrada por modelo en `src/lib/models.ts` con variantes `id16`/`id32` (q4f16 si la GPU tiene `shader-f16`, si no q4f32), categoría (Código / Razonamiento / General / Herramientas), ventana máxima y bytes de KV por token.
- "contexto" (ventana) → `Settings.contextWindow` (4k/8k/16k/32k), pasado a web-llm como `context_window_size`; cambiarlo recarga el modelo. Cada modelo ofrece solo las ventanas que puede llenar (`availableContextWindows`, según `maxUsefulContext` de su tamaño y la escala de lectura del equipo): en la GPU de referencia 0.5–1B hasta 32k, 1.5–1.7B hasta 16k, 2–3B 8k, ≥4B 4k; en una Intel Iris Xe 0.5B 16k y el resto 4k. Motivo: web-llm hace el prefill en bloques fijos de 2048 tokens (del modelo compilado, `prefill_chunk_size` no se puede sobrescribir) y en Windows una operación de GPU de más de ~2 s dispara el timeout (TDR) → `DXGI_ERROR_DEVICE_HUNG`; lo largo se lee por partes y los pasos se achican a medida que crece el contexto. Medido en NVIDIA Ampere de notebook: Qwen2.5 0.5B llenó 32k (59 pasos, ~3 min); Qwen2.5 1.5B leyó ~8.8k a 16k (36 s); Qwen2.5 3B de una vez solo ~1.3k. No ampliar sin volver a medir en Windows.
- "alimentación por partes" → `src/lib/context/feeding.ts` + `ChatEngineState.generateFed`: si la petición supera lo que el modelo puede procesar de una vez (`singleShotTokens`, según su tamaño), se envía system + historial corto, luego los archivos en pasos (cada uno respondido con 1 token, tamaño = `stepTokens` según el contexto acumulado, medido en vivo) y al final la pregunta como único mensaje nuevo. web-llm reutiliza su caché KV solo si cada petición = la anterior + su respuesta + UN mensaje de usuario nuevo (agregar varios re-procesa todo). Un seguimiento sin `@menciones` ni adjuntos continúa la conversación ya leída (`kvState`). Si los archivos no caben en la ventana, se avisa al modelo y al usuario (`contextNote.readPercent`).
- "encuadre de archivos" → cada archivo va entre `<archivo nombre="…">…</archivo>` (subtítulos con una nota de formato); los `@mencionados` van en el mensaje del usuario bajo `[ARCHIVOS MENCIONADOS…]` / `[MI MENSAJE]`, el resto en el system prompt. Evita que el modelo confunda personajes o contenido con el usuario.
- "acciones rápidas" → botones en la barra de entrada al mencionar un subtítulo (revisar ortografía, resumir, nombres, naturalidad); `ChatEngineState.sendQuickAction` envía el prompt preparado (`quick.*Prompt`) con temperatura 0.3.
- "contexto inteligente" → `buildKnowledgeContext`: árbol de archivos + archivos `@mencionados` completos + relevantes por palabras clave dentro del presupuesto de tokens. Prioridad: menciones (proyecto, luego global) → relevantes del proyecto → relevantes del global (solo si `useGlobalKnowledge`).
- "proyecto" → `Project { id, name, createdAt, instructions, useGlobalKnowledge }` en `localStorage["maichat.projects"]` (`ProjectsState`); agrupa conversaciones (`ChatSession.projectId`; sin él = "Sin proyecto"), archivos de conocimiento e instrucciones (se agregan al system prompt). Import/export ZIP (`fflate`). Mai solo escribirá archivos con aprobación explícita (P4, pendiente).
- "archivos de conocimiento" → `KnowledgeStore` (una instancia para `global` y una por proyecto). Subidos: OPFS `projects/<id>/files/…` o `global/files/…`; carpeta vinculada: `FileSystemDirectoryHandle` en IndexedDB `maichat-handles` (clave = id de proyecto o `global`), con "Reconectar carpeta" cuando el navegador pide permiso de nuevo; archivos excluidos en `localStorage["maichat.knowledge.<scope>.excluded"]`.
- "@mención" → `findMentions` (`src/lib/context/mentions.ts`): tras cada `@`, la ruta conocida más larga (completa o nombre de archivo), aunque tenga espacios o paréntesis.
- "compactar" → `compactForContext` (`src/lib/context/compact.ts`): `.ass/.ssa` (con `@fs-frost/asu`), `.srt` y `.vtt` se envían como `[h:mm:ss] Actor: texto` (sin estilos, tiempos de fin ni etiquetas); otros formatos sin cambios. Se aplica a archivos de conocimiento y adjuntos.
- "estimación de tokens" → `src/lib/context/tokens.ts`: caracteres ÷ ratio (3.5 inicial) que se calibra con el conteo real (`usage.prompt_tokens`) y, si web-llm rechaza la petición por tamaño, `generateFitting` recalibra y reintenta (máx. 2) con una petición más chica.
- "diagnóstico del equipo" / "sugerencias por equipo" → `src/lib/hardware/`: `classifyAdapter` (`profile.ts`) clasifica la GPU por vendor/arquitectura de WebGPU (no informa VRAM ni potencia) y da velocidades estimadas, escala de lectura y tope de tamaño; `device` (`deviceState.svelte.ts`, `localStorage["maichat.device"]`, se reinicia si cambia la GPU) guarda lo medido aquí: velocidad de escritura/lectura por modelo (`usage.extra` de web-llm, nunca la primera petición tras cargar porque incluye la compilación de shaders), el mayor modelo que cargó, el menor cuya carga perdió la GPU y una escala de lectura más baja tras perder la GPU leyendo (`prefillInFlight`). De ahí salen "Recomendado" por categoría (el más grande que escribe ≥5 tok/s, ≥10 si razona), la velocidad de cada modelo en el picker y el modelo inicial (`suggestModelForDevice`, hasta que el usuario elige: `Settings.modelChosen`). `feeding.ts` multiplica su presupuesto por `device.prefillScale` (registrado con `setPrefillScaleSource` para evitar un import circular). Medido en Intel Iris Xe (gen-12lp): escritura 7–9 / 5.5 / 3.3 tok/s con 0.5B / 1.5B / 3B; Windows no la corta a los 2 s, pero pierde la GPU al leer de una vez ~2k tokens con 0.5B (escala 0.2 con margen); q4f32 lee más rápido con 0.5B pero pierde la GPU con 1.5B: no preferirlo en Intel.
- "diagnóstico" → Ajustes → Modelo → Diagnóstico: GPU en uso (`ChatEngineState.gpuInfo`) y último contexto enviado (`ChatEngineState.lastRequest`, también en consola como `[mai] context sent to the model`).

## Reglas

- Todo texto visible pasa por `t()` (`src/lib/i18n/index.svelte.ts`). Claves en `es.ts`; `en.ts` está tipado contra ellas, así que una clave faltante rompe el type-check. Nunca strings literales en componentes.
- Los textos enviados al modelo (system prompt por defecto, descripciones de tools, bloques de RAG/adjuntos) también usan `t()` (claves `prompt.*` y `llm.*`) para que el modelo responda en el idioma activo.
- `Settings.systemMessageContent === ""` significa "usar el prompt por defecto del idioma" (`SettingsState.effectiveSystemPrompt`).
- Los mensajes con `error: true` nunca se envían al modelo (`ChatEngineState.buildRequest` los filtra).
- Las respuestas se guardan como Markdown, nunca como HTML; se renderizan al mostrar con `renderMarkdown`.
- Nunca `{@html}` con contenido que no pase por DOMPurify (salida del modelo, archivos de conocimiento y adjuntos son entrada no confiable).
- Tamaño mínimo de texto: 12px (`text-xs`). Prohibido `text-[9px]`, `text-[10px]`, `text-[11px]`.
- Botones de solo ícono: siempre `aria-label` (además de `title`); íconos decorativos con `aria-hidden="true"`.
- Modales: usar la acción `dialog` (`src/lib/gui/actions/dialog.ts`): foco atrapado, Escape cierra, foco vuelve al disparador.
- Acciones que hoy aparecen con hover: clase `hover-reveal` (visibles atenuadas en pantallas táctiles).
- Clases CSS propias nunca con nombres de componentes/utilidades de daisyUI (`glass`, `card`, `btn`, `badge`, `menu`…): daisyUI las aplica igual y mezcla estilos (pasó con `glass`: gradiente en la barra lateral). El fondo traslúcido propio se llama `surface-blur`.
- No reactivar los temas built-in de daisyUI (`themes: false` en `styles.css`): su `light` pisa al tema propio.
- Estilos de elementos (`h1`, `a`, `button`...) van en `@layer base`; fuera de una capa le ganan a las utilidades de Tailwind.
- El script inline de `src/app.html` aplica tema e idioma antes del primer pintado; mantenerlo en sincronía con `SettingsState.applyTheme` y `applyLanguagePreference`.
- El razonamiento `<think>…</think>` (Qwen3/Qwen3.5) se muestra plegable y nunca se reenvía al modelo, ni se lee en voz alta, ni se copia.
- El contexto enviado nunca excede la ventana: se omiten los turnos más antiguos (con aviso) antes de fallar; el error "mensaje demasiado grande" queda solo para un mensaje que por sí solo no cabe.
- La lista de "Modelos descargados" recorre todos los ids de web-llm (no solo el catálogo) para que las descargas de modelos retirados se puedan borrar.
- Cada `id` de `src/lib/models.ts` debe existir en `prebuiltAppConfig.model_list` de la versión instalada de web-llm; al actualizar web-llm, revisar el catálogo. Un `selectedModel` guardado que ya no existe vuelve a `defaultModel` al cargar.
- La app no puede elegir la GPU: web-llm ya pide `high-performance`, pero en Windows el navegador usa la GPU que le asigna el sistema (Configuración → Sistema → Pantalla → Gráficos).
- En GitHub Pages el origen (`fs-frost.github.io`) es compartido por todos los sitios de la cuenta: nunca `localStorage.clear()`, `sessionStorage.clear()` ni borrar todas las cachés/bases/OPFS. "Borrar todos los datos" usa `clearAppData` (`src/lib/storage/appData.ts`), que solo borra lo de la app por nombre: claves `maichat.*`, cachés `webllm/*` y `pwa-app-cache*`, bases `maichat-*` y `webllm/*`, carpetas OPFS `global/` y `projects/`. Todo almacenamiento nuevo debe usar esos prefijos (o agregarse ahí). Para volver al inicio usar `new URL(".", document.baseURI)`, no `location.origin` (la app vive en `/mai-chat/`).
- Actualizaciones y modo sin conexión: versión = sha corto del commit (`kit.version.name`, `dev` en local); service worker `src/service-worker.ts` (registro manual y relativo a `document.baseURI`, nunca rutas absolutas: la app vive bajo `/mai-chat/` vía `<base>`). Caché propia `mai-chat-app-<versión>`; el worker solo borra cachés `mai-chat-app-*` y nunca `webllm/*` (modelos). La versión nueva espera hasta que el usuario acepta; la recarga automática solo ocurre si la app está libre (sin generar, cargar ni texto escrito).
- Contraste: texto principal ≥ 7:1 y secundario (`outline`) ≥ 4.5:1 sobre toda superficie donde aparezca, en ambos temas; bordes (`outline-variant`) ≥ 3:1; nada de `opacity` para deshabilitar texto (usar colores atenuados que sigan cumpliendo). Modo claro neutro: el violeta solo en acentos y estados.
- `static/worker.js` fue reemplazado por `src/service-worker.ts`; al iniciar se desregistra el viejo `worker.js` y se borra `pwa-app-cache`.
- Migraciones de datos guardados viven en la carga (`SettingsState.load`, `ChatSessionsState.loadSessionsAndHistory`); los literales en español que reconocen (títulos y prefijos de error antiguos) no se traducen.

## Verificación de UI

Criterio usado: Lighthouse Accessibility ≥ 95 y axe-core (WCAG 2.1 AA) sin violaciones en 375px y 1280px, ambos temas.

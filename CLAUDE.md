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
- "diagnóstico" → Ajustes → Modelo → Diagnóstico: GPU en uso (`ChatEngineState.gpuInfo`) y último contexto enviado (`ChatEngineState.lastRequest`, también en consola como `[mai] context sent to the model`).

## Reglas

- Todo texto visible pasa por `t()` (`src/lib/i18n/index.svelte.ts`). Claves en `es.ts`; `en.ts` está tipado contra ellas, así que una clave faltante rompe el type-check. Nunca strings literales en componentes.
- Los textos enviados al modelo (system prompt por defecto, descripciones de tools, bloques de RAG/adjuntos) también usan `t()` (claves `prompt.*` y `llm.*`) para que el modelo responda en el idioma activo.
- `Settings.systemMessageContent === ""` significa "usar el prompt por defecto del idioma" (`SettingsState.effectiveSystemPrompt`).
- Los mensajes con `error: true` nunca se envían al modelo (`buildMessagesToProcess` los filtra).
- Las respuestas se guardan como Markdown, nunca como HTML; se renderizan al mostrar con `renderMarkdown`.
- Nunca `{@html}` con contenido que no pase por DOMPurify (salida del modelo, archivos de conocimiento y adjuntos son entrada no confiable).
- Tamaño mínimo de texto: 12px (`text-xs`). Prohibido `text-[9px]`, `text-[10px]`, `text-[11px]`.
- Botones de solo ícono: siempre `aria-label` (además de `title`); íconos decorativos con `aria-hidden="true"`.
- Modales: usar la acción `dialog` (`src/lib/gui/actions/dialog.ts`): foco atrapado, Escape cierra, foco vuelve al disparador.
- Acciones que hoy aparecen con hover: clase `hover-reveal` (visibles atenuadas en pantallas táctiles).
- No reactivar los temas built-in de daisyUI (`themes: false` en `styles.css`): su `light` pisa al tema propio.
- Estilos de elementos (`h1`, `a`, `button`...) van en `@layer base`; fuera de una capa le ganan a las utilidades de Tailwind.
- El script inline de `src/app.html` aplica tema e idioma antes del primer pintado; mantenerlo en sincronía con `SettingsState.applyTheme` y `applyLanguagePreference`.
- Cada `id` de `src/lib/models.ts` debe existir en `prebuiltAppConfig.model_list` de la versión instalada de web-llm; al actualizar web-llm, revisar el catálogo. Un `selectedModel` guardado que ya no existe vuelve a `defaultModel` al cargar.
- La app no puede elegir la GPU: web-llm ya pide `high-performance`, pero en Windows el navegador usa la GPU que le asigna el sistema (Configuración → Sistema → Pantalla → Gráficos).
- `static/worker.js` solo puede borrar cachés con prefijo `pwa-app-cache`; los `webllm/*` contienen los modelos descargados.
- Migraciones de datos guardados viven en la carga (`SettingsState.load`, `ChatSessionsState.loadSessionsAndHistory`); los literales en español que reconocen (títulos y prefijos de error antiguos) no se traducen.

## Verificación de UI

Criterio usado: Lighthouse Accessibility ≥ 95 y axe-core (WCAG 2.1 AA) sin violaciones en 375px y 1280px, ambos temas.

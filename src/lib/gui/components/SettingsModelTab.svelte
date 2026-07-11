<script lang="ts">
    import Select from "$lib/gui/components/Select.svelte";
    import { models } from "$lib/models";
    import { sizeToString } from "$lib/utils/format";
    import { defaultSystemMessageContent } from "$lib/types/settings";
    import type { SettingsState } from "$lib/state/settingsState.svelte";
    import type { ChatEngineState } from "$lib/state/chatEngineState.svelte";

    let {
        settings,
        engine,
    }: {
        settings: SettingsState;
        engine: ChatEngineState;
    } = $props();

    let showOnlyToolCallingModels: boolean = $state(false);

    const filteredModels = $derived.by(() => {
        let list = settings.settings.lowResources
            ? models.filter((x) => x.lowResourcesRequired)
            : models;
        if (showOnlyToolCallingModels) {
            list = list.filter((x) => (x as any).supportsToolCalling);
        }
        return list;
    });
</script>

<div class="flex-1 overflow-y-auto p-6 space-y-6">
    <!-- Sección: Modelo y rendimiento -->
    <div class="space-y-4">
        <h3 class="text-xs font-bold text-outline uppercase tracking-wider">Modelo y rendimiento</h3>
        <div class="divide-y divide-outline-variant/20 rounded-2xl glass-card">
            <div class="relative flex items-center justify-between gap-4 px-3.5 py-3">
                <div class="flex flex-col min-w-0 pr-4">
                    <span class="text-xs font-medium text-base-content">Modelo de lenguaje</span>
                    <span class="text-[10px] text-outline">Seleccionar el modelo local a ejecutar</span>
                </div>
                <Select
                    value={settings.settings.selectedModel}
                    onselect={(v) => { settings.settings.selectedModel = v; engine.handleSelectedModelUpdated(); }}
                    disabled={engine.loadingModel || engine.thinking}
                    class="w-56 sm:w-72 shrink-0"
                    expandOnOpen={true}
                    options={filteredModels.map((model) => ({
                        value: model.id,
                        label: `${model.id} (${sizeToString(model.vramRequiredInMB)}) — ${model.supportsToolCalling ? 'Con herramientas' : 'Sin herramientas'}`,
                    }))}
                />
            </div>
            <div class="flex items-center justify-between gap-4 px-3.5 py-3">
                <div class="flex flex-col min-w-0 pr-4">
                    <span class="text-xs font-medium text-base-content">Dispositivo liviano</span>
                    <span class="text-[10px] text-outline">Filtrar modelos de bajo consumo</span>
                </div>
                <input type="checkbox" bind:checked={settings.settings.lowResources} class="toggle toggle-primary toggle-sm shrink-0" />
            </div>
            <div class="flex items-center justify-between gap-4 px-3.5 py-3">
                <div class="flex flex-col min-w-0 pr-4">
                    <span class="text-xs font-medium text-base-content">Cachear en IndexedDB (recomendado)</span>
                    <span class="text-[10px] text-outline">Guardar modelos localmente para evitar redescargas</span>
                </div>
                <input type="checkbox" bind:checked={settings.settings.useIndexedDBCache} class="toggle toggle-primary toggle-sm shrink-0" />
            </div>
            <div class="flex items-center justify-between gap-4 px-3.5 py-3">
                <div class="flex flex-col min-w-0 pr-4">
                    <span class="text-xs font-medium text-base-content">Streaming (token a token)</span>
                    <span class="text-[10px] text-outline">Mostrar las respuestas a medida que se generan</span>
                </div>
                <input type="checkbox" bind:checked={settings.settings.streamResponses} class="toggle toggle-primary toggle-sm shrink-0" />
            </div>
            <div class="flex flex-col gap-2.5 px-3.5 py-3">
                <div class="flex items-center justify-between gap-4">
                    <div class="flex flex-col min-w-0 pr-4">
                        <span class="text-xs font-medium text-base-content">Mostrar solo modelos con herramientas</span>
                        <span class="text-[10px] text-outline">Filtrar para ver solo los modelos que soportan llamadas a funciones</span>
                    </div>
                    <input type="checkbox" bind:checked={showOnlyToolCallingModels} class="toggle toggle-primary toggle-sm shrink-0" />
                </div>
                <div class="text-[10px] text-base-content/70 leading-relaxed bg-base-100 border border-outline-variant/30 p-2.5 rounded-lg select-none">
                    <strong>¿Qué son las herramientas?</strong> Son funciones que permiten al asistente Mai interactuar contigo haciendo preguntas interactivas, como cuestionarios de opción múltiple, selección única (radio buttons) o cajas de texto abierto. El asistente decide autónomamente cuándo usar estas herramientas de forma offline y local en tu navegador.
                </div>
            </div>
        </div>
    </div>

    <!-- Sección: Instrucciones del sistema -->
    <div class="space-y-3 pt-2">
        <h3 class="text-xs font-bold text-outline uppercase tracking-wider">Instrucciones del sistema</h3>
        <div class="flex flex-col space-y-1.5">
            <textarea
                bind:value={settings.settings.systemMessageContent}
                placeholder={defaultSystemMessageContent}
                class="textarea textarea-bordered textarea-md w-full min-h-[100px]"
            ></textarea>
            <span class="text-[10px] text-outline select-none">Configura el comportamiento inicial, límites e indicaciones clave para el asistente conversacional.</span>
        </div>
    </div>
</div>

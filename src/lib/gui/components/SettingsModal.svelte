<script lang="ts">
    import type { SettingsState } from "$lib/state/settingsState.svelte";
    import type { ChatEngineState } from "$lib/state/chatEngineState.svelte";
    import type { RagState } from "$lib/state/ragState.svelte";
    import type { SpeechState } from "$lib/state/speechState.svelte";
    import type { ConfirmModalState } from "$lib/state/confirmModalState.svelte";
    import type { AnimeMascotState } from "$lib/state/animeMascotState.svelte";
    import SettingsAppearanceTab from "./SettingsAppearanceTab.svelte";
    import SettingsModelTab from "./SettingsModelTab.svelte";
    import SettingsAudioTab from "./SettingsAudioTab.svelte";
    import SettingsRagTab from "./SettingsRagTab.svelte";

    let {
        visible = $bindable(false),
        activeTab = $bindable("appearance"),
        settings,
        engine,
        rag,
        speech,
        confirmModal,
        anime,
    }: {
        visible: boolean;
        activeTab: "appearance" | "model" | "audio" | "rag";
        settings: SettingsState;
        engine: ChatEngineState;
        rag: RagState;
        speech: SpeechState;
        confirmModal: ConfirmModalState;
        anime: AnimeMascotState;
    } = $props();

    function saveSettings(): void {
        settings.save();
        visible = false;
    }

    async function clearAllData(): Promise<void> {
        const confirmed = await confirmModal.show(
            "¿Confirmas el borrado de todos los datos (caché del modelo, historial y ajustes)?",
            "confirm",
            "Restablecer aplicación"
        );

        if (!confirmed) {
            return;
        }

        try {
            localStorage.clear();
            sessionStorage.clear();

            if (typeof caches !== "undefined") {
                const keys = await caches.keys();
                await Promise.all(keys.map((key) => caches.delete(key)));
            }

            if (typeof indexedDB !== "undefined" && indexedDB.databases) {
                const dbs = await indexedDB.databases();
                for (const db of dbs) {
                    if (db.name) {
                        indexedDB.deleteDatabase(db.name);
                    }
                }
            }

            window.location.assign(window.location.origin);
        } catch (error) {
            console.error("Failed to clear data:", error);
            await confirmModal.show(
                "Ocurrió un error al limpiar los datos locales.",
                "alert",
                "Error"
            );
        }
    }
</script>

<!-- Floating Centered Settings Modal (90% high, 70% wide on medium+ screens) -->
{#if visible}
    <!-- Backdrop overlay -->
    <div class="modal modal-open" on:click={() => visible = false}>
        <!-- Modal Box -->
        <div
            class="modal-box w-full max-w-4xl h-[90%] p-0 rounded-2xl flex flex-col overflow-hidden text-left bg-base-100"
            on:click|stopPropagation
        >
            <!-- Modal Header -->
            <div class="flex items-center justify-between p-5 border-b border-outline-variant/30 shrink-0">
                <h2 class="font-display text-sm font-semibold text-base-content flex items-center gap-2">
                    <i class="fa-solid fa-sliders text-primary"></i> Ajustes de la aplicación
                </h2>
                <button
                    type="button"
                    class="btn btn-ghost btn-sm btn-square text-outline"
                    on:click={() => visible = false}
                >
                    <i class="fa-solid fa-xmark text-lg"></i>
                </button>
            </div>

            <!-- Body: sidebar nav + content panel -->
            <div class="flex-1 flex overflow-hidden">
                <!-- Settings Category Nav -->
                <nav class="w-44 md:w-52 shrink-0 border-r border-outline-variant/30 bg-base-100 p-2 space-y-1 overflow-y-auto">
                    <button
                        type="button"
                        class="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors {activeTab === 'appearance' ? 'bg-primary/10 text-primary' : 'text-outline hover:bg-base-300/60 hover:text-base-content'}"
                        on:click={() => activeTab = 'appearance'}
                    >
                        <i class="fa-solid fa-palette text-sm w-4 text-center"></i> Apariencia
                    </button>
                    <button
                        type="button"
                        class="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors {activeTab === 'model' ? 'bg-primary/10 text-primary' : 'text-outline hover:bg-base-300/60 hover:text-base-content'}"
                        on:click={() => activeTab = 'model'}
                    >
                        <i class="fa-solid fa-microchip text-sm w-4 text-center"></i> Modelo
                    </button>
                    <button
                        type="button"
                        class="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors {activeTab === 'audio' ? 'bg-primary/10 text-primary' : 'text-outline hover:bg-base-300/60 hover:text-base-content'}"
                        on:click={() => activeTab = 'audio'}
                    >
                        <i class="fa-solid fa-volume-high text-sm w-4 text-center"></i> Audio
                    </button>
                    <button
                        type="button"
                        class="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors {activeTab === 'rag' ? 'bg-primary/10 text-primary' : 'text-outline hover:bg-base-300/60 hover:text-base-content'}"
                        on:click={() => activeTab = 'rag'}
                    >
                        <i class="fa-solid fa-database text-sm w-4 text-center"></i> Conocimiento
                    </button>
                </nav>

                <!-- Modal Body -->
                {#if activeTab === 'appearance'}
                    <SettingsAppearanceTab {settings} {anime} />
                {:else if activeTab === 'model'}
                    <SettingsModelTab {settings} {engine} />
                {:else if activeTab === 'audio'}
                    <SettingsAudioTab {settings} {speech} />
                {:else if activeTab === 'rag'}
                    <SettingsRagTab {rag} />
                {/if}
            </div>

            <!-- Modal Footer -->
            <div class="p-5 border-t border-outline-variant/30 flex flex-col sm:flex-row items-center justify-between gap-3 bg-base-100 shrink-0">
                <div>
                    <button
                        class="bg-white hover:bg-red-50 dark:bg-base-300 dark:hover:bg-base-300/80 text-red-600 dark:text-base-content border border-red-500 rounded-xl px-4 py-2.5 transition-all text-xs flex items-center justify-center gap-2 clickable"
                        on:click={() => clearAllData()}
                    >
                        <i class="fa-solid fa-triangle-exclamation"></i> Limpiar caché y datos
                    </button>
                </div>
                <div class="flex items-center gap-2 w-full sm:w-auto">
                    <button
                        class="flex-1 sm:flex-none bg-base-100 hover:bg-base-300/80 text-base-content/80 border border-outline-variant/50 rounded-xl px-4 py-2.5 transition-all text-xs flex items-center justify-center gap-2 clickable font-medium"
                        on:click={() => settings.applyDefaults()}
                    >
                        <i class="fa-solid fa-rotate-left"></i> Restablecer por defecto
                    </button>
                    <button
                        class="flex-1 sm:flex-none bg-primary hover:bg-primary/90 text-primary-content font-medium rounded-xl px-5 py-2.5 transition-all text-xs flex items-center justify-center gap-2 clickable shadow-sm"
                        on:click={saveSettings}
                        disabled={settings.settings.systemMessageContent.length === 0}
                    >
                        <i class="fa-solid fa-check"></i> Guardar ajustes
                    </button>
                </div>
            </div>
        </div>
    </div>
{/if}

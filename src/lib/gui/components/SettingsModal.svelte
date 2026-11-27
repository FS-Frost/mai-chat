<script lang="ts">
    import type { SettingsState } from "$lib/state/settingsState.svelte";
    import type { ChatEngineState } from "$lib/state/chatEngineState.svelte";
    import type { KnowledgeStore } from "$lib/state/knowledgeStore.svelte";
    import type { SpeechState } from "$lib/state/speechState.svelte";
    import type { ConfirmModalState } from "$lib/state/confirmModalState.svelte";
    import type { AnimeMascotState } from "$lib/state/animeMascotState.svelte";
    import { dialog } from "$lib/gui/actions/dialog";
    import { t, type TranslationKey } from "$lib/i18n/index.svelte";
    import SettingsAppearanceTab from "./SettingsAppearanceTab.svelte";
    import SettingsModelTab from "./SettingsModelTab.svelte";
    import SettingsAudioTab from "./SettingsAudioTab.svelte";
    import SettingsRagTab from "./SettingsRagTab.svelte";

    type Tab = "appearance" | "model" | "audio" | "rag";

    let {
        visible = $bindable(false),
        activeTab = $bindable("appearance"),
        settings,
        engine,
        knowledge,
        speech,
        confirmModal,
        anime,
    }: {
        visible: boolean;
        activeTab: Tab;
        settings: SettingsState;
        engine: ChatEngineState;
        knowledge: KnowledgeStore;
        speech: SpeechState;
        confirmModal: ConfirmModalState;
        anime: AnimeMascotState;
    } = $props();

    const tabs: { id: Tab; icon: string; label: TranslationKey }[] = [
        { id: "appearance", icon: "fa-palette", label: "settings.tab.appearance" },
        { id: "model", icon: "fa-microchip", label: "settings.tab.model" },
        { id: "audio", icon: "fa-volume-high", label: "settings.tab.audio" },
        { id: "rag", icon: "fa-database", label: "settings.tab.rag" },
    ];

    function close(): void {
        // The confirm modal sits above this one and handles its own Escape.
        if (confirmModal.visible) {
            return;
        }
        visible = false;
    }

    function saveSettings(): void {
        settings.save();
        visible = false;
    }

    async function clearAllData(): Promise<void> {
        const confirmed = await confirmModal.show(
            t("settings.clearAllConfirm"),
            "confirm",
            t("settings.clearAllTitle"),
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
            await confirmModal.show(t("settings.clearAllError"), "alert", t("common.error"));
        }
    }

    function onTabKeydown(e: KeyboardEvent, index: number): void {
        const delta = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
        if (delta === 0) {
            return;
        }
        e.preventDefault();
        const next = tabs[(index + delta + tabs.length) % tabs.length];
        activeTab = next.id;
        document.getElementById(`settings-tab-${next.id}`)?.focus();
    }
</script>

{#if visible}
    <div class="modal modal-open" role="presentation" onclick={(e) => { if (e.target === e.currentTarget) close(); }}>
        <!-- Full screen on phones, centered 90%-high box from md up -->
        <div
            class="modal-box w-full max-w-none h-full max-h-none p-0 rounded-none md:max-w-4xl md:h-[90%] md:max-h-[90vh] md:rounded-2xl flex flex-col overflow-hidden text-left bg-base-100"
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-modal-title"
            tabindex="-1"
            use:dialog={close}
        >
            <div class="flex items-center justify-between px-5 py-4 border-b border-outline-variant/30 shrink-0" style="padding-top: max(1rem, env(safe-area-inset-top));">
                <h2 id="settings-modal-title" class="font-display text-base font-semibold text-base-content flex items-center gap-2">
                    <i class="fa-solid fa-sliders text-primary" aria-hidden="true"></i> {t("settings.title")}
                </h2>
                <button
                    type="button"
                    class="btn btn-ghost btn-sm btn-square text-outline"
                    aria-label={t("common.close")}
                    title={t("common.close")}
                    onclick={close}
                >
                    <i class="fa-solid fa-xmark text-lg" aria-hidden="true"></i>
                </button>
            </div>

            <div class="flex-1 flex flex-col md:flex-row overflow-hidden">
                <!-- Tabs: horizontal scroller on phones, vertical rail from md up -->
                <div
                    class="shrink-0 flex md:flex-col gap-1 overflow-x-auto md:overflow-y-auto md:w-52 border-b md:border-b-0 md:border-r border-outline-variant/30 bg-base-100 p-2"
                    role="tablist"
                    aria-label={t("settings.title")}
                >
                    {#each tabs as tab, index (tab.id)}
                        <button
                            type="button"
                            id="settings-tab-{tab.id}"
                            role="tab"
                            aria-selected={activeTab === tab.id}
                            aria-controls="settings-panel"
                            tabindex={activeTab === tab.id ? 0 : -1}
                            class="shrink-0 md:w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors {activeTab === tab.id ? 'bg-primary/15 text-base-content' : 'text-outline hover:bg-base-300/60 hover:text-base-content'}"
                            onclick={() => (activeTab = tab.id)}
                            onkeydown={(e) => onTabKeydown(e, index)}
                        >
                            <i class="fa-solid {tab.icon} text-sm w-4 text-center" aria-hidden="true"></i> {t(tab.label)}
                        </button>
                    {/each}
                </div>

                <div id="settings-panel" role="tabpanel" aria-labelledby="settings-tab-{activeTab}" class="flex-1 flex flex-col overflow-hidden">
                    {#if activeTab === "appearance"}
                        <SettingsAppearanceTab {settings} {anime} />
                    {:else if activeTab === "model"}
                        <SettingsModelTab {settings} {engine} {confirmModal} />
                    {:else if activeTab === "audio"}
                        <SettingsAudioTab {settings} {speech} />
                    {:else if activeTab === "rag"}
                        <SettingsRagTab {knowledge} />
                    {/if}
                </div>
            </div>

            <div
                class="px-5 py-4 border-t border-outline-variant/30 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-base-100 shrink-0"
                style="padding-bottom: max(1rem, env(safe-area-inset-bottom));"
            >
                <button type="button" class="btn btn-sm btn-outline btn-error gap-2" onclick={() => clearAllData()}>
                    <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i> {t("settings.clearAll")}
                </button>
                <div class="flex items-center gap-2">
                    <button type="button" class="btn btn-sm btn-ghost border border-outline-variant/50 flex-1 sm:flex-none gap-2" onclick={() => settings.applyDefaults()}>
                        <i class="fa-solid fa-rotate-left" aria-hidden="true"></i> {t("settings.restoreDefaults")}
                    </button>
                    <button type="button" class="btn btn-sm btn-primary flex-1 sm:flex-none gap-2" onclick={saveSettings}>
                        <i class="fa-solid fa-check" aria-hidden="true"></i> {t("settings.save")}
                    </button>
                </div>
            </div>
        </div>
    </div>
{/if}

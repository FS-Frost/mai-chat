<script lang="ts">
    import Select from "$lib/gui/components/Select.svelte";
    import { models } from "$lib/models";
    import { sizeToString } from "$lib/utils/format";
    import type { SettingsState } from "$lib/state/settingsState.svelte";
    import type { ChatEngineState } from "$lib/state/chatEngineState.svelte";
    import type { ConfirmModalState } from "$lib/state/confirmModalState.svelte";
    import { t } from "$lib/i18n/index.svelte";

    let {
        settings,
        engine,
        confirmModal,
    }: {
        settings: SettingsState;
        engine: ChatEngineState;
        confirmModal: ConfirmModalState;
    } = $props();

    let showOnlyToolCallingModels: boolean = $state(false);
    let checkingCache: boolean = $state(true);

    const filteredModels = $derived.by(() => {
        let list = settings.settings.lowResources
            ? models.filter((x) => x.lowResourcesRequired)
            : models;
        if (showOnlyToolCallingModels) {
            list = list.filter((x) => (x as any).supportsToolCalling);
        }
        return list;
    });

    $effect(() => {
        engine.refreshCachedModels().finally(() => (checkingCache = false));
    });

    async function deleteCachedModel(modelId: string): Promise<void> {
        const confirmed = await confirmModal.show(
            t("model.deleteConfirm", { model: modelId }),
            "confirm",
            t("model.deleteTitle"),
        );
        if (!confirmed) {
            return;
        }

        try {
            await engine.deleteModel(modelId);
        } catch (error) {
            console.error("Failed to delete model:", error);
            await confirmModal.show(
                t("model.deleteError", { msg: error instanceof Error ? error.message : String(error) }),
                "alert",
                t("common.error"),
            );
        }
    }
</script>

<div class="flex-1 overflow-y-auto p-4 md:p-6 space-y-6">
    <section class="space-y-3" aria-labelledby="model-section">
        <h3 id="model-section" class="settings-section-title">{t("model.section")}</h3>
        <div class="divide-y divide-outline-variant/20 rounded-2xl glass-card">
            <div class="relative settings-row flex-wrap sm:flex-nowrap">
                <div class="settings-row-text">
                    <span class="settings-row-label">{t("model.model")}</span>
                    <span class="settings-row-desc">{t("model.modelDesc")}</span>
                </div>
                <Select
                    value={settings.settings.selectedModel}
                    onselect={(v) => { settings.settings.selectedModel = v; engine.handleSelectedModelUpdated(); }}
                    disabled={engine.loadingModel || engine.thinking}
                    ariaLabel={t("model.model")}
                    class="w-full sm:w-72 shrink-0"
                    expandOnOpen={true}
                    options={filteredModels.map((model) => ({
                        value: model.id,
                        label: `${model.id} (${sizeToString(model.vramRequiredInMB)}) — ${model.supportsToolCalling ? t("model.withTools") : t("model.withoutTools")}`,
                    }))}
                />
            </div>
            <label class="settings-row cursor-pointer">
                <div class="settings-row-text">
                    <span class="settings-row-label">{t("model.lowRes")}</span>
                    <span class="settings-row-desc">{t("model.lowResDesc")}</span>
                </div>
                <input type="checkbox" bind:checked={settings.settings.lowResources} class="toggle toggle-primary toggle-sm shrink-0" />
            </label>
            <label class="settings-row cursor-pointer">
                <div class="settings-row-text">
                    <span class="settings-row-label">{t("model.cacheIdb")}</span>
                    <span class="settings-row-desc">{t("model.cacheIdbDesc")}</span>
                </div>
                <input type="checkbox" bind:checked={settings.settings.useIndexedDBCache} class="toggle toggle-primary toggle-sm shrink-0" />
            </label>
            <label class="settings-row cursor-pointer">
                <div class="settings-row-text">
                    <span class="settings-row-label">{t("model.streaming")}</span>
                    <span class="settings-row-desc">{t("model.streamingDesc")}</span>
                </div>
                <input type="checkbox" bind:checked={settings.settings.streamResponses} class="toggle toggle-primary toggle-sm shrink-0" />
            </label>
            <div class="flex flex-col gap-2.5 px-4 py-3">
                <label class="flex items-center justify-between gap-4 cursor-pointer">
                    <div class="settings-row-text">
                        <span class="settings-row-label">{t("model.onlyTools")}</span>
                        <span class="settings-row-desc">{t("model.onlyToolsDesc")}</span>
                    </div>
                    <input type="checkbox" bind:checked={showOnlyToolCallingModels} class="toggle toggle-primary toggle-sm shrink-0" />
                </label>
                <div class="text-xs text-base-content/80 leading-relaxed bg-base-200 border border-outline-variant/30 p-3 rounded-lg">
                    <strong>{t("model.toolsHelpTitle")}</strong> {t("model.toolsHelp")}
                </div>
            </div>
        </div>
    </section>

    <section class="space-y-3" aria-labelledby="downloaded-section">
        <h3 id="downloaded-section" class="settings-section-title">{t("model.downloaded")}</h3>
        <div class="divide-y divide-outline-variant/20 rounded-2xl glass-card" aria-live="polite">
            {#if checkingCache}
                <div class="px-4 py-3 text-sm text-outline">{t("model.checking")}</div>
            {:else if engine.cachedModels.length === 0}
                <div class="px-4 py-3 text-sm text-outline">{t("model.noneDownloaded")}</div>
            {:else}
                {#each engine.cachedModels as modelId (modelId)}
                    <div class="settings-row">
                        <div class="settings-row-text">
                            <span class="settings-row-label truncate">{modelId}</span>
                            {#if modelId === engine.loadedModel}
                                <span class="text-xs text-primary">{t("model.loadedInMemory")}</span>
                            {/if}
                        </div>
                        <button
                            type="button"
                            class="btn btn-ghost btn-sm btn-square text-error shrink-0"
                            aria-label={t("model.delete", { model: modelId })}
                            title={t("model.delete", { model: modelId })}
                            disabled={engine.loadingModel || engine.thinking || engine.deletingModel !== ""}
                            onclick={() => deleteCachedModel(modelId)}
                        >
                            {#if engine.deletingModel === modelId}
                                <span class="loading loading-spinner loading-xs" aria-hidden="true"></span>
                            {:else}
                                <i class="fa-solid fa-trash" aria-hidden="true"></i>
                            {/if}
                        </button>
                    </div>
                {/each}
            {/if}
        </div>
    </section>

    <section class="space-y-3" aria-labelledby="prompt-section">
        <h3 id="prompt-section" class="settings-section-title">
            <label for="system-prompt">{t("model.systemPrompt")}</label>
        </h3>
        <div class="flex flex-col space-y-1.5">
            <textarea
                id="system-prompt"
                bind:value={settings.settings.systemMessageContent}
                placeholder={t("prompt.default")}
                aria-describedby="prompt-help"
                class="textarea textarea-bordered w-full min-h-[120px] text-sm"
            ></textarea>
            <span id="prompt-help" class="text-xs text-outline">{t("model.systemPromptHelp")}</span>
        </div>
    </section>
</div>

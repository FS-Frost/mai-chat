<script lang="ts">
    import ModelPicker from "$lib/gui/components/ModelPicker.svelte";
    import { availableContextWindows, contextWindowOptions, estimateVramMB, findModel, findModelById, modelDisplayName, paramsBillions } from "$lib/models";
    import { device } from "$lib/hardware/deviceState.svelte";
    import { formatTokensPerS } from "$lib/hardware/profile";
    import { singleShotTokens } from "$lib/context/feeding";
    import { sizeToString } from "$lib/utils/format";
    import type { SettingsState } from "$lib/state/settingsState.svelte";
    import type { ChatEngineState } from "$lib/state/chatEngineState.svelte";
    import type { ConfirmModalState } from "$lib/state/confirmModalState.svelte";
    import { t, type TranslationKey } from "$lib/i18n/index.svelte";

    let {
        settings,
        engine,
        confirmModal,
    }: {
        settings: SettingsState;
        engine: ChatEngineState;
        confirmModal: ConfirmModalState;
    } = $props();

    let checkingCache: boolean = $state(true);

    const entry = $derived(engine.selectedEntry);
    const variant = $derived(engine.selectedVariant);
    const availableWindows = $derived(availableContextWindows(entry));

    $effect(() => {
        engine.refreshCachedModels().finally(() => (checkingCache = false));
        engine.detectGpuInfo();
    });

    const gpuLabel = $derived.by(() => {
        const gpu = engine.gpuInfo;
        if (gpu === null) return t("model.gpuChecking");
        if (gpu === "none") return t("model.gpuNone");
        const parts = [gpu.vendor.toUpperCase(), gpu.architecture, gpu.description].filter(Boolean);
        return parts.length > 0 ? parts.join(" · ") : t("model.gpuUnknown");
    });

    // Speeds measured on this device, per model used here.
    const measuredSpeeds = $derived.by(() => {
        const { decode, prefill } = device.measurements;
        return Object.entries(decode).flatMap(([key, tps]) => {
            const model = findModel(key);
            if (!model) return [];
            const name = modelDisplayName(model);
            return [prefill[key]
                ? t("model.deviceSpeedRowPrefill", { model: name, decode: formatTokensPerS(tps), prefill: formatTokensPerS(prefill[key]) })
                : t("model.deviceSpeedRow", { model: name, decode: formatTokensPerS(tps) })];
        });
    });

    function messageText(content: unknown): string {
        return typeof content === "string" ? content : JSON.stringify(content, null, 2);
    }

    const lastRequestSummary = $derived.by(() => {
        const request = engine.lastRequest;
        if (!request) return "";
        const chars = request.messages.reduce((sum, m) => sum + messageText(m.content ?? "").length, 0);
        return t("model.lastContextSummary", { n: request.messages.length, chars, model: request.model });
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
        <h3 id="model-section" class="settings-section-title">{t("model.model")}</h3>
        <ModelPicker {settings} {engine} disabled={engine.loadingModel || engine.thinking} />
    </section>

    <section class="space-y-3" aria-labelledby="context-section">
        <h3 id="context-section" class="settings-section-title">{t("context.title")}</h3>
        <div class="rounded-2xl glass-card px-4 py-3 space-y-3">
            <p class="text-xs text-outline leading-relaxed">{t("context.desc")}</p>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2" role="radiogroup" aria-labelledby="context-section">
                {#each contextWindowOptions as option (option)}
                    {@const tooBig = !availableWindows.includes(option)}
                    {@const active = engine.activeContextWindow === option}
                    <button
                        type="button"
                        role="radio"
                        aria-checked={active}
                        disabled={tooBig || engine.loadingModel || engine.thinking}
                        class="flex flex-col items-center gap-0.5 rounded-xl border px-3 py-2 transition-colors disabled:cursor-not-allowed disabled:border-dashed disabled:text-outline {active ? 'border-primary bg-primary/15' : 'border-outline-variant hover:bg-base-300/40'}"
                        onclick={() => { settings.settings.contextWindow = option; engine.handleSelectedModelUpdated(); }}
                    >
                        <span class="text-sm font-semibold text-base-content">{t("context.option", { k: option / 1024 })}</span>
                        <span class="text-xs font-mono text-outline">{t("context.vram", { size: sizeToString(estimateVramMB(entry, option, variant.f16)) })}</span>
                    </button>
                {/each}
            </div>
            <p class="text-xs text-outline leading-relaxed">
                {t("context.max", { model: modelDisplayName(entry), k: Math.max(...availableWindows) / 1024 })}
                {t("context.feedNote", { tokens: singleShotTokens(paramsBillions(entry)) })}
            </p>
        </div>
    </section>

    <section class="space-y-3" aria-labelledby="engine-section">
        <h3 id="engine-section" class="settings-section-title">{t("model.section")}</h3>
        <div class="divide-y divide-outline-variant/20 rounded-2xl glass-card">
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
            <div class="px-4 py-3">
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
                            <span class="settings-row-label truncate">
                                {engine.modelLabel(modelId)}
                                {#if !findModelById(modelId)}
                                    <span class="badge badge-sm badge-ghost ml-1">{t("catalog.retired")}</span>
                                {/if}
                            </span>
                            <span class="text-xs font-mono text-outline truncate">{modelId}</span>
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

    <section class="space-y-3" aria-labelledby="diagnostics-section">
        <h3 id="diagnostics-section" class="settings-section-title">{t("model.diagnostics")}</h3>
        <div class="divide-y divide-outline-variant/20 rounded-2xl glass-card">
            <div class="px-4 py-3 space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="settings-row-label">{t("model.gpu")}</span>
                    <span class="font-mono text-sm text-base-content break-all" aria-live="polite">{gpuLabel}</span>
                </div>
                <p class="text-xs text-outline leading-relaxed">{t("model.gpuHint")}</p>
            </div>
            <div class="px-4 py-3 space-y-3">
                <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                    <dt class="text-outline">{t("model.deviceClass")}</dt>
                    <dd class="text-base-content">{t(`device.class.${device.profile.gpuClass}` as TranslationKey)}</dd>
                    <dt class="text-outline">{t("model.deviceReadOnce")}</dt>
                    <dd class="font-mono text-base-content">{t("model.deviceReadOnceValue", { tokens: singleShotTokens(paramsBillions(entry)), model: modelDisplayName(entry) })}</dd>
                </dl>
                <div class="space-y-1">
                    <span class="text-sm text-outline">{t("model.deviceSpeeds")}</span>
                    {#if measuredSpeeds.length > 0}
                        <ul class="space-y-0.5 text-xs font-mono text-base-content">
                            {#each measuredSpeeds as row (row)}
                                <li>{row}</li>
                            {/each}
                        </ul>
                    {:else}
                        <p class="text-xs text-outline leading-relaxed">{t("model.deviceSpeedsNone")}</p>
                    {/if}
                </div>
                {#if device.measurements.learnedPrefillScale !== null}
                    <p class="text-xs text-outline leading-relaxed">{t("model.deviceLearned")}</p>
                {/if}
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="text-xs text-outline leading-relaxed">{t("model.deviceResetDesc")}</span>
                    <button type="button" class="btn btn-ghost btn-xs border border-outline-variant/50" onclick={() => device.reset()}>
                        {t("model.deviceReset")}
                    </button>
                </div>
            </div>
            <dl class="px-4 py-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                <dt class="text-outline">{t("model.contextWindowActive")}</dt>
                <dd class="font-mono text-base-content">{engine.loadedContext || engine.activeContextWindow}</dd>
                <dt class="text-outline">{t("model.variant")}</dt>
                <dd class="font-mono text-base-content">{variant.f16 ? "q4f16" : "q4f32"} · {variant.id}</dd>
                {#if engine.lastContextInfo}
                    <dt class="text-outline">{t("model.breakdown")}</dt>
                    <dd class="font-mono text-base-content text-xs">{t("model.breakdownDetail", {
                        system: engine.lastContextInfo.system,
                        knowledge: engine.lastContextInfo.knowledge,
                        history: engine.lastContextInfo.history,
                        current: engine.lastContextInfo.current,
                    })}</dd>
                    {#if engine.lastContextInfo.dropped > 0}
                        <dt class="text-outline">{t("model.droppedCount", { n: engine.lastContextInfo.dropped })}</dt>
                        <dd></dd>
                    {/if}
                {/if}
            </dl>
            <details class="px-4 py-3 group/details">
                <summary class="cursor-pointer settings-row-label flex items-center justify-between gap-2 list-none">
                    <span>{t("model.lastContext")}</span>
                    <i class="fa-solid fa-chevron-down text-xs text-outline transition-transform group-open/details:rotate-180" aria-hidden="true"></i>
                </summary>
                <div class="mt-3 space-y-2">
                    {#if engine.lastRequest}
                        <p class="text-xs text-outline font-mono break-all">{lastRequestSummary}</p>
                        <!-- Focusable so keyboard users can scroll it -->
                        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
                        <ol class="space-y-2 max-h-80 overflow-y-auto" tabindex="0" aria-label={t("model.lastContext")}>
                            {#each engine.lastRequest.messages as m, i (i)}
                                <li class="rounded-lg border border-outline-variant/40 bg-base-200 p-2">
                                    <span class="text-xs font-semibold font-mono text-base-content/80">{i + 1}. {m.role}</span>
                                    <pre class="mt-1 text-xs font-mono whitespace-pre-wrap break-words text-base-content/90">{messageText(m.content ?? "")}</pre>
                                </li>
                            {/each}
                        </ol>
                    {:else}
                        <p class="text-sm text-outline">{t("model.lastContextEmpty")}</p>
                    {/if}
                </div>
            </details>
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

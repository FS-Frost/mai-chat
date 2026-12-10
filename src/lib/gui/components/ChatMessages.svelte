<script lang="ts">
    import type { ChatSessionsState } from "$lib/state/chatSessionsState.svelte";
    import type { SettingsState } from "$lib/state/settingsState.svelte";
    import type { SpeechState } from "$lib/state/speechState.svelte";
    import type { ChatEngineState } from "$lib/state/chatEngineState.svelte";
    import { modelDisplayName } from "$lib/models";
    import { sizeToString } from "$lib/utils/format";
    import { t, type TranslationKey } from "$lib/i18n/index.svelte";
    import MessageBubble from "./MessageBubble.svelte";

    let {
        sessions,
        settings,
        speech,
        engine,
        onChooseModel,
    }: {
        sessions: ChatSessionsState;
        settings: SettingsState;
        speech: SpeechState;
        engine: ChatEngineState;
        onChooseModel: () => void;
    } = $props();

    const suggestions: { title: TranslationKey; desc: TranslationKey; prompt: TranslationKey }[] = [0, 1, 2, 3].map((i) => ({
        title: `empty.s${i}.title` as TranslationKey,
        desc: `empty.s${i}.desc` as TranslationKey,
        prompt: `empty.s${i}.prompt` as TranslationKey,
    }));

    const selectedModelSize = $derived(
        sizeToString(engine.selectedVariant.vram),
    );

    const needsDownload = $derived(
        engine.webgpuSupported !== false && engine.cacheChecked && !engine.selectedModelReady,
    );

    const suggestionsDisabled = $derived(
        engine.inputBlocked || !engine.cacheChecked || engine.loadingModel || engine.thinking,
    );

    function usePrompt(prompt: string): void {
        engine.promt = prompt;
        engine.processPromt();
    }

    function bindPivot(node: HTMLElement) {
        engine.pivotEl = node;
        return {
            destroy() {
                if (engine.pivotEl === node) {
                    engine.pivotEl = null;
                }
            },
        };
    }
</script>

<div class="flex-1 overflow-y-auto bg-base-100">
    <div class="max-w-3xl mx-auto px-4 py-6 md:py-8 space-y-6" role="log" aria-live="polite" aria-relevant="additions">
        {#if sessions.messages.length === 0}
            <div class="flex flex-col items-center text-center py-8 md:py-14 animate-fade-in">
                <div class="max-w-md space-y-3">
                    <h2 class="font-display text-3xl md:text-4xl font-bold text-base-content tracking-tight">
                        {t("app.name")}
                    </h2>
                    <p class="text-sm md:text-base text-base-content/80 leading-relaxed">
                        {t("empty.subtitle")}
                    </p>
                </div>

                {#if engine.webgpuSupported === false}
                    <div class="w-full max-w-md mt-8 p-5 rounded-2xl border border-warning/50 bg-warning/10 text-left space-y-2" role="alert">
                        <h3 class="flex items-center gap-2 text-base font-semibold text-base-content">
                            <i class="fa-solid fa-triangle-exclamation text-warning" aria-hidden="true"></i>
                            {t("noWebgpu.title")}
                        </h3>
                        <p class="text-sm text-base-content/85 leading-relaxed">{t("noWebgpu.body")}</p>
                        <p class="text-sm text-base-content/85 leading-relaxed">{t("noWebgpu.browsers")}</p>
                    </div>
                {:else if needsDownload && !engine.loadingModel}
                    <div class="w-full max-w-md mt-8 p-5 rounded-2xl glass-card text-left space-y-4">
                        <div class="space-y-1">
                            <h3 class="flex items-center gap-2 text-base font-semibold text-base-content">
                                <i class="fa-solid fa-cloud-arrow-down text-primary" aria-hidden="true"></i>
                                {t("welcome.title")}
                            </h3>
                            <p class="text-sm text-base-content/80 leading-relaxed">{t("welcome.body")}</p>
                        </div>
                        <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                            <dt class="text-outline">{t("welcome.model")}</dt>
                            <dd class="font-mono text-base-content break-all">{modelDisplayName(engine.selectedEntry)}</dd>
                            <dt class="text-outline">{t("welcome.size")}</dt>
                            <dd class="font-mono text-base-content">{selectedModelSize}</dd>
                        </dl>
                        <div class="flex flex-col sm:flex-row gap-2">
                            <button type="button" class="btn btn-primary btn-sm flex-1 gap-2" onclick={() => engine.loadModel()}>
                                <i class="fa-solid fa-download" aria-hidden="true"></i> {t("welcome.download")}
                            </button>
                            <button type="button" class="btn btn-ghost btn-sm border border-outline-variant/50" onclick={onChooseModel}>
                                {t("welcome.changeModel")}
                            </button>
                        </div>
                    </div>
                {/if}

                {#if engine.webgpuSupported !== false}
                    <div class="w-full max-w-xl text-left space-y-3 pt-8">
                        <h3 class="text-xs font-bold text-outline uppercase tracking-wider px-1">{t("empty.examples")}</h3>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {#each suggestions as sug}
                                <button
                                    type="button"
                                    class="group glass-card rounded-2xl text-left transition-all duration-200 p-4 disabled:cursor-not-allowed"
                                    disabled={suggestionsDisabled}
                                    onclick={() => usePrompt(t(sug.prompt))}
                                >
                                    <span class="block font-semibold text-sm text-base-content group-disabled:text-outline truncate">{t(sug.title)}</span>
                                    <span class="block text-xs text-base-content/75 group-disabled:text-outline mt-1 leading-normal line-clamp-2">{t(sug.desc)}</span>
                                </button>
                            {/each}
                        </div>
                    </div>
                {/if}
            </div>
        {:else}
            {#each sessions.messages as msg, index (index)}
                {#if msg.role === "user" || msg.role === "assistant"}
                    <MessageBubble {msg} {index} isLast={index === sessions.messages.length - 1} {settings} {speech} {engine} />
                {/if}
            {/each}
        {/if}

        {#if engine.thinking && !engine.writtingResponse}
            <div class="chat chat-start" aria-live="polite">
                <div class="chat-header text-xs font-semibold text-base-content/75 mb-1">{t("message.mai")}</div>
                <div class="chat-bubble bg-base-100 border border-outline-variant/40 shadow-sm flex items-center gap-2 text-sm">
                    <span class="loading loading-dots loading-xs text-primary" aria-hidden="true"></span>
                    <span class="text-sm font-medium text-base-content/80">{engine.thinkingMessage}</span>
                </div>
            </div>
        {/if}

        <div use:bindPivot></div>
    </div>
</div>

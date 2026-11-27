<script lang="ts">
    import type { ChatEngineState } from "$lib/state/chatEngineState.svelte";
    import type { AttachmentsState } from "$lib/state/attachmentsState.svelte";
    import type { SpeechState } from "$lib/state/speechState.svelte";
    import type { SettingsState } from "$lib/state/settingsState.svelte";
    import { models } from "$lib/models";
    import { sizeToString } from "$lib/utils/format";
    import { t } from "$lib/i18n/index.svelte";

    const maxTextareaHeightPx = 160;

    let {
        engine,
        attachments,
        speech,
        settings,
        hasMessages,
    }: {
        engine: ChatEngineState;
        attachments: AttachmentsState;
        speech: SpeechState;
        settings: SettingsState;
        hasMessages: boolean;
    } = $props();

    let fileInput: HTMLInputElement | null = $state(null);
    let textareaEl: HTMLTextAreaElement | null = $state(null);

    const busy = $derived(engine.loadingModel || engine.thinking);
    const disabled = $derived(busy || engine.inputBlocked);
    const showDownloadNotice = $derived(
        hasMessages && engine.webgpuSupported !== false && engine.cacheChecked && !engine.selectedModelReady && !engine.loadingModel,
    );
    const placeholder = $derived(
        busy ? t("input.processing") : engine.inputBlocked ? t("input.unavailable") : t("input.placeholder"),
    );
    const selectedModelSize = $derived(
        sizeToString(models.find((m) => m.id === settings.settings.selectedModel)?.vramRequiredInMB ?? 0),
    );

    function bindInputEl(node: HTMLTextAreaElement) {
        engine.inputPromptEl = node;
        return {
            destroy() {
                if (engine.inputPromptEl === node) {
                    engine.inputPromptEl = null;
                }
            },
        };
    }

    // Auto-grow the textarea with its content (also shrinks back when the prompt is cleared).
    $effect(() => {
        void engine.promt;
        if (!textareaEl) return;
        textareaEl.style.height = "auto";
        textareaEl.style.height = `${Math.min(textareaEl.scrollHeight, maxTextareaHeightPx)}px`;
    });

    function handleMicClick(): void {
        speech.toggleVoiceRecording((text) => {
            engine.promt = (engine.promt ? engine.promt + " " : "") + text;
        });
    }
</script>

<footer
    class="border-t border-outline-variant/30 glass px-3 md:px-4 pt-3 shrink-0"
    style="padding-bottom: max(0.75rem, env(safe-area-inset-bottom));"
>
    <div class="max-w-3xl mx-auto">
        {#if showDownloadNotice}
            <div class="flex flex-wrap items-center justify-between gap-2 mb-2 px-3 py-2 rounded-xl bg-info/10 border border-info/40 text-sm" role="status">
                <span class="text-base-content/90">
                    <i class="fa-solid fa-cloud-arrow-down text-info mr-1" aria-hidden="true"></i>
                    {t("welcome.inlineNotice", { model: settings.settings.selectedModel, size: selectedModelSize })}
                </span>
                <button type="button" class="btn btn-primary btn-xs" onclick={() => engine.loadModel()}>
                    {t("welcome.inlineDownload")}
                </button>
            </div>
        {/if}

        {#if attachments.pendingAttachments.length > 0}
            <ul class="flex flex-wrap gap-1.5 mb-2 px-1">
                {#each attachments.pendingAttachments as att}
                    <li class="inline-flex items-center gap-1.5 text-xs font-medium pl-2 pr-1 py-1 rounded-lg bg-base-300 text-base-content/90 max-w-[240px]">
                        <i class="fa-solid fa-paperclip text-outline" aria-hidden="true"></i>
                        <span class="truncate">{att.name}</span>
                        <button
                            type="button"
                            class="btn btn-ghost btn-xs btn-square text-outline hover:text-error"
                            aria-label={t("input.removeAttachment", { name: att.name })}
                            title={t("input.removeAttachment", { name: att.name })}
                            onclick={() => attachments.removePendingAttachment(att.name)}
                        >
                            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
                        </button>
                    </li>
                {/each}
            </ul>
        {/if}

        <div class="relative flex items-end gap-0.5 glass-card rounded-2xl focus-within:border-primary transition-colors duration-150 shadow-lg p-1.5">
            <!-- Attachments live only in this conversation, not in the local knowledge index -->
            <input bind:this={fileInput} type="file" multiple class="hidden" tabindex="-1" onchange={(e) => attachments.handleAttachmentInputChange(e)} />
            <button
                type="button"
                onclick={() => fileInput?.click()}
                disabled={disabled}
                class="btn btn-ghost btn-sm btn-square text-outline hover:text-base-content shrink-0"
                aria-label={t("input.attach")}
                title={t("input.attach")}
            >
                <i class="fa-solid fa-paperclip text-sm" aria-hidden="true"></i>
            </button>

            <button
                type="button"
                onclick={handleMicClick}
                disabled={disabled}
                class="btn btn-ghost btn-sm btn-square shrink-0 {speech.isRecordingVoz ? 'text-error animate-pulse' : 'text-outline hover:text-base-content'}"
                aria-pressed={speech.isRecordingVoz}
                aria-label={speech.isRecordingVoz ? t("input.listening") : t("input.dictate")}
                title={speech.isRecordingVoz ? t("input.listening") : t("input.dictate")}
            >
                <i class="fa-solid fa-microphone text-sm" aria-hidden="true"></i>
            </button>

            <textarea
                use:bindInputEl
                bind:this={textareaEl}
                bind:value={engine.promt}
                onkeydown={(e) => engine.handlePromtKeyDown(e)}
                {placeholder}
                aria-label={t("input.label")}
                disabled={disabled}
                rows="1"
                class="flex-1 min-h-[36px] resize-none bg-transparent py-1.5 px-2 text-sm md:text-base focus:outline-none placeholder:text-outline disabled:cursor-not-allowed"
                style="max-height: {maxTextareaHeightPx}px;"
            ></textarea>

            {#if engine.thinking || engine.writtingResponse}
                <button
                    type="button"
                    onclick={() => engine.stopResponse()}
                    class="btn btn-sm btn-square bg-base-300 hover:bg-error hover:text-error-content text-base-content/80 border-none shrink-0"
                    aria-label={t("input.stop")}
                    title={t("input.stop")}
                >
                    <i class="fa-solid fa-stop text-xs" aria-hidden="true"></i>
                </button>
            {:else}
                <button
                    type="button"
                    onclick={() => engine.processPromt()}
                    disabled={(engine.promt.trim().length === 0 && attachments.pendingAttachments.length === 0) || disabled}
                    class="btn btn-sm btn-square btn-primary shrink-0"
                    aria-label={t("input.send")}
                    title={t("input.send")}
                >
                    <i class="fa-solid fa-paper-plane text-xs" aria-hidden="true"></i>
                </button>
            {/if}
        </div>

        <p class="text-xs text-center text-outline mt-2 leading-snug">
            {t("input.footer")}
        </p>
    </div>
</footer>

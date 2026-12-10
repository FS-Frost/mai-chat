<script lang="ts">
    import type { ChatEngineState } from "$lib/state/chatEngineState.svelte";
    import type { AttachmentsState } from "$lib/state/attachmentsState.svelte";
    import type { SpeechState } from "$lib/state/speechState.svelte";
    import type { SettingsState } from "$lib/state/settingsState.svelte";
    import { modelDisplayName } from "$lib/models";
    import { sizeToString } from "$lib/utils/format";
    import { t, type TranslationKey } from "$lib/i18n/index.svelte";
    import { findMentions } from "$lib/context/mentions";
    import { isSubtitlePath } from "$lib/context/compact";

    // Quick actions offered when the message mentions a subtitle file.
    const quickActions: { label: TranslationKey; prompt: TranslationKey; icon: string }[] = [
        { label: "quick.review", prompt: "quick.reviewPrompt", icon: "fa-spell-check" },
        { label: "quick.summary", prompt: "quick.summaryPrompt", icon: "fa-list-ul" },
        { label: "quick.names", prompt: "quick.namesPrompt", icon: "fa-user-tag" },
        { label: "quick.natural", prompt: "quick.naturalPrompt", icon: "fa-comments" },
    ];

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
        sizeToString(engine.selectedVariant.vram),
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

    // Context usage estimate shown under the bar.
    // Files mentioned in the message being written.
    const mentionedPaths = $derived(findMentions(engine.promt, engine.mentionablePaths).map((m) => m.path));
    const mentionedSubtitle = $derived(mentionedPaths.find((p) => isSubtitlePath(p)));

    function runQuickAction(promptKey: TranslationKey): void {
        if (!mentionedSubtitle || disabled) return;
        void engine.sendQuickAction(t(promptKey, { path: mentionedSubtitle }));
    }

    const usage = $derived(engine.estimateUsage(engine.promt));
    const usageRatio = $derived(usage.window > 0 ? usage.used / usage.window : 0);

    // @mentions: typing "@" lists knowledge files; picking one inserts "@path ".
    let mentionQuery: string | null = $state(null);
    let mentionIndex = $state(0);
    const maxMentionResults = 8;

    const mentionResults = $derived.by(() => {
        if (mentionQuery === null) return [];
        const query = mentionQuery.toLowerCase();
        return engine.mentionablePaths
            .filter((p) => p.toLowerCase().includes(query))
            .slice(0, maxMentionResults);
    });

    function updateMention(): void {
        if (!textareaEl) return;
        const beforeCaret = engine.promt.slice(0, textareaEl.selectionStart);
        const match = /(?:^|\s)@([^\s@]*)$/.exec(beforeCaret);
        mentionQuery = match ? match[1] : null;
        mentionIndex = 0;
    }

    function insertMention(path: string): void {
        if (!textareaEl) return;
        const caret = textareaEl.selectionStart;
        const before = engine.promt.slice(0, caret).replace(/@([^\s@]*)$/, `@${path} `);
        engine.promt = before + engine.promt.slice(caret);
        mentionQuery = null;
        requestAnimationFrame(() => {
            textareaEl?.focus();
            textareaEl?.setSelectionRange(before.length, before.length);
        });
    }

    function onTextareaKeydown(e: KeyboardEvent): void {
        if (mentionQuery !== null && mentionResults.length > 0) {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const delta = e.key === "ArrowDown" ? 1 : -1;
                mentionIndex = (mentionIndex + delta + mentionResults.length) % mentionResults.length;
                return;
            }
            if (e.key === "Enter" || e.key === "Tab") {
                e.preventDefault();
                insertMention(mentionResults[mentionIndex]);
                return;
            }
        }
        if (mentionQuery !== null && e.key === "Escape") {
            e.preventDefault();
            mentionQuery = null;
            return;
        }
        engine.handlePromtKeyDown(e);
    }
</script>

<footer
    class="border-t border-outline-variant/30 surface-blur px-3 md:px-4 pt-3 shrink-0"
    style="padding-bottom: max(0.75rem, env(safe-area-inset-bottom));"
>
    <div class="max-w-3xl mx-auto">
        {#if showDownloadNotice}
            <div class="flex flex-wrap items-center justify-between gap-2 mb-2 px-3 py-2 rounded-xl bg-info/10 border border-info/40 text-sm" role="status">
                <span class="text-base-content/90">
                    <i class="fa-solid fa-cloud-arrow-down text-info mr-1" aria-hidden="true"></i>
                    {t("welcome.inlineNotice", { model: modelDisplayName(engine.selectedEntry), size: selectedModelSize })}
                </span>
                <button type="button" class="btn btn-primary btn-xs" onclick={() => engine.loadModel()}>
                    {t("welcome.inlineDownload")}
                </button>
            </div>
        {/if}

        {#if mentionedSubtitle && !disabled}
            <div class="mb-2 px-1 space-y-1.5" role="group" aria-label={t("quick.title", { name: mentionedSubtitle.split("/").pop() ?? mentionedSubtitle })}>
                <p class="text-xs text-outline truncate">{t("quick.title", { name: mentionedSubtitle.split("/").pop() ?? mentionedSubtitle })}</p>
                <div class="flex flex-wrap gap-1.5">
                    {#each quickActions as action (action.label)}
                        <button
                            type="button"
                            class="btn btn-xs rounded-full btn-ghost border border-outline-variant/60 gap-1.5"
                            onclick={() => runQuickAction(action.prompt)}
                        >
                            <i class="fa-solid {action.icon}" aria-hidden="true"></i> {t(action.label)}
                        </button>
                    {/each}
                </div>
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

            {#if mentionQuery !== null}
                <div
                    id="mention-list"
                    class="absolute bottom-full left-0 right-0 mb-2 rounded-xl border border-outline-variant/60 bg-base-100 shadow-lg overflow-hidden z-20"
                >
                    <p class="px-3 pt-2 pb-1 text-xs font-semibold uppercase tracking-wider text-outline">{t("mention.title")}</p>
                    {#if mentionResults.length === 0}
                        <p class="px-3 pb-2 text-sm text-outline">{t("mention.empty")}</p>
                    {:else}
                        <ul role="listbox" aria-label={t("mention.title")}>
                            {#each mentionResults as path, i (path)}
                                <li
                                    id="mention-{i}"
                                    role="option"
                                    aria-selected={i === mentionIndex}
                                    class="px-3 py-1.5 text-sm font-mono truncate cursor-pointer {i === mentionIndex ? 'bg-primary/15' : 'hover:bg-base-300/40'}"
                                    onmousedown={(e) => { e.preventDefault(); insertMention(path); }}
                                >
                                    {path}
                                </li>
                            {/each}
                        </ul>
                    {/if}
                </div>
            {/if}

            <textarea
                use:bindInputEl
                bind:this={textareaEl}
                bind:value={engine.promt}
                onkeydown={onTextareaKeydown}
                oninput={updateMention}
                onclick={updateMention}
                onblur={() => (mentionQuery = null)}
                aria-controls={mentionQuery !== null ? "mention-list" : undefined}
                aria-autocomplete="list"
                aria-activedescendant={mentionQuery !== null && mentionResults.length > 0 ? `mention-${mentionIndex}` : undefined}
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

        <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mt-2 text-xs leading-snug">
            <span class="text-outline">{t("input.footer")}</span>
            <span
                class="font-mono {usageRatio > 0.85 || usage.trimmed ? 'text-warning' : 'text-outline'}"
                title={t("context.title")}
            >
                {usage.trimmed
                    ? t("context.usageTrimmed", { used: usage.used, window: usage.window })
                    : t("context.usage", { used: usage.used, window: usage.window })}
            </span>
        </div>
    </div>
</footer>

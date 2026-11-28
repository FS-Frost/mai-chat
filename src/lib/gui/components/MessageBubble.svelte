<script lang="ts">
    import { browser } from "$app/environment";
    import type { ChatMessage } from "$lib/types/chat";
    import type { SettingsState } from "$lib/state/settingsState.svelte";
    import type { SpeechState } from "$lib/state/speechState.svelte";
    import type { ChatEngineState } from "$lib/state/chatEngineState.svelte";
    import { t } from "$lib/i18n/index.svelte";
    import { isLegacyHtml, renderMarkdown, toPlainText } from "$lib/markdown";
    import { splitThinking, stripThinking } from "$lib/context/thinking";
    import InteractiveToolForm from "./InteractiveToolForm.svelte";

    let {
        msg,
        index,
        isLast,
        settings,
        speech,
        engine,
    }: {
        msg: ChatMessage;
        index: number;
        isLast: boolean;
        settings: SettingsState;
        speech: SpeechState;
        engine: ChatEngineState;
    } = $props();

    let copied = $state(false);
    let contextVisible = $state(false);
    let attachmentsVisible = $state(false);

    // Copies the Markdown as written; legacy HTML replies are copied as plain text.
    async function copyToClipboard(text: string): Promise<void> {
        if (!browser) return;
        try {
            await navigator.clipboard.writeText(isLegacyHtml(text) ? toPlainText(text) : text);
            copied = true;
            setTimeout(() => {
                copied = false;
            }, 2000);
        } catch (err) {
            console.error("Failed to copy text:", err);
        }
    }

    // Small = 12px, Normal = 14px, Large = 16px.
    const bubbleTextClass = $derived(
        settings.settings.fontSize === "small" ? "text-xs" :
        settings.settings.fontSize === "large" ? "text-base" :
        "text-sm"
    );

    const speaking = $derived(speech.speakingMessageIndex === index);

    // This bubble is the reply currently being streamed.
    const streaming = $derived(msg.role === "assistant" && isLast && engine.writtingResponse);

    // Reasoning models put <think>...</think> before the answer: shown collapsed, never copied.
    const reply = $derived(msg.role === "assistant" ? splitThinking(msg.content) : null);

    // Rendered HTML of the answer. While streaming, re-render at most once per animation frame.
    let renderedHtml = $state("");
    let pendingFrame = 0;

    $effect(() => {
        const answer = reply?.answer ?? "";
        if (msg.role !== "assistant" || msg.error) {
            return;
        }

        if (!streaming) {
            if (pendingFrame) {
                cancelAnimationFrame(pendingFrame);
                pendingFrame = 0;
            }
            renderedHtml = renderMarkdown(answer);
            return;
        }

        if (!pendingFrame) {
            pendingFrame = requestAnimationFrame(() => {
                pendingFrame = 0;
                renderedHtml = renderMarkdown(splitThinking(msg.content).answer, { streaming: true });
            });
        }
    });

    $effect(() => () => {
        if (pendingFrame) cancelAnimationFrame(pendingFrame);
    });

    const copiedCodeTimers = new WeakMap<HTMLButtonElement, ReturnType<typeof setTimeout>>();

    // One delegated listener handles every code block's Copy button in this bubble.
    async function onMarkdownClick(e: MouseEvent): Promise<void> {
        const button = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-copy-code]");
        if (!button || button.disabled) return;

        const code = button.closest(".code-block")?.querySelector("code")?.textContent ?? "";
        try {
            await navigator.clipboard.writeText(code);
            const label = button.querySelector("span");
            const icon = button.querySelector("i");
            if (label) label.textContent = t("message.copied");
            icon?.classList.replace("fa-copy", "fa-check");
            clearTimeout(copiedCodeTimers.get(button));
            copiedCodeTimers.set(button, setTimeout(() => {
                if (label) label.textContent = t("message.copyCode");
                icon?.classList.replace("fa-check", "fa-copy");
            }, 2000));
        } catch (err) {
            console.error("Failed to copy code:", err);
        }
    }
</script>

{#snippet copyButton()}
    <button
        type="button"
        class="msg-action"
        aria-label={copied ? t("message.copied") : t("message.copy")}
        title={copied ? t("message.copied") : t("message.copy")}
        onclick={() => copyToClipboard(stripThinking(msg.content))}
    >
        <i class="fa-solid {copied ? 'fa-check text-success' : 'fa-copy'}" aria-hidden="true"></i>
    </button>
{/snippet}

{#if msg.role === "user"}
    <div class="chat chat-end">
        <div class="chat-header text-xs font-semibold text-base-content/75 mb-1 flex items-center gap-1">
            {t("message.you")}
            {#if msg.content}
                {@render copyButton()}
            {/if}
        </div>
        <div class="chat-bubble bg-base-300 text-base-content font-normal max-w-[85%] leading-relaxed rounded-2xl rounded-tr-none {bubbleTextClass}">
            <p class="whitespace-pre-wrap break-words">{msg.content}</p>

            {#if msg.ragContext}
                <button
                    type="button"
                    class="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:text-primary/80"
                    aria-expanded={contextVisible}
                    onclick={() => (contextVisible = !contextVisible)}
                >
                    <i class="fa-solid fa-folder-tree" aria-hidden="true"></i>
                    {t("message.context", { n: msg.ragContext.files.length })}
                    <i class="fa-solid {contextVisible ? 'fa-chevron-up' : 'fa-chevron-down'} text-xs" aria-hidden="true"></i>
                </button>

                {#if contextVisible}
                    <div class="mt-2 p-2.5 rounded-xl bg-base-100 border border-outline-variant/40 text-left space-y-2 max-w-full">
                        <div class="flex flex-wrap gap-1">
                            {#each msg.ragContext.files as f}
                                <span class="text-xs font-mono px-1.5 py-0.5 rounded bg-base-300 text-base-content/80 truncate max-w-[200px]">{f}</span>
                            {/each}
                        </div>
                        <pre class="text-xs font-mono whitespace-pre-wrap max-h-64 overflow-y-auto text-base-content/85">{msg.ragContext.text}</pre>
                    </div>
                {/if}
            {/if}

            {#if msg.attachments && msg.attachments.length > 0}
                <button
                    type="button"
                    class="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:text-primary/80"
                    aria-expanded={attachmentsVisible}
                    onclick={() => (attachmentsVisible = !attachmentsVisible)}
                >
                    <i class="fa-solid fa-paperclip" aria-hidden="true"></i>
                    {t("message.attachments", { n: msg.attachments.length })}
                    <i class="fa-solid {attachmentsVisible ? 'fa-chevron-up' : 'fa-chevron-down'} text-xs" aria-hidden="true"></i>
                </button>

                {#if attachmentsVisible}
                    <div class="mt-2 p-2.5 rounded-xl bg-base-100 border border-outline-variant/40 text-left space-y-2 max-w-full">
                        {#each msg.attachments as att}
                            <div class="space-y-1">
                                <span class="text-xs font-mono px-1.5 py-0.5 rounded bg-base-300 text-base-content/80 inline-block truncate max-w-[240px]">{att.name}</span>
                                <pre class="text-xs font-mono whitespace-pre-wrap max-h-64 overflow-y-auto text-base-content/85">{att.text}</pre>
                            </div>
                        {/each}
                    </div>
                {/if}
            {/if}
        </div>
    </div>
{:else if msg.role === "assistant" && msg.error}
    <div class="chat chat-start">
        <div class="chat-header text-xs font-semibold text-base-content/75 mb-1">{t("message.mai")}</div>
        <div class="chat-bubble max-w-[85%] rounded-2xl rounded-tl-none border border-error/50 bg-error/10 text-base-content {bubbleTextClass}" role="alert">
            <p class="flex items-center gap-2 font-semibold text-error">
                <i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i> {t("message.errorTitle")}
            </p>
            <p class="mt-1 leading-relaxed break-words">{msg.content}</p>
            {#if isLast}
                <button
                    type="button"
                    class="btn btn-sm btn-outline btn-error mt-3 gap-1.5"
                    disabled={engine.thinking || engine.loadingModel}
                    onclick={() => engine.retryFromError(index)}
                >
                    <i class="fa-solid fa-rotate-right" aria-hidden="true"></i> {t("message.retry")}
                </button>
            {/if}
        </div>
    </div>
{:else if msg.role === "assistant"}
    <div class="chat chat-start">
        <div class="chat-header text-xs font-semibold text-base-content/75 mb-1 flex items-center gap-1">
            {t("message.mai")}
            {#if msg.content}
                <button
                    type="button"
                    class="msg-action"
                    aria-label={speaking ? t("message.stopReading") : t("message.readAloud")}
                    aria-pressed={speaking}
                    title={speaking ? t("message.stopReading") : t("message.readAloud")}
                    onclick={() => speech.speakText(msg.content, index, settings.settings)}
                >
                    <i class="fa-solid {speaking ? 'fa-volume-xmark text-error animate-pulse' : 'fa-volume-high'}" aria-hidden="true"></i>
                </button>
                {@render copyButton()}
            {/if}
        </div>
        <div class="chat-bubble bg-base-200 border border-outline-variant/50 text-base-content font-normal max-w-[85%] leading-relaxed rounded-2xl rounded-tl-none {bubbleTextClass}">
            {#if reply?.thinking !== null && reply?.thinking !== undefined}
                <details class="reasoning mb-2" open={reply.thinkingOpen}>
                    <summary class="cursor-pointer text-xs font-semibold text-outline flex items-center gap-1.5">
                        <i class="fa-solid fa-brain" aria-hidden="true"></i>
                        {reply.thinkingOpen && streaming ? t("message.reasoningLive") : t("message.reasoning")}
                    </summary>
                    <p class="reasoning-text mt-1.5 whitespace-pre-wrap break-words text-xs text-base-content/80" class:streaming={reply.thinkingOpen && streaming}>{reply.thinking}</p>
                </details>
            {/if}

            {#if reply?.answer}
                <!-- Clicks only reach real <button>s (code-block Copy), which handle keyboard themselves. -->
                <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
                <div class="markdown-content break-words" class:streaming onclick={onMarkdownClick}>
                    <!-- renderMarkdown output is sanitized with DOMPurify -->
                    {@html renderedHtml}
                </div>
            {/if}

            {#if msg.contextNote && msg.contextNote.dropped > 0}
                <p class="mt-2 text-xs text-outline flex items-center gap-1.5">
                    <i class="fa-solid fa-scissors" aria-hidden="true"></i>
                    {t("context.dropped", { n: msg.contextNote.dropped })}
                </p>
            {/if}
            {#if msg.contextNote?.readPercent !== undefined}
                <p class="mt-2 text-xs text-warning flex items-center gap-1.5">
                    <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
                    {t("context.partialRead", { percent: msg.contextNote.readPercent })}
                </p>
            {/if}

            {#if msg.interactiveForm}
                <InteractiveToolForm form={msg.interactiveForm} {index} {engine} />
            {/if}

            {#if msg.stats}
                <div class="chat-footer text-xs text-outline mt-2 pt-2 border-t border-outline-variant/30 flex items-center gap-2.5 font-mono">
                    <span class="tooltip tooltip-top cursor-help" data-tip={t("message.tpsTip")}>
                        <span class="border-b border-dashed border-outline-variant pb-0.5">{msg.stats.tokensPerSec} t/s</span>
                    </span>
                    <span aria-hidden="true">•</span>
                    <span class="tooltip tooltip-top cursor-help" data-tip={t("message.ttftTip")}>
                        <span class="border-b border-dashed border-outline-variant pb-0.5">TTFT: {msg.stats.ttftMs}ms</span>
                    </span>
                </div>
            {/if}
        </div>
    </div>
{/if}

<script lang="ts">
    import { browser } from "$app/environment";
    import type { ChatMessage } from "$lib/types/chat";
    import type { SettingsState } from "$lib/state/settingsState.svelte";
    import type { SpeechState } from "$lib/state/speechState.svelte";
    import type { ChatEngineState } from "$lib/state/chatEngineState.svelte";
    import InteractiveToolForm from "./InteractiveToolForm.svelte";

    let {
        msg,
        index,
        settings,
        speech,
        engine,
    }: {
        msg: ChatMessage;
        index: number;
        settings: SettingsState;
        speech: SpeechState;
        engine: ChatEngineState;
    } = $props();

    let copied = $state(false);
    let contextVisible = $state(false);
    let attachmentsVisible = $state(false);

    async function copyToClipboard(text: string): Promise<void> {
        if (!browser) return;
        try {
            const tempDiv = document.createElement("div");
            tempDiv.innerHTML = text;
            const cleanText = tempDiv.textContent || tempDiv.innerText || text;

            await navigator.clipboard.writeText(cleanText);
            copied = true;
            setTimeout(() => {
                copied = false;
            }, 2000);
        } catch (err) {
            console.error("Error al copiar texto: ", err);
        }
    }

    const bubbleTextClass = $derived(
        settings.settings.fontSize === 'small' ? 'text-xs' :
        settings.settings.fontSize === 'large' ? 'text-base md:text-lg' :
        'text-xs md:text-sm'
    );
</script>

{#if msg.role === 'user'}
    <div class="chat chat-end">
        <div class="chat-header text-xs font-semibold opacity-70 mb-1 flex items-center gap-1.5 select-none">
            Tú
            {#if msg.content}
                <button
                    class="hover:text-primary transition-colors cursor-pointer text-[10px]"
                    on:click={() => copyToClipboard(msg.content)}
                    title="Copiar mensaje"
                >
                    {#if copied}
                        <i class="fa-solid fa-check text-success"></i>
                    {:else}
                        <i class="fa-solid fa-copy"></i>
                    {/if}
                </button>
            {/if}
        </div>
        <div class="chat-bubble bg-base-300 text-base-content font-normal max-w-[85%] leading-relaxed rounded-2xl rounded-tr-none {bubbleTextClass}">
            <p class="whitespace-pre-wrap">{msg.content}</p>

            {#if msg.ragContext}
                <button
                    type="button"
                    class="mt-2 inline-flex items-center gap-1.5 text-[10px] font-semibold text-primary hover:text-primary/80 clickable"
                    on:click={() => contextVisible = !contextVisible}
                >
                    <i class="fa-solid fa-folder-tree"></i>
                    Contexto ({msg.ragContext.files.length})
                    <i class="fa-solid {contextVisible ? 'fa-chevron-up' : 'fa-chevron-down'} text-[9px]"></i>
                </button>

                {#if contextVisible}
                    <div class="mt-2 p-2.5 rounded-xl bg-base-100 border border-outline-variant/30 text-left space-y-2 max-w-full">
                        <div class="flex flex-wrap gap-1">
                            {#each msg.ragContext.files as f}
                                <span class="text-[9px] font-mono px-1.5 py-0.5 rounded bg-base-300 text-outline truncate max-w-[160px]">{f}</span>
                            {/each}
                        </div>
                        <pre class="text-[10px] font-mono whitespace-pre-wrap max-h-64 overflow-y-auto text-base-content/80">{msg.ragContext.text}</pre>
                    </div>
                {/if}
            {/if}

            {#if msg.attachments && msg.attachments.length > 0}
                <button
                    type="button"
                    class="mt-2 inline-flex items-center gap-1.5 text-[10px] font-semibold text-primary hover:text-primary/80 clickable"
                    on:click={() => attachmentsVisible = !attachmentsVisible}
                >
                    <i class="fa-solid fa-paperclip"></i>
                    Adjuntos ({msg.attachments.length})
                    <i class="fa-solid {attachmentsVisible ? 'fa-chevron-up' : 'fa-chevron-down'} text-[9px]"></i>
                </button>

                {#if attachmentsVisible}
                    <div class="mt-2 p-2.5 rounded-xl bg-base-100 border border-outline-variant/30 text-left space-y-2 max-w-full">
                        {#each msg.attachments as att}
                            <div class="space-y-1">
                                <span class="text-[9px] font-mono px-1.5 py-0.5 rounded bg-base-300 text-outline inline-block truncate max-w-[200px]">{att.name}</span>
                                <pre class="text-[10px] font-mono whitespace-pre-wrap max-h-64 overflow-y-auto text-base-content/80">{att.text}</pre>
                            </div>
                        {/each}
                    </div>
                {/if}
            {/if}
        </div>
    </div>
{:else if msg.role === 'assistant'}
    <div class="chat chat-start">
        <div class="chat-header text-xs font-semibold opacity-70 mb-1 flex items-center gap-1.5 select-none">
            Mai
            {#if msg.content}
                <button
                    class="hover:text-primary transition-colors cursor-pointer text-[10px]"
                    on:click={() => speech.speakText(msg.content, index, settings.settings)}
                    title="Leer en voz alta"
                >
                    {#if speech.speakingMessageIndex === index}
                        <i class="fa-solid fa-volume-xmark text-error animate-pulse"></i>
                    {:else}
                        <i class="fa-solid fa-volume-high"></i>
                    {/if}
                </button>
                <button
                    class="hover:text-primary transition-colors cursor-pointer text-[10px]"
                    on:click={() => copyToClipboard(msg.content)}
                    title="Copiar mensaje"
                >
                    {#if copied}
                        <i class="fa-solid fa-check text-success"></i>
                    {:else}
                        <i class="fa-solid fa-copy"></i>
                    {/if}
                </button>
            {/if}
        </div>
        <div class="chat-bubble bg-base-300/60 border border-outline-variant/60 text-base-content font-normal max-w-[85%] leading-relaxed rounded-2xl rounded-tl-none shadow-[inset_0_0_20px_rgba(210,187,255,0.05)] {bubbleTextClass}">
            {#if msg.content}
                <div class="markdown-content">
                    {@html msg.content}
                </div>
            {/if}

            {#if msg.interactiveForm}
                <InteractiveToolForm form={msg.interactiveForm} {index} {engine} />
            {/if}

            <!-- Performance Benchmark metrics line -->
            {#if msg.stats}
                <div class="chat-footer text-[10px] text-outline mt-2 pt-2 border-t border-outline-variant/20 flex items-center gap-2.5 select-none font-mono">
                    <div class="tooltip tooltip-top cursor-help" data-tip="t/s: Velocidad de generación de texto. Indica cuántas palabras o fragmentos genera por segundo.">
                        <span class="border-b border-dashed border-outline-variant/50 pb-0.5">{msg.stats.tokensPerSec} t/s</span>
                    </div>
                    <span>•</span>
                    <div class="tooltip tooltip-top cursor-help" data-tip="TTFT: Tiempo hasta el primer token. Mide los milisegundos que tarda en empezar a responder.">
                        <span class="border-b border-dashed border-outline-variant/50 pb-0.5">TTFT: {msg.stats.ttftMs}ms</span>
                    </div>
                </div>
            {/if}
        </div>
    </div>
{/if}

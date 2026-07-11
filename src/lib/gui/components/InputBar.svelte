<script lang="ts">
    import type { ChatEngineState } from "$lib/state/chatEngineState.svelte";
    import type { AttachmentsState } from "$lib/state/attachmentsState.svelte";
    import type { SpeechState } from "$lib/state/speechState.svelte";

    let {
        engine,
        attachments,
        speech,
    }: {
        engine: ChatEngineState;
        attachments: AttachmentsState;
        speech: SpeechState;
    } = $props();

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

    function handleMicClick(): void {
        speech.toggleVoiceRecording((text) => {
            engine.promt = (engine.promt ? engine.promt + " " : "") + text;
        });
    }
</script>

<!-- Elegant Bottom Input bar -->
<footer class="border-t border-outline-variant/20 glass px-4 py-3 shrink-0">
    <div class="max-w-2xl mx-auto">
        <!-- Pending chat attachments (conversation-scoped, not part of the knowledge base) -->
        {#if attachments.pendingAttachments.length > 0}
            <div class="flex flex-wrap gap-1.5 mb-2 px-1">
                {#each attachments.pendingAttachments as att}
                    <span class="inline-flex items-center gap-1.5 text-[10px] font-medium px-2 py-1 rounded-lg bg-base-300 text-base-content/80 max-w-[220px]">
                        <i class="fa-solid fa-paperclip text-outline"></i>
                        <span class="truncate">{att.name}</span>
                        <button
                            type="button"
                            class="text-outline hover:text-red-500 clickable"
                            on:click={() => attachments.removePendingAttachment(att.name)}
                            title="Quitar adjunto"
                        >
                            <i class="fa-solid fa-xmark"></i>
                        </button>
                    </span>
                {/each}
            </div>
        {/if}

        <div class="relative flex items-center glass-card rounded-2xl focus-within:border-primary/50 transition-all duration-150 shadow-lg">
            <!-- Attach files button: attachments live only in this conversation, not in the local knowledge index -->
            <input
                type="file"
                multiple
                id="chat-attachment-input"
                class="hidden"
                on:change={(e) => attachments.handleAttachmentInputChange(e)}
            />
            <button
                type="button"
                on:click={() => document.getElementById('chat-attachment-input')?.click()}
                class="p-2 ml-1.5 rounded-lg transition-all shrink-0 clickable text-outline hover:text-base-content"
                title="Adjuntar archivo a este mensaje"
            >
                <i class="fa-solid fa-paperclip text-sm"></i>
            </button>

            <!-- Microphone STT button on the left of input box -->
            <button
                type="button"
                on:click={handleMicClick}
                class="p-2 rounded-lg transition-all shrink-0 clickable {
                    speech.isRecordingVoz
                        ? 'text-red-500 animate-pulse'
                        : 'text-outline hover:text-base-content'
                }"
                title={speech.isRecordingVoz ? "Escuchando... Haz clic para detener" : "Dictar mensaje"}
            >
                <i class="fa-solid fa-microphone text-sm"></i>
            </button>

            <!-- Textarea -->
            <textarea
                use:bindInputEl
                bind:value={engine.promt}
                on:keydown={(e) => engine.handlePromtKeyDown(e)}
                placeholder={engine.loadingModel || engine.thinking ? "Procesando..." : "Escribe un mensaje aquí..."}
                disabled={engine.loadingModel || engine.thinking}
                rows="1"
                class="flex-1 min-h-[42px] max-h-[120px] resize-none bg-transparent py-3 pl-2 pr-12 text-xs md:text-sm focus:outline-none placeholder-outline"
            ></textarea>

            <!-- Floating Send/Stop Actions -->
            <div class="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center">
                {#if engine.thinking || engine.writtingResponse}
                    <button
                        type="button"
                        on:click={() => engine.stopResponse()}
                        class="w-7 h-7 flex items-center justify-center rounded-lg bg-base-300 hover:bg-red-500 text-base-content/70 hover:text-white transition-all shadow-sm clickable"
                        title="Detener generación"
                    >
                        <i class="fa-solid fa-stop text-xs"></i>
                    </button>
                {:else}
                    <button
                        type="button"
                        on:click={() => engine.processPromt()}
                        disabled={(engine.promt.trim().length === 0 && attachments.pendingAttachments.length === 0) || engine.loadingModel || engine.thinking}
                        class="w-7 h-7 flex items-center justify-center rounded-lg bg-primary hover:bg-primary/90 disabled:bg-base-300 disabled:text-outline text-primary-content transition-all shadow-sm clickable"
                        title="Enviar"
                    >
                        <i class="fa-solid fa-paper-plane text-[10px]"></i>
                    </button>
                {/if}
            </div>
        </div>

        <p class="text-[9px] text-center text-outline mt-2 select-none leading-none">
            Procesado localmente en tu GPU mediante WebGPU.
        </p>
    </div>
</footer>

<script lang="ts">
    import type { ChatSessionsState } from "$lib/state/chatSessionsState.svelte";
    import type { SettingsState } from "$lib/state/settingsState.svelte";
    import type { SpeechState } from "$lib/state/speechState.svelte";
    import type { ChatEngineState } from "$lib/state/chatEngineState.svelte";
    import MessageBubble from "./MessageBubble.svelte";

    let {
        sessions,
        settings,
        speech,
        engine,
    }: {
        sessions: ChatSessionsState;
        settings: SettingsState;
        speech: SpeechState;
        engine: ChatEngineState;
    } = $props();

    const suggestions = [
        {
            title: "Computación cuántica",
            desc: "Conceptos de cúbits y superposición explicados de forma sencilla.",
            prompt: "Explica la computación cuántica de forma sencilla para un niño de 10 años."
        },
        {
            title: "Ejemplo Svelte 5",
            desc: "Componente simple de contador usando Svelte Runes.",
            prompt: "Muestra un ejemplo de componente de contador simple en Svelte 5 utilizando las nuevas Svelte Runes ($state, etc.)."
        },
        {
            title: "IA en el navegador",
            desc: "Cómo funciona la ejecución local mediante WebGPU.",
            prompt: "Explícame cómo funciona la ejecución local de modelos de lenguaje en el navegador con WebGPU y MLC Web-LLM."
        },
        {
            title: "Asistente de productividad",
            desc: "Consejos para organizar tareas y prioridades diarias.",
            prompt: "Dame 3 consejos de productividad prácticos y realistas para organizar mi día de trabajo y evitar la procrastinación."
        }
    ];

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

<!-- Chat messages view -->
<div class="flex-1 overflow-y-auto bg-base-100">
    <div class="max-w-2xl mx-auto px-4 py-8 space-y-6">
        {#if sessions.messages.length === 0}
            <!-- Greeting layout with examples -->
            <div class="hero py-12 animate-fade-in">
                <div class="hero-content text-center flex-col max-w-2xl">
                    <div class="max-w-md select-none space-y-3">
                        <h2 class="font-display text-3xl md:text-4xl font-bold text-base-content tracking-tight">
                            MAI Chat
                        </h2>
                        <p class="text-xs md:text-sm text-base-content/60 leading-relaxed">
                            Inteligencia artificial de ejecución local privada y offline en tu navegador usando WebGPU.
                        </p>
                    </div>

                    <div class="w-full max-w-md text-left space-y-3 pt-8">
                        <span class="text-[10px] font-bold text-outline uppercase tracking-wider block px-1">Ejemplos de consulta</span>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {#each suggestions as sug}
                                <button
                                    class="glass-card rounded-2xl text-left transition-all duration-200 p-4 cursor-pointer"
                                    on:click={() => usePrompt(sug.prompt)}
                                >
                                    <div class="flex flex-col min-w-0">
                                        <span class="font-bold text-xs text-base-content transition-colors truncate">
                                            {sug.title}
                                        </span>
                                        <span class="text-[10px] text-base-content/60 mt-1 block leading-normal line-clamp-2">
                                            {sug.desc}
                                        </span>
                                    </div>
                                </button>
                            {/each}
                        </div>
                    </div>
                </div>
            </div>
        {:else}
            <!-- Conversation bubble list -->
            {#each sessions.messages as msg, index (index)}
                {#if msg.role === 'user' || msg.role === 'assistant'}
                    <MessageBubble {msg} {index} {settings} {speech} {engine} />
                {/if}
            {/each}
        {/if}

        <!-- Thinking state loader -->
        {#if engine.thinking && !engine.writtingResponse}
            <div class="chat chat-start">
                <div class="chat-header text-xs font-semibold opacity-70 mb-1 select-none">Mai</div>
                <div class="chat-bubble bg-base-100 border border-outline-variant/30 shadow-sm flex items-center gap-2 text-xs md:text-sm">
                    <span class="loading loading-dots loading-xs text-primary"></span>
                    <span class="text-[11px] font-medium text-base-content/70">{engine.thinkingMessage}</span>
                </div>
            </div>
        {/if}

        <!-- Anchor pivot -->
        <div use:bindPivot></div>
    </div>
</div>

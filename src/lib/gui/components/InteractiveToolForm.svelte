<script lang="ts">
    import type { ChatMessage } from "$lib/types/chat";
    import type { ChatEngineState } from "$lib/state/chatEngineState.svelte";

    let {
        form,
        index,
        engine,
    }: {
        form: NonNullable<ChatMessage["interactiveForm"]>;
        index: number;
        engine: ChatEngineState;
    } = $props();
</script>

<!-- Dynamic Interactive Form for Tool Calls -->
<div class="mt-3 p-4 rounded-2xl glass-card text-base-content space-y-4 animate-fade-in">
    <p class="font-semibold text-xs md:text-sm">
        {form.question}
    </p>

    <!-- Checklist -->
    {#if form.name === 'ask_user_checklist'}
        <div class="space-y-2">
            {#each form.options ?? [] as opt}
                <label class="flex items-center gap-2.5 text-xs cursor-pointer select-none">
                    <input
                        type="checkbox"
                        disabled={form.submitted}
                        checked={form.answer.includes(opt)}
                        on:change={(e) => engine.handleChecklistChange(index, opt, (e.currentTarget as HTMLInputElement).checked)}
                        class="checkbox checkbox-primary checkbox-xs border-outline-variant/50"
                    />
                    <span>{opt}</span>
                </label>
            {/each}
        </div>

    <!-- Radio Buttons -->
    {:else if form.name === 'ask_user_radio'}
        <div class="space-y-2">
            {#each form.options ?? [] as opt}
                <label class="flex items-center gap-2.5 text-xs cursor-pointer select-none">
                    <input
                        type="radio"
                        name="radio-group-{index}"
                        disabled={form.submitted}
                        checked={form.answer === opt}
                        on:change={() => engine.handleRadioChange(index, opt)}
                        class="radio radio-primary radio-xs border-outline-variant/50"
                    />
                    <span>{opt}</span>
                </label>
            {/each}
        </div>

    <!-- Text Input -->
    {:else if form.name === 'ask_user_text'}
        <textarea
            disabled={form.submitted}
            bind:value={form.answer}
            placeholder={form.placeholder || "Escribe tu respuesta aquí..."}
            class="textarea textarea-bordered textarea-xs md:textarea-sm w-full min-h-[60px] bg-base-100 border-outline-variant/50"
        ></textarea>
    {/if}

    <!-- Submit / Submitted Status -->
    {#if !form.submitted}
        <div class="flex justify-end pt-1">
            <button
                type="button"
                on:click={() => engine.submitToolResponse(index)}
                disabled={form.name === 'ask_user_checklist' ? form.answer.length === 0 : !form.answer}
                class="btn btn-primary btn-xs md:btn-sm shadow-sm"
            >
                Enviar respuesta
            </button>
        </div>
    {:else}
        <div class="flex items-center gap-1.5 text-[10px] text-success font-medium select-none">
            <i class="fa-solid fa-circle-check"></i> Respuesta enviada: {
                Array.isArray(form.answer)
                    ? form.answer.join(', ')
                    : form.answer
            }
        </div>
    {/if}
</div>

<script lang="ts">
    import type { ChatMessage } from "$lib/types/chat";
    import type { ChatEngineState } from "$lib/state/chatEngineState.svelte";
    import { t } from "$lib/i18n/index.svelte";

    let {
        form,
        index,
        engine,
    }: {
        form: NonNullable<ChatMessage["interactiveForm"]>;
        index: number;
        engine: ChatEngineState;
    } = $props();

    const questionId = $derived(`tool-form-q-${index}`);
</script>

<!-- Dynamic interactive form for tool calls -->
<div class="mt-3 p-4 rounded-2xl glass-card text-base-content space-y-4 animate-fade-in">
    <p id={questionId} class="font-semibold text-sm">
        {form.question}
    </p>

    {#if form.name === "ask_user_checklist"}
        <div class="space-y-2" role="group" aria-labelledby={questionId}>
            {#each form.options ?? [] as opt}
                <label class="flex items-center gap-2.5 text-sm cursor-pointer">
                    <input
                        type="checkbox"
                        disabled={form.submitted}
                        checked={form.answer.includes(opt)}
                        onchange={(e) => engine.handleChecklistChange(index, opt, (e.currentTarget as HTMLInputElement).checked)}
                        class="checkbox checkbox-primary checkbox-sm"
                    />
                    <span>{opt}</span>
                </label>
            {/each}
        </div>
    {:else if form.name === "ask_user_radio"}
        <div class="space-y-2" role="radiogroup" aria-labelledby={questionId}>
            {#each form.options ?? [] as opt}
                <label class="flex items-center gap-2.5 text-sm cursor-pointer">
                    <input
                        type="radio"
                        name="radio-group-{index}"
                        disabled={form.submitted}
                        checked={form.answer === opt}
                        onchange={() => engine.handleRadioChange(index, opt)}
                        class="radio radio-primary radio-sm"
                    />
                    <span>{opt}</span>
                </label>
            {/each}
        </div>
    {:else if form.name === "ask_user_text"}
        <textarea
            disabled={form.submitted}
            bind:value={form.answer}
            aria-labelledby={questionId}
            placeholder={form.placeholder || t("form.answerPlaceholder")}
            class="textarea textarea-bordered textarea-sm w-full min-h-[72px] text-sm bg-base-100"
        ></textarea>
    {/if}

    {#if !form.submitted}
        <div class="flex justify-end pt-1">
            <button
                type="button"
                onclick={() => engine.submitToolResponse(index)}
                disabled={form.name === "ask_user_checklist" ? form.answer.length === 0 : !form.answer}
                class="btn btn-primary btn-sm shadow-sm"
            >
                {t("form.submit")}
            </button>
        </div>
    {:else}
        <div class="flex items-center gap-1.5 text-sm text-success font-medium">
            <i class="fa-solid fa-circle-check" aria-hidden="true"></i>
            {t("form.submitted", { answer: Array.isArray(form.answer) ? form.answer.join(", ") : form.answer })}
        </div>
    {/if}
</div>

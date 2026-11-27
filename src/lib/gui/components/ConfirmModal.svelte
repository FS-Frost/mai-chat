<script lang="ts">
    import type { ConfirmModalState } from "$lib/state/confirmModalState.svelte";
    import { dialog } from "$lib/gui/actions/dialog";
    import { t } from "$lib/i18n/index.svelte";

    let { state }: { state: ConfirmModalState } = $props();
</script>

<!-- Floating centered confirm/alert modal -->
{#if state.visible}
    <div class="modal modal-open z-[1100]" role="presentation" onclick={(e) => { if (e.target === e.currentTarget) state.cancel(); }}>
        <div
            class="modal-box w-full max-w-sm p-0 rounded-2xl flex flex-col overflow-hidden text-left bg-base-100"
            role={state.type === "confirm" ? "alertdialog" : "dialog"}
            aria-modal="true"
            aria-labelledby="confirm-modal-title"
            aria-describedby="confirm-modal-message"
            tabindex="-1"
            use:dialog={() => state.cancel()}
        >
            <div class="flex items-center gap-3 p-5 border-b border-outline-variant/30 shrink-0">
                <div class="flex items-center justify-center w-8 h-8 rounded-full bg-base-300 text-base-content/80 shrink-0" aria-hidden="true">
                    {#if state.type === "confirm"}
                        <i class="fa-solid fa-circle-question text-base"></i>
                    {:else}
                        <i class="fa-solid fa-circle-info text-base"></i>
                    {/if}
                </div>
                <h2 id="confirm-modal-title" class="text-base font-semibold text-base-content">
                    {state.title}
                </h2>
            </div>

            <div class="p-5 overflow-y-auto text-sm text-base-content/80">
                <p id="confirm-modal-message" class="leading-relaxed whitespace-pre-line">
                    {state.message}
                </p>
            </div>

            <div class="flex items-center justify-end gap-2 px-5 py-4 bg-base-100 border-t border-outline-variant/30">
                {#if state.type === "confirm"}
                    <button type="button" class="btn btn-ghost btn-sm" onclick={() => state.cancel()}>
                        {t("common.cancel")}
                    </button>
                    <button type="button" class="btn btn-primary btn-sm" data-autofocus onclick={() => state.confirm()}>
                        {t("common.confirm")}
                    </button>
                {:else}
                    <button type="button" class="btn btn-primary btn-sm" data-autofocus onclick={() => state.confirm()}>
                        {t("common.accept")}
                    </button>
                {/if}
            </div>
        </div>
    </div>
{/if}

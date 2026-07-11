<script lang="ts">
    import type { ConfirmModalState } from "$lib/state/confirmModalState.svelte";

    let { state }: { state: ConfirmModalState } = $props();
</script>

<!-- Floating Centered Custom Confirm/Alert Modal -->
{#if state.visible}
    <div class="modal modal-open" on:click={() => state.cancel()}>
        <!-- Modal Box -->
        <div
            class="modal-box w-full max-w-sm p-0 rounded-2xl flex flex-col overflow-hidden text-left bg-base-100"
            on:click|stopPropagation
        >
            <!-- Modal Header -->
            <div class="flex items-center gap-3 p-5 border-b border-outline-variant/30 shrink-0">
                <div class="flex items-center justify-center w-8 h-8 rounded-full bg-base-300 text-base-content/70 shrink-0">
                    {#if state.type === 'confirm'}
                        <i class="fa-solid fa-circle-question text-base"></i>
                    {:else}
                        <i class="fa-solid fa-circle-info text-base"></i>
                    {/if}
                </div>
                <h2 class="text-sm font-semibold text-base-content">
                    {state.title}
                </h2>
            </div>

            <!-- Modal Body -->
            <div class="p-5 overflow-y-auto text-xs text-base-content/70">
                <p class="leading-relaxed whitespace-pre-line">
                    {state.message}
                </p>
            </div>

            <!-- Modal Footer -->
            <div class="flex items-center justify-end gap-2 px-5 py-4 bg-base-100 border-t border-outline-variant/30">
                {#if state.type === 'confirm'}
                    <button
                        type="button"
                        class="btn btn-ghost btn-sm"
                        on:click={() => state.cancel()}
                    >
                        Cancelar
                    </button>
                    <button
                        type="button"
                        class="btn btn-primary btn-sm"
                        on:click={() => state.confirm()}
                    >
                        Confirmar
                    </button>
                {:else}
                    <button
                        type="button"
                        class="btn btn-primary btn-sm"
                        on:click={() => state.confirm()}
                    >
                        Aceptar
                    </button>
                {/if}
            </div>
        </div>
    </div>
{/if}

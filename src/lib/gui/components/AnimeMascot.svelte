<script lang="ts">
    import { fade } from "svelte/transition";
    import type { AnimeGif } from "$lib/state/animeMascotState.svelte";
    import { t } from "$lib/i18n/index.svelte";

    let { gif, onDismiss }: { gif: AnimeGif | null; onDismiss: () => void } = $props();
</script>

{#if gif}
    <!-- Modo anime: mascota flotante estilo toast, fuera del flujo del layout -->
    <div class="fixed top-4 right-4 z-[1000] flex flex-col items-end gap-1.5" transition:fade={{ duration: 150 }}>
        <div class="relative bg-base-100/90 backdrop-blur border border-outline-variant/30 rounded-2xl shadow-xl p-2 flex flex-col items-center gap-1 max-w-[280px] pointer-events-auto">
            <button
                type="button"
                onclick={onDismiss}
                class="absolute -top-2 -right-2 w-6 h-6 flex items-center justify-center rounded-full bg-base-300 hover:bg-error hover:text-white text-base-content/70 shadow-sm clickable"
                aria-label={t("common.close")}
                title={t("common.close")}
            >
                <i class="fa-solid fa-xmark text-xs"></i>
            </button>
            {#key gif.src}
                <img src={gif.src} alt={gif.alt} class="max-w-60 max-h-60 rounded-xl object-contain" transition:fade={{ duration: 150 }} />
            {/key}
            <span class="text-xs font-medium text-base-content/80 select-none">{gif.label}</span>
        </div>
    </div>
{/if}

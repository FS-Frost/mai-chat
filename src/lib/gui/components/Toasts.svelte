<script lang="ts">
    import { toast, type ToastKind } from "$lib/update/toast.svelte";
    import { t } from "$lib/i18n/index.svelte";

    const icons: Record<ToastKind, string> = {
        info: "fa-circle-info text-info",
        success: "fa-circle-check text-success",
        warning: "fa-triangle-exclamation text-warning",
        error: "fa-circle-exclamation text-error",
    };
</script>

<div
    class="fixed z-[1050] bottom-4 inset-x-4 sm:inset-x-auto sm:right-4 flex flex-col gap-2 items-stretch sm:items-end pointer-events-none"
    style="margin-bottom: env(safe-area-inset-bottom);"
    role="region"
    aria-label={t("toast.region")}
    aria-live="polite"
>
    {#each toast.items as item (item.id)}
        <div
            class="pointer-events-auto w-full sm:w-96 rounded-xl border border-outline-variant bg-base-200 text-base-content shadow-lg p-3 flex gap-3 animate-fade-in"
            role={item.kind === "error" ? "alert" : "status"}
        >
            <i class="fa-solid {icons[item.kind]} mt-0.5" aria-hidden="true"></i>
            <div class="flex-1 min-w-0 space-y-1">
                <p class="text-sm font-semibold">{item.title}</p>
                {#if item.detail}
                    <p class="text-xs text-outline leading-relaxed">{item.detail}</p>
                {/if}
                {#if item.actions.length > 0}
                    <div class="flex flex-wrap gap-2 pt-1">
                        {#each item.actions as action (action.label)}
                            <button type="button" class="btn btn-primary btn-xs" onclick={() => action.run()}>{action.label}</button>
                        {/each}
                    </div>
                {/if}
            </div>
            {#if item.dismissible}
                <button
                    type="button"
                    class="btn btn-ghost btn-xs btn-square text-outline shrink-0"
                    aria-label={t("common.close")}
                    title={t("common.close")}
                    onclick={() => toast.dismiss(item.id)}
                >
                    <i class="fa-solid fa-xmark" aria-hidden="true"></i>
                </button>
            {/if}
        </div>
    {/each}
</div>

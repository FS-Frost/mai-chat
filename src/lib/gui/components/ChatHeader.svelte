<script lang="ts">
    import type { ChatEngineState } from "$lib/state/chatEngineState.svelte";
    import type { SettingsState } from "$lib/state/settingsState.svelte";
    import { modelDisplayName } from "$lib/models";
    import { t } from "$lib/i18n/index.svelte";

    let {
        engine,
        settings,
        hasMessages,
        sidebarOpen,
        knowledgeCount,
        projectName,
        onOpenKnowledge,
        onToggleSidebar,
        onOpenSettings,
        onClearChat,
    }: {
        engine: ChatEngineState;
        settings: SettingsState;
        hasMessages: boolean;
        sidebarOpen: boolean;
        knowledgeCount: number;
        projectName: string;
        onOpenKnowledge: () => void;
        onToggleSidebar: () => void;
        onOpenSettings: () => void;
        onClearChat: () => void;
    } = $props();

    const modelLabel = $derived(engine.loadedModel ? engine.modelLabel(engine.loadedModel) : modelDisplayName(engine.selectedEntry));
</script>

<header
    class="flex items-center justify-between gap-2 px-3 md:px-4 py-2.5 border-b border-outline-variant/30 surface-blur z-10 shrink-0"
    style="padding-top: max(0.625rem, env(safe-area-inset-top));"
>
    <div class="flex items-center gap-2 min-w-0">
        <button
            type="button"
            class="btn btn-ghost btn-sm btn-square shrink-0 text-outline"
            aria-label={t("header.toggleSidebar")}
            aria-expanded={sidebarOpen}
            aria-controls="app-sidebar"
            title={t("header.toggleSidebar")}
            onclick={onToggleSidebar}
        >
            <i class="fa-solid fa-bars text-base" aria-hidden="true"></i>
        </button>
        <h1 class="sr-only">{t("app.name")}</h1>
        <div
            class="flex items-center gap-2 bg-base-300/60 px-3 py-1.5 rounded-full border border-outline-variant/30 min-w-0"
            title={engine.loadedModel ? modelLabel : t("header.modelNotLoaded")}
        >
            <span
                class="w-2 h-2 rounded-full shrink-0 {engine.loadedModel ? 'bg-success' : engine.loadingModel ? 'bg-warning animate-pulse' : 'bg-outline'}"
                aria-hidden="true"
            ></span>
            <span class="font-mono text-xs font-medium text-base-content truncate max-w-[40vw] md:max-w-xs">
                {modelLabel}
            </span>
            <span class="sr-only">{engine.loadedModel ? "" : t("header.modelNotLoaded")}</span>
        </div>
        {#if projectName}
            <span class="hidden sm:flex items-center gap-1.5 text-sm text-base-content/80 truncate max-w-[30vw]">
                <i class="fa-solid fa-folder text-xs text-outline" aria-hidden="true"></i>{projectName}
            </span>
        {/if}
    </div>

    <div class="flex items-center gap-0.5 shrink-0">
        <button
            type="button"
            class="btn btn-sm btn-ghost gap-1.5 px-2 text-outline"
            aria-label={t("knowledge.buttonLabel", { n: knowledgeCount })}
            title={t("knowledge.buttonLabel", { n: knowledgeCount })}
            onclick={onOpenKnowledge}
        >
            <i class="fa-solid fa-book text-sm" aria-hidden="true"></i>
            <span class="text-xs font-semibold tabular-nums">{knowledgeCount}</span>
        </button>
        <button
            type="button"
            class="btn btn-sm btn-square btn-ghost {settings.settings.autoPlayAudio ? 'text-primary' : 'text-outline'}"
            aria-pressed={settings.settings.autoPlayAudio}
            aria-label={settings.settings.autoPlayAudio ? t("header.autoPlayOn") : t("header.autoPlayOff")}
            title={settings.settings.autoPlayAudio ? t("header.autoPlayOn") : t("header.autoPlayOff")}
            onclick={() => settings.toggleAutoPlayAudio()}
        >
            <i class="fa-solid {settings.settings.autoPlayAudio ? 'fa-volume-high' : 'fa-volume-xmark'} text-sm" aria-hidden="true"></i>
        </button>

        {#if hasMessages}
            <button
                type="button"
                class="btn btn-sm btn-square btn-ghost hover:text-error text-outline"
                aria-label={t("header.clearChat")}
                title={t("header.clearChat")}
                onclick={onClearChat}
            >
                <i class="fa-solid fa-trash-can text-sm" aria-hidden="true"></i>
            </button>
        {/if}

        <button
            type="button"
            class="btn btn-sm btn-square btn-ghost text-outline"
            aria-label={t("header.settings")}
            title={t("header.settings")}
            onclick={onOpenSettings}
        >
            <i class="fa-solid fa-sliders text-sm" aria-hidden="true"></i>
        </button>
    </div>
</header>

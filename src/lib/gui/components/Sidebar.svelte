<script lang="ts">
    import { browser } from "$app/environment";
    import { sessionDisplayTitle, type ChatSessionsState } from "$lib/state/chatSessionsState.svelte";
    import type { SettingsState } from "$lib/state/settingsState.svelte";
    import type { ConfirmModalState } from "$lib/state/confirmModalState.svelte";
    import { t } from "$lib/i18n/index.svelte";

    let {
        sessions,
        settings,
        confirmModal,
        open = $bindable(false),
        onOpenSettings,
    }: {
        sessions: ChatSessionsState;
        settings: SettingsState;
        confirmModal: ConfirmModalState;
        open: boolean;
        onOpenSettings: () => void;
    } = $props();

    const themeIcon = $derived(
        settings.settings.theme === "light" ? "fa-sun" : settings.settings.theme === "dark" ? "fa-moon" : "fa-circle-half-stroke",
    );
    const themeLabel = $derived(
        settings.settings.theme === "light"
            ? t("appearance.themeLight")
            : settings.settings.theme === "dark"
                ? t("appearance.themeDark")
                : t("appearance.themeSystem"),
    );

    function isMobile(): boolean {
        return browser && window.innerWidth < 768;
    }

    function closeOnMobile(): void {
        if (isMobile()) {
            open = false;
        }
    }

    function handleNewSession(): void {
        sessions.initNewSession();
        closeOnMobile();
    }

    function handleSelectSession(id: string): void {
        sessions.selectSession(id);
        closeOnMobile();
    }

    async function handleDeleteSession(id: string): Promise<void> {
        const confirmed = await confirmModal.show(t("sidebar.deleteChatConfirm"), "confirm", t("sidebar.deleteChat"));
        if (!confirmed) return;
        sessions.deleteSession(id);
    }

    function handleOpenSettings(): void {
        onOpenSettings();
        closeOnMobile();
    }

    function onWindowKeydown(e: KeyboardEvent): void {
        if (e.key === "Escape" && open && isMobile()) {
            open = false;
        }
    }
</script>

<svelte:window onkeydown={onWindowKeydown} />

<!-- Mobile backdrop -->
{#if open}
    <button
        type="button"
        class="fixed inset-0 z-35 bg-base-content/30 backdrop-blur-[1px] transition-opacity md:hidden cursor-default"
        aria-label={t("sidebar.closeMenu")}
        tabindex="-1"
        onclick={() => (open = false)}
    ></button>
{/if}

<aside
    id="app-sidebar"
    class="fixed inset-y-0 left-0 z-40 w-72 max-w-[85vw] flex flex-col bg-base-200 md:glass border-r border-outline-variant/30 transform transition-transform duration-250 ease-in-out md:static md:translate-x-0 {open ? 'translate-x-0' : '-translate-x-full md:hidden'}"
    style="padding-top: env(safe-area-inset-top); padding-bottom: env(safe-area-inset-bottom);"
    aria-label={t("sidebar.history")}
>
    <div class="px-4 pt-4 pb-1 shrink-0 flex items-center justify-between">
        <span class="font-display font-bold text-lg text-primary tracking-tight">{t("app.name")}</span>
        <button
            type="button"
            class="btn btn-ghost btn-sm btn-square text-outline md:hidden"
            aria-label={t("sidebar.closeMenu")}
            title={t("sidebar.closeMenu")}
            onclick={() => (open = false)}
        >
            <i class="fa-solid fa-xmark text-base" aria-hidden="true"></i>
        </button>
    </div>

    <div class="p-3.5 shrink-0">
        <button type="button" class="btn btn-outline btn-sm w-full font-semibold gap-2" onclick={handleNewSession}>
            <i class="fa-solid fa-plus text-xs" aria-hidden="true"></i> {t("sidebar.newChat")}
        </button>
    </div>

    <nav class="flex-1 overflow-y-auto p-2" aria-labelledby="sidebar-history-title">
        <h2 id="sidebar-history-title" class="text-xs font-bold text-outline uppercase tracking-wider px-2.5 py-1">{t("sidebar.history")}</h2>
        <ul class="space-y-1">
            {#each sessions.sessions as s (s.id)}
                <li
                    class="group flex items-center justify-between rounded-field transition-colors relative {s.id === sessions.currentSessionId ? 'bg-primary/15 text-base-content font-semibold' : 'hover:bg-base-300/50 text-base-content/80 hover:text-base-content'}"
                    style="content-visibility: auto;"
                >
                    <button
                        type="button"
                        class="flex-1 min-w-0 text-left text-sm font-medium truncate pl-2.5 pr-10 py-2 rounded-field"
                        aria-current={s.id === sessions.currentSessionId ? "page" : undefined}
                        onclick={() => handleSelectSession(s.id)}
                    >
                        {sessionDisplayTitle(s.title)}
                    </button>
                    <button
                        type="button"
                        class="hover-reveal absolute right-1.5 btn btn-ghost btn-xs btn-square text-outline hover:text-error"
                        aria-label={t("sidebar.deleteChat")}
                        title={t("sidebar.deleteChat")}
                        onclick={() => handleDeleteSession(s.id)}
                    >
                        <i class="fa-solid fa-trash-can text-xs" aria-hidden="true"></i>
                    </button>
                </li>
            {/each}
        </ul>
    </nav>

    <div class="p-3.5 border-t border-outline-variant/30 shrink-0 flex items-center justify-between w-full">
        <button
            type="button"
            class="btn btn-ghost btn-sm btn-square text-outline"
            aria-label={t("sidebar.settings")}
            title={t("sidebar.settings")}
            onclick={handleOpenSettings}
        >
            <i class="fa-solid fa-sliders text-base" aria-hidden="true"></i>
        </button>
        <button
            type="button"
            class="btn btn-ghost btn-sm btn-square text-outline"
            aria-label={t("sidebar.themeCycle", { theme: themeLabel })}
            title={t("sidebar.themeCycle", { theme: themeLabel })}
            onclick={() => settings.cycleTheme()}
        >
            <i class="fa-solid {themeIcon} text-sm" aria-hidden="true"></i>
        </button>
        <a
            href="https://github.com/FS-Frost/mai-chat"
            target="_blank"
            rel="noopener noreferrer"
            class="btn btn-ghost btn-sm btn-square text-outline"
            aria-label={t("sidebar.github")}
            title={t("sidebar.github")}
        >
            <i class="fa-brands fa-github text-base" aria-hidden="true"></i>
        </a>
    </div>
</aside>

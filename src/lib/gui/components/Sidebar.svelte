<script lang="ts">
    import { browser } from "$app/environment";
    import { sessionDisplayTitle, type ChatSessionsState } from "$lib/state/chatSessionsState.svelte";
    import type { SettingsState } from "$lib/state/settingsState.svelte";
    import type { ConfirmModalState } from "$lib/state/confirmModalState.svelte";
    import type { ProjectsState, Project } from "$lib/state/projectsState.svelte";
    import type { ChatSession } from "$lib/types/chat";
    import { t } from "$lib/i18n/index.svelte";

    let {
        sessions,
        settings,
        projects,
        confirmModal,
        open = $bindable(false),
        onOpenSettings,
        onExport,
        onImport,
    }: {
        sessions: ChatSessionsState;
        settings: SettingsState;
        projects: ProjectsState;
        confirmModal: ConfirmModalState;
        open: boolean;
        onOpenSettings: () => void;
        onExport: (projectId: string) => void;
        onImport: (file: File) => void;
    } = $props();

    let collapsed: Record<string, boolean> = $state({});
    let editingId: string | null = $state(null);
    let editingName = $state("");
    let movingSessionId: string | null = $state(null);
    let importInput: HTMLInputElement | null = $state(null);

    const looseSessions = $derived(sessions.sessions.filter((s) => !s.projectId || !projects.get(s.projectId)));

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

    function sessionsOf(projectId: string): ChatSession[] {
        return sessions.sessions.filter((s) => s.projectId === projectId);
    }

    function isMobile(): boolean {
        return browser && window.innerWidth < 768;
    }

    function closeOnMobile(): void {
        if (isMobile()) open = false;
    }

    function newSession(projectId?: string): void {
        sessions.initNewSession(projectId);
        if (projectId) collapsed[projectId] = false;
        closeOnMobile();
    }

    function selectSession(id: string): void {
        sessions.selectSession(id);
        closeOnMobile();
    }

    async function deleteSession(id: string): Promise<void> {
        const confirmed = await confirmModal.show(t("sidebar.deleteChatConfirm"), "confirm", t("sidebar.deleteChat"));
        if (confirmed) sessions.deleteSession(id);
    }

    function newProject(): void {
        const project = projects.create(t("project.defaultName"));
        startRename(project);
    }

    function startRename(project: Project): void {
        editingId = project.id;
        editingName = project.name;
    }

    function commitRename(): void {
        if (editingId && editingName.trim()) {
            projects.update(editingId, { name: editingName.trim() });
        }
        editingId = null;
    }

    function onRenameKeydown(e: KeyboardEvent): void {
        if (e.key === "Enter") {
            e.preventDefault();
            commitRename();
        } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            editingId = null;
        }
    }

    function focusOnMount(node: HTMLInputElement) {
        node.focus();
        node.select();
    }

    function focusSelect(node: HTMLSelectElement) {
        node.focus();
    }

    async function deleteProject(project: Project): Promise<void> {
        const confirmed = await confirmModal.show(
            t("project.deleteConfirm", { name: project.name, n: sessionsOf(project.id).length }),
            "confirm",
            t("project.deleteTitle"),
        );
        if (confirmed) await projects.delete(project.id);
    }

    function moveSession(sessionId: string, value: string): void {
        sessions.moveSession(sessionId, value || undefined);
        movingSessionId = null;
    }

    function onImportChange(e: Event): void {
        const input = e.currentTarget as HTMLInputElement;
        const file = input.files?.[0];
        input.value = "";
        if (file) onImport(file);
    }

    function onWindowKeydown(e: KeyboardEvent): void {
        if (e.key === "Escape" && open && isMobile()) open = false;
    }
</script>

<svelte:window onkeydown={onWindowKeydown} />

{#snippet sessionRow(s: ChatSession)}
    <li
        class="group relative flex items-center rounded-field transition-colors {s.id === sessions.currentSessionId ? 'bg-primary/15 text-base-content font-semibold' : 'hover:bg-base-300/50 text-base-content/80 hover:text-base-content'}"
        style="content-visibility: auto;"
    >
        {#if movingSessionId === s.id}
            <select
                class="select select-sm select-bordered w-full my-0.5 text-sm"
                aria-label={t("project.moveLabel", { title: sessionDisplayTitle(s.title) })}
                value={s.projectId ?? ""}
                onchange={(e) => moveSession(s.id, (e.currentTarget as HTMLSelectElement).value)}
                onblur={() => (movingSessionId = null)}
                onkeydown={(e) => { if (e.key === "Escape") { e.stopPropagation(); movingSessionId = null; } }}
                use:focusSelect
            >
                <option value="">{t("project.none")}</option>
                {#each projects.projects as p (p.id)}
                    <option value={p.id}>{p.name}</option>
                {/each}
            </select>
        {:else}
            <button
                type="button"
                class="flex-1 min-w-0 text-left text-sm truncate pl-2.5 pr-16 py-2 rounded-field"
                aria-current={s.id === sessions.currentSessionId ? "page" : undefined}
                onclick={() => selectSession(s.id)}
            >
                {sessionDisplayTitle(s.title)}
            </button>
            <span class="absolute right-1 flex items-center">
                <button
                    type="button"
                    class="hover-reveal btn btn-ghost btn-xs btn-square text-outline"
                    aria-label={t("project.moveLabel", { title: sessionDisplayTitle(s.title) })}
                    title={t("project.moveTo")}
                    onclick={() => (movingSessionId = s.id)}
                >
                    <i class="fa-solid fa-folder-tree text-xs" aria-hidden="true"></i>
                </button>
                <button
                    type="button"
                    class="hover-reveal btn btn-ghost btn-xs btn-square text-outline hover:text-error"
                    aria-label={t("sidebar.deleteChat")}
                    title={t("sidebar.deleteChat")}
                    onclick={() => deleteSession(s.id)}
                >
                    <i class="fa-solid fa-trash-can text-xs" aria-hidden="true"></i>
                </button>
            </span>
        {/if}
    </li>
{/snippet}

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
        <button type="button" class="btn btn-ghost btn-sm btn-square text-outline md:hidden" aria-label={t("sidebar.closeMenu")} title={t("sidebar.closeMenu")} onclick={() => (open = false)}>
            <i class="fa-solid fa-xmark text-base" aria-hidden="true"></i>
        </button>
    </div>

    <div class="p-3.5 pb-2 shrink-0 space-y-2">
        <button type="button" class="btn btn-outline btn-sm w-full font-semibold gap-2" onclick={() => newSession()}>
            <i class="fa-solid fa-plus text-xs" aria-hidden="true"></i> {t("sidebar.newChat")}
        </button>
        <div class="flex gap-2">
            <button type="button" class="btn btn-ghost btn-sm flex-1 border border-outline-variant/50 gap-2" onclick={newProject}>
                <i class="fa-solid fa-folder-plus text-xs" aria-hidden="true"></i> {t("project.new")}
            </button>
            <input bind:this={importInput} type="file" accept=".zip,application/zip" class="hidden" tabindex="-1" onchange={onImportChange} />
            <button
                type="button"
                class="btn btn-ghost btn-sm btn-square border border-outline-variant/50"
                aria-label={t("project.import")}
                title={t("project.import")}
                onclick={() => importInput?.click()}
            >
                <i class="fa-solid fa-file-import text-xs" aria-hidden="true"></i>
            </button>
        </div>
    </div>

    <nav class="flex-1 overflow-y-auto p-2 space-y-3" aria-label={t("sidebar.history")}>
        {#each projects.projects as project (project.id)}
            {@const isCollapsed = collapsed[project.id] ?? false}
            {@const projectSessions = sessionsOf(project.id)}
            <section class="space-y-1" aria-label={project.name}>
                <div class="group relative flex items-center gap-1 pr-1">
                    <button
                        type="button"
                        class="btn btn-ghost btn-xs btn-square text-outline shrink-0"
                        aria-expanded={!isCollapsed}
                        aria-label={isCollapsed ? t("project.expand", { name: project.name }) : t("project.collapse", { name: project.name })}
                        onclick={() => (collapsed[project.id] = !isCollapsed)}
                    >
                        <i class="fa-solid {isCollapsed ? 'fa-chevron-right' : 'fa-chevron-down'} text-xs" aria-hidden="true"></i>
                    </button>
                    {#if editingId === project.id}
                        <input
                            class="input input-xs input-bordered flex-1 min-w-0 text-sm"
                            aria-label={t("project.nameLabel")}
                            bind:value={editingName}
                            onkeydown={onRenameKeydown}
                            onblur={commitRename}
                            use:focusOnMount
                        />
                    {:else}
                        <i class="fa-solid fa-folder text-xs text-outline" aria-hidden="true"></i>
                        <span class="flex-1 min-w-0 truncate text-sm font-semibold text-base-content">{project.name}</span>
                        <span class="flex items-center">
                            <button type="button" class="hover-reveal btn btn-ghost btn-xs btn-square text-outline" aria-label={t("project.rename", { name: project.name })} title={t("project.rename", { name: project.name })} onclick={() => startRename(project)}>
                                <i class="fa-solid fa-pen text-xs" aria-hidden="true"></i>
                            </button>
                            <button type="button" class="hover-reveal btn btn-ghost btn-xs btn-square text-outline" aria-label={t("project.export", { name: project.name })} title={t("project.export", { name: project.name })} onclick={() => onExport(project.id)}>
                                <i class="fa-solid fa-file-zipper text-xs" aria-hidden="true"></i>
                            </button>
                            <button type="button" class="hover-reveal btn btn-ghost btn-xs btn-square text-outline hover:text-error" aria-label={t("project.delete", { name: project.name })} title={t("project.delete", { name: project.name })} onclick={() => deleteProject(project)}>
                                <i class="fa-solid fa-trash-can text-xs" aria-hidden="true"></i>
                            </button>
                            <button type="button" class="btn btn-ghost btn-xs btn-square text-outline" aria-label={t("project.newChat", { name: project.name })} title={t("project.newChat", { name: project.name })} onclick={() => newSession(project.id)}>
                                <i class="fa-solid fa-plus text-xs" aria-hidden="true"></i>
                            </button>
                        </span>
                    {/if}
                </div>
                {#if !isCollapsed}
                    {#if projectSessions.length === 0}
                        <p class="pl-8 text-xs text-outline">{t("project.empty")}</p>
                    {:else}
                        <ul class="space-y-0.5 pl-5">
                            {#each projectSessions as s (s.id)}
                                {@render sessionRow(s)}
                            {/each}
                        </ul>
                    {/if}
                {/if}
            </section>
        {/each}

        <section class="space-y-1" aria-labelledby="loose-sessions-title">
            <div class="flex items-center justify-between px-2.5 py-1">
                <h2 id="loose-sessions-title" class="text-xs font-bold text-outline uppercase tracking-wider">{t("project.none")}</h2>
            </div>
            <ul class="space-y-0.5">
                {#each looseSessions as s (s.id)}
                    {@render sessionRow(s)}
                {/each}
            </ul>
        </section>
    </nav>

    <div class="p-3.5 border-t border-outline-variant/30 shrink-0 flex items-center justify-between w-full">
        <button type="button" class="btn btn-ghost btn-sm btn-square text-outline" aria-label={t("sidebar.settings")} title={t("sidebar.settings")} onclick={() => { onOpenSettings(); closeOnMobile(); }}>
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

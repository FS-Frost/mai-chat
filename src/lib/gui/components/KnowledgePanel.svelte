<script lang="ts">
    import type { KnowledgeStore } from "$lib/state/knowledgeStore.svelte";
    import type { ProjectsState } from "$lib/state/projectsState.svelte";
    import type { ChatSessionsState } from "$lib/state/chatSessionsState.svelte";
    import { dialog } from "$lib/gui/actions/dialog";
    import { t } from "$lib/i18n/index.svelte";
    import KnowledgeFilesManager from "./KnowledgeFilesManager.svelte";

    let {
        visible = $bindable(false),
        projects,
        sessions,
        globalKnowledge,
        onManageGlobal,
        onExport,
    }: {
        visible: boolean;
        projects: ProjectsState;
        sessions: ChatSessionsState;
        globalKnowledge: KnowledgeStore;
        onManageGlobal: () => void;
        onExport: (projectId: string) => void;
    } = $props();

    const project = $derived(projects.get(sessions.currentProjectId));

    function close(): void {
        visible = false;
    }

    function createProjectFromConversation(): void {
        const created = projects.create(t("project.defaultName"));
        sessions.moveSession(sessions.currentSessionId, created.id);
    }
</script>

{#if visible}
    <div class="fixed inset-0 z-[60] flex justify-end bg-base-content/30" role="presentation" onclick={(e) => { if (e.target === e.currentTarget) close(); }}>
        <div
            class="h-full w-full max-w-md bg-base-100 border-l border-outline-variant/40 shadow-xl flex flex-col"
            role="dialog"
            aria-modal="true"
            aria-labelledby="knowledge-panel-title"
            tabindex="-1"
            use:dialog={close}
            style="padding-top: env(safe-area-inset-top); padding-bottom: env(safe-area-inset-bottom);"
        >
            <div class="flex items-center justify-between gap-3 px-5 py-4 border-b border-outline-variant/30 shrink-0">
                <h2 id="knowledge-panel-title" class="font-display text-base font-semibold text-base-content flex items-center gap-2 min-w-0">
                    <i class="fa-solid fa-book text-primary" aria-hidden="true"></i>
                    <span class="truncate">{project ? project.name : t("knowledge.panelTitle")}</span>
                </h2>
                <button type="button" class="btn btn-ghost btn-sm btn-square text-outline" aria-label={t("common.close")} title={t("common.close")} onclick={close}>
                    <i class="fa-solid fa-xmark text-lg" aria-hidden="true"></i>
                </button>
            </div>

            <div class="flex-1 overflow-y-auto p-5 space-y-6">
                {#if project}
                    <section class="space-y-3" aria-labelledby="project-files-title">
                        <h3 id="project-files-title" class="settings-section-title">{t("knowledge.projectSection")}</h3>
                        <KnowledgeFilesManager store={projects.knowledge(project.id)} idPrefix="project-{project.id}" />
                    </section>

                    <section class="space-y-3">
                        <label class="settings-row rounded-2xl glass-card cursor-pointer">
                            <span class="settings-row-text">
                                <span class="settings-row-label">{t("knowledge.useGlobal")}</span>
                                <span class="settings-row-desc">{t("knowledge.useGlobalDesc")} · {t("knowledge.globalCount", { n: globalKnowledge.includedFiles.length })}</span>
                            </span>
                            <input
                                type="checkbox"
                                class="toggle toggle-primary toggle-sm shrink-0"
                                checked={project.useGlobalKnowledge}
                                onchange={(e) => projects.update(project.id, { useGlobalKnowledge: (e.currentTarget as HTMLInputElement).checked })}
                            />
                        </label>
                    </section>

                    <section class="space-y-2">
                        <h3 class="settings-section-title"><label for="project-instructions">{t("knowledge.instructions")}</label></h3>
                        <textarea
                            id="project-instructions"
                            class="textarea textarea-bordered w-full min-h-[100px] text-sm"
                            aria-describedby="project-instructions-help"
                            value={project.instructions}
                            onchange={(e) => projects.update(project.id, { instructions: (e.currentTarget as HTMLTextAreaElement).value })}
                        ></textarea>
                        <p id="project-instructions-help" class="text-xs text-outline">{t("knowledge.instructionsHelp")}</p>
                    </section>

                    <button type="button" class="btn btn-outline btn-sm gap-2" onclick={() => onExport(project.id)}>
                        <i class="fa-solid fa-file-zipper" aria-hidden="true"></i> {t("knowledge.exportZip")}
                    </button>
                {:else}
                    <div class="rounded-2xl glass-card p-4 space-y-3">
                        <p class="text-sm text-base-content/85 leading-relaxed">{t("knowledge.noProject")}</p>
                        <p class="text-xs text-outline">{t("knowledge.globalCount", { n: globalKnowledge.includedFiles.length })}</p>
                        <div class="flex flex-wrap gap-2">
                            <button type="button" class="btn btn-primary btn-sm gap-1.5" onclick={createProjectFromConversation}>
                                <i class="fa-solid fa-folder-plus" aria-hidden="true"></i> {t("knowledge.createProject")}
                            </button>
                            <button type="button" class="btn btn-ghost btn-sm border border-outline-variant/50" onclick={() => { close(); onManageGlobal(); }}>
                                {t("knowledge.manageGlobal")}
                            </button>
                        </div>
                    </div>
                {/if}
            </div>
        </div>
    </div>
{/if}

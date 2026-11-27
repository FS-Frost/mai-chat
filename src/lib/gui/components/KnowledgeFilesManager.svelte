<script lang="ts">
    import type { KnowledgeStore } from "$lib/state/knowledgeStore.svelte";
    import { t } from "$lib/i18n/index.svelte";

    let { store, idPrefix }: { store: KnowledgeStore; idPrefix: string } = $props();

    let fileInput: HTMLInputElement | null = $state(null);
    let folderInput: HTMLInputElement | null = $state(null);

    const canLinkFolder = typeof window !== "undefined" && "showDirectoryPicker" in window;
    const allIncluded = $derived(store.files.length > 0 && store.files.every((f) => !f.excluded));

    $effect(() => {
        void store.load();
    });
</script>

<div class="space-y-4">
    <!-- Drop target only; keyboard and click access come from the buttons inside. -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
        class="border-2 border-dashed rounded-2xl p-5 text-center transition-all {
            store.isDragging ? 'border-primary bg-primary/5' : 'border-outline-variant/50 bg-base-100'
        }"
        ondragover={(e) => { e.preventDefault(); store.isDragging = true; }}
        ondragleave={() => (store.isDragging = false)}
        ondrop={(e) => store.handleDrop(e)}
    >
        <input bind:this={fileInput} type="file" multiple class="hidden" tabindex="-1" onchange={(e) => store.handleFileInputChange(e)} />
        <input bind:this={folderInput} type="file" webkitdirectory={true} multiple class="hidden" tabindex="-1" onchange={(e) => store.handleFileInputChange(e)} />
        <div class="flex flex-col items-center gap-2">
            <i class="fa-solid fa-cloud-arrow-up text-xl text-outline" aria-hidden="true"></i>
            <div class="text-sm font-semibold text-base-content/90">{t("rag.dropHere")}</div>
            <p class="text-xs text-outline">{t("rag.dropHint")}</p>
            <div class="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button type="button" class="btn btn-primary btn-sm gap-1.5" onclick={() => fileInput?.click()}>
                    <i class="fa-solid fa-file-circle-plus" aria-hidden="true"></i> {t("rag.pickFiles")}
                </button>
                <button type="button" class="btn btn-primary btn-sm gap-1.5" onclick={() => folderInput?.click()}>
                    <i class="fa-solid fa-folder-open" aria-hidden="true"></i> {t("rag.pickFolder")}
                </button>
            </div>
        </div>
    </div>

    <div class="rounded-2xl glass-card p-4 space-y-3">
        <p class="text-sm text-base-content/80 leading-relaxed">{t("rag.nativeHelp")}</p>
        {#if !canLinkFolder}
            <p class="text-xs text-outline">{t("knowledge.folderUnsupported")}</p>
        {:else}
            <div class="flex flex-wrap items-center gap-2">
                {#if store.folderStatus === "none"}
                    <button type="button" class="btn btn-primary btn-sm gap-1.5" onclick={() => store.linkFolder()} disabled={store.busy}>
                        <i class="fa-solid fa-folder-plus" aria-hidden="true"></i> {t("rag.linkFolder")}
                    </button>
                {:else}
                    <span class="text-sm font-semibold flex items-center gap-1.5 truncate max-w-xs {store.folderStatus === 'connected' ? 'text-success' : 'text-warning'}">
                        <i class="fa-solid {store.folderStatus === 'connected' ? 'fa-circle-check' : 'fa-circle-exclamation'}" aria-hidden="true"></i>
                        {t("rag.linkedFolder", { name: store.folderName })}
                    </span>
                    {#if store.folderStatus === "needsPermission"}
                        <button type="button" class="btn btn-warning btn-sm gap-1.5" onclick={() => store.reconnectFolder()} disabled={store.busy}>
                            <i class="fa-solid fa-plug" aria-hidden="true"></i> {t("knowledge.reconnect")}
                        </button>
                    {/if}
                    <button type="button" class="btn btn-ghost btn-sm text-error gap-1.5" onclick={() => store.unlinkFolder()} title={t("rag.unlinkTitle")}>
                        <i class="fa-solid fa-link-slash" aria-hidden="true"></i> {t("rag.unlink")}
                    </button>
                {/if}
                {#if store.busy}
                    <span class="loading loading-spinner loading-xs" aria-label={t("rag.scanning")}></span>
                {/if}
            </div>
            {#if store.folderStatus === "needsPermission"}
                <p class="text-xs text-outline">{t("knowledge.reconnectHelp", { name: store.folderName })}</p>
            {/if}
        {/if}
    </div>

    <section class="space-y-2" aria-labelledby="{idPrefix}-files">
        <div class="flex items-center justify-between gap-3 px-1">
            <h4 id="{idPrefix}-files" class="settings-section-title">{t("rag.indexed", { n: store.files.length })}</h4>
            {#if store.files.length > 0}
                <div class="flex items-center gap-1">
                    <button type="button" class="btn btn-ghost btn-xs text-primary" onclick={() => store.setAllExcluded(allIncluded)}>
                        {allIncluded ? t("rag.unselectAll") : t("rag.selectAll")}
                    </button>
                    <button type="button" class="btn btn-ghost btn-xs text-error" onclick={() => store.removeAllUploads()}>
                        {t("rag.clearAll")}
                    </button>
                </div>
            {/if}
        </div>

        {#if store.files.length === 0}
            <p class="px-1 text-sm text-outline">{t("knowledge.empty")}</p>
        {:else}
            <ul class="border border-outline-variant/40 rounded-xl max-h-64 overflow-y-auto divide-y divide-outline-variant/20">
                {#each store.files as file (file.path)}
                    <li class="group flex items-center justify-between gap-2 p-2.5 bg-base-100 hover:bg-base-300/50 text-sm">
                        <label class="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                            <input
                                type="checkbox"
                                class="checkbox checkbox-primary checkbox-sm"
                                checked={!file.excluded}
                                aria-label={t("knowledge.include", { name: file.path })}
                                onchange={(e) => store.setExcluded(file.path, !(e.currentTarget as HTMLInputElement).checked)}
                            />
                            <i class="fa-regular {file.source === 'folder' ? 'fa-folder' : 'fa-file-lines'} text-outline shrink-0" aria-hidden="true"></i>
                            <span class="font-mono text-xs truncate {file.excluded ? 'text-outline line-through' : 'text-base-content'}">{file.path}</span>
                        </label>
                        {#if file.source === "upload"}
                            <button
                                type="button"
                                class="hover-reveal btn btn-ghost btn-sm btn-square text-outline hover:text-error"
                                onclick={() => store.removeFile(file)}
                                aria-label={t("rag.removeFromIndex", { name: file.path })}
                                title={t("rag.removeFromIndex", { name: file.path })}
                            >
                                <i class="fa-solid fa-trash-can text-xs" aria-hidden="true"></i>
                            </button>
                        {:else}
                            <span class="badge badge-sm badge-ghost shrink-0">{t("knowledge.fromFolder")}</span>
                        {/if}
                    </li>
                {/each}
            </ul>
        {/if}
    </section>
</div>

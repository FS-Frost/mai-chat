<script lang="ts">
    import type { RagState } from "$lib/state/ragState.svelte";
    import { t } from "$lib/i18n/index.svelte";

    let { rag }: { rag: RagState } = $props();

    let fileInput: HTMLInputElement | null = $state(null);
    let folderInput: HTMLInputElement | null = $state(null);

    function onDropZoneKeydown(e: KeyboardEvent): void {
        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            fileInput?.click();
        }
    }
</script>

<div class="flex-1 overflow-y-auto p-4 md:p-6 space-y-6">
    <section class="space-y-3" aria-labelledby="rag-upload-section">
        <h3 id="rag-upload-section" class="settings-section-title">{t("rag.uploadSection")}</h3>

        <div
            class="border-2 border-dashed rounded-2xl p-6 md:p-8 text-center transition-all cursor-pointer relative {
                rag.isDragging
                    ? 'border-primary bg-primary/5 scale-[0.99]'
                    : 'border-outline-variant/50 bg-base-100 hover:bg-base-300/30 hover:border-outline-variant'
            }"
            role="button"
            tabindex="0"
            aria-label={t("rag.dropHere")}
            ondragover={(e) => { e.preventDefault(); rag.isDragging = true; }}
            ondragleave={() => (rag.isDragging = false)}
            ondrop={(e) => { e.preventDefault(); rag.handleDrop(e); }}
            onclick={() => fileInput?.click()}
            onkeydown={onDropZoneKeydown}
        >
            <input bind:this={fileInput} type="file" multiple class="hidden" tabindex="-1" onchange={(e) => rag.handleFileInputChange(e)} />
            <input bind:this={folderInput} type="file" webkitdirectory={true} multiple class="hidden" tabindex="-1" onchange={(e) => rag.handleFileInputChange(e)} />

            <div class="flex flex-col items-center justify-center space-y-3">
                <div class="w-12 h-12 rounded-full bg-base-300 flex items-center justify-center text-outline" aria-hidden="true">
                    <i class="fa-solid fa-cloud-arrow-up text-xl"></i>
                </div>
                <div class="space-y-1">
                    <div class="text-sm font-semibold text-base-content/90">{t("rag.dropHere")}</div>
                    <p class="text-xs text-outline max-w-md mx-auto leading-relaxed">{t("rag.dropHint")}</p>
                </div>

                <div class="flex flex-wrap items-center justify-center gap-2 pt-2">
                    <button
                        type="button"
                        class="btn btn-primary btn-sm gap-1.5"
                        onclick={(e) => { e.stopPropagation(); fileInput?.click(); }}
                    >
                        <i class="fa-solid fa-file-circle-plus" aria-hidden="true"></i> {t("rag.pickFiles")}
                    </button>
                    <button
                        type="button"
                        class="btn btn-primary btn-sm gap-1.5"
                        onclick={(e) => { e.stopPropagation(); folderInput?.click(); }}
                    >
                        <i class="fa-solid fa-folder-open" aria-hidden="true"></i> {t("rag.pickFolder")}
                    </button>
                </div>
            </div>
        </div>
    </section>

    <section class="space-y-3" aria-labelledby="rag-native-section">
        <h3 id="rag-native-section" class="settings-section-title">{t("rag.nativeSection")}</h3>
        <div class="p-4 rounded-2xl glass-card space-y-3">
            <p class="text-sm text-base-content/80 leading-relaxed">{t("rag.nativeHelp")}</p>
            <div class="flex flex-wrap items-center gap-3">
                <button
                    type="button"
                    class="btn btn-primary btn-sm gap-1.5"
                    onclick={() => rag.selectLocalFolder()}
                    disabled={rag.isScanningFolder}
                >
                    {#if rag.isScanningFolder}
                        <span class="loading loading-spinner loading-xs" aria-hidden="true"></span> {t("rag.scanning")}
                    {:else}
                        <i class="fa-solid fa-folder-plus" aria-hidden="true"></i> {t("rag.linkFolder")}
                    {/if}
                </button>
                {#if rag.folderHandle}
                    <span class="text-sm font-semibold text-success flex items-center gap-1.5 truncate max-w-xs">
                        <i class="fa-solid fa-circle-check" aria-hidden="true"></i> {t("rag.linkedFolder", { name: rag.folderHandle.name })}
                    </span>
                    <button
                        type="button"
                        class="btn btn-ghost btn-sm text-error gap-1.5"
                        onclick={() => rag.unlinkFolder()}
                        title={t("rag.unlinkTitle")}
                    >
                        <i class="fa-solid fa-link-slash" aria-hidden="true"></i> {t("rag.unlink")}
                    </button>
                {/if}
            </div>
        </div>
    </section>

    {#if rag.indexedFiles.length > 0}
        <section class="space-y-3" aria-labelledby="rag-indexed-section">
            <div class="flex items-center justify-between gap-3 px-1">
                <h3 id="rag-indexed-section" class="settings-section-title">{t("rag.indexed", { n: rag.indexedFiles.length })}</h3>
                <div class="flex items-center gap-1">
                    <button
                        type="button"
                        class="btn btn-ghost btn-xs text-primary"
                        onclick={() => {
                            const allSelected = rag.indexedFiles.every((f) => f.selected);
                            rag.indexedFiles = rag.indexedFiles.map((f) => ({ ...f, selected: !allSelected }));
                        }}
                    >
                        {rag.indexedFiles.every((f) => f.selected) ? t("rag.unselectAll") : t("rag.selectAll")}
                    </button>
                    <button type="button" class="btn btn-ghost btn-xs text-error" onclick={() => (rag.indexedFiles = [])}>
                        {t("rag.clearAll")}
                    </button>
                </div>
            </div>

            <ul class="border border-outline-variant/40 rounded-xl overflow-hidden max-h-[260px] overflow-y-auto divide-y divide-outline-variant/20 shadow-sm">
                {#each rag.indexedFiles as file}
                    <li class="group flex items-center justify-between p-2.5 bg-base-100 hover:bg-base-300/50 text-sm">
                        <label class="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                            <input type="checkbox" bind:checked={file.selected} class="checkbox checkbox-primary checkbox-sm" />
                            <i class="fa-regular fa-file-lines text-outline shrink-0" aria-hidden="true"></i>
                            <span class="flex flex-col truncate">
                                <span class="font-medium text-base-content truncate">{file.name}</span>
                                <span class="text-xs text-outline truncate">{file.relativePath}</span>
                            </span>
                        </label>
                        <button
                            type="button"
                            class="hover-reveal btn btn-ghost btn-sm btn-square text-outline hover:text-error"
                            onclick={() => rag.removeIndexedFile(file.relativePath)}
                            aria-label={t("rag.removeFromIndex", { name: file.name })}
                            title={t("rag.removeFromIndex", { name: file.name })}
                        >
                            <i class="fa-solid fa-trash-can text-xs" aria-hidden="true"></i>
                        </button>
                    </li>
                {/each}
            </ul>
        </section>
    {/if}
</div>

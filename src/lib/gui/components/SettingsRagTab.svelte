<script lang="ts">
    import type { RagState } from "$lib/state/ragState.svelte";

    let { rag }: { rag: RagState } = $props();
</script>

<div class="flex-1 overflow-y-auto p-6 space-y-6">
    <!-- drag and drop zone -->
    <div class="space-y-4">
        <h3 class="text-xs font-bold text-outline uppercase tracking-wider">Subir documentos o carpetas</h3>

        <div
            class="border-2 border-dashed rounded-2xl p-8 text-center transition-all cursor-pointer relative {
                rag.isDragging
                    ? 'border-primary bg-primary/5 scale-[0.99]'
                    : 'border-outline-variant/30 bg-base-100 hover:bg-base-300/30 hover:border-outline-variant'
            }"
            on:dragover|preventDefault={() => rag.isDragging = true}
            on:dragleave={() => rag.isDragging = false}
            on:drop|preventDefault={(e) => rag.handleDrop(e)}
            on:click={() => document.getElementById('rag-file-input')?.click()}
        >
            <input
                type="file"
                multiple
                id="rag-file-input"
                class="hidden"
                on:change={(e) => rag.handleFileInputChange(e)}
            />
            <input
                type="file"
                webkitdirectory={true}
                multiple
                id="rag-folder-input"
                class="hidden"
                on:change={(e) => rag.handleFileInputChange(e)}
            />

            <div class="flex flex-col items-center justify-center space-y-3">
                <div class="w-12 h-12 rounded-full bg-base-300 flex items-center justify-center text-outline">
                    <i class="fa-solid fa-cloud-arrow-up text-xl"></i>
                </div>
                <div class="space-y-1">
                    <div class="text-xs font-semibold text-base-content/80">
                        Arrastra aquí tus archivos o carpetas, o haz clic para seleccionar
                    </div>
                    <p class="text-[10px] text-outline max-w-md mx-auto leading-relaxed">
                        Soporta arrastrar carpetas completas y archivos múltiples de cualquier formato.
                    </p>
                </div>

                <div class="flex items-center gap-2 pt-2" on:click|stopPropagation>
                    <button
                        type="button"
                        class="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold bg-primary hover:bg-primary/90 text-primary-content shadow-sm transition-colors clickable"
                        on:click={() => document.getElementById('rag-file-input')?.click()}
                    >
                        <i class="fa-solid fa-file-circle-plus mr-1"></i> Seleccionar archivos
                    </button>
                    <button
                        type="button"
                        class="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold bg-primary hover:bg-primary/90 text-primary-content shadow-sm transition-colors clickable"
                        on:click={() => document.getElementById('rag-folder-input')?.click()}
                    >
                        <i class="fa-solid fa-folder-open mr-1"></i> Seleccionar carpeta
                    </button>
                </div>
            </div>
        </div>
    </div>

    <!-- Native Directory Selector -->
    <div class="space-y-4 pt-2">
        <h3 class="text-xs font-bold text-outline uppercase tracking-wider flex items-center gap-1 select-none">
            Carpeta de conocimiento local (acceso nativo)
        </h3>
        <div class="p-4 rounded-2xl glass-card space-y-3">
            <p class="text-[11px] text-outline leading-relaxed">
                Como alternativa, puedes vincular una carpeta del disco directamente con los permisos del explorador de archivos nativo de tu navegador.
            </p>
            <div class="flex items-center gap-3">
                <button
                    type="button"
                    class="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold bg-primary hover:bg-primary/90 text-primary-content shadow-sm transition-colors clickable disabled:opacity-50 disabled:cursor-not-allowed"
                    on:click={() => rag.selectLocalFolder()}
                    disabled={rag.isScanningFolder}
                >
                    {#if rag.isScanningFolder}
                        <i class="fa-solid fa-spinner animate-spin mr-1.5"></i> Escaneando...
                    {:else}
                        <i class="fa-solid fa-folder-plus mr-1.5"></i> Vincular carpeta
                    {/if}
                </button>
                {#if rag.folderHandle}
                    <span class="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 truncate max-w-xs">
                        <i class="fa-solid fa-circle-check text-sm"></i> Carpeta vinculada: {rag.folderHandle.name}
                    </span>
                    <button
                        type="button"
                        class="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold text-red-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 shadow-sm transition-colors clickable"
                        on:click={() => rag.unlinkFolder()}
                        title="Desvincular carpeta y quitar sus archivos del índice"
                    >
                        <i class="fa-solid fa-link-slash mr-1.5"></i> Desvincular carpeta
                    </button>
                {/if}
            </div>
        </div>
    </div>

    <!-- Indexed Files List -->
    {#if rag.indexedFiles.length > 0}
        <div class="space-y-3 pt-2">
            <div class="flex items-center justify-between px-1 select-none">
                <span class="text-[10px] font-bold text-outline uppercase tracking-wider">Archivos indexados ({rag.indexedFiles.length})</span>
                <div class="flex items-center gap-3">
                    <button
                        type="button"
                        class="text-[10px] font-bold text-primary hover:text-primary/80 clickable"
                        on:click={() => {
                            const allSelected = rag.indexedFiles.every(f => f.selected);
                            rag.indexedFiles = rag.indexedFiles.map(f => ({ ...f, selected: !allSelected }));
                        }}
                    >
                        {rag.indexedFiles.every(f => f.selected) ? 'Desmarcar todos' : 'Marcar todos'}
                    </button>
                    <span class="text-outline-variant">|</span>
                    <button
                        type="button"
                        class="text-[10px] font-bold text-red-500 hover:text-red-600 dark:hover:text-red-400 clickable"
                        on:click={() => rag.indexedFiles = []}
                    >
                        Limpiar todos
                    </button>
                </div>
            </div>

            <div class="border border-outline-variant/30 rounded-xl overflow-hidden max-h-[220px] overflow-y-auto divide-y divide-outline-variant/20 shadow-sm">
                {#each rag.indexedFiles as file}
                    <div class="flex items-center justify-between p-2.5 bg-base-100 hover:bg-base-300 text-xs group">
                        <label class="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer select-none">
                            <input type="checkbox" bind:checked={file.selected} class="checkbox checkbox-primary checkbox-xs" />
                            <i class="fa-regular fa-file-lines text-outline text-sm shrink-0"></i>
                            <div class="flex flex-col truncate">
                                <span class="font-medium text-base-content truncate">{file.name}</span>
                                <span class="text-[10px] text-outline truncate">{file.relativePath}</span>
                            </div>
                        </label>
                        <button
                            type="button"
                            class="text-outline hover:text-red-500 p-1.5 rounded-lg opacity-0 group-hover:opacity-100 focus:opacity-100 transition-all clickable"
                            on:click={() => rag.removeIndexedFile(file.relativePath)}
                            title="Eliminar del índice"
                        >
                            <i class="fa-solid fa-trash-can text-xs"></i>
                        </button>
                    </div>
                {/each}
            </div>
        </div>
    {/if}
</div>

import { browser } from "$app/environment";
import { listFiles, opfsSupported, readFile, removeEntry, writeFile } from "$lib/storage/opfs";
import { deleteHandle, folderPermission, getHandle, setHandle } from "$lib/storage/handles";
import type { KnowledgeFile } from "$lib/context/knowledge";
import { compactForContext } from "$lib/context/compact";

// Knowledge files of one scope ("global" or a project id), persisted across reloads:
// - uploaded files are copied into OPFS (scopeDir/files/…);
// - a linked disk folder keeps its handle in IndexedDB and is read on each send
//   (the browser may ask for permission again after a restart: "Reconnect folder").

export type KnowledgeSource = "upload" | "folder";

export interface KnowledgeEntry {
    path: string;
    name: string;
    source: KnowledgeSource;
    excluded: boolean;
    handle?: FileSystemFileHandle;
}

export type FolderStatus = "none" | "connected" | "needsPermission";

const skippedDirNames = ["node_modules", ".git", "build", "dist", ".svelte-kit", "static"];

export function scopeDir(scope: string): string {
    return scope === "global" ? "global" : `projects/${scope}`;
}

export class KnowledgeStore {
    files: KnowledgeEntry[] = $state([]);
    folderName: string = $state("");
    folderStatus: FolderStatus = $state("none");
    busy: boolean = $state(false);
    isDragging: boolean = $state(false);
    loaded: boolean = $state(false);

    private folderHandle: FileSystemDirectoryHandle | null = null;
    // Fallback when OPFS isn't available: uploads live only in memory.
    private memoryFiles = new Map<string, File>();

    constructor(readonly scope: string) { }

    private get filesDir(): string {
        return `${scopeDir(this.scope)}/files`;
    }

    private get excludedKey(): string {
        return `maichat.knowledge.${this.scope}.excluded`;
    }

    get includedFiles(): KnowledgeEntry[] {
        return this.files.filter((f) => !f.excluded);
    }

    private readExcluded(): Set<string> {
        try {
            return new Set(JSON.parse(localStorage.getItem(this.excludedKey) ?? "[]"));
        } catch {
            return new Set();
        }
    }

    private saveExcluded(): void {
        localStorage.setItem(this.excludedKey, JSON.stringify(this.files.filter((f) => f.excluded).map((f) => f.path)));
    }

    private uploadEntries(paths: string[], excluded: Set<string>): KnowledgeEntry[] {
        return paths.map((path) => ({ path, name: path.split("/").pop() ?? path, source: "upload" as const, excluded: excluded.has(path) }));
    }

    private async refreshUploads(): Promise<void> {
        const excluded = this.readExcluded();
        const paths = opfsSupported() ? await listFiles(this.filesDir) : [...this.memoryFiles.keys()].sort();
        this.files = [...this.uploadEntries(paths, excluded), ...this.files.filter((f) => f.source === "folder")];
    }

    async load(): Promise<void> {
        if (!browser || this.loaded) return;
        this.busy = true;
        try {
            await this.refreshUploads();
            const handle = await getHandle(this.scope);
            if (handle) {
                this.folderHandle = handle;
                this.folderName = handle.name;
                if ((await folderPermission(handle, false)) === "granted") {
                    await this.scanFolder();
                } else {
                    this.folderStatus = "needsPermission";
                }
            }
        } catch (error) {
            console.error(`Failed to load knowledge (${this.scope})`, error);
        } finally {
            this.loaded = true;
            this.busy = false;
        }
    }

    private async scanFolder(): Promise<void> {
        if (!this.folderHandle) return;
        const excluded = this.readExcluded();
        const found: KnowledgeEntry[] = [];
        const root = this.folderHandle.name;
        const walk = async (dir: FileSystemDirectoryHandle, prefix: string): Promise<void> => {
            for await (const entry of (dir as any).values() as AsyncIterable<FileSystemHandle>) {
                const path = `${prefix}/${entry.name}`;
                if (entry.kind === "directory") {
                    if (!skippedDirNames.includes(entry.name)) await walk(entry as FileSystemDirectoryHandle, path);
                } else {
                    found.push({ path, name: entry.name, source: "folder", excluded: excluded.has(path), handle: entry as FileSystemFileHandle });
                }
            }
        };
        await walk(this.folderHandle, root);
        this.files = [...this.files.filter((f) => f.source === "upload"), ...found.sort((a, b) => a.path.localeCompare(b.path))];
        this.folderStatus = "connected";
    }

    async addFiles(items: { path: string; file: File }[]): Promise<void> {
        if (items.length === 0) return;
        this.busy = true;
        try {
            for (const { path, file } of items) {
                if (opfsSupported()) {
                    await writeFile(`${this.filesDir}/${path}`, file);
                } else {
                    this.memoryFiles.set(path, file);
                }
            }
            await this.refreshUploads();
        } finally {
            this.busy = false;
        }
    }

    async handleFileInputChange(e: Event): Promise<void> {
        const input = e.target as HTMLInputElement;
        if (!input.files) return;
        const items = Array.from(input.files).map((file) => ({ path: (file as any).webkitRelativePath || file.name, file }));
        input.value = "";
        await this.addFiles(items.filter((item) => !item.path.split("/").some((part: string) => skippedDirNames.includes(part))));
    }

    async handleDrop(e: DragEvent): Promise<void> {
        e.preventDefault();
        this.isDragging = false;
        const entries = Array.from(e.dataTransfer?.items ?? [])
            .filter((item) => item.kind === "file")
            .map((item) => item.webkitGetAsEntry())
            .filter((entry): entry is FileSystemEntry => !!entry);
        const items: { path: string; file: File }[] = [];
        const collect = async (entry: FileSystemEntry, prefix: string): Promise<void> => {
            const path = prefix ? `${prefix}/${entry.name}` : entry.name;
            if (entry.isFile) {
                const file = await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject));
                items.push({ path, file });
            } else if (entry.isDirectory && !skippedDirNames.includes(entry.name)) {
                const reader = (entry as FileSystemDirectoryEntry).createReader();
                let batch: FileSystemEntry[];
                do {
                    batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
                    for (const child of batch) await collect(child, path);
                } while (batch.length > 0);
            }
        };
        for (const entry of entries) await collect(entry, "");
        await this.addFiles(items);
    }

    async linkFolder(): Promise<void> {
        const picker = (window as any).showDirectoryPicker;
        if (!picker) return;
        try {
            const handle: FileSystemDirectoryHandle = await picker();
            this.busy = true;
            this.folderHandle = handle;
            this.folderName = handle.name;
            await setHandle(this.scope, handle);
            await this.scanFolder();
        } catch (error) {
            // AbortError = the user closed the picker.
            if ((error as Error).name !== "AbortError") console.error("Failed to link folder", error);
        } finally {
            this.busy = false;
        }
    }

    // Must run from a click (the browser only shows the permission prompt on a user gesture).
    async reconnectFolder(): Promise<void> {
        if (!this.folderHandle) return;
        this.busy = true;
        try {
            if ((await folderPermission(this.folderHandle, true)) === "granted") {
                await this.scanFolder();
            }
        } finally {
            this.busy = false;
        }
    }

    async unlinkFolder(): Promise<void> {
        await deleteHandle(this.scope);
        this.folderHandle = null;
        this.folderName = "";
        this.folderStatus = "none";
        this.files = this.files.filter((f) => f.source === "upload");
        this.saveExcluded();
    }

    // Uploaded files are deleted; folder files can only be excluded (they're the user's files).
    async removeFile(entry: KnowledgeEntry): Promise<void> {
        if (entry.source === "folder") {
            this.setExcluded(entry.path, true);
            return;
        }
        if (opfsSupported()) {
            await removeEntry(`${this.filesDir}/${entry.path}`);
        } else {
            this.memoryFiles.delete(entry.path);
        }
        await this.refreshUploads();
    }

    async removeAllUploads(): Promise<void> {
        if (opfsSupported()) {
            await removeEntry(this.filesDir);
        }
        this.memoryFiles.clear();
        await this.refreshUploads();
    }

    setExcluded(path: string, excluded: boolean): void {
        this.files = this.files.map((f) => (f.path === path ? { ...f, excluded } : f));
        this.saveExcluded();
    }

    setAllExcluded(excluded: boolean): void {
        this.files = this.files.map((f) => ({ ...f, excluded }));
        this.saveExcluded();
    }

    async readEntry(entry: KnowledgeEntry): Promise<File | null> {
        try {
            if (entry.source === "folder") {
                return entry.handle ? await entry.handle.getFile() : null;
            }
            return opfsSupported() ? await readFile(`${this.filesDir}/${entry.path}`) : this.memoryFiles.get(entry.path) ?? null;
        } catch (error) {
            console.error(`Failed to read ${entry.path}`, error);
            return null;
        }
    }

    // Included files as text, for the model's context.
    async readAll(): Promise<KnowledgeFile[]> {
        if (!this.loaded) await this.load();
        const out: KnowledgeFile[] = [];
        for (const entry of this.includedFiles) {
            const file = await this.readEntry(entry);
            // Subtitles and similar formats are compacted to what matters for the model.
            if (file) out.push({ path: entry.path, text: compactForContext(entry.path, await file.text()) });
        }
        return out;
    }

    // Deletes everything stored for this scope (used when deleting a project).
    async destroy(): Promise<void> {
        if (opfsSupported()) await removeEntry(scopeDir(this.scope));
        await deleteHandle(this.scope);
        localStorage.removeItem(this.excludedKey);
        this.files = [];
        this.folderHandle = null;
        this.folderStatus = "none";
    }
}

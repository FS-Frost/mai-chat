import { browser } from "$app/environment";

export interface IndexedFile {
    name: string;
    handle?: any;
    fileObj?: File;
    relativePath: string;
    selected: boolean;
}

const skippedDirNames = ["node_modules", ".git", "build", "dist", ".svelte-kit", "static"];

export class RagState {
    folderHandle: any = $state(null);
    indexedFiles: IndexedFile[] = $state([]);
    isScanningFolder: boolean = $state(false);
    isDragging: boolean = $state(false);

    // Native Directory RAG indexation
    async selectLocalFolder(): Promise<void> {
        if (!browser) return;
        try {
            this.folderHandle = await (window as any).showDirectoryPicker();
            this.isScanningFolder = true;
            this.indexedFiles = [];
            await this.scanDirectory(this.folderHandle, "");
            this.isScanningFolder = false;
        } catch (err) {
            console.error("Error al seleccionar carpeta", err);
            this.isScanningFolder = false;
        }
    }

    unlinkFolder(): void {
        this.folderHandle = null;
        this.indexedFiles = this.indexedFiles.filter(f => !f.handle);
    }

    async scanDirectory(dirHandle: any, currentPath: string): Promise<void> {
        for await (const entry of dirHandle.values()) {
            const relativePath = currentPath ? `${currentPath}/${entry.name}` : entry.name;

            if (entry.kind === "directory") {
                if (skippedDirNames.includes(entry.name)) {
                    continue;
                }
                await this.scanDirectory(entry, relativePath);
            } else if (entry.kind === "file") {
                this.indexedFiles = [...this.indexedFiles, {
                    name: entry.name,
                    handle: entry,
                    relativePath,
                    selected: true
                }];
            }
        }
    }

    async traverseFileTree(entry: any, path: string): Promise<void> {
        if (entry.isFile) {
            const file = await new Promise<File>((resolve, reject) => {
                entry.file(resolve, reject);
            });
            const relativePath = path ? `${path}/${file.name}` : file.name;
            if (!this.indexedFiles.some(f => f.relativePath === relativePath)) {
                this.indexedFiles = [...this.indexedFiles, {
                    name: file.name,
                    fileObj: file,
                    relativePath,
                    selected: true
                }];
            }
        } else if (entry.isDirectory) {
            if (skippedDirNames.includes(entry.name)) {
                return;
            }
            const dirReader = entry.createReader();
            const readAllEntries = async (): Promise<any[]> => {
                let allEntries: any[] = [];
                let results = await new Promise<any[]>((resolve, reject) => {
                    dirReader.readEntries(resolve, reject);
                });
                while (results.length > 0) {
                    allEntries = allEntries.concat(results);
                    results = await new Promise<any[]>((resolve, reject) => {
                        dirReader.readEntries(resolve, reject);
                    });
                }
                return allEntries;
            };

            try {
                const entries = await readAllEntries();
                const newPath = path ? `${path}/${entry.name}` : entry.name;
                for (const childEntry of entries) {
                    await this.traverseFileTree(childEntry, newPath);
                }
            } catch (err) {
                console.error("Error al leer entradas del directorio", err);
            }
        }
    }

    async handleDrop(e: DragEvent): Promise<void> {
        e.preventDefault();
        this.isDragging = false;
        if (!e.dataTransfer || !e.dataTransfer.items) return;

        this.isScanningFolder = true;
        const items = Array.from(e.dataTransfer.items);

        for (const item of items) {
            if (item.kind === "file") {
                const entry = item.webkitGetAsEntry();
                if (entry) {
                    await this.traverseFileTree(entry, "");
                }
            }
        }
        this.isScanningFolder = false;
    }

    handleFileInputChange(e: Event): void {
        const input = e.target as HTMLInputElement;
        if (!input.files) return;
        const files = Array.from(input.files);
        for (const file of files) {
            const relativePath = (file as any).webkitRelativePath || file.name;
            if (!this.indexedFiles.some(f => f.relativePath === relativePath)) {
                this.indexedFiles = [...this.indexedFiles, {
                    name: file.name,
                    fileObj: file,
                    relativePath,
                    selected: true
                }];
            }
        }
        input.value = "";
    }

    removeIndexedFile(relativePath: string): void {
        this.indexedFiles = this.indexedFiles.filter(f => f.relativePath !== relativePath);
    }
}

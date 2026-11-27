// Origin Private File System: a real file tree private to this site, in every modern browser.
// Knowledge files live under "global/files/…" and "projects/<id>/files/…".

export function opfsSupported(): boolean {
    return typeof navigator !== "undefined" && !!navigator.storage?.getDirectory;
}

function splitPath(path: string): string[] {
    return path.split("/").filter((part) => part && part !== "." && part !== "..");
}

async function getDirectory(parts: string[], create: boolean): Promise<FileSystemDirectoryHandle | null> {
    let dir = await navigator.storage.getDirectory();
    for (const part of parts) {
        try {
            dir = await dir.getDirectoryHandle(part, { create });
        } catch {
            return null;
        }
    }
    return dir;
}

export async function writeFile(path: string, data: string | Blob | Uint8Array): Promise<void> {
    const parts = splitPath(path);
    const name = parts.pop();
    if (!name) throw new Error(`Invalid path: ${path}`);
    const dir = await getDirectory(parts, true);
    if (!dir) throw new Error(`Cannot create directory for ${path}`);
    const handle = await dir.getFileHandle(name, { create: true });
    const writable = await handle.createWritable();
    await writable.write(data as FileSystemWriteChunkType);
    await writable.close();
}

export async function readFile(path: string): Promise<File | null> {
    const parts = splitPath(path);
    const name = parts.pop();
    if (!name) return null;
    const dir = await getDirectory(parts, false);
    if (!dir) return null;
    try {
        return await (await dir.getFileHandle(name)).getFile();
    } catch {
        return null;
    }
}

// Every file under `dirPath`, with paths relative to it.
export async function listFiles(dirPath: string): Promise<string[]> {
    const dir = await getDirectory(splitPath(dirPath), false);
    if (!dir) return [];
    const out: string[] = [];
    const walk = async (handle: FileSystemDirectoryHandle, prefix: string): Promise<void> => {
        for await (const [name, entry] of (handle as any).entries() as AsyncIterable<[string, FileSystemHandle]>) {
            const path = prefix ? `${prefix}/${name}` : name;
            if (entry.kind === "directory") {
                await walk(entry as FileSystemDirectoryHandle, path);
            } else {
                out.push(path);
            }
        }
    };
    await walk(dir, "");
    return out.sort();
}

export async function removeEntry(path: string): Promise<void> {
    const parts = splitPath(path);
    const name = parts.pop();
    if (!name) return;
    const dir = await getDirectory(parts, false);
    if (!dir) return;
    try {
        await dir.removeEntry(name, { recursive: true });
    } catch {
        // Already gone.
    }
}

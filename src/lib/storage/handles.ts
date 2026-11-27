// Linked folders: a FileSystemDirectoryHandle can be stored in IndexedDB and reused after a
// reload, but the browser usually asks for permission again (one click: "Reconnect folder").
// Keys: "global" or a project id.

const dbName = "maichat-handles";
const storeName = "handles";

function openDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(dbName, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(storeName);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await openDb();
    try {
        return await new Promise<T>((resolve, reject) => {
            const request = action(db.transaction(storeName, mode).objectStore(storeName));
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    } finally {
        db.close();
    }
}

export async function getHandle(key: string): Promise<FileSystemDirectoryHandle | null> {
    try {
        return (await run("readonly", (s) => s.get(key))) ?? null;
    } catch {
        return null;
    }
}

export async function setHandle(key: string, handle: FileSystemDirectoryHandle): Promise<void> {
    await run("readwrite", (s) => s.put(handle, key));
}

export async function deleteHandle(key: string): Promise<void> {
    try {
        await run("readwrite", (s) => s.delete(key));
    } catch {
        // Nothing stored.
    }
}

// "granted" | "prompt" | "denied". requestPermission must run inside a user gesture.
export async function folderPermission(handle: FileSystemDirectoryHandle, request: boolean): Promise<PermissionState> {
    const h = handle as any;
    try {
        if ((await h.queryPermission?.({ mode: "read" })) === "granted") return "granted";
        if (request && h.requestPermission) return await h.requestPermission({ mode: "read" });
        return "prompt";
    } catch {
        return "denied";
    }
}

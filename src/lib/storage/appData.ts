// "Delete all data" for MAI Chat only.
//
// On GitHub Pages every project of the account shares one origin (fs-frost.github.io), so
// localStorage, Cache Storage, IndexedDB and OPFS are shared with the other sites. Never clear
// them wholesale: remove only what this app created, recognized by name.

// localStorage keys: settings, sessions, projects, excluded knowledge files, legacy keys.
const localStoragePrefix = "maichat.";
// Cache Storage: downloaded models (web-llm), the service worker's offline copy of the app, and the
// legacy worker's cache.
const cachePrefixes = ["webllm/", "mai-chat-app-", "pwa-app-cache"];
// IndexedDB: linked-folder handles, and models when "Cache in IndexedDB" is on (web-llm).
const indexedDbPrefixes = ["maichat-", "webllm/"];
// OPFS top-level folders: uploaded knowledge files.
const opfsEntries = ["global", "projects"];

function matches(name: string, prefixes: string[]): boolean {
    return prefixes.some((prefix) => name.startsWith(prefix));
}

function clearLocalStorage(): void {
    const keys = Object.keys(localStorage).filter((key) => key.startsWith(localStoragePrefix));
    for (const key of keys) {
        localStorage.removeItem(key);
    }
}

async function clearCaches(): Promise<void> {
    if (typeof caches === "undefined") return;
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => matches(key, cachePrefixes)).map((key) => caches.delete(key)));
}

function deleteDatabase(name: string): Promise<void> {
    return new Promise((resolve) => {
        const request = indexedDB.deleteDatabase(name);
        request.onsuccess = () => resolve();
        request.onerror = () => resolve();
        // Another tab still has it open: it will be deleted once that tab closes it.
        request.onblocked = () => resolve();
    });
}

async function clearIndexedDb(): Promise<void> {
    if (typeof indexedDB === "undefined" || !indexedDB.databases) return;
    const dbs = await indexedDB.databases();
    await Promise.all(
        dbs.map((db) => db.name).filter((name): name is string => !!name && matches(name, indexedDbPrefixes)).map(deleteDatabase),
    );
}

async function clearOpfs(): Promise<void> {
    if (typeof navigator === "undefined" || !navigator.storage?.getDirectory) return;
    const root = await navigator.storage.getDirectory();
    for (const name of opfsEntries) {
        try {
            await root.removeEntry(name, { recursive: true });
        } catch {
            // Not there.
        }
    }
}

export async function clearAppData(): Promise<void> {
    clearLocalStorage();
    await Promise.all([clearCaches(), clearIndexedDb(), clearOpfs()]);
}

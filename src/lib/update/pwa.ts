// Service worker registration and app updates (ported from Mai Docs).
// - The new service worker installs and WAITS; applyUpdate activates it and reloads.
// - GitHub Pages' CDN can serve the new version.json with the old index.html right after a deploy,
//   so the published page is checked before reloading.
// All URLs are relative to document.baseURI: the app lives under /mai-chat/ through a <base> tag.
import { dev, version } from "$app/environment";

const TARGET_KEY = "maichat.updateTarget"; // sessionStorage
const SEEN_KEY = "maichat.lastVersion"; // localStorage
const APP_CACHE_PREFIX = "mai-chat-app-";
// Before the SvelteKit service worker: static/worker.js and its cache.
const LEGACY_WORKER = "worker.js";
const LEGACY_CACHE = "pwa-app-cache";

export const appVersion = version;

let registration: ServiceWorkerRegistration | undefined;

function appUrl(path: string): string {
    return new URL(path, document.baseURI).href;
}

function supported(): boolean {
    return typeof navigator !== "undefined" && "serviceWorker" in navigator && !dev;
}

async function removeLegacyWorker(): Promise<void> {
    const scope = appUrl("./");
    for (const reg of await navigator.serviceWorker.getRegistrations()) {
        const script = (reg.active ?? reg.waiting ?? reg.installing)?.scriptURL ?? "";
        if (reg.scope === scope && script.endsWith(`/${LEGACY_WORKER}`)) await reg.unregister();
    }
    if (typeof caches !== "undefined") await caches.delete(LEGACY_CACHE);
}

export async function registerServiceWorker(): Promise<void> {
    if (!supported()) return;
    try {
        await removeLegacyWorker();
        registration = await navigator.serviceWorker.register(appUrl("service-worker.js"), { scope: appUrl("./") });
        // A worker waiting at startup: this page came from the network (pages are network-first),
        // so it already is the new version; activating it is safe and refreshes the offline copy.
        if (registration.waiting && navigator.serviceWorker.controller) registration.waiting.postMessage("SKIP_WAITING");
        // Still controlled by the legacy worker (no-op): don't wait for every tab to close.
        if (navigator.serviceWorker.controller?.scriptURL.endsWith(`/${LEGACY_WORKER}`)) {
            const next = registration.installing ?? registration.waiting;
            if (next && (await installed(next))) next.postMessage("SKIP_WAITING");
        }
    } catch (error) {
        console.error("[mai] service worker registration failed", error);
    }
}

export async function publishedVersion(): Promise<string> {
    const res = await fetch(appUrl("_app/version.json"), { cache: "no-cache" });
    return ((await res.json()) as { version: string }).version;
}

// The hashed entry chunk identifies a build: different from this page's → the new page is live.
function entryChunk(html: string): string | null {
    return html.match(/_app\/immutable\/entry\/start\.[\w-]+\.js/)?.[0] ?? null;
}

async function newShellIsLive(): Promise<boolean> {
    const html = await (await fetch(appUrl("./"), { cache: "reload" })).text();
    const published = entryChunk(html);
    const current = entryChunk(document.documentElement.innerHTML);
    return !!published && published !== current;
}

export type UpdateResult = "reloading" | "publishing" | "offline";

let applying = false;

export async function applyUpdate(): Promise<UpdateResult> {
    if (applying) return "reloading";
    applying = true;
    let target: string;
    try {
        target = await publishedVersion();
        if (!(await newShellIsLive())) {
            applying = false;
            return "publishing";
        }
    } catch {
        applying = false;
        return "offline";
    }
    try {
        sessionStorage.setItem(TARGET_KEY, target);
    } catch {
        // No storage: the "did it load?" check is skipped.
    }

    let reloaded = false;
    const reload = () => {
        if (reloaded) return;
        reloaded = true;
        location.reload();
    };
    const reg = registration ?? (await navigator.serviceWorker?.getRegistration(appUrl("./")).catch(() => undefined));
    if (!reg || !navigator.serviceWorker.controller) {
        reload();
        return "reloading";
    }
    try {
        await reg.update();
    } catch {
        // The new page is live anyway: reload.
    }
    const next = reg.waiting ?? (reg.installing ? await installed(reg.installing) : null);
    if (!next || next === navigator.serviceWorker.controller) {
        reload();
        return "reloading";
    }
    navigator.serviceWorker.addEventListener("controllerchange", reload, { once: true });
    next.postMessage("SKIP_WAITING");
    setTimeout(reload, 4000);
    return "reloading";
}

function installed(worker: ServiceWorker, ms = 20_000): Promise<ServiceWorker | null> {
    return new Promise((resolve) => {
        const done = () => {
            if (worker.state === "installed" || worker.state === "activated") resolve(worker);
            else if (worker.state === "redundant") resolve(null);
        };
        worker.addEventListener("statechange", done);
        setTimeout(() => resolve(null), ms);
        done();
    });
}

// After reloading for an update: the requested version if it did NOT load, else null. Consumed once.
export function failedUpdate(): string | null {
    try {
        const target = sessionStorage.getItem(TARGET_KEY);
        sessionStorage.removeItem(TARGET_KEY);
        return target && target !== version ? target : null;
    } catch {
        return null;
    }
}

// The version shown last time, if different from this one (null on first run or same version).
export function previousVersion(): string | null {
    try {
        const seen = localStorage.getItem(SEEN_KEY);
        localStorage.setItem(SEEN_KEY, version);
        return seen && seen !== version ? seen : null;
    } catch {
        return null;
    }
}

// Last resort: drop this app's worker and cache (never models or other sites') and reload.
export async function forceReload(): Promise<void> {
    try {
        const scope = appUrl("./");
        for (const reg of await navigator.serviceWorker.getRegistrations()) {
            if (reg.scope === scope) await reg.unregister();
        }
        for (const key of await caches.keys()) {
            if (key.startsWith(APP_CACHE_PREFIX)) await caches.delete(key);
        }
    } catch {
        // Reload anyway.
    }
    location.reload();
}

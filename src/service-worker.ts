/// <reference types="@sveltejs/kit" />
/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />
// Service worker: the app opens offline (downloaded models already live in web-llm's caches) and
// updates wait until the user accepts them (src/lib/update/pwa.ts → applyUpdate).
// Ported from Mai Docs. Never touches caches that aren't ours: models are in webllm/*, and other
// GitHub Pages sites share this origin.
import { build, files, version } from "$service-worker";

const sw = self as unknown as ServiceWorkerGlobalScope;

const CACHE_PREFIX = "mai-chat-app-";
const CACHE = `${CACHE_PREFIX}${version}`;
// The app's root, e.g. "/mai-chat/" (served next to this file).
const SCOPE = new URL("./", sw.location.href).pathname;
const SHELL = SCOPE;
// README screenshot: not used by the app.
const NOT_PRECACHED = ["img/preview.png", "build-info.json"];

const PRECACHE = [...build, ...files.filter((f) => !NOT_PRECACHED.some((skip) => f.endsWith(skip)))];
const PRECACHED = new Set(PRECACHE);
// Third-party files the page needs to render (icon font): cached on first use.
const CACHED_HOSTS = ["cdnjs.cloudflare.com"];

sw.addEventListener("install", (event) => {
    event.waitUntil(
        (async () => {
            const cache = await caches.open(CACHE);
            await cache.addAll([...PRECACHE, SHELL]);
            // No skipWaiting: an open page may still load chunks of its own version. The page asks
            // for it right before reloading.
        })(),
    );
});

sw.addEventListener("message", (event) => {
    if (event.data === "SKIP_WAITING") void sw.skipWaiting();
});

sw.addEventListener("activate", (event) => {
    event.waitUntil(
        (async () => {
            for (const key of await caches.keys()) {
                if (key.startsWith(CACHE_PREFIX) && key !== CACHE) await caches.delete(key);
            }
            await sw.clients.claim();
        })(),
    );
});

sw.addEventListener("fetch", (event) => {
    const req = event.request;
    if (req.method !== "GET") return;
    const url = new URL(req.url);

    if (url.origin !== sw.location.origin) {
        if (!CACHED_HOSTS.includes(url.host)) return; // models (Hugging Face), web-llm libs: theirs
        event.respondWith(staleWhileRevalidate(req));
        return;
    }
    if (!url.pathname.startsWith(SCOPE)) return; // another site on this origin
    // Update checks always go to the network.
    if (url.pathname.endsWith("/_app/version.json") || url.pathname.endsWith("/build-info.json")) return;

    event.respondWith(
        (async () => {
            const cache = await caches.open(CACHE);
            // Hashed build files and static assets: cache first.
            if (PRECACHED.has(url.pathname)) {
                const hit = await cache.match(url.pathname);
                if (hit) return hit;
            }
            // Pages: network first so a new version shows up; offline → the cached shell.
            if (req.mode === "navigate") {
                try {
                    return await fetch(req);
                } catch {
                    return (await cache.match(SHELL)) ?? Response.error();
                }
            }
            // Anything else in scope: network, keeping a copy; offline → the copy.
            try {
                const res = await fetch(req);
                if (res.ok && res.type === "basic") void cache.put(req, res.clone());
                return res;
            } catch {
                return (await cache.match(req)) ?? Response.error();
            }
        })(),
    );
});

async function staleWhileRevalidate(req: Request): Promise<Response> {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req);
    const network = fetch(req)
        .then((res) => {
            if (res.ok || res.type === "opaque") void cache.put(req, res.clone());
            return res;
        })
        .catch(() => hit ?? Response.error());
    return hit ?? network;
}

<script lang="ts">
    // New app version (short commit sha), announced with toasts (ported from Mai Docs):
    // - back on the tab with a new version → updates by itself, only if the app is idle;
    // - otherwise (busy, or detected while visible) → toast with "Update";
    // - after updating, "MAI Chat updated (sha)"; if the reload didn't bring it, error with "Force".
    import { onMount } from "svelte";
    import { dev } from "$app/environment";
    import type { ChatEngineState } from "$lib/state/chatEngineState.svelte";
    import { appVersion, applyUpdate, failedUpdate, forceReload, previousVersion, publishedVersion } from "$lib/update/pwa";
    import { toast } from "$lib/update/toast.svelte";
    import { t } from "$lib/i18n/index.svelte";

    let { engine }: { engine: ChatEngineState } = $props();

    const POLL_MS = 5 * 60_000;
    const KEY = "version";
    let offered = false;

    // Never reload while Mai is working or the user has typed something.
    function idle(): boolean {
        return !engine.thinking && !engine.loadingModel && !engine.writtingResponse && !engine.feedProgress && engine.promt.trim() === "";
    }

    async function update(): Promise<void> {
        toast.show("info", t("update.updating"), { key: KEY, detail: t("update.updatingDetail"), duration: null, dismissible: false });
        const result = await applyUpdate();
        if (result === "publishing") {
            toast.show("warning", t("update.publishing"), {
                key: KEY,
                detail: t("update.publishingDetail"),
                duration: null,
                actions: [{ label: t("message.retry"), run: update }],
            });
        } else if (result === "offline") {
            toast.show("warning", t("update.offline"), { key: KEY, duration: null, actions: [{ label: t("message.retry"), run: update }] });
        }
    }

    function offer(): void {
        if (offered) return;
        offered = true;
        toast.show("info", t("update.available"), { key: KEY, duration: null, actions: [{ label: t("update.action"), run: update }] });
    }

    async function hasUpdate(): Promise<boolean> {
        try {
            const published = await publishedVersion();
            return !!published && published !== appVersion;
        } catch {
            return false; // offline
        }
    }

    onMount(() => {
        if (dev) return;

        const missed = failedUpdate();
        if (missed) {
            toast.show("error", t("update.failed", { version: missed }), {
                key: KEY,
                detail: t("update.failedDetail"),
                duration: null,
                actions: [{ label: t("update.force"), run: forceReload }],
            });
        } else if (previousVersion()) {
            toast.show("success", t("update.done", { version: appVersion }), { key: KEY, duration: 8000 });
        }

        const onVisible = async () => {
            if (document.visibilityState !== "visible" || !(await hasUpdate())) return;
            if (idle()) await update();
            else offer();
        };
        const poll = setInterval(async () => {
            if (await hasUpdate()) offer();
        }, POLL_MS);
        document.addEventListener("visibilitychange", onVisible);
        return () => {
            clearInterval(poll);
            document.removeEventListener("visibilitychange", onVisible);
        };
    });
</script>

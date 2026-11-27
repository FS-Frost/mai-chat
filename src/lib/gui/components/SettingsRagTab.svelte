<script lang="ts">
    import type { KnowledgeStore } from "$lib/state/knowledgeStore.svelte";
    import KnowledgeFilesManager from "./KnowledgeFilesManager.svelte";
    import { t } from "$lib/i18n/index.svelte";

    let { knowledge }: { knowledge: KnowledgeStore } = $props();
</script>

<div class="flex-1 overflow-y-auto p-4 md:p-6 space-y-4">
    <section class="space-y-3" aria-labelledby="global-knowledge-section">
        <h3 id="global-knowledge-section" class="settings-section-title">{t("knowledge.globalSection")}</h3>
        <KnowledgeFilesManager store={knowledge} idPrefix="global-knowledge" />
    </section>
</div>

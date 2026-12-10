<script lang="ts">
    import type { SettingsState } from "$lib/state/settingsState.svelte";
    import type { ChatEngineState } from "$lib/state/chatEngineState.svelte";
    import {
        effectiveContextWindow,
        estimateVramMB,
        modelCategories,
        models,
        resolveVariant,
        type ModelCategory,
        type ModelEntry,
    } from "$lib/models";
    import { sizeToString } from "$lib/utils/format";
    import { t, type TranslationKey } from "$lib/i18n/index.svelte";
    import { device } from "$lib/hardware/deviceState.svelte";
    import { formatTokensPerS, speedClass, type EstimateSource, type SpeedClass } from "$lib/hardware/profile";

    let {
        settings,
        engine,
        disabled = false,
    }: {
        settings: SettingsState;
        engine: ChatEngineState;
        disabled?: boolean;
    } = $props();

    let filter: ModelCategory | "all" = $state("all");
    let search = $state("");

    const categoryLabel: Record<ModelCategory, TranslationKey> = {
        code: "catalog.code",
        reasoning: "catalog.reasoning",
        general: "catalog.general",
        tools: "catalog.tools",
    };
    const categoryDesc: Record<ModelCategory, TranslationKey> = {
        code: "catalog.codeDesc",
        reasoning: "catalog.reasoningDesc",
        general: "catalog.generalDesc",
        tools: "catalog.toolsDesc",
    };
    const categoryIcon: Record<ModelCategory, string> = {
        code: "fa-code",
        reasoning: "fa-brain",
        general: "fa-comments",
        tools: "fa-screwdriver-wrench",
    };

    const speedLabel: Record<SpeedClass, TranslationKey> = {
        fast: "catalog.speedFast",
        ok: "catalog.speedOk",
        slow: "catalog.speedSlow",
    };
    const speedDot: Record<SpeedClass, string> = {
        fast: "bg-success",
        ok: "bg-warning",
        slow: "bg-error",
    };
    const speedTitle: Record<EstimateSource, TranslationKey> = {
        measured: "catalog.speedMeasured",
        derived: "catalog.speedDerived",
        guess: "catalog.speedGuess",
    };

    // Recommended model of each category for this device (the largest that runs smoothly here).
    const recommended = $derived(new Set(
        modelCategories.map((c) => device.recommendedFor(c)?.key).filter((k): k is string => !!k),
    ));

    function speedOf(entry: ModelEntry) {
        const estimate = device.estimateDecode(entry);
        return {
            text: t("catalog.speed", { n: formatTokensPerS(estimate.tokensPerS) }),
            cls: speedClass(estimate.tokensPerS),
            title: t(speedTitle[estimate.source]),
        };
    }

    function normalize(s: string): string {
        return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
    }

    const groups = $derived.by(() => {
        const query = normalize(search.trim());
        return modelCategories
            .filter((c) => filter === "all" || filter === c)
            .map((category) => ({
                category,
                entries: models.filter((m) =>
                    m.category === category
                    && (!query || normalize(`${m.name} ${m.params} ${m.id16}`).includes(query))),
            }))
            .filter((g) => g.entries.length > 0);
    });

    function vramFor(entry: ModelEntry): string {
        const variant = resolveVariant(entry, engine.supportsF16);
        const window = effectiveContextWindow(entry, settings.settings.contextWindow);
        return sizeToString(estimateVramMB(entry, window, variant.f16));
    }

    function isDownloaded(entry: ModelEntry): boolean {
        return engine.cachedModels.includes(resolveVariant(entry, engine.supportsF16).id);
    }

    function select(entry: ModelEntry): void {
        if (disabled || settings.settings.selectedModel === entry.key) return;
        settings.settings.selectedModel = entry.key;
        settings.settings.modelChosen = true;
        engine.handleSelectedModelUpdated();
    }
</script>

<div class="space-y-3">
    <div class="flex flex-wrap items-center gap-2">
        <div class="flex flex-wrap gap-1.5" role="group" aria-label={t("model.model")}>
            {#each ["all", ...modelCategories] as const as c (c)}
                <button
                    type="button"
                    class="btn btn-xs rounded-full {filter === c ? 'btn-primary' : 'btn-ghost border border-outline-variant/50'}"
                    aria-pressed={filter === c}
                    onclick={() => (filter = c)}
                >
                    {c === "all" ? t("catalog.all") : t(categoryLabel[c])}
                </button>
            {/each}
        </div>
        <label class="input input-sm input-bordered flex items-center gap-2 grow min-w-40 bg-base-100">
            <i class="fa-solid fa-magnifying-glass text-outline text-xs" aria-hidden="true"></i>
            <input type="search" class="grow text-sm" placeholder={t("catalog.search")} aria-label={t("catalog.search")} bind:value={search} />
        </label>
    </div>

    <p class="text-xs text-outline leading-relaxed px-1">
        {t("catalog.deviceHint", { device: t(`device.class.${device.profile.gpuClass}` as TranslationKey) })}
        {device.hasMeasurements ? t("catalog.deviceHintMeasured") : t("catalog.deviceHintGuess")}
    </p>

    <div class="space-y-4" role="radiogroup" aria-label={t("model.model")}>
        {#each groups as group (group.category)}
            <div class="space-y-1.5">
                <div class="flex items-baseline gap-2 px-1">
                    <i class="fa-solid {categoryIcon[group.category]} text-xs text-outline" aria-hidden="true"></i>
                    <span class="text-xs font-bold uppercase tracking-wider text-outline">{t(categoryLabel[group.category])}</span>
                    <span class="text-xs text-outline truncate">{t(categoryDesc[group.category])}</span>
                </div>
                <div class="rounded-2xl glass-card divide-y divide-outline-variant/20 overflow-hidden">
                    {#each group.entries as entry (entry.key)}
                        {@const selected = settings.settings.selectedModel === entry.key}
                        {@const speed = speedOf(entry)}
                        <button
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            disabled={disabled}
                            class="w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:bg-base-200 {selected ? 'bg-primary/15' : 'hover:bg-base-300/40'}"
                            onclick={() => select(entry)}
                        >
                            <span
                                class="w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center {selected ? 'border-primary' : 'border-outline-variant'}"
                                aria-hidden="true"
                            >
                                {#if selected}<span class="w-2 h-2 rounded-full bg-primary"></span>{/if}
                            </span>
                            <span class="flex-1 min-w-0">
                                <span class="flex flex-wrap items-center gap-x-2 gap-y-1">
                                    <span class="text-sm font-semibold text-base-content">{entry.name}</span>
                                    <span class="text-xs font-mono text-base-content/80">{entry.params}</span>
                                    {#if recommended.has(entry.key)}
                                        <span class="badge badge-sm badge-primary" title={t("catalog.recommendedTitle")}>{t("catalog.tag.recommended")}</span>
                                    {/if}
                                    {#each entry.tags ?? [] as tag (tag)}
                                        <span class="badge badge-sm badge-ghost">{t(`catalog.tag.${tag}` as TranslationKey)}</span>
                                    {/each}
                                    {#if isDownloaded(entry)}
                                        <span class="badge badge-sm badge-success gap-1">
                                            <i class="fa-solid fa-check text-xs" aria-hidden="true"></i>{t("catalog.downloaded")}
                                        </span>
                                    {/if}
                                </span>
                            </span>
                            <span class="flex flex-col items-end gap-0.5 shrink-0 text-right">
                                <span class="flex items-center gap-1.5 text-xs text-base-content/80" title={speed.title}>
                                    <span class="w-2 h-2 rounded-full {speedDot[speed.cls]}" aria-hidden="true"></span>
                                    <span class="font-mono">{speed.text}</span>
                                    <span>· {t(speedLabel[speed.cls])}</span>
                                </span>
                                <span class="text-xs font-mono text-outline">{t("catalog.vram", { size: vramFor(entry) })}</span>
                            </span>
                        </button>
                    {/each}
                </div>
            </div>
        {:else}
            <p class="text-sm text-outline px-1">{t("catalog.noResults")}</p>
        {/each}
    </div>
</div>

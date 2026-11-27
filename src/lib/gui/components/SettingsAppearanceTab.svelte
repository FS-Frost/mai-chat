<script lang="ts">
    import Select from "$lib/gui/components/Select.svelte";
    import type { SettingsState } from "$lib/state/settingsState.svelte";
    import type { AnimeMascotState } from "$lib/state/animeMascotState.svelte";
    import { defaultAccentColor, type ThemePreference } from "$lib/types/settings";
    import { t } from "$lib/i18n/index.svelte";

    let {
        settings,
        anime,
    }: {
        settings: SettingsState;
        anime: AnimeMascotState;
    } = $props();

    const themeOptions: { value: ThemePreference; icon: string; label: () => string }[] = [
        { value: "system", icon: "fa-circle-half-stroke", label: () => t("appearance.themeSystem") },
        { value: "light", icon: "fa-sun", label: () => t("appearance.themeLight") },
        { value: "dark", icon: "fa-moon", label: () => t("appearance.themeDark") },
    ];
</script>

<div class="flex-1 overflow-y-auto p-4 md:p-6 space-y-6">
    <section class="space-y-3" aria-labelledby="appearance-section">
        <h3 id="appearance-section" class="settings-section-title">{t("appearance.section")}</h3>
        <div class="divide-y divide-outline-variant/20 rounded-2xl glass-card">
            <div class="settings-row">
                <div class="settings-row-text">
                    <span id="theme-label" class="settings-row-label">{t("appearance.theme")}</span>
                    <span class="settings-row-desc">{t("appearance.themeDesc")}</span>
                </div>
                <div class="join shrink-0" role="radiogroup" aria-labelledby="theme-label">
                    {#each themeOptions as opt (opt.value)}
                        <button
                            type="button"
                            role="radio"
                            aria-checked={settings.settings.theme === opt.value}
                            class="btn btn-sm join-item gap-1.5 {settings.settings.theme === opt.value ? 'btn-primary' : 'btn-ghost border border-outline-variant/50'}"
                            onclick={() => (settings.settings.theme = opt.value)}
                        >
                            <i class="fa-solid {opt.icon}" aria-hidden="true"></i>
                            <span class="sr-only sm:not-sr-only">{opt.label()}</span>
                        </button>
                    {/each}
                </div>
            </div>
            <div class="settings-row">
                <div class="settings-row-text">
                    <span class="settings-row-label">{t("appearance.language")}</span>
                    <span class="settings-row-desc">{t("appearance.languageDesc")}</span>
                </div>
                <Select
                    value={settings.settings.language}
                    onselect={(v) => (settings.settings.language = v as typeof settings.settings.language)}
                    ariaLabel={t("appearance.language")}
                    class="w-40 sm:w-48 shrink-0"
                    options={[
                        { value: "system", label: t("appearance.languageSystem") },
                        { value: "en", label: "English" },
                        { value: "es", label: "Español" },
                    ]}
                />
            </div>
            <div class="settings-row">
                <div class="settings-row-text">
                    <span class="settings-row-label">{t("appearance.fontSize")}</span>
                    <span class="settings-row-desc">{t("appearance.fontSizeDesc")}</span>
                </div>
                <Select
                    value={settings.settings.fontSize}
                    onselect={(v) => (settings.settings.fontSize = v)}
                    ariaLabel={t("appearance.fontSize")}
                    class="w-40 sm:w-56 shrink-0"
                    options={[
                        { value: "small", label: t("appearance.fontSmall") },
                        { value: "medium", label: t("appearance.fontMedium") },
                        { value: "large", label: t("appearance.fontLarge") },
                    ]}
                />
            </div>
            <label class="settings-row cursor-pointer">
                <div class="settings-row-text">
                    <span class="settings-row-label">{t("appearance.animations")}</span>
                    <span class="settings-row-desc">{t("appearance.animationsDesc")}</span>
                </div>
                <input type="checkbox" bind:checked={settings.settings.animationsEnabled} class="toggle toggle-primary toggle-sm shrink-0" />
            </label>
            <label class="settings-row cursor-pointer">
                <div class="settings-row-text">
                    <span class="settings-row-label">{t("appearance.anime")}</span>
                    <span class="settings-row-desc">{t("appearance.animeDesc")}</span>
                </div>
                <input
                    type="checkbox"
                    checked={settings.settings.animeModeEnabled}
                    onchange={(e) => anime.toggleAnimeMode((e.currentTarget as HTMLInputElement).checked)}
                    class="toggle toggle-primary toggle-sm shrink-0"
                />
            </label>
            <div class="settings-row">
                <div class="settings-row-text">
                    <span class="settings-row-label">{t("appearance.accent")}</span>
                    <span class="settings-row-desc">{t("appearance.accentDesc")}</span>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                    <span class="text-xs font-mono uppercase text-outline w-16 text-right">{settings.settings.accentColor}</span>
                    <input
                        type="color"
                        bind:value={settings.settings.accentColor}
                        class="h-8 w-10 rounded-md border border-outline-variant/50 bg-transparent cursor-pointer p-0.5"
                        aria-label={t("appearance.accentPick")}
                        title={t("appearance.accentPick")}
                    />
                    <button
                        type="button"
                        onclick={() => (settings.settings.accentColor = defaultAccentColor)}
                        class="btn btn-ghost btn-sm btn-square text-outline"
                        aria-label={t("appearance.accentReset")}
                        title={t("appearance.accentReset")}
                    >
                        <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
                    </button>
                </div>
            </div>
        </div>
    </section>
</div>

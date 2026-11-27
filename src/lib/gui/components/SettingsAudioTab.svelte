<script lang="ts">
    import Select from "$lib/gui/components/Select.svelte";
    import type { SettingsState } from "$lib/state/settingsState.svelte";
    import type { SpeechState } from "$lib/state/speechState.svelte";
    import { PREFERRED_DEFAULT_VOICE } from "$lib/state/speechState.svelte";
    import { t } from "$lib/i18n/index.svelte";

    let {
        settings,
        speech,
    }: {
        settings: SettingsState;
        speech: SpeechState;
    } = $props();
</script>

<div class="flex-1 overflow-y-auto p-4 md:p-6 space-y-6">
    <section class="space-y-3" aria-labelledby="tts-section">
        <h3 id="tts-section" class="settings-section-title">{t("audio.ttsSection")}</h3>

        <label class="settings-row rounded-2xl glass-card cursor-pointer">
            <div class="settings-row-text">
                <span class="settings-row-label">{t("audio.autoplay")}</span>
                <span class="settings-row-desc">{t("audio.autoplayDesc")}</span>
            </div>
            <input type="checkbox" bind:checked={settings.settings.autoPlayAudio} class="toggle toggle-primary toggle-sm shrink-0" />
        </label>

        <div class="grid grid-cols-12 gap-3">
            <div class="p-3 rounded-2xl glass-card flex flex-col justify-between gap-2 col-span-12 md:col-span-4">
                <div class="settings-row-text">
                    <span class="settings-row-label">{t("audio.voiceLang")}</span>
                    <span class="settings-row-desc">{t("audio.voiceLangDesc")}</span>
                </div>
                <Select
                    value={speech.selectedLanguageFilter}
                    onselect={(v) => { speech.selectedLanguageFilter = v; speech.selectedCountryFilter = "all"; }}
                    ariaLabel={t("audio.voiceLang")}
                    class="w-full"
                    options={[
                        { value: "all", label: t("audio.allLangs") },
                        ...speech.uniqueLanguages.map((lang) => ({ value: lang.code, label: lang.label })),
                    ]}
                />
            </div>

            <div class="p-3 rounded-2xl glass-card flex flex-col justify-between gap-2 col-span-12 md:col-span-4">
                <div class="settings-row-text">
                    <span class="settings-row-label">{t("audio.region")}</span>
                    <span class="settings-row-desc">{t("audio.regionDesc")}</span>
                </div>
                <Select
                    value={speech.selectedCountryFilter}
                    onselect={(v) => (speech.selectedCountryFilter = v)}
                    disabled={speech.selectedLanguageFilter === "all" || speech.uniqueCountries.length === 0}
                    ariaLabel={t("audio.region")}
                    class="w-full"
                    options={[
                        { value: "all", label: t("audio.allRegions", { n: speech.uniqueCountries.length }) },
                        ...speech.uniqueCountries.map((country) => ({ value: country.code, label: country.label })),
                    ]}
                />
            </div>

            <div class="p-3 rounded-2xl glass-card flex flex-col justify-between gap-2 col-span-12 md:col-span-4">
                <div class="settings-row-text">
                    <span class="settings-row-label">{t("audio.voice")}</span>
                    <span class="settings-row-desc truncate">
                        {#if settings.settings.audioVoice === PREFERRED_DEFAULT_VOICE}
                            {t("audio.catalinaActive")}
                        {:else}
                            {t("audio.chooseVoice")}
                        {/if}
                    </span>
                </div>
                <Select
                    value={settings.settings.audioVoice}
                    onselect={(v) => (settings.settings.audioVoice = v)}
                    ariaLabel={t("audio.voice")}
                    class="w-full"
                    options={[
                        { value: "", label: t("audio.systemVoice") },
                        ...speech.filteredVoices.map((voice) => ({ value: voice.name, label: `${voice.name} (${voice.lang})` })),
                    ]}
                />
            </div>

            <div class="settings-row rounded-2xl glass-card col-span-12 flex-wrap">
                <div class="settings-row-text">
                    <span class="settings-row-label">{t("audio.test")}</span>
                    <span class="settings-row-desc">{t("audio.testDesc")}</span>
                </div>
                <button
                    type="button"
                    onclick={() => speech.speakText(t("audio.testPhrase"), -1, settings.settings)}
                    class="btn btn-outline btn-sm font-semibold gap-1.5 shrink-0"
                >
                    {#if speech.speakingMessageIndex === -1}
                        <i class="fa-solid fa-volume-xmark text-error" aria-hidden="true"></i> {t("audio.stopTest")}
                    {:else}
                        <i class="fa-solid fa-play" aria-hidden="true"></i> {t("audio.test")}
                    {/if}
                </button>
            </div>

            <div class="p-3 rounded-2xl glass-card flex flex-col gap-2 col-span-12 md:col-span-6">
                <div class="flex items-center justify-between">
                    <label for="audio-rate" class="settings-row-label">{t("audio.rate")}</label>
                    <span class="text-sm font-mono text-outline">{settings.settings.audioRate.toFixed(1)}x</span>
                </div>
                <input id="audio-rate" type="range" min="0.5" max="2.0" step="0.1" bind:value={settings.settings.audioRate} class="range range-primary range-xs" />
            </div>

            <div class="p-3 rounded-2xl glass-card flex flex-col gap-2 col-span-12 md:col-span-6">
                <div class="flex items-center justify-between">
                    <label for="audio-pitch" class="settings-row-label">{t("audio.pitch")}</label>
                    <span class="text-sm font-mono text-outline">{settings.settings.audioPitch.toFixed(1)}</span>
                </div>
                <input id="audio-pitch" type="range" min="0.5" max="1.5" step="0.1" bind:value={settings.settings.audioPitch} class="range range-primary range-xs" />
            </div>

            <div class="p-3 rounded-2xl glass-card flex flex-col gap-2 col-span-12">
                <div class="flex items-center justify-between">
                    <label for="audio-volume" class="settings-row-label">{t("audio.volume")}</label>
                    <span class="text-sm font-mono text-outline">{Math.round(settings.settings.audioVolume * 100)}%</span>
                </div>
                <input id="audio-volume" type="range" min="0.0" max="1.0" step="0.1" bind:value={settings.settings.audioVolume} class="range range-primary range-xs" />
            </div>
        </div>
    </section>

    <section class="space-y-3" aria-labelledby="stt-section">
        <h3 id="stt-section" class="settings-section-title">{t("audio.sttSection")}</h3>
        <div class="p-4 rounded-2xl glass-card space-y-2 text-sm text-base-content/80 leading-relaxed">
            <p>{t("audio.sttHelp")}</p>
            <p class="text-xs text-outline">{t("audio.sttNote")}</p>
        </div>
    </section>
</div>

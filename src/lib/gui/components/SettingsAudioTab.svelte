<script lang="ts">
    import Select from "$lib/gui/components/Select.svelte";
    import type { SettingsState } from "$lib/state/settingsState.svelte";
    import type { SpeechState } from "$lib/state/speechState.svelte";
    import { PREFERRED_DEFAULT_VOICE } from "$lib/state/speechState.svelte";

    let {
        settings,
        speech,
    }: {
        settings: SettingsState;
        speech: SpeechState;
    } = $props();
</script>

<div class="flex-1 overflow-y-auto p-6 space-y-6">
    <!-- Sección: Síntesis de voz -->
    <div class="space-y-4">
        <h3 class="text-xs font-bold text-outline uppercase tracking-wider">Síntesis de voz (lectura en voz alta)</h3>

        <!-- Reproducción Automática -->
        <div class="flex items-center justify-between p-3 rounded-2xl glass-card">
            <div class="flex flex-col">
                <span class="text-xs font-medium text-base-content">Reproducción automática</span>
                <span class="text-[10px] text-outline">Reproducir las respuestas automáticamente al finalizar</span>
            </div>
            <input type="checkbox" bind:checked={settings.settings.autoPlayAudio} class="toggle toggle-primary toggle-sm" />
        </div>

        <div class="grid grid-cols-12 gap-4">
            <!-- Idioma de la voz -->
            <div class="p-3 rounded-2xl glass-card flex flex-col justify-between col-span-12 md:col-span-4">
                <div class="flex flex-col mb-1.5">
                    <span class="text-xs font-medium text-base-content">Idioma de la voz</span>
                    <span class="text-[10px] text-outline">Filtrar voces por idioma</span>
                </div>
                <Select
                    value={speech.selectedLanguageFilter}
                    onselect={(v) => { speech.selectedLanguageFilter = v; speech.selectedCountryFilter = "all"; }}
                    class="w-full"
                    options={[
                        { value: 'all', label: 'Todos los idiomas' },
                        ...speech.uniqueLanguages.map((lang) => ({ value: lang.code, label: lang.label })),
                    ]}
                />
            </div>

            <!-- País / Región de la voz -->
            <div class="p-3 rounded-2xl glass-card flex flex-col justify-between col-span-12 md:col-span-4">
                <div class="flex flex-col mb-1.5">
                    <span class="text-xs font-medium text-base-content">País / Región</span>
                    <span class="text-[10px] text-outline">Filtrar voces por origen</span>
                </div>
                <Select
                    value={speech.selectedCountryFilter}
                    onselect={(v) => speech.selectedCountryFilter = v}
                    disabled={speech.selectedLanguageFilter === "all" || speech.uniqueCountries.length === 0}
                    class="w-full"
                    options={[
                        { value: 'all', label: `Todos los países (${speech.uniqueCountries.length})` },
                        ...speech.uniqueCountries.map((country) => ({ value: country.code, label: country.label })),
                    ]}
                />
            </div>

            <!-- Seleccionar Voz -->
            <div class="p-3 rounded-2xl glass-card flex flex-col justify-between col-span-12 md:col-span-4">
                <div class="flex flex-col mb-1.5">
                    <span class="text-xs font-medium text-base-content">Seleccionar voz de lectura</span>
                    <span class="text-[10px] text-outline font-medium text-emerald-600 dark:text-emerald-400 truncate">
                        {#if settings.settings.audioVoice === PREFERRED_DEFAULT_VOICE}
                            ✨ Voz Catalina de Chile activa
                        {:else}
                            Elegir una de las voces
                        {/if}
                    </span>
                </div>
                <Select
                    value={settings.settings.audioVoice}
                    onselect={(v) => settings.settings.audioVoice = v}
                    class="w-full"
                    options={[
                        { value: '', label: 'Predeterminada del sistema' },
                        ...speech.filteredVoices.map((voice) => ({ value: voice.name, label: `${voice.name} (${voice.lang})` })),
                    ]}
                />
            </div>

            <!-- Probar Voz -->
            <div class="p-3 rounded-2xl glass-card flex items-center justify-between col-span-12">
                <div class="flex flex-col">
                    <span class="text-xs font-medium text-base-content">Probar voz seleccionada</span>
                    <span class="text-[10px] text-outline">Escucha cómo suena Mai con la configuración actual</span>
                </div>
                <button
                    type="button"
                    on:click={() => speech.speakText("Hola, soy Mai, tu asistente local. ¿En qué pueddo ayudarte?", -1, settings.settings)}
                    class="btn btn-outline btn-sm font-semibold flex items-center gap-1.5 shadow-sm"
                >
                    {#if speech.speakingMessageIndex === -1}
                        <i class="fa-solid fa-volume-xmark text-red-500 animate-pulse"></i> Detener prueba
                    {:else}
                        <i class="fa-solid fa-play"></i> Probar voz
                    {/if}
                </button>
            </div>

            <!-- Velocidad -->
            <div class="p-3 rounded-2xl glass-card flex flex-col justify-between col-span-12 md:col-span-6">
                <div class="flex items-center justify-between mb-1.5">
                    <span class="text-xs font-medium text-base-content">Velocidad de reproducción</span>
                    <span class="text-xs font-mono text-outline">{settings.settings.audioRate.toFixed(1)}x</span>
                </div>
                <input type="range" min="0.5" max="2.0" step="0.1" bind:value={settings.settings.audioRate} class="w-full accent-primary h-1.5 bg-base-300 rounded-lg appearance-none cursor-pointer" />
            </div>

            <!-- Tono -->
            <div class="p-3 rounded-2xl glass-card flex flex-col justify-between col-span-12 md:col-span-6">
                <div class="flex items-center justify-between mb-1.5">
                    <span class="text-xs font-medium text-base-content">Tono de la voz</span>
                    <span class="text-xs font-mono text-outline">{settings.settings.audioPitch.toFixed(1)}</span>
                </div>
                <input type="range" min="0.5" max="1.5" step="0.1" bind:value={settings.settings.audioPitch} class="w-full accent-primary h-1.5 bg-base-300 rounded-lg appearance-none cursor-pointer" />
            </div>

            <!-- Volumen -->
            <div class="p-3 rounded-2xl glass-card flex flex-col justify-between col-span-12">
                <div class="flex items-center justify-between mb-1.5">
                    <span class="text-xs font-medium text-base-content">Volumen</span>
                    <span class="text-xs font-mono text-outline">{Math.round(settings.settings.audioVolume * 100)}%</span>
                </div>
                <input type="range" min="0.0" max="1.0" step="0.1" bind:value={settings.settings.audioVolume} class="w-full accent-primary h-1.5 bg-base-300 rounded-lg appearance-none cursor-pointer" />
            </div>
        </div>
    </div>

    <!-- Sección: Reconocimiento de voz -->
    <div class="space-y-4 pt-2">
        <h3 class="text-xs font-bold text-outline uppercase tracking-wider">Reconocimiento de voz (dictado)</h3>
        <div class="p-4 rounded-2xl glass-card space-y-2">
            <p class="text-[11px] text-outline leading-relaxed">
                El dictado de voz te permite hablar para rellenar el cuadro de texto automáticamente. Para usarlo, haz clic en el icono del micrófono <i class="fa-solid fa-microphone mx-1"></i> que aparece al lado de la barra de chat.
            </p>
            <p class="text-[10px] text-outline leading-relaxed">
                * Requiere que permitas el acceso al micrófono en tu navegador y una conexión a Internet o sistema operativo compatible para el reconocimiento.
            </p>
        </div>
    </div>
</div>

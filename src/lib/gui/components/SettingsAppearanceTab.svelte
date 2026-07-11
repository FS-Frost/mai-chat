<script lang="ts">
    import Select from "$lib/gui/components/Select.svelte";
    import type { SettingsState } from "$lib/state/settingsState.svelte";
    import type { AnimeMascotState } from "$lib/state/animeMascotState.svelte";
    import { defaultAccentColor } from "$lib/types/settings";

    let {
        settings,
        anime,
    }: {
        settings: SettingsState;
        anime: AnimeMascotState;
    } = $props();
</script>

<div class="flex-1 overflow-y-auto p-6 space-y-6">
    <div class="space-y-4">
        <h3 class="text-xs font-bold text-outline uppercase tracking-wider">Apariencia y comodidad</h3>
        <div class="divide-y divide-outline-variant/20 rounded-2xl glass-card">
            <div class="flex items-center justify-between gap-4 px-3.5 py-3">
                <div class="flex flex-col min-w-0 pr-4">
                    <span class="text-xs font-medium text-base-content">Tema oscuro</span>
                    <span class="text-[10px] text-outline">Alternar entre apariencia clara y oscura</span>
                </div>
                <input type="checkbox" bind:checked={settings.isDarkMode} on:change={() => settings.applyDarkMode()} class="toggle toggle-primary toggle-sm shrink-0" />
            </div>
            <div class="flex items-center justify-between gap-4 px-3.5 py-3">
                <div class="flex flex-col min-w-0 pr-4">
                    <span class="text-xs font-medium text-base-content">Tamaño de letra</span>
                    <span class="text-[10px] text-outline">Ajustar tamaño del texto de los mensajes</span>
                </div>
                <Select
                    value={settings.settings.fontSize}
                    onselect={(v) => settings.settings.fontSize = v}
                    class="w-44 sm:w-56 shrink-0"
                    options={[
                        { value: 'small', label: 'Pequeño' },
                        { value: 'medium', label: 'Normal (recomendado)' },
                        { value: 'large', label: 'Grande' },
                    ]}
                />
            </div>
            <div class="flex items-center justify-between gap-4 px-3.5 py-3">
                <div class="flex flex-col min-w-0 pr-4">
                    <span class="text-xs font-medium text-base-content">Mostrar animaciones de la interfaz</span>
                    <span class="text-[10px] text-outline">Habilitar efectos visuales y transiciones dinámicas</span>
                </div>
                <input type="checkbox" bind:checked={settings.settings.animationsEnabled} class="toggle toggle-primary toggle-sm shrink-0" />
            </div>
            <div class="flex items-center justify-between gap-4 px-3.5 py-3">
                <div class="flex flex-col min-w-0 pr-4">
                    <span class="text-xs font-medium text-base-content">Modo anime</span>
                    <span class="text-[10px] text-outline">Muestra un gif animado flotante al cargar el modelo, pensar y en errores</span>
                </div>
                <input
                    type="checkbox"
                    checked={settings.settings.animeModeEnabled}
                    on:change={(e) => anime.toggleAnimeMode((e.currentTarget as HTMLInputElement).checked)}
                    class="toggle toggle-primary toggle-sm shrink-0"
                />
            </div>
            <div class="flex items-center justify-between gap-4 px-3.5 py-3">
                <div class="flex flex-col min-w-0 pr-4">
                    <span class="text-xs font-medium text-base-content">Color de acento</span>
                    <span class="text-[10px] text-outline">Personaliza el tono principal de la interfaz, se aplica en vivo</span>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                    <span class="text-[10px] font-mono uppercase text-outline w-16 text-right">{settings.settings.accentColor}</span>
                    <input
                        type="color"
                        bind:value={settings.settings.accentColor}
                        class="h-8 w-10 rounded-md border border-outline-variant/50 bg-transparent cursor-pointer p-0.5"
                        title="Elegir color de acento"
                    />
                    <button
                        type="button"
                        on:click={() => settings.settings.accentColor = defaultAccentColor}
                        class="text-[10px] font-semibold text-outline hover:text-primary transition-colors clickable"
                        title="Restablecer color por defecto"
                    >
                        <i class="fa-solid fa-rotate-left"></i>
                    </button>
                </div>
            </div>
        </div>
    </div>
</div>

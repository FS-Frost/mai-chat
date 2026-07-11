<script lang="ts">
    import type { ChatEngineState } from "$lib/state/chatEngineState.svelte";
    import type { SettingsState } from "$lib/state/settingsState.svelte";

    let {
        engine,
        settings,
        hasMessages,
        onToggleSidebar,
        onOpenSettings,
        onClearChat,
    }: {
        engine: ChatEngineState;
        settings: SettingsState;
        hasMessages: boolean;
        onToggleSidebar: () => void;
        onOpenSettings: () => void;
        onClearChat: () => void;
    } = $props();
</script>

<!-- Header -->
<header class="flex items-center justify-between px-4 py-3 border-b border-outline-variant/20 glass z-10 shrink-0">
     <div class="flex items-center gap-2 min-w-0">
        <button
            class="btn btn-ghost btn-sm btn-square shrink-0 text-outline"
            on:click={onToggleSidebar}
            title="Ocultar/Mostrar menú lateral"
        >
            <i class="fa-solid fa-bars text-base"></i>
        </button>
        <h1 class="md:hidden font-display font-bold text-sm text-primary select-none shrink-0 tracking-tight">
            MAI Chat
        </h1>
        <div class="hidden md:flex items-center gap-2 bg-base-300/60 px-3 py-1.5 rounded-full border border-outline-variant/20">
            <div class="w-2 h-2 rounded-full bg-primary animate-pulse"></div>
            <span class="font-mono text-[11px] font-medium text-base-content truncate max-w-[160px] md:max-w-xs">
                {engine.loadedModel ? engine.loadedModel : 'Modelo por cargar'}
            </span>
        </div>
    </div>

    <div class="flex items-center gap-1 shrink-0">
        <!-- Autoplay Audio Toggle -->
        <button
            class="btn btn-sm btn-square {settings.settings.autoPlayAudio ? 'text-primary' : 'btn-ghost text-outline'}"
            on:click={() => settings.toggleAutoPlayAudio()}
            title={settings.settings.autoPlayAudio ? "Desactivar reproducción automática de voz" : "Activar reproducción automática de voz"}
        >
            {#if settings.settings.autoPlayAudio}
                <i class="fa-solid fa-volume-high text-sm"></i>
            {:else}
                <i class="fa-solid fa-volume-xmark text-sm"></i>
            {/if}
        </button>

        <!-- Font Size Cycle -->
        <button
            class="btn btn-sm btn-ghost text-outline flex items-center justify-center gap-1 px-2"
            on:click={() => settings.cycleFontSize()}
            title="Cambiar tamaño de letra (Chica / Normal / Grande)"
        >
            <i class="fa-solid fa-font text-sm"></i>
            <span class="text-[9px] font-bold select-none leading-none opacity-80 uppercase">
                {#if settings.settings.fontSize === 'small'}
                    p
                {:else if settings.settings.fontSize === 'large'}
                    g
                {:else}
                    n
                {/if}
            </span>
        </button>

        <!-- Quick Settings Modal Trigger -->
        <button
            class="btn btn-sm btn-square btn-ghost text-outline"
            on:click={onOpenSettings}
            title="Ajustes completos"
        >
            <i class="fa-solid fa-sliders text-sm"></i>
        </button>

        {#if hasMessages}
            <span class="h-4 w-[1px] bg-outline-variant/30 mx-1"></span>
            <!-- Clear current chat session messages -->
            <button
                class="btn btn-sm btn-square btn-ghost hover:text-error text-outline"
                on:click={onClearChat}
                title="Vaciar conversación actual"
            >
                <i class="fa-solid fa-trash-can text-sm"></i>
            </button>
        {/if}
    </div>
</header>

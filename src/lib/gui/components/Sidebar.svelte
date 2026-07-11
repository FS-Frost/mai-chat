<script lang="ts">
    import { browser } from "$app/environment";
    import type { ChatSessionsState } from "$lib/state/chatSessionsState.svelte";
    import type { SettingsState } from "$lib/state/settingsState.svelte";
    import type { ConfirmModalState } from "$lib/state/confirmModalState.svelte";

    let {
        sessions,
        settings,
        confirmModal,
        open = $bindable(false),
        onOpenSettings,
    }: {
        sessions: ChatSessionsState;
        settings: SettingsState;
        confirmModal: ConfirmModalState;
        open: boolean;
        onOpenSettings: () => void;
    } = $props();

    function closeOnMobile(): void {
        if (browser && window.innerWidth < 768) {
            open = false;
        }
    }

    function handleNewSession(): void {
        sessions.initNewSession();
        closeOnMobile();
    }

    function handleSelectSession(id: string): void {
        sessions.selectSession(id);
        closeOnMobile();
    }

    async function handleDeleteSession(id: string): Promise<void> {
        const confirmed = await confirmModal.show("¿Deseas eliminar esta conversación de tu historial?", "confirm", "Eliminar conversación");
        if (!confirmed) return;
        sessions.deleteSession(id);
    }

    function handleOpenSettings(): void {
        onOpenSettings();
        closeOnMobile();
    }
</script>

<!-- Mobile Sidebar Backdrop -->
{#if open}
    <button
        type="button"
        class="fixed inset-0 z-35 bg-base-content/20 backdrop-blur-[1px] transition-opacity md:hidden clickable cursor-default"
        on:click={() => open = false}
    ></button>
{/if}

<!-- Collapsible History Sidebar -->
<aside
    class="fixed inset-y-0 left-0 z-40 w-72 flex flex-col glass border-r border-outline-variant/30 transform transition-transform duration-250 ease-in-out md:static md:translate-x-0 {open ? 'translate-x-0' : '-translate-x-full md:hidden'}"
>
    <!-- Brand -->
    <div class="px-4 pt-4 pb-1 shrink-0 select-none">
        <h1 class="font-display font-bold text-lg text-primary tracking-tight">MAI Chat</h1>
    </div>

    <!-- New Conversation button -->
    <div class="p-3.5 shrink-0">
        <button
            type="button"
            class="btn btn-outline btn-sm w-full font-semibold gap-2 rounded-field"
            on:click={handleNewSession}
        >
            <i class="fa-solid fa-plus text-xs"></i> Nueva conversación
        </button>
    </div>

    <!-- Conversational History Scroll list -->
    <div class="flex-1 overflow-y-auto p-2 space-y-1">
        <span class="text-[10px] font-bold text-outline uppercase tracking-wider block px-2.5 py-1 select-none">Historial</span>
        {#each sessions.sessions as s (s.id)}
            <div class="group flex items-center justify-between px-2.5 py-2 rounded-field transition-all relative {s.id === sessions.currentSessionId ? 'bg-primary/10 text-primary' : 'hover:bg-base-300/40 text-base-content/70 hover:text-base-content'}"
                 style="content-visibility: auto;"
            >
                <button
                    type="button"
                    class="flex-1 text-left text-xs font-medium truncate mr-6 clickable"
                    on:click={() => handleSelectSession(s.id)}
                >
                    {s.title}
                </button>

                <button
                    type="button"
                    class="opacity-0 group-hover:opacity-100 absolute right-2 text-outline hover:text-error p-1 rounded transition-opacity clickable"
                    on:click={() => handleDeleteSession(s.id)}
                    title="Eliminar conversación"
                >
                    <i class="fa-solid fa-trash-can text-[10px]"></i>
                </button>
            </div>
        {/each}
    </div>

    <!-- Sidebar footer: Settings, Theme toggle, GitHub link -->
    <div class="p-3.5 border-t border-outline-variant/20 shrink-0 flex items-center justify-between w-full">
        <button
            class="btn btn-ghost btn-sm btn-square text-outline"
            on:click={handleOpenSettings}
            title="Ajustes de la aplicación"
        >
            <i class="fa-solid fa-sliders text-base"></i>
        </button>

        <button
            class="btn btn-ghost btn-sm btn-square text-outline"
            on:click={() => settings.toggleDarkMode()}
            title="Cambiar tema"
        >
            {#if settings.isDarkMode}
                <i class="fa-solid fa-sun text-sm text-warning"></i>
            {:else}
                <i class="fa-solid fa-moon text-sm text-outline"></i>
            {/if}
        </button>

        <a
            href="https://github.com/FS-Frost/mai-chat"
            target="_blank"
            rel="noopener noreferrer"
            class="btn btn-ghost btn-sm btn-square text-outline"
            title="GitHub"
        >
            <i class="fa-brands fa-github text-base"></i>
        </a>
    </div>
</aside>

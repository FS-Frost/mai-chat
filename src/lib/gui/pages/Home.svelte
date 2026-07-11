<script lang="ts">
    import { onMount } from "svelte";
    import { browser } from "$app/environment";
    import { defaultModel } from "$lib/types/settings";
    import { SettingsState } from "$lib/state/settingsState.svelte";
    import { ChatSessionsState } from "$lib/state/chatSessionsState.svelte";
    import { RagState } from "$lib/state/ragState.svelte";
    import { AttachmentsState } from "$lib/state/attachmentsState.svelte";
    import { SpeechState } from "$lib/state/speechState.svelte";
    import { ConfirmModalState } from "$lib/state/confirmModalState.svelte";
    import { ChatEngineState } from "$lib/state/chatEngineState.svelte";
    import { AnimeMascotState } from "$lib/state/animeMascotState.svelte";
    import AnimeMascot from "$lib/gui/components/AnimeMascot.svelte";
    import ConfirmModal from "$lib/gui/components/ConfirmModal.svelte";
    import Sidebar from "$lib/gui/components/Sidebar.svelte";
    import ChatHeader from "$lib/gui/components/ChatHeader.svelte";
    import ChatMessages from "$lib/gui/components/ChatMessages.svelte";
    import InputBar from "$lib/gui/components/InputBar.svelte";
    import SettingsModal from "$lib/gui/components/SettingsModal.svelte";

    const settings = new SettingsState();
    const sessions = new ChatSessionsState();
    const rag = new RagState();
    const attachments = new AttachmentsState();
    const confirmModal = new ConfirmModalState();
    const speech = new SpeechState(confirmModal);
    const engine = new ChatEngineState(sessions, settings, attachments, rag, speech);
    const anime = new AnimeMascotState(settings, engine);

    let sidebarOpen: boolean = $state(false);
    let settingsVisible: boolean = $state(false);
    let activeSettingsTab: "appearance" | "model" | "audio" | "rag" = $state("appearance");

    function openSettings(): void {
        settingsVisible = true;
    }

    function openSettingsFromHeader(): void {
        settingsVisible = true;
        activeSettingsTab = "appearance";
    }

    async function clearChatHistory(): Promise<void> {
        const confirmed = await confirmModal.show(
            "¿Deseas vaciar el historial de esta conversación?",
            "confirm",
            "Vaciar historial"
        );

        if (!confirmed) {
            return;
        }

        sessions.clearMessages();
    }

    $effect(() => {
        if (browser && !settingsVisible && speech.speakingMessageIndex === -1) {
            speech.cancelSpeaking();
        }
    });

    $effect(() => {
        if (browser && settings.settings.accentColor) {
            settings.applyAccentColor(settings.settings.accentColor);
        }
    });

    onMount(async () => {
        if (browser) {
            await engine.preloadWebllm();
            settings.initDarkMode();
            sidebarOpen = window.innerWidth >= 768; // Open on desktop initially
            settings.settings.selectedModel = defaultModel;
            settings.load();
            speech.loadVoices(settings.settings);
            if (typeof window.speechSynthesis !== "undefined") {
                window.speechSynthesis.onvoiceschanged = () => speech.loadVoices(settings.settings);
            }
        }
        sessions.loadSessionsAndHistory();
    });
</script>

<svelte:head>
    <title>MAI Chat</title>
</svelte:head>

<div class="flex h-full w-full overflow-hidden bg-base-100 text-base-content transition-colors duration-150 relative">
    <AnimeMascot gif={anime.gif} onDismiss={() => anime.dismiss()} />

    <Sidebar {sessions} {settings} {confirmModal} bind:open={sidebarOpen} onOpenSettings={openSettings} />

    <!-- Main Chat Area -->
    <main class="flex-1 flex flex-col h-full overflow-hidden bg-base-100 relative">
        <ChatHeader
            {engine}
            {settings}
            hasMessages={sessions.messages.length > 0}
            onToggleSidebar={() => sidebarOpen = !sidebarOpen}
            onOpenSettings={openSettingsFromHeader}
            onClearChat={clearChatHistory}
        />

        <!-- Progress Banner -->
        {#if engine.infoMessage.length > 0}
            <div class="px-4 py-2 shrink-0 select-none animate-fade-in">
                <div class="alert alert-info text-xs flex flex-col gap-2 rounded-xl shadow-sm p-3">
                    <div class="flex items-center justify-between w-full">
                        <div class="flex items-center gap-2 min-w-0">
                            <i class="fa-solid fa-cloud-arrow-down text-sm shrink-0 {engine.downloadProgress > 0 && engine.downloadProgress < 100 ? 'animate-bounce' : ''}"></i>
                            <span class="truncate block text-[11px] font-medium">{engine.infoMessage}</span>
                        </div>
                        {#if engine.downloadProgress > 0}
                            <span class="text-[10px] font-bold shrink-0">{engine.downloadProgress}%</span>
                        {/if}
                    </div>

                    {#if engine.downloadProgress > 0}
                        <progress class="progress progress-primary w-full shrink-0" value={engine.downloadProgress} max="100"></progress>
                    {/if}
                </div>
            </div>
        {/if}

        {#if engine.errorMessage.length > 0}
            <div class="px-4 py-2 shrink-0 animate-fade-in">
                <div class="alert alert-error text-xs flex items-start gap-3 rounded-xl shadow-sm p-3">
                    <i class="fa-solid fa-triangle-exclamation text-sm shrink-0 mt-0.5"></i>
                    <div>
                        <span class="font-bold block">Error</span>
                        <span class="block opacity-90 text-[11px]">{engine.errorMessage}</span>
                    </div>
                </div>
            </div>
        {/if}

        <ChatMessages {sessions} {settings} {speech} {engine} />

        <InputBar {engine} {attachments} {speech} />
    </main>

    <SettingsModal
        bind:visible={settingsVisible}
        bind:activeTab={activeSettingsTab}
        {settings}
        {engine}
        {rag}
        {speech}
        {confirmModal}
        {anime}
    />

    <ConfirmModal state={confirmModal} />
</div>

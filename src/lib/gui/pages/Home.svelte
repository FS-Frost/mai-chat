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
    import { t } from "$lib/i18n/index.svelte";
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

    function openSettings(tab: "appearance" | "model" | "audio" | "rag" = "appearance"): void {
        activeSettingsTab = tab;
        settingsVisible = true;
    }

    async function clearChatHistory(): Promise<void> {
        const confirmed = await confirmModal.show(t("header.clearChatConfirm"), "confirm", t("header.clearChat"));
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

    // Theme and language react live to the selectors and to OS changes ("system").
    $effect(() => {
        settings.applyTheme();
    });

    $effect(() => {
        settings.applyLanguage();
    });

    // The download card depends on the selected model being in the browser cache.
    $effect(() => {
        if (browser && settings.settings.selectedModel) {
            engine.refreshCachedModels();
        }
    });

    onMount(() => {
        const stopWatchingTheme = settings.watchSystemTheme();
        settings.settings.selectedModel = defaultModel;
        settings.load();
        settings.applyLanguage();
        engine.detectWebgpu();
        // Resolves the f16/f32 model variants before checking which are downloaded.
        engine.detectGpuInfo().then(() => engine.refreshCachedModels());
        sidebarOpen = window.innerWidth >= 768; // Open on desktop initially
        speech.loadVoices(settings.settings);
        if (typeof window.speechSynthesis !== "undefined") {
            window.speechSynthesis.onvoiceschanged = () => speech.loadVoices(settings.settings);
        }
        engine.preloadWebllm();
        sessions.loadSessionsAndHistory();
        return stopWatchingTheme;
    });
</script>

<svelte:head>
    <title>{t("app.name")}</title>
</svelte:head>

<div class="flex h-full w-full overflow-hidden bg-base-100 text-base-content transition-colors duration-150 relative">
    <AnimeMascot gif={anime.gif} onDismiss={() => anime.dismiss()} />

    <Sidebar {sessions} {settings} {confirmModal} bind:open={sidebarOpen} onOpenSettings={() => openSettings()} />

    <main class="flex-1 flex flex-col h-full min-w-0 overflow-hidden bg-base-100 relative">
        <ChatHeader
            {engine}
            {settings}
            {sidebarOpen}
            hasMessages={sessions.messages.length > 0}
            onToggleSidebar={() => (sidebarOpen = !sidebarOpen)}
            onOpenSettings={() => openSettings()}
            onClearChat={clearChatHistory}
        />

        {#if engine.infoMessage.length > 0}
            <div class="px-3 md:px-4 pt-2 shrink-0 animate-fade-in" role="status" aria-live="polite">
                <div class="max-w-3xl mx-auto rounded-xl border border-info/40 bg-info/10 p-3 space-y-2">
                    <div class="flex items-center justify-between gap-3">
                        <div class="flex items-center gap-2 min-w-0 text-sm text-base-content">
                            <i class="fa-solid fa-cloud-arrow-down text-info shrink-0" aria-hidden="true"></i>
                            <span class="truncate">{engine.infoMessage}</span>
                        </div>
                        {#if engine.downloadProgress > 0}
                            <span class="text-sm font-semibold tabular-nums shrink-0">{engine.downloadProgress}%</span>
                        {:else if !engine.loadingModel}
                            <button
                                type="button"
                                class="btn btn-ghost btn-xs btn-square text-outline shrink-0"
                                aria-label={t("banner.dismiss")}
                                title={t("banner.dismiss")}
                                onclick={() => (engine.infoMessage = "")}
                            >
                                <i class="fa-solid fa-xmark" aria-hidden="true"></i>
                            </button>
                        {/if}
                    </div>

                    {#if engine.loadingModel}
                        <progress
                            class="progress progress-primary w-full"
                            value={engine.downloadProgress > 0 ? engine.downloadProgress : undefined}
                            max="100"
                            aria-label={engine.infoMessage}
                        ></progress>
                    {/if}
                </div>
            </div>
        {/if}

        {#if engine.errorMessage.length > 0}
            <div class="px-3 md:px-4 pt-2 shrink-0 animate-fade-in">
                <div class="max-w-3xl mx-auto rounded-xl border border-error/50 bg-error/10 p-3 flex items-start gap-3" role="alert">
                    <i class="fa-solid fa-triangle-exclamation text-error mt-0.5 shrink-0" aria-hidden="true"></i>
                    <div class="flex-1 min-w-0 text-sm">
                        <span class="font-semibold block text-error">{t("common.error")}</span>
                        <span class="block text-base-content/90 break-words">{engine.errorMessage}</span>
                    </div>
                    <button
                        type="button"
                        class="btn btn-ghost btn-xs btn-square text-outline shrink-0"
                        aria-label={t("banner.dismiss")}
                        title={t("banner.dismiss")}
                        onclick={() => (engine.errorMessage = "")}
                    >
                        <i class="fa-solid fa-xmark" aria-hidden="true"></i>
                    </button>
                </div>
            </div>
        {/if}

        <ChatMessages {sessions} {settings} {speech} {engine} onChooseModel={() => openSettings("model")} />

        <InputBar {engine} {attachments} {speech} {settings} {rag} hasMessages={sessions.messages.length > 0} />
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

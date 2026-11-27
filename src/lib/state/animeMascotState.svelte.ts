import type { SettingsState } from "./settingsState.svelte";
import type { ChatEngineState } from "./chatEngineState.svelte";
import { t } from "$lib/i18n/index.svelte";

export interface AnimeGif {
    src: string;
    alt: string;
    label: string;
}

export class AnimeMascotState {
    private justEnabled: boolean = $state(false);
    private justEnabledTimeout: ReturnType<typeof setTimeout> | undefined;
    private dismissedLabel: string | null = $state(null);

    private gifState: AnimeGif | null = $derived.by(() => {
        const settings = this.settingsState.settings;
        if (!settings.animeModeEnabled) return null;
        if (this.justEnabled) return { src: "img/gif0.gif", alt: t("anime.yay"), label: t("anime.yay") };
        if (this.chatEngine.errorMessage.length > 0) return { src: "img/gif2.gif", alt: t("anime.error"), label: t("anime.error") };
        if (this.chatEngine.loadingModel) return { src: "img/gif0.gif", alt: t("anime.loading"), label: t("anime.loading") };
        if (this.chatEngine.writtingResponse) return { src: "img/gif1.webp", alt: t("anime.writing"), label: t("anime.writing") };
        if (this.chatEngine.thinking) return { src: "img/gif1.webp", alt: t("anime.thinking"), label: t("anime.thinking") };
        return null;
    });

    gif: AnimeGif | null = $derived.by(() => {
        const state = this.gifState;
        return state && state.label !== this.dismissedLabel ? state : null;
    });

    constructor(
        private settingsState: SettingsState,
        private chatEngine: ChatEngineState,
    ) {
        $effect(() => {
            if (!this.gifState) {
                this.dismissedLabel = null;
            }
        });
    }

    toggleAnimeMode(enabled: boolean): void {
        this.settingsState.settings.animeModeEnabled = enabled;
        clearTimeout(this.justEnabledTimeout);
        if (enabled) {
            this.justEnabled = true;
            this.justEnabledTimeout = setTimeout(() => {
                this.justEnabled = false;
            }, 2500);
        } else {
            this.justEnabled = false;
        }
    }

    dismiss(): void {
        if (this.gif) {
            this.dismissedLabel = this.gif.label;
        }
        if (this.justEnabled) {
            clearTimeout(this.justEnabledTimeout);
            this.justEnabled = false;
        }
    }
}

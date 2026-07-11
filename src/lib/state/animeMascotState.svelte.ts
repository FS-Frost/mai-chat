import type { SettingsState } from "./settingsState.svelte";
import type { ChatEngineState } from "./chatEngineState.svelte";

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
        if (this.justEnabled) return { src: "img/gif0.gif", alt: "¡Yay!", label: "¡Yay!" };
        if (this.chatEngine.errorMessage.length > 0) return { src: "img/gif2.gif", alt: "Error", label: "Error" };
        if (this.chatEngine.loadingModel) return { src: "img/gif0.gif", alt: "Cargando", label: "Cargando modelo..." };
        if (this.chatEngine.writtingResponse) return { src: "img/gif1.webp", alt: "Escribiendo", label: "Escribiendo..." };
        if (this.chatEngine.thinking) return { src: "img/gif1.webp", alt: "Pensando", label: "Pensando..." };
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

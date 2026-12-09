import { browser } from "$app/environment";
import { Settings, defaultModel, defaultSettings, legacyDefaultSystemMessageContent, type ThemePreference } from "$lib/types/settings";
import { findModel, findModelById } from "$lib/models";
import { getContrastTextColor } from "$lib/utils/format";
import { applyLanguagePreference, t } from "$lib/i18n/index.svelte";

const keySettings: string = "maichat.settings";
// Pre-theme-selector boolean; dropped in favor of Settings.theme (users start on "system").
const legacyKeyDarkMode: string = "maichat.darkMode";

const themeCycle: ThemePreference[] = ["system", "light", "dark"];

export class SettingsState {
    settings: Settings = $state(structuredClone(defaultSettings));
    systemPrefersDark: boolean = $state(false);

    resolvedTheme: "light" | "dark" = $derived(
        this.settings.theme === "system"
            ? (this.systemPrefersDark ? "dark" : "light")
            : this.settings.theme,
    );

    // Empty prompt = default prompt of the active language.
    get effectiveSystemPrompt(): string {
        return this.settings.systemMessageContent.trim() || t("prompt.default");
    }

    load(): void {
        try {
            localStorage.removeItem(legacyKeyDarkMode);
            const rawSettings = localStorage.getItem(keySettings) ?? "{}";
            const maybeSettings = JSON.parse(rawSettings);
            const parseResult = Settings.safeParse(maybeSettings);
            if (parseResult.success) {
                const loaded = parseResult.data;
                if (loaded.systemMessageContent === legacyDefaultSystemMessageContent) {
                    loaded.systemMessageContent = "";
                }
                // Older saves stored a raw web-llm id; map it to its catalog key. A model removed
                // from the catalog can't be loaded anymore: fall back to the default.
                if (!findModel(loaded.selectedModel)) {
                    loaded.selectedModel = findModelById(loaded.selectedModel)?.key ?? defaultModel;
                }
                // Saves from before per-device suggestions: a model other than the default was
                // picked by the user, so don't replace it with a suggestion.
                if (maybeSettings?.modelChosen === undefined && loaded.selectedModel !== defaultModel) {
                    loaded.modelChosen = true;
                }
                this.settings = loaded;
                console.log("settings loaded", this.settings);
                return;
            }
        } catch (error) {
            console.error("failed to load settings", error);
        }

        this.applyDefaults();
    }

    save(): void {
        localStorage.setItem(keySettings, JSON.stringify(this.settings));
    }

    applyDefaults(): void {
        this.settings = structuredClone(defaultSettings);
    }

    applyAccentColor(hex: string): void {
        if (!browser) {
            return;
        }

        document.documentElement.style.setProperty("--color-primary", hex);
        document.documentElement.style.setProperty("--color-primary-content", getContrastTextColor(hex));
    }

    toggleAutoPlayAudio(): void {
        this.settings.autoPlayAudio = !this.settings.autoPlayAudio;
        this.save();
    }

    // Tracks the OS color scheme live so "system" follows it without a reload.
    watchSystemTheme(): () => void {
        const media = window.matchMedia("(prefers-color-scheme: dark)");
        this.systemPrefersDark = media.matches;
        const onChange = (e: MediaQueryListEvent) => (this.systemPrefersDark = e.matches);
        media.addEventListener("change", onChange);
        return () => media.removeEventListener("change", onChange);
    }

    // Keep in sync with the inline pre-paint script in src/app.html.
    applyTheme(): void {
        if (!browser) {
            return;
        }

        const root = document.documentElement;
        root.setAttribute("data-theme", this.resolvedTheme);
        root.classList.toggle("dark", this.resolvedTheme === "dark");
    }

    applyLanguage(): void {
        applyLanguagePreference(this.settings.language);
    }

    cycleTheme(): void {
        const next = themeCycle[(themeCycle.indexOf(this.settings.theme) + 1) % themeCycle.length];
        this.settings.theme = next;
        this.save();
    }
}

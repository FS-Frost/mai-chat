import { browser } from "$app/environment";
import { Settings, defaultSettings } from "$lib/types/settings";
import { getContrastTextColor } from "$lib/utils/format";

const keySettings: string = "maichat.settings";
const keyDarkMode: string = "maichat.darkMode";

export class SettingsState {
    settings: Settings = $state(structuredClone(defaultSettings));
    isDarkMode: boolean = $state(false);

    load(): void {
        try {
            const rawSettings = localStorage.getItem(keySettings) ?? "{}";
            const maybeSettings = JSON.parse(rawSettings);
            const parseResult = Settings.safeParse(maybeSettings);
            if (parseResult.success) {
                this.settings = parseResult.data;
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

    cycleFontSize(): void {
        if (this.settings.fontSize === "small") {
            this.settings.fontSize = "medium";
        } else if (this.settings.fontSize === "medium") {
            this.settings.fontSize = "large";
        } else {
            this.settings.fontSize = "small";
        }
        this.save();
    }

    initDarkMode(): void {
        if (!browser) {
            return;
        }

        this.isDarkMode = localStorage.getItem(keyDarkMode) === "true";
        this.applyDarkMode();
    }

    applyDarkMode(): void {
        if (!browser) {
            return;
        }

        if (this.isDarkMode) {
            document.documentElement.classList.add("dark");
            document.documentElement.setAttribute("data-theme", "dark");
            localStorage.setItem(keyDarkMode, "true");
        } else {
            document.documentElement.classList.remove("dark");
            document.documentElement.setAttribute("data-theme", "light");
            localStorage.setItem(keyDarkMode, "false");
        }
    }

    toggleDarkMode(): void {
        this.isDarkMode = !this.isDarkMode;
        this.applyDarkMode();
    }
}

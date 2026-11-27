import { browser } from "$app/environment";
import { en } from "./en";
import { es, type TranslationKey } from "./es";

export type Locale = "en" | "es";
export type LanguagePreference = "system" | Locale;
export type { TranslationKey };

const dictionaries: Record<Locale, Record<TranslationKey, string>> = { en, es };

export function detectSystemLocale(): Locale {
    if (!browser) {
        return "en";
    }
    return (navigator.language || "").toLowerCase().startsWith("es") ? "es" : "en";
}

class I18nState {
    locale: Locale = $state(detectSystemLocale());
}

export const i18n = new I18nState();

export function applyLanguagePreference(preference: LanguagePreference): void {
    i18n.locale = preference === "system" ? detectSystemLocale() : preference;
    if (browser) {
        document.documentElement.lang = i18n.locale;
    }
}

// Reactive: reading i18n.locale inside templates/deriveds re-renders on language change.
export function t(key: TranslationKey, params?: Record<string, string | number>): string {
    let text = dictionaries[i18n.locale][key] ?? es[key];
    if (params) {
        for (const [name, value] of Object.entries(params)) {
            text = text.replaceAll(`{${name}}`, String(value));
        }
    }
    return text;
}

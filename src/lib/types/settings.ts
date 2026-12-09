import { contextWindowOptions, defaultContextWindow, defaultModelKey } from "$lib/models";
import { z } from "zod";

export const InitProgress = z.object({
    progress: z.number().default(0),
    timeElapsed: z.number().default(0),
    text: z.string().default(""),
});

export type InitProgress = z.infer<typeof InitProgress>;

// Catalog key (see src/lib/models.ts), not a raw web-llm id.
export const defaultModel: string = defaultModelKey;

export const defaultAccentColor: string = "#3a67ee";

// Pre-i18n default prompt. Saved settings holding exactly this text are migrated to ""
// (= "use the default prompt of the active language").
export const legacyDefaultSystemMessageContent: string =
    "Eres Mai, una asistente de inteligencia artificial amigable, creativa y servicial. Estás aquí para ayudar al usuario con cualquier pregunta o tarea, garantizando su privacidad al ejecutarte 100% de forma local.";

export const ThemePreference = z.enum(["system", "light", "dark"]);
export type ThemePreference = z.infer<typeof ThemePreference>;

export const LanguagePreference = z.enum(["system", "en", "es"]);

const ContextWindow = z
    .number()
    .refine((n) => (contextWindowOptions as readonly number[]).includes(n))
    .catch(defaultContextWindow);

export const Settings = z.object({
    // Catalog key; older saves held a web-llm id and are migrated in SettingsState.load.
    selectedModel: z.string().default(defaultModel),
    // The user picked the model; until then the app suggests one for the device (suggestModelForDevice).
    modelChosen: z.boolean().default(false),
    // Requested window in tokens; the engine caps it at the model's maxContext.
    contextWindow: ContextWindow.default(defaultContextWindow),
    // "" means: use the default prompt of the active language (see effectiveSystemPrompt).
    systemMessageContent: z.string().default(""),
    theme: ThemePreference.default("system"),
    language: LanguagePreference.default("system"),
    streamResponses: z.boolean().default(true),
    animationsEnabled: z.boolean().default(true),
    animeModeEnabled: z.boolean().default(false),
    useIndexedDBCache: z.boolean().default(false),
    fontSize: z.string().default("medium"),
    accentColor: z.string().default(defaultAccentColor),
    autoPlayAudio: z.boolean().default(false),
    audioVoice: z.string().default(""),
    audioRate: z.number().default(1.0),
    audioPitch: z.number().default(1.0),
    audioVolume: z.number().default(1.0),
});

export type Settings = z.infer<typeof Settings>;

export const defaultSettings: Settings = {
    selectedModel: defaultModel,
    modelChosen: false,
    contextWindow: defaultContextWindow,
    systemMessageContent: "",
    theme: "system",
    language: "system",
    animationsEnabled: true,
    animeModeEnabled: false,
    streamResponses: true,
    useIndexedDBCache: false,
    fontSize: "medium",
    accentColor: defaultAccentColor,
    autoPlayAudio: false,
    audioVoice: "",
    audioRate: 1.0,
    audioPitch: 1.0,
    audioVolume: 1.0,
};

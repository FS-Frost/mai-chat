import type { ChatMessage, ChatSession } from "$lib/types/chat";
import { t } from "$lib/i18n/index.svelte";

const keyChatHistory: string = "maichat.chatHistory";
const keySessions: string = "maichat.sessions";

// New sessions have an empty title (rendered translated); older ones were saved with this literal.
const legacyUntitledTitle: string = "Nueva conversación";
// Stored title of sessions migrated from the pre-sessions flat history; rendered translated.
const migratedTitle: string = "Conversación migrada";

// Start of every error text describeProcessError produced before errors were flagged.
const legacyErrorPrefixes: string[] = [
    "Error al procesar la solicitud:",
    "El mensaje es demasiado grande para el modelo actual",
    "Se perdió la conexión con la GPU",
];

export function isUntitledSession(title: string): boolean {
    return title === "" || title === legacyUntitledTitle;
}

export function sessionDisplayTitle(title: string): string {
    if (isUntitledSession(title)) return t("sidebar.untitled");
    if (title === migratedTitle) return t("sidebar.migrated");
    return title;
}

// Errors saved before the `error` flag existed are plain assistant messages; flag them so they
// render as error bubbles and stop being sent to the model as context.
function flagLegacyErrors(sessions: ChatSession[]): boolean {
    let changed = false;
    for (const session of sessions) {
        for (const m of session.messages ?? []) {
            if (m.role === "assistant" && !m.error && typeof m.content === "string"
                && legacyErrorPrefixes.some((p) => m.content.startsWith(p))) {
                m.error = true;
                changed = true;
            }
        }
    }
    return changed;
}

export class ChatSessionsState {
    sessions: ChatSession[] = $state([]);
    currentSessionId: string = $state("");
    messages: ChatMessage[] = $state([]);

    saveSessions(): void {
        localStorage.setItem(keySessions, JSON.stringify(this.sessions));
    }

    initNewSession(): void {
        const newId = Date.now().toString();
        const newSession: ChatSession = {
            id: newId,
            title: "",
            createdAt: Date.now(),
            messages: []
        };
        this.sessions = [newSession, ...this.sessions];
        this.currentSessionId = newId;
        this.messages = [];
        this.saveSessions();
    }

    selectSession(id: string): void {
        const session = this.sessions.find(s => s.id === id);
        if (session) {
            this.currentSessionId = id;
            this.messages = session.messages;
        }
    }

    deleteSession(id: string): void {
        this.sessions = this.sessions.filter(s => s.id !== id);
        this.saveSessions();

        if (this.currentSessionId === id) {
            if (this.sessions.length > 0) {
                this.selectSession(this.sessions[0].id);
            } else {
                this.initNewSession();
            }
        }
    }

    loadSessionsAndHistory(): void {
        try {
            const rawSessions = localStorage.getItem(keySessions);
            if (rawSessions) {
                const parsed: ChatSession[] = JSON.parse(rawSessions);
                const migrated = flagLegacyErrors(parsed);
                this.sessions = parsed;
                if (migrated) {
                    this.saveSessions();
                }
                if (this.sessions.length > 0) {
                    this.currentSessionId = this.sessions[0].id;
                    this.messages = this.sessions[0].messages;
                    return;
                }
            }

            // Migration logic for legacy flat history installations:
            const rawLegacyHistory = localStorage.getItem(keyChatHistory);
            if (rawLegacyHistory) {
                const legacyMessages = JSON.parse(rawLegacyHistory);
                if (legacyMessages && legacyMessages.length > 0) {
                    const legacySession: ChatSession = {
                        id: "legacy",
                        title: migratedTitle,
                        createdAt: Date.now(),
                        messages: legacyMessages
                    };
                    this.sessions = [legacySession];
                    this.currentSessionId = "legacy";
                    this.messages = legacyMessages;
                    this.saveSessions();
                    localStorage.removeItem(keyChatHistory); // clean up legacy key
                    return;
                }
            }
        } catch (error) {
            console.error("failed to load sessions", error);
        }

        // Start fresh if empty
        this.initNewSession();
    }

    clearMessages(): void {
        this.messages = [];
        const currentSession = this.sessions.find(s => s.id === this.currentSessionId);
        if (currentSession) {
            currentSession.messages = [];
            this.saveSessions();
        }
    }

    persistMessages(): void {
        const currentSession = this.sessions.find(s => s.id === this.currentSessionId);
        if (currentSession) {
            currentSession.messages = this.messages;
            this.saveSessions();
        }
    }

    autoTitleFromFirstUserMessage(): void {
        const currentSession = this.sessions.find(s => s.id === this.currentSessionId);
        if (currentSession && isUntitledSession(currentSession.title)) {
            const firstUserMsg = this.messages.find(m => m.role === "user");
            if (firstUserMsg) {
                const rawTitle = firstUserMsg.content;
                currentSession.title = rawTitle.length > 30
                    ? rawTitle.substring(0, 30) + "..."
                    : rawTitle;
            }
        }
    }
}

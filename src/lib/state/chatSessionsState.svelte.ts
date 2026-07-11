import type { ChatMessage, ChatSession } from "$lib/types/chat";

const keyChatHistory: string = "maichat.chatHistory";
const keySessions: string = "maichat.sessions";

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
            title: "Nueva conversación",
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
                const parsed = JSON.parse(rawSessions);
                this.sessions = parsed;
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
                        title: "Conversación migrada",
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
        if (currentSession && currentSession.title === "Nueva conversación") {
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

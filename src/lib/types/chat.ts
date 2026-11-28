import { t } from "$lib/i18n/index.svelte";

export interface ChatMessage {
    role: "user" | "assistant" | "system" | "tool";
    content: string;
    // Generation error shown as an error bubble; never sent to the model as context.
    error?: boolean;
    tool_call_id?: string;
    name?: string;
    tool_calls?: any[];
    interactiveForm?: {
        id: string;
        name: "ask_user_checklist" | "ask_user_radio" | "ask_user_text";
        question: string;
        options?: string[];
        placeholder?: string;
        submitted: boolean;
        answer: any;
    };
    // Older turns left out of this request because they no longer fit in the context window.
    // readPercent: share of the files the model could read (fed context that hit the window).
    contextNote?: { dropped: number; readPercent?: number };
    stats?: {
        ttftMs: number;
        tokensPerSec: string;
    };
    ragContext?: {
        files: string[];
        text: string;
    };
    attachments?: {
        name: string;
        text: string;
    }[];
}

export interface ChatSession {
    // Project this conversation belongs to; absent = "No project".
    projectId?: string;
    id: string;
    title: string;
    createdAt: number;
    messages: ChatMessage[];
}

// Tool definitions sent to the model; descriptions follow the active language.
export function getTools() {
    return [
        {
            type: "function",
            function: {
                name: "ask_user_checklist",
                description: t("llm.tool.checklist"),
                parameters: {
                    type: "object",
                    properties: {
                        question: { type: "string", description: t("llm.tool.question") },
                        options: { type: "array", items: { type: "string" }, description: t("llm.tool.checklistOptions") },
                    },
                    required: ["question", "options"],
                },
            },
        },
        {
            type: "function",
            function: {
                name: "ask_user_radio",
                description: t("llm.tool.radio"),
                parameters: {
                    type: "object",
                    properties: {
                        question: { type: "string", description: t("llm.tool.question") },
                        options: { type: "array", items: { type: "string" }, description: t("llm.tool.radioOptions") },
                    },
                    required: ["question", "options"],
                },
            },
        },
        {
            type: "function",
            function: {
                name: "ask_user_text",
                description: t("llm.tool.text"),
                parameters: {
                    type: "object",
                    properties: {
                        question: { type: "string", description: t("llm.tool.question") },
                        placeholder: { type: "string", description: t("llm.tool.placeholder") },
                    },
                    required: ["question"],
                },
            },
        },
    ];
}

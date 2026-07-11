export interface ChatMessage {
    role: "user" | "assistant" | "system" | "tool";
    content: string;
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
    id: string;
    title: string;
    createdAt: number;
    messages: ChatMessage[];
}

export const tools = [
    {
        type: "function",
        function: {
            name: "ask_user_checklist",
            description: "Muestra al usuario una pregunta con múltiples opciones de selección (checklist) donde el usuario puede marcar varias respuestas.",
            parameters: {
                type: "object",
                properties: {
                    question: {
                        type: "string",
                        description: "La pregunta o indicación que se le presentará al usuario."
                    },
                    options: {
                        type: "array",
                        items: {
                            type: "string"
                        },
                        description: "Lista de opciones que el usuario podrá seleccionar."
                    }
                },
                required: ["question", "options"]
            }
        }
    },
    {
        type: "function",
        function: {
            name: "ask_user_radio",
            description: "Muestra al usuario una pregunta con opciones de selección única (radio buttons) donde el usuario debe elegir exactamente una opción.",
            parameters: {
                type: "object",
                properties: {
                    question: {
                        type: "string",
                        description: "La pregunta o indicación que se le presentará al usuario."
                    },
                    options: {
                        type: "array",
                        items: {
                            type: "string"
                        },
                        description: "Lista de opciones disponibles para selección única."
                    }
                },
                required: ["question", "options"]
            }
        }
    },
    {
        type: "function",
        function: {
            name: "ask_user_text",
            description: "Muestra al usuario un campo de texto abierto para que responda a una pregunta con sus propias palabras.",
            parameters: {
                type: "object",
                properties: {
                    question: {
                        type: "string",
                        description: "La pregunta o indicación que se le presentará al usuario."
                    },
                    placeholder: {
                        type: "string",
                        description: "Sugerencia o texto de ejemplo para mostrar en el campo de entrada (opcional)."
                    }
                },
                required: ["question"]
            }
        }
    }
];

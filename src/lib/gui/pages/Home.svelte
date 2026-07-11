<script lang="ts">
    import { models } from "$lib/models";
    import type * as WebLLMType from "@mlc-ai/web-llm";
    import { marked } from "marked";
    import Select from "$lib/gui/components/Select.svelte";
    import { onMount, tick } from "svelte";
    import { browser } from "$app/environment";
    import { z } from "zod";

    function modelSupportsTools(modelId: string): boolean {
        const found = models.find(m => m.id === modelId);
        return found ? !!(found as any).supportsToolCalling : false;
    }

    const InitProgress = z.object({
        progress: z.number().default(0),
        timeElapsed: z.number().default(0),
        text: z.string().default(""),
    });

    type InitProgress = z.infer<typeof InitProgress>;

    const defaultModel: string = "Qwen2.5-0.5B-Instruct-q4f16_1-MLC";

    const defaultAccentColor: string = "#3a67ee";

    const defaultSystemMessageContent: string =
        "Eres Mai, una asistente de inteligencia artificial amigable, creativa y servicial. Estás aquí para ayudar al usuario con cualquier pregunta o tarea, garantizando su privacidad al ejecutarte 100% de forma local.";

    const Settings = z.object({
        lowResources: z.boolean().default(true),
        selectedModel: z.string().default(defaultModel),
        systemMessageContent: z.string().default(defaultSystemMessageContent),
        streamResponses: z.boolean().default(true),
        animationsEnabled: z.boolean().default(true),
        useIndexedDBCache: z.boolean().default(false),
        fontSize: z.string().default("medium"),
        accentColor: z.string().default(defaultAccentColor),
        autoPlayAudio: z.boolean().default(false),
        audioVoice: z.string().default(""),
        audioRate: z.number().default(1.0),
        audioPitch: z.number().default(1.0),
        audioVolume: z.number().default(1.0),
    });

    type Settings = z.infer<typeof Settings>;

    interface ChatMessage {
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
    }

    interface ChatSession {
        id: string;
        title: string;
        createdAt: number;
        messages: ChatMessage[];
    }

    const tools = [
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

    const keySetings: string = "maichat.settings";
    const keyChatHistory: string = "maichat.chatHistory";
    const keySessions: string = "maichat.sessions";

    const defaultSettings: Settings = {
        selectedModel: defaultModel,
        systemMessageContent: defaultSystemMessageContent,
        lowResources: true,
        animationsEnabled: true,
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

    let settings: Settings = {
        lowResources: true,
        selectedModel: "",
        streamResponses: true,
        systemMessageContent: "",
        animationsEnabled: true,
        useIndexedDBCache: false,
        fontSize: "medium",
        accentColor: defaultAccentColor,
        autoPlayAudio: false,
        audioVoice: "",
        audioRate: 1.0,
        audioPitch: 1.0,
        audioVolume: 1.0,
    };

    let settingsVisible: boolean = false;
    let isDarkMode: boolean = false;
    let loadedModel: string = "";
    let downloadProgress: number = 0;
    let inputPromt: HTMLTextAreaElement;
    let pivot: HTMLElement;
    let webllm: typeof WebLLMType;
    let engine: WebLLMType.MLCEngine;
    let loadingModel: boolean = false;
    let infoMessage: string = "";
    let errorMessage: string = "";
    let promt: string = "";
    let writtingResponse: boolean = false;
    let thinking: boolean = false;
    let thinkingMessage: string = "";
    let thinkingMessageDots: number = 3;
    
    let messages: ChatMessage[] = [];
    let sessions: ChatSession[] = [];
    let currentSessionId: string = "";
    let sidebarOpen: boolean = false;
    let activeSettingsTab: "appearance" | "model" | "audio" | "rag" = "appearance";

    // Native File System Access RAG states
    let folderHandle: any = null;
    let indexedFiles: { name: string; handle?: any; fileObj?: File; relativePath: string; selected: boolean }[] = [];
    let isScanningFolder: boolean = false;
    let isDragging: boolean = false;

    // Speech Voice Dictation & Reading states
    let isRecordingVoz: boolean = false;
    let recognition: any = null;
    let speakingMessageIndex: number | null = null;
    let copiedMessageIndex: number | null = null;
    let stopStreaming: boolean = false;
    let historyIndex: number = -1;

    // Custom Modal Confirm / Alert states
    let customModalVisible: boolean = false;
    let customModalTitle: string = "Confirmación";
    let customModalMessage: string = "";
    let customModalType: "confirm" | "alert" = "confirm";
    let customModalResolve: ((val: boolean) => void) | null = null;

    function showModal(message: string, type: "confirm" | "alert" = "confirm", title?: string): Promise<boolean> {
        return new Promise((resolve) => {
            customModalMessage = message;
            customModalType = type;
            customModalTitle = title || (type === "confirm" ? "Confirmación" : "Aviso");
            customModalVisible = true;
            customModalResolve = resolve;
        });
    }

    function handleModalConfirm(): void {
        customModalVisible = false;
        if (customModalResolve) {
            customModalResolve(true);
            customModalResolve = null;
        }
    }

    function handleModalCancel(): void {
        customModalVisible = false;
        if (customModalResolve) {
            customModalResolve(false);
            customModalResolve = null;
        }
    }

    const suggestions = [
        { 
            title: "Computación cuántica", 
            desc: "Conceptos de cúbits y superposición explicados de forma sencilla.", 
            prompt: "Explica la computación cuántica de forma sencilla para un niño de 10 años." 
        },
        { 
            title: "Ejemplo Svelte 5", 
            desc: "Componente simple de contador usando Svelte Runes.", 
            prompt: "Muestra un ejemplo de componente de contador simple en Svelte 5 utilizando las nuevas Svelte Runes ($state, etc.)." 
        },
        { 
            title: "IA en el navegador", 
            desc: "Cómo funciona la ejecución local mediante WebGPU.", 
            prompt: "Explícame cómo funciona la ejecución local de modelos de lenguaje en el navegador con WebGPU y MLC Web-LLM." 
        },
        { 
            title: "Asistente de productividad", 
            desc: "Consejos para organizar tareas y prioridades diarias.", 
            prompt: "Dame 3 consejos de productividad prácticos y realistas para organizar mi día de trabajo y evitar la procrastinación." 
        }
    ];

    let showOnlyToolCallingModels: boolean = false;

    $: filteredModels = (() => {
        let list = settings.lowResources
            ? models.filter((x) => x.lowResourcesRequired)
            : models;
        if (showOnlyToolCallingModels) {
            list = list.filter((x) => (x as any).supportsToolCalling);
        }
        return list;
    })();

    $: if (browser && !settingsVisible && speakingMessageIndex === -1) {
        window.speechSynthesis.cancel();
        speakingMessageIndex = null;
    }

    $: if (browser && settings.accentColor) {
        applyAccentColor(settings.accentColor);
    }

    function applyDefaultSettings(): void {
        settings = structuredClone(defaultSettings);
    }

    function sizeToString(sizeInMB: number): string {
        if (sizeInMB < 1000) {
            return `${sizeInMB.toFixed(1)} MB`;
        }

        const sizeInGB = sizeInMB / 1024;
        return `${sizeInGB.toFixed(1)} GB`;
    }

    function getContrastTextColor(hex: string): string {
        const clean = hex.replace("#", "");
        const r = parseInt(clean.substring(0, 2), 16) / 255;
        const g = parseInt(clean.substring(2, 4), 16) / 255;
        const b = parseInt(clean.substring(4, 6), 16) / 255;
        const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        return luminance > 0.5 ? "#0b1120" : "#ffffff";
    }

    function applyAccentColor(hex: string): void {
        if (!browser) {
            return;
        }

        document.documentElement.style.setProperty("--color-primary", hex);
        document.documentElement.style.setProperty("--color-primary-content", getContrastTextColor(hex));
    }

    function handleSelectedModelUpdated(): void {
        console.log(`Model: ${settings.selectedModel}`);
        errorMessage = "";
        infoMessage =
            "El próximo mensaje cargará el modelo seleccionado. El historial se mantendrá.";
    }

    // Sessions History Management
    function saveSessions(): void {
        localStorage.setItem(keySessions, JSON.stringify(sessions));
    }

    function initNewSession(): void {
        const newId = Date.now().toString();
        const newSession: ChatSession = {
            id: newId,
            title: "Nueva conversación",
            createdAt: Date.now(),
            messages: []
        };
        sessions = [newSession, ...sessions];
        currentSessionId = newId;
        messages = [];
        saveSessions();
    }

    function selectSession(id: string): void {
        const session = sessions.find(s => s.id === id);
        if (session) {
            currentSessionId = id;
            messages = session.messages;
            // Stop voice if speaking
            if (browser) window.speechSynthesis.cancel();
            speakingMessageIndex = null;
        }
    }

    async function deleteSession(id: string): Promise<void> {
        const confirmed = await showModal("¿Deseas eliminar esta conversación de tu historial?", "confirm", "Eliminar conversación");
        if (!confirmed) return;

        sessions = sessions.filter(s => s.id !== id);
        saveSessions();

        if (currentSessionId === id) {
            if (sessions.length > 0) {
                selectSession(sessions[0].id);
            } else {
                initNewSession();
            }
        }
    }

    function loadSessionsAndHistory(): void {
        try {
            const rawSessions = localStorage.getItem(keySessions);
            if (rawSessions) {
                const parsed = JSON.parse(rawSessions);
                sessions = parsed;
                if (sessions.length > 0) {
                    currentSessionId = sessions[0].id;
                    messages = sessions[0].messages;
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
                    sessions = [legacySession];
                    currentSessionId = "legacy";
                    messages = legacyMessages;
                    saveSessions();
                    localStorage.removeItem(keyChatHistory); // clean up legacy key
                    return;
                }
            }
        } catch (error) {
            console.error("failed to load sessions", error);
        }
        
        // Start fresh if empty
        initNewSession();
    }

    // Local Directory RAG indexation
    async function selectLocalFolder() {
        if (!browser) return;
        try {
            folderHandle = await (window as any).showDirectoryPicker();
            isScanningFolder = true;
            indexedFiles = [];
            await scanDirectory(folderHandle, "");
            isScanningFolder = false;
        } catch (err) {
            console.error("Error al seleccionar carpeta", err);
            isScanningFolder = false;
        }
    }

    async function scanDirectory(dirHandle: any, currentPath: string) {
        for await (const entry of dirHandle.values()) {
            const relativePath = currentPath ? `${currentPath}/${entry.name}` : entry.name;
            
            if (entry.kind === "directory") {
                if (["node_modules", ".git", "build", "dist", ".svelte-kit", "static"].includes(entry.name)) {
                    continue;
                }
                await scanDirectory(entry, relativePath);
            } else if (entry.kind === "file") {
                const ext = entry.name.split(".").pop()?.toLowerCase();
                if (ext && ["txt", "md", "js", "ts", "svelte", "html", "css", "py", "go", "json", "rs", "cpp", "c", "h"].includes(ext)) {
                    indexedFiles = [...indexedFiles, {
                        name: entry.name,
                        handle: entry,
                        relativePath,
                        selected: false
                    }];
                }
            }
        }
    }

    async function traverseFileTree(entry: any, path: string): Promise<void> {
        if (entry.isFile) {
            const file = await new Promise<File>((resolve, reject) => {
                entry.file(resolve, reject);
            });
            const ext = file.name.split(".").pop()?.toLowerCase();
            if (ext && ["txt", "md", "js", "ts", "svelte", "html", "css", "py", "go", "json", "rs", "cpp", "c", "h"].includes(ext)) {
                const relativePath = path ? `${path}/${file.name}` : file.name;
                if (!indexedFiles.some(f => f.relativePath === relativePath)) {
                    indexedFiles = [...indexedFiles, {
                        name: file.name,
                        fileObj: file,
                        relativePath,
                        selected: true
                    }];
                }
            }
        } else if (entry.isDirectory) {
            if (["node_modules", ".git", "build", "dist", ".svelte-kit", "static"].includes(entry.name)) {
                return;
            }
            const dirReader = entry.createReader();
            const readAllEntries = async (): Promise<any[]> => {
                let allEntries: any[] = [];
                let results = await new Promise<any[]>((resolve, reject) => {
                    dirReader.readEntries(resolve, reject);
                });
                while (results.length > 0) {
                    allEntries = allEntries.concat(results);
                    results = await new Promise<any[]>((resolve, reject) => {
                        dirReader.readEntries(resolve, reject);
                    });
                }
                return allEntries;
            };

            try {
                const entries = await readAllEntries();
                const newPath = path ? `${path}/${entry.name}` : entry.name;
                for (const childEntry of entries) {
                    await traverseFileTree(childEntry, newPath);
                }
            } catch (err) {
                console.error("Error al leer entradas del directorio", err);
            }
        }
    }

    async function handleDrop(e: DragEvent): Promise<void> {
        e.preventDefault();
        isDragging = false;
        if (!e.dataTransfer || !e.dataTransfer.items) return;
        
        isScanningFolder = true;
        const items = Array.from(e.dataTransfer.items);
        
        for (const item of items) {
            if (item.kind === "file") {
                const entry = item.webkitGetAsEntry();
                if (entry) {
                    await traverseFileTree(entry, "");
                }
            }
        }
        isScanningFolder = false;
    }

    function handleFileInputChange(e: Event): void {
        const input = e.target as HTMLInputElement;
        if (!input.files) return;
        const files = Array.from(input.files);
        for (const file of files) {
            const ext = file.name.split(".").pop()?.toLowerCase();
            if (ext && ["txt", "md", "js", "ts", "svelte", "html", "css", "py", "go", "json", "rs", "cpp", "c", "h"].includes(ext)) {
                const relativePath = file.name;
                if (!indexedFiles.some(f => f.relativePath === relativePath)) {
                    indexedFiles = [...indexedFiles, {
                        name: file.name,
                        fileObj: file,
                        relativePath,
                        selected: true
                    }];
                }
            }
        }
        input.value = "";
    }

    function removeIndexedFile(relativePath: string): void {
        indexedFiles = indexedFiles.filter(f => f.relativePath !== relativePath);
    }

    // Speech Audio STT & TTS Handlers
    async function toggleVoiceRecording(): Promise<void> {
        if (!browser) return;
        const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
        if (!SpeechRecognition) {
            await showModal("El reconocimiento de voz no está soportado en este navegador.", "alert", "Función no disponible");
            return;
        }

        if (isRecordingVoz) {
            recognition?.stop();
            isRecordingVoz = false;
            return;
        }

        try {
            recognition = new SpeechRecognition();
            recognition.lang = "es-ES";
            recognition.continuous = false;
            recognition.interimResults = false;

            recognition.onstart = () => {
                isRecordingVoz = true;
            };

            recognition.onresult = (event: any) => {
                const text = event.results[0][0].transcript;
                promt = (promt ? promt + " " : "") + text;
            };

            recognition.onerror = (event: any) => {
                console.error("Speech recognition error", event.error);
                isRecordingVoz = false;
            };

            recognition.onend = () => {
                isRecordingVoz = false;
            };

            recognition.start();
        } catch (err) {
            console.error("Speech recognition start failed", err);
            isRecordingVoz = false;
        }
    }

    function speakText(text: string, index: number): void {
        if (!browser) return;
        
        if (speakingMessageIndex === index) {
            window.speechSynthesis.cancel();
            speakingMessageIndex = null;
            return;
        }

        window.speechSynthesis.cancel();
        
        const cleanText = text.replace(/<[^>]*>/g, "");
        const utterance = new SpeechSynthesisUtterance(cleanText);
        
        if (settings.audioVoice) {
            const voice = availableVoices.find(v => v.name === settings.audioVoice);
            if (voice) {
                utterance.voice = voice;
            } else {
                utterance.lang = "es-ES";
            }
        } else {
            utterance.lang = "es-ES";
        }
        
        utterance.rate = settings.audioRate ?? 1.0;
        utterance.pitch = settings.audioPitch ?? 1.0;
        utterance.volume = settings.audioVolume ?? 1.0;
        
        utterance.onend = () => {
            speakingMessageIndex = null;
        };
        
        utterance.onerror = () => {
            speakingMessageIndex = null;
        };

        speakingMessageIndex = index;
        window.speechSynthesis.speak(utterance);
    }

    function toggleAutoPlayAudio(): void {
        settings.autoPlayAudio = !settings.autoPlayAudio;
        settings = settings;
        localStorage.setItem(keySetings, JSON.stringify(settings));
    }

    function cycleFontSize(): void {
        if (settings.fontSize === "small") {
            settings.fontSize = "medium";
        } else if (settings.fontSize === "medium") {
            settings.fontSize = "large";
        } else {
            settings.fontSize = "small";
        }
        settings = settings;
        localStorage.setItem(keySetings, JSON.stringify(settings));
    }

    async function copyToClipboard(text: string, index: number): Promise<void> {
        if (!browser) return;
        try {
            const tempDiv = document.createElement("div");
            tempDiv.innerHTML = text;
            const cleanText = tempDiv.textContent || tempDiv.innerText || text;
            
            await navigator.clipboard.writeText(cleanText);
            copiedMessageIndex = index;
            setTimeout(() => {
                if (copiedMessageIndex === index) {
                    copiedMessageIndex = null;
                }
            }, 2000);
        } catch (err) {
            console.error("Error al copiar texto: ", err);
        }
    }

    async function loadModel(): Promise<void> {
        try {
            console.log(`Model: ${settings.selectedModel}`);
            if (settings.selectedModel === loadedModel) {
                console.log("Model already loaded");
                return;
            }

            if (!webllm) {
                webllm = await import("@mlc-ai/web-llm");
            }

            loadingModel = true;
            downloadProgress = 0;

            const initProgressCallback = (maybeInitProgress: unknown) => {
                console.log(maybeInitProgress);
                const parseResult = InitProgress.safeParse(maybeInitProgress);
                if (parseResult.error) {
                    console.error("failed to parse init progress", {
                        initProgress: maybeInitProgress,
                        parseResult,
                    });
                    return;
                }

                infoMessage = parseResult.data.text.replace(
                    ": 0MB loaded. 0% completed, 0 secs elapsed.",
                    "",
                );

                downloadProgress = Math.round(parseResult.data.progress * 100);
            };

            infoMessage = `Cargando ${settings.selectedModel}...`;
            const mlConfig = webllm.prebuiltAppConfig as any;
            mlConfig.useIndexedDBCache = settings.useIndexedDBCache;
            engine = await webllm.CreateMLCEngine(settings.selectedModel, {
                appConfig: mlConfig,
                initProgressCallback,
            });

            infoMessage = "";
            downloadProgress = 0;
            loadingModel = false;
            loadedModel = settings.selectedModel;
            await tick();
            inputPromt.focus();

            setInterval(() => {
                if (!thinking) {
                    thinkingMessageDots = 0;
                    return;
                }

                pivot.scrollIntoView({
                    behavior: "smooth",
                });

                thinkingMessage = "Pensando";
                for (let i = 1; i <= thinkingMessageDots; i++) {
                    thinkingMessage += ".";
                }

                thinkingMessageDots++;
                if (thinkingMessageDots > 3) {
                    thinkingMessageDots = 1;
                }
            }, 500);
        } catch (error) {
            const msg = `Error al iniciar el modelo: ${error}`;
            console.error(msg, error);
            errorMessage = msg;
        }
    }

    function handlePromtKeyDown(e: KeyboardEvent): void {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            processPromt();
            return;
        }

        const userMsgs = messages
            .filter((m) => m.role === "user")
            .map((m) => m.content as string);

        if (e.key === "ArrowUp") {
            if (userMsgs.length > 0) {
                e.preventDefault();
                if (historyIndex === -1) {
                    historyIndex = userMsgs.length - 1;
                } else if (historyIndex > 0) {
                    historyIndex--;
                }
                promt = userMsgs[historyIndex];
                tick().then(() => {
                    inputPromt.selectionStart = inputPromt.selectionEnd =
                        promt.length;
                });
            }
        } else if (e.key === "ArrowDown") {
            if (historyIndex !== -1) {
                e.preventDefault();
                if (historyIndex < userMsgs.length - 1) {
                    historyIndex++;
                    promt = userMsgs[historyIndex];
                } else {
                    historyIndex = -1;
                    promt = "";
                }
                tick().then(() => {
                    inputPromt.selectionStart = inputPromt.selectionEnd =
                        promt.length;
                });
            }
        }
    }

    async function handleFullResponse(
        messagesToProcess: WebLLMType.ChatCompletionMessageParam[],
        onToolCallsCaptured?: (tcs: any[]) => void
    ): Promise<string> {
        const useTools = modelSupportsTools(settings.selectedModel);
        const reply = await engine.chat.completions.create({
            stream: false,
            messages: messagesToProcess,
            ...(useTools ? { tools: tools as any } : {}),
        });

        if (reply.choices.length === 0) {
            return "";
        }

        const choice = reply.choices[0];
        if (choice.message.tool_calls && choice.message.tool_calls.length > 0) {
            if (onToolCallsCaptured) {
                onToolCallsCaptured(choice.message.tool_calls);
            }
        }

        return reply.choices[0].message.content ?? "";
    }

    async function handleChunksResponse(
        messagesToProcess: WebLLMType.ChatCompletionMessageParam[],
        onToolCallsCaptured?: (tcs: any[]) => void
    ): Promise<string> {
        const startTime = performance.now();
        let firstTokenTime: number | null = null;
        let tokenCount = 0;

        const useTools = modelSupportsTools(settings.selectedModel);
        const chunks = await engine.chat.completions.create({
            messages: messagesToProcess,
            temperature: 0.7,
            stream: true,
            ...(useTools ? { tools: tools as any } : {}),
        });

        writtingResponse = true;
        let fullReplyContent = "";
        let accumulatedToolCalls: any[] = [];

        for await (const chunk of chunks) {
            if (stopStreaming) {
                break;
            }

            const text = chunk.choices[0].delta.content ?? "";
            messages[messages.length - 1].content += text;
            fullReplyContent += text;
            
            const chunkToolCalls = chunk.choices[0].delta.tool_calls;
            if (chunkToolCalls) {
                for (const tc of chunkToolCalls) {
                    if (!accumulatedToolCalls[tc.index]) {
                        accumulatedToolCalls[tc.index] = {
                            id: tc.id || "",
                            type: tc.type || "function",
                            function: {
                                name: tc.function?.name || "",
                                arguments: tc.function?.arguments || ""
                            }
                        };
                    } else {
                        if (tc.id) accumulatedToolCalls[tc.index].id = tc.id;
                        if (tc.function?.name) accumulatedToolCalls[tc.index].function.name += tc.function.name;
                        if (tc.function?.arguments) accumulatedToolCalls[tc.index].function.arguments += tc.function.arguments;
                    }
                }
            }

            if (text) {
                tokenCount++;
                if (firstTokenTime === null) {
                    firstTokenTime = performance.now();
                }
            }

            await tick();
            pivot.scrollIntoView({ behavior: "smooth" });
        }

        const endTime = performance.now();
        const totalTimeSec = (endTime - startTime) / 1000;
        const ttftMs = firstTokenTime ? Math.round(firstTokenTime - startTime) : 0;
        const tokensPerSec = totalTimeSec > 0 ? (tokenCount / totalTimeSec).toFixed(1) : "0.0";

        // Save real-time performance statistics to Assistant message
        messages[messages.length - 1].stats = {
            ttftMs,
            tokensPerSec
        };

        const activeToolCalls = accumulatedToolCalls.filter(Boolean);
        if (activeToolCalls.length > 0 && onToolCallsCaptured) {
            onToolCallsCaptured(activeToolCalls);
        }

        return fullReplyContent;
    }

    async function processPromt(): Promise<void> {
        if (promt.trim().length === 0) return;
        
        await loadModel();
        thinking = true;
        stopStreaming = false;

        try {
            // Read selected local text files for RAG injection
            let contextText = "";
            for (const file of indexedFiles) {
                if (file.selected) {
                    try {
                        let text = "";
                        if (file.fileObj) {
                            text = await file.fileObj.text();
                        } else if (file.handle) {
                            const fileData = await file.handle.getFile();
                            text = await fileData.text();
                        }
                        contextText += `\n--- ARCHIVO: ${file.relativePath} ---\n${text}\n`;
                    } catch (fileErr) {
                        console.error(`Error reading ${file.relativePath}`, fileErr);
                    }
                }
            }

            const systemMessageContentWithContext = contextText
                ? `${settings.systemMessageContent}\n\n[CONTEXTO LOCAL COMPARTIDO POR EL USUARIO]\nUsa la siguiente información de los archivos locales del usuario para responder su consulta de forma offline y privada:\n${contextText}\n`
                : settings.systemMessageContent;

            const userMessage: ChatMessage = {
                role: "user",
                content: promt,
            };

            const messagesToProcess: WebLLMType.ChatCompletionMessageParam[] = [
                { role: "system", content: systemMessageContentWithContext },
                ...messages.map(m => {
                    if (m.role === "tool") {
                        return {
                            role: "tool",
                            tool_call_id: m.tool_call_id,
                            name: m.name,
                            content: m.content
                        } as WebLLMType.ChatCompletionMessageParam;
                    } else if (m.role === "assistant" && m.tool_calls) {
                        return {
                            role: "assistant",
                            content: m.content || null,
                            tool_calls: m.tool_calls
                        } as WebLLMType.ChatCompletionMessageParam;
                    } else {
                        return {
                            role: m.role,
                            content: m.content
                        } as WebLLMType.ChatCompletionMessageParam;
                    }
                }),
                { role: "user", content: userMessage.content },
            ];

            promt = "";

            messages = [
                ...messages,
                userMessage,
                {
                    role: "assistant",
                    content: "",
                },
            ];

            await tick();
            pivot.scrollIntoView({ behavior: "smooth" });

            let capturedToolCalls: any[] = [];
            const onToolCallsCaptured = (tcs: any[]) => {
                capturedToolCalls = tcs;
            };

            const handler = settings.streamResponses
                ? (msgs: any[]) => handleChunksResponse(msgs, onToolCallsCaptured)
                : (msgs: any[]) => handleFullResponse(msgs, onToolCallsCaptured);

            const fullReplyContent = await handler(messagesToProcess);
            const parsedReplyContent = fullReplyContent ? await marked.parse(fullReplyContent) : "";
            console.log(parsedReplyContent);

            messages[messages.length - 1].content = parsedReplyContent;
            
            if (capturedToolCalls.length > 0) {
                const toolCall = capturedToolCalls[0];
                try {
                    const args = typeof toolCall.function.arguments === "string" 
                        ? JSON.parse(toolCall.function.arguments) 
                        : toolCall.function.arguments;
                    
                    const formName = toolCall.function.name;
                    messages[messages.length - 1].tool_calls = capturedToolCalls;
                    messages[messages.length - 1].interactiveForm = {
                        id: toolCall.id,
                        name: formName,
                        question: args.question || "Pregunta:",
                        options: args.options || [],
                        placeholder: args.placeholder || "",
                        submitted: false,
                        answer: formName === "ask_user_checklist" ? [] : ""
                    };
                } catch (e) {
                    console.error("Failed to parse tool call arguments", e);
                }
            }

            promt = "";
            writtingResponse = false;

            if (settings.autoPlayAudio && fullReplyContent) {
                speakText(fullReplyContent, messages.length - 1);
            }
            
            // Save inside current session
            const currentSession = sessions.find(s => s.id === currentSessionId);
            if (currentSession) {
                currentSession.messages = messages;
                
                // Auto-generate title based on first query
                if (currentSession.title === "Nueva conversación") {
                    const firstUserMsg = messages.find(m => m.role === "user");
                    if (firstUserMsg) {
                        const rawTitle = firstUserMsg.content;
                        currentSession.title = rawTitle.length > 30 
                            ? rawTitle.substring(0, 30) + "..." 
                            : rawTitle;
                    }
                }
                saveSessions();
            }
        } catch (error) {
            const msg = `Error al procesar la solicitud: <${promt}>`;
            console.error(msg, error);
            messages = [
                ...messages,
                {
                    role: "assistant",
                    content: msg,
                },
            ];
        }

        if (inputPromt) {
            inputPromt.focus();
        }
        thinking = false;
        writtingResponse = false;
        stopStreaming = false;
        historyIndex = -1;
    }

    async function continueGenerationAfterTool(): Promise<void> {
        await loadModel();
        thinking = true;
        stopStreaming = false;

        try {
            const systemMessageContentWithContext = settings.systemMessageContent;

            const messagesToProcess: WebLLMType.ChatCompletionMessageParam[] = [
                { role: "system", content: systemMessageContentWithContext },
                ...messages.map(m => {
                    if (m.role === "tool") {
                        return {
                            role: "tool",
                            tool_call_id: m.tool_call_id,
                            name: m.name,
                            content: m.content
                        } as WebLLMType.ChatCompletionMessageParam;
                    } else if (m.role === "assistant" && m.tool_calls) {
                        return {
                            role: "assistant",
                            content: m.content || null,
                            tool_calls: m.tool_calls
                        } as WebLLMType.ChatCompletionMessageParam;
                    } else {
                        return {
                            role: m.role,
                            content: m.content
                        } as WebLLMType.ChatCompletionMessageParam;
                    }
                })
            ];

            messages = [
                ...messages,
                {
                    role: "assistant",
                    content: "",
                },
            ];

            await tick();
            pivot.scrollIntoView({ behavior: "smooth" });

            let capturedToolCalls: any[] = [];
            const onToolCallsCaptured = (tcs: any[]) => {
                capturedToolCalls = tcs;
            };

            const handler = settings.streamResponses
                ? (msgs: any[]) => handleChunksResponse(msgs, onToolCallsCaptured)
                : (msgs: any[]) => handleFullResponse(msgs, onToolCallsCaptured);

            const fullReplyContent = await handler(messagesToProcess);
            const parsedReplyContent = fullReplyContent ? await marked.parse(fullReplyContent) : "";
            
            messages[messages.length - 1].content = parsedReplyContent;
            
            if (capturedToolCalls.length > 0) {
                const toolCall = capturedToolCalls[0];
                try {
                    const args = typeof toolCall.function.arguments === "string" 
                        ? JSON.parse(toolCall.function.arguments) 
                        : toolCall.function.arguments;
                    
                    const formName = toolCall.function.name;
                    messages[messages.length - 1].tool_calls = capturedToolCalls;
                    messages[messages.length - 1].interactiveForm = {
                        id: toolCall.id,
                        name: formName,
                        question: args.question || "Pregunta:",
                        options: args.options || [],
                        placeholder: args.placeholder || "",
                        submitted: false,
                        answer: formName === "ask_user_checklist" ? [] : ""
                    };
                } catch (e) {
                    console.error("Failed to parse tool call arguments", e);
                }
            }

            promt = "";
            writtingResponse = false;

            if (settings.autoPlayAudio && fullReplyContent) {
                speakText(fullReplyContent, messages.length - 1);
            }
            
            // Save inside current session
            const currentSession = sessions.find(s => s.id === currentSessionId);
            if (currentSession) {
                currentSession.messages = messages;
                saveSessions();
            }
        } catch (error) {
            const msg = `Error al continuar la conversación tras la respuesta de la herramienta.`;
            console.error(msg, error);
            messages = [
                ...messages,
                {
                    role: "assistant",
                    content: msg,
                },
            ];
        }

        if (inputPromt) {
            inputPromt.focus();
        }
        thinking = false;
        writtingResponse = false;
        stopStreaming = false;
        historyIndex = -1;
    }

    async function submitToolResponse(msgIndex: number): Promise<void> {
        const msg = messages[msgIndex];
        if (!msg || !msg.interactiveForm) return;

        msg.interactiveForm.submitted = true;
        messages = messages;

        let payload = msg.interactiveForm.name === "ask_user_text" 
            ? { answer: msg.interactiveForm.answer } 
            : { selected: msg.interactiveForm.answer };

        const toolMessage: ChatMessage = {
            role: "tool",
            tool_call_id: msg.interactiveForm.id,
            name: msg.interactiveForm.name,
            content: JSON.stringify(payload)
        };

        messages = [...messages, toolMessage];
        
        // Save inside current session
        const currentSession = sessions.find(s => s.id === currentSessionId);
        if (currentSession) {
            currentSession.messages = messages;
            saveSessions();
        }

        await continueGenerationAfterTool();
    }

    function handleChecklistChange(msgIndex: number, option: string, checked: boolean): void {
        const msg = messages[msgIndex];
        if (msg && msg.interactiveForm) {
            let current = Array.isArray(msg.interactiveForm.answer) ? msg.interactiveForm.answer : [];
            if (checked) {
                if (!current.includes(option)) {
                    msg.interactiveForm.answer = [...current, option];
                }
            } else {
                msg.interactiveForm.answer = current.filter((item: string) => item !== option);
            }
            messages = messages;
        }
    }

    function handleRadioChange(msgIndex: number, option: string): void {
        const msg = messages[msgIndex];
        if (msg && msg.interactiveForm) {
            msg.interactiveForm.answer = option;
            messages = messages;
        }
    }

    function stopResponse(): void {
        console.log("Stopping response...");
        stopStreaming = true;
        engine?.interruptGenerate();
    }

    function saveSettings(): void {
        localStorage.setItem(keySetings, JSON.stringify(settings));
        settingsVisible = false;
    }

    function loadSettings(): void {
        try {
            const rawSettings = localStorage.getItem(keySetings) ?? "{}";
            const maybeSettings = JSON.parse(rawSettings);
            const parseResult = Settings.safeParse(maybeSettings);
            if (parseResult.success) {
                settings = parseResult.data;
                console.log("settings loaded", settings);
                return;
            }
        } catch (error) {
            console.error("failed to load settings", error);
        }

        applyDefaultSettings();
    }

    async function clearChatHistory(): Promise<void> {
        const confirmed = await showModal(
            "¿Deseas vaciar el historial de esta conversación?",
            "confirm",
            "Vaciar historial"
        );

        if (!confirmed) {
            return;
        }

        messages = [];
        const currentSession = sessions.find(s => s.id === currentSessionId);
        if (currentSession) {
            currentSession.messages = [];
            saveSessions();
        }
    }

    async function clearAllData(): Promise<void> {
        const confirmed = await showModal(
            "¿Confirmas el borrado de todos los datos (caché del modelo, historial y ajustes)?",
            "confirm",
            "Restablecer aplicación"
        );

        if (!confirmed) {
            return;
        }

        try {
            localStorage.clear();
            sessionStorage.clear();

            if (typeof caches !== "undefined") {
                const keys = await caches.keys();
                await Promise.all(keys.map((key) => caches.delete(key)));
            }

            if (typeof indexedDB !== "undefined" && indexedDB.databases) {
                const dbs = await indexedDB.databases();
                for (const db of dbs) {
                    if (db.name) {
                        indexedDB.deleteDatabase(db.name);
                    }
                }
            }

            window.location.assign(window.location.origin);
        } catch (error) {
            console.error("Failed to clear data:", error);
            await showModal(
                "Ocurrió un error al limpiar los datos locales.",
                "alert",
                "Error"
            );
        }
    }

    function applyDarkMode(): void {
        if (browser) {
            if (isDarkMode) {
                document.documentElement.classList.add("dark");
                document.documentElement.setAttribute("data-theme", "dark");
                localStorage.setItem("maichat.darkMode", "true");
            } else {
                document.documentElement.classList.remove("dark");
                document.documentElement.setAttribute("data-theme", "light");
                localStorage.setItem("maichat.darkMode", "false");
            }
        }
    }

    function toggleDarkMode(): void {
        isDarkMode = !isDarkMode;
        applyDarkMode();
    }

    let availableVoices: SpeechSynthesisVoice[] = [];
    let selectedLanguageFilter: string = "es";
    let selectedCountryFilter: string = "all";
    let isLanguageInitialized = false;

    const PREFERRED_DEFAULT_VOICE = "Microsoft Catalina Online (Natural) - Spanish (Chile) (es-CL)";

    function loadVoices(): void {
        if (!browser) return;
        if (typeof window.speechSynthesis !== "undefined") {
            availableVoices = window.speechSynthesis.getVoices();
            if (availableVoices.length > 0 && !isLanguageInitialized) {
                if (settings.audioVoice) {
                    const savedVoice = availableVoices.find(v => v.name === settings.audioVoice);
                    if (savedVoice) {
                        selectedLanguageFilter = savedVoice.lang.split('-')[0].toLowerCase();
                        const parts = savedVoice.lang.split('-');
                        selectedCountryFilter = parts[1] ? parts[1].toUpperCase() : "all";
                        isLanguageInitialized = true;
                    }
                }
                
                if (!isLanguageInitialized) {
                    let preferredVoice = availableVoices.find(v => v.name === PREFERRED_DEFAULT_VOICE);
                    
                    if (!preferredVoice) {
                        preferredVoice = availableVoices.find(v => 
                            v.lang.toLowerCase().replace('_', '-').startsWith("es-cl") && 
                            v.name.toLowerCase().includes("catalina")
                        );
                    }

                    if (!preferredVoice) {
                        preferredVoice = availableVoices.find(v => 
                            v.lang.toLowerCase().replace('_', '-').startsWith("es-cl")
                        );
                    }

                    if (preferredVoice) {
                        settings.audioVoice = preferredVoice.name;
                        selectedLanguageFilter = "es";
                        selectedCountryFilter = "CL";
                        isLanguageInitialized = true;
                        settings = settings; // Trigger Svelte reactivity
                    }
                }

                if (!isLanguageInitialized) {
                    const hasSpanish = availableVoices.some(v => v.lang.split('-')[0].toLowerCase() === "es");
                    if (hasSpanish) {
                        selectedLanguageFilter = "es";
                        selectedCountryFilter = "all";
                    } else {
                        selectedLanguageFilter = "all";
                        selectedCountryFilter = "all";
                    }
                    isLanguageInitialized = true;
                    settings = settings; // Trigger Svelte reactivity
                }
            }
        }
    }

    $: uniqueLanguages = (() => {
        const langs = new Set<string>();
        for (const voice of availableVoices) {
            const code = voice.lang.split('-')[0].toLowerCase();
            langs.add(code);
        }
        return Array.from(langs).map(code => {
            let label = code.toUpperCase();
            if (browser) {
                try {
                    const displayNames = new Intl.DisplayNames(['es'], { type: 'language' });
                    const name = displayNames.of(code);
                    if (name) {
                        label = name.charAt(0).toUpperCase() + name.slice(1);
                    }
                } catch (e) {
                    const fallbacks: Record<string, string> = {
                        es: "Español",
                        en: "Inglés",
                        fr: "Francés",
                        de: "Alemán",
                        it: "Italiano",
                        pt: "Portugués",
                        zh: "Chino",
                        ja: "Japonés",
                        ru: "Ruso",
                        ko: "Coreano"
                    };
                    if (fallbacks[code]) {
                        label = fallbacks[code];
                    }
                }
            }
            return { code, label };
        }).sort((a, b) => a.label.localeCompare(b.label));
    })();

    $: uniqueCountries = (() => {
        if (!selectedLanguageFilter || selectedLanguageFilter === "all") {
            return [];
        }
        const countries = new Set<string>();
        for (const voice of availableVoices) {
            const parts = voice.lang.split('-');
            const langCode = parts[0].toLowerCase();
            if (langCode === selectedLanguageFilter && parts[1]) {
                countries.add(parts[1].toUpperCase());
            }
        }
        return Array.from(countries).map(code => {
            let label = code;
            if (browser) {
                try {
                    const displayNames = new Intl.DisplayNames(['es'], { type: 'region' });
                    const name = displayNames.of(code);
                    if (name) {
                        label = name;
                    }
                } catch (e) {
                    const fallbacks: Record<string, string> = {
                        CL: "Chile",
                        ES: "España",
                        MX: "México",
                        AR: "Argentina",
                        CO: "Colombia",
                        US: "Estados Unidos",
                        UY: "Uruguay",
                        VE: "Venezuela",
                        PE: "Perú"
                    };
                    if (fallbacks[code]) {
                        label = fallbacks[code];
                    }
                }
            }
            return { code, label };
        }).sort((a, b) => a.label.localeCompare(b.label));
    })();

    $: filteredVoices = (() => {
        let voices = availableVoices;
        if (selectedLanguageFilter !== "all") {
            voices = voices.filter(v => v.lang.split('-')[0].toLowerCase() === selectedLanguageFilter);
            if (selectedCountryFilter !== "all") {
                voices = voices.filter(v => {
                    const parts = v.lang.split('-');
                    return parts[1] && parts[1].toUpperCase() === selectedCountryFilter;
                });
            }
        }
        return voices;
    })();

    onMount(async () => {
        if (browser) {
            webllm = await import("@mlc-ai/web-llm");
            isDarkMode = localStorage.getItem("maichat.darkMode") === "true";
            applyDarkMode();
            sidebarOpen = window.innerWidth >= 768; // Open on desktop initially
            settings.selectedModel = defaultModel;
            loadSettings();
            loadVoices();
            if (typeof window.speechSynthesis !== "undefined") {
                window.speechSynthesis.onvoiceschanged = loadVoices;
            }
        }
        loadSessionsAndHistory();
    });
</script>

<svelte:head>
    <title>MAI Chat</title>
</svelte:head>

<div class="flex h-full w-full overflow-hidden bg-base-100 text-base-content transition-colors duration-150 relative">
    <!-- Mobile Sidebar Backdrop -->
    {#if sidebarOpen}
        <button
            type="button"
            class="fixed inset-0 z-35 bg-base-content/20 backdrop-blur-[1px] transition-opacity md:hidden clickable cursor-default"
            on:click={() => sidebarOpen = false}
        ></button>
    {/if}

    <!-- Collapsible History Sidebar -->
    <aside
        class="fixed inset-y-0 left-0 z-40 w-72 flex flex-col glass border-r border-outline-variant/30 transform transition-transform duration-250 ease-in-out md:static md:translate-x-0 {sidebarOpen ? 'translate-x-0' : '-translate-x-full md:hidden'}"
    >
        <!-- Brand -->
        <div class="px-4 pt-4 pb-1 shrink-0 select-none">
            <h1 class="font-display font-bold text-lg text-primary tracking-tight">MAI Chat</h1>
        </div>

        <!-- New Conversation button -->
        <div class="p-3.5 shrink-0">
            <button
                type="button"
                class="btn btn-outline btn-sm w-full font-semibold gap-2 rounded-field"
                on:click={() => {
                    initNewSession();
                    if (browser && window.innerWidth < 768) {
                        sidebarOpen = false;
                    }
                }}
            >
                <i class="fa-solid fa-plus text-xs"></i> Nueva conversación
            </button>
        </div>

        <!-- Conversational History Scroll list -->
        <div class="flex-1 overflow-y-auto p-2 space-y-1">
            <span class="text-[10px] font-bold text-outline uppercase tracking-wider block px-2.5 py-1 select-none">Historial</span>
            {#each sessions as s (s.id)}
                <div class="group flex items-center justify-between px-2.5 py-2 rounded-field transition-all relative {s.id === currentSessionId ? 'bg-primary/10 text-primary' : 'hover:bg-base-300/40 text-base-content/70 hover:text-base-content'}"
                     style="content-visibility: auto;"
                >
                    <button
                        type="button"
                        class="flex-1 text-left text-xs font-medium truncate mr-6 clickable"
                        on:click={() => {
                            selectSession(s.id);
                            if (browser && window.innerWidth < 768) {
                                sidebarOpen = false;
                            }
                        }}
                    >
                        {s.title}
                    </button>

                    <button
                        type="button"
                        class="opacity-0 group-hover:opacity-100 absolute right-2 text-outline hover:text-error p-1 rounded transition-opacity clickable"
                        on:click={() => deleteSession(s.id)}
                        title="Eliminar conversación"
                    >
                        <i class="fa-solid fa-trash-can text-[10px]"></i>
                    </button>
                </div>
            {/each}
        </div>

        <!-- Sidebar footer: Settings, Theme toggle, GitHub link -->
        <div class="p-3.5 border-t border-outline-variant/20 shrink-0 flex items-center justify-between w-full">
            <button
                class="btn btn-ghost btn-sm btn-square text-outline"
                on:click={() => {
                    settingsVisible = true;
                    if (browser && window.innerWidth < 768) {
                        sidebarOpen = false;
                    }
                }}
                title="Ajustes de la aplicación"
            >
                <i class="fa-solid fa-sliders text-base"></i>
            </button>

            <button
                class="btn btn-ghost btn-sm btn-square text-outline"
                on:click={toggleDarkMode}
                title="Cambiar tema"
            >
                {#if isDarkMode}
                    <i class="fa-solid fa-sun text-sm text-warning"></i>
                {:else}
                    <i class="fa-solid fa-moon text-sm text-outline"></i>
                {/if}
            </button>

            <a
                href="https://github.com/FS-Frost/mai-chat"
                target="_blank"
                rel="noopener noreferrer"
                class="btn btn-ghost btn-sm btn-square text-outline"
                title="GitHub"
            >
                <i class="fa-brands fa-github text-base"></i>
            </a>
        </div>
    </aside>

    <!-- Main Chat Area -->
    <main class="flex-1 flex flex-col h-full overflow-hidden bg-base-100 relative">
        <!-- Header -->
        <header class="flex items-center justify-between px-4 py-3 border-b border-outline-variant/20 glass z-10 shrink-0">
             <div class="flex items-center gap-2 min-w-0">
                <button
                    class="btn btn-ghost btn-sm btn-square shrink-0 text-outline"
                    on:click={() => sidebarOpen = !sidebarOpen}
                    title="Ocultar/Mostrar menú lateral"
                >
                    <i class="fa-solid fa-bars text-base"></i>
                </button>
                <h1 class="md:hidden font-display font-bold text-sm text-primary select-none shrink-0 tracking-tight">
                    MAI Chat
                </h1>
                <div class="hidden md:flex items-center gap-2 bg-base-300/60 px-3 py-1.5 rounded-full border border-outline-variant/20">
                    <div class="w-2 h-2 rounded-full bg-primary animate-pulse"></div>
                    <span class="font-mono text-[11px] font-medium text-base-content truncate max-w-[160px] md:max-w-xs">
                        {loadedModel ? loadedModel : 'Modelo por cargar'}
                    </span>
                </div>
            </div>

            <div class="flex items-center gap-1 shrink-0">
                <!-- Autoplay Audio Toggle -->
                <button
                    class="btn btn-sm btn-square {settings.autoPlayAudio ? 'text-primary' : 'btn-ghost text-outline'}"
                    on:click={toggleAutoPlayAudio}
                    title={settings.autoPlayAudio ? "Desactivar reproducción automática de voz" : "Activar reproducción automática de voz"}
                >
                    {#if settings.autoPlayAudio}
                        <i class="fa-solid fa-volume-high text-sm"></i>
                    {:else}
                        <i class="fa-solid fa-volume-xmark text-sm"></i>
                    {/if}
                </button>

                <!-- Font Size Cycle -->
                <button
                    class="btn btn-sm btn-ghost text-outline flex items-center justify-center gap-1 px-2"
                    on:click={cycleFontSize}
                    title="Cambiar tamaño de letra (Chica / Normal / Grande)"
                >
                    <i class="fa-solid fa-font text-sm"></i>
                    <span class="text-[9px] font-bold select-none leading-none opacity-80 uppercase">
                        {#if settings.fontSize === 'small'}
                            p
                        {:else if settings.fontSize === 'large'}
                            g
                        {:else}
                            n
                        {/if}
                    </span>
                </button>

                <!-- Quick Settings Modal Trigger -->
                <button
                    class="btn btn-sm btn-square btn-ghost text-outline"
                    on:click={() => {
                        settingsVisible = true;
                        activeSettingsTab = 'appearance';
                    }}
                    title="Ajustes completos"
                >
                    <i class="fa-solid fa-sliders text-sm"></i>
                </button>

                {#if messages.length > 0}
                    <span class="h-4 w-[1px] bg-outline-variant/30 mx-1"></span>
                    <!-- Clear current chat session messages -->
                    <button
                        class="btn btn-sm btn-square btn-ghost hover:text-error text-outline"
                        on:click={() => clearChatHistory()}
                        title="Vaciar conversación actual"
                    >
                        <i class="fa-solid fa-trash-can text-sm"></i>
                    </button>
                {/if}
            </div>
        </header>

        <!-- Progress Banner -->
        {#if infoMessage.length > 0}
            <div class="px-4 py-2 shrink-0 select-none animate-fade-in">
                <div class="alert alert-info text-xs flex flex-col gap-2 rounded-xl shadow-sm p-3">
                    <div class="flex items-center justify-between w-full">
                        <div class="flex items-center gap-2 min-w-0">
                            <i class="fa-solid fa-cloud-arrow-down text-sm shrink-0 {downloadProgress > 0 && downloadProgress < 100 ? 'animate-bounce' : ''}"></i>
                            <span class="truncate block text-[11px] font-medium">{infoMessage}</span>
                        </div>
                        {#if downloadProgress > 0}
                            <span class="text-[10px] font-bold shrink-0">{downloadProgress}%</span>
                        {/if}
                    </div>

                    {#if downloadProgress > 0}
                        <progress class="progress progress-primary w-full shrink-0" value={downloadProgress} max="100"></progress>
                    {/if}
                </div>
            </div>
        {/if}

        {#if errorMessage.length > 0}
            <div class="px-4 py-2 shrink-0 animate-fade-in">
                <div class="alert alert-error text-xs flex items-start gap-3 rounded-xl shadow-sm p-3">
                    <i class="fa-solid fa-triangle-exclamation text-sm shrink-0 mt-0.5"></i>
                    <div>
                        <span class="font-bold block">Error</span>
                        <span class="block opacity-90 text-[11px]">{errorMessage}</span>
                    </div>
                </div>
            </div>
        {/if}

        <!-- Chat messages view -->
        <div class="flex-1 overflow-y-auto bg-base-100">
            <div class="max-w-2xl mx-auto px-4 py-8 space-y-6">
                {#if messages.length === 0}
                    <!-- Greeting layout with examples -->
                    <div class="hero py-12 animate-fade-in">
                        <div class="hero-content text-center flex-col max-w-2xl">
                            <div class="max-w-md select-none space-y-3">
                                <h2 class="font-display text-3xl md:text-4xl font-bold text-base-content tracking-tight">
                                    MAI Chat
                                </h2>
                                <p class="text-xs md:text-sm text-base-content/60 leading-relaxed">
                                    Inteligencia artificial de ejecución local privada y offline en tu navegador usando WebGPU.
                                </p>
                            </div>

                            <div class="w-full max-w-md text-left space-y-3 pt-8">
                                <span class="text-[10px] font-bold text-outline uppercase tracking-wider block px-1">Ejemplos de consulta</span>
                                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {#each suggestions as sug}
                                        <button
                                            class="glass-card rounded-2xl text-left transition-all duration-200 p-4 cursor-pointer"
                                            on:click={() => {
                                                promt = sug.prompt;
                                                processPromt();
                                            }}
                                        >
                                            <div class="flex flex-col min-w-0">
                                                <span class="font-bold text-xs text-base-content transition-colors truncate">
                                                    {sug.title}
                                                </span>
                                                <span class="text-[10px] text-base-content/60 mt-1 block leading-normal line-clamp-2">
                                                    {sug.desc}
                                                </span>
                                            </div>
                                        </button>
                                    {/each}
                                </div>
                            </div>
                        </div>
                    </div>
                {:else}
                    <!-- Conversation bubble list -->
                    {#each messages as msg, index (index)}
                        {#if msg.role === 'user' || msg.role === 'assistant'}
                            {#if msg.role === 'user'}
                                <div class="chat chat-end">
                                    <div class="chat-header text-xs font-semibold opacity-70 mb-1 flex items-center gap-1.5 select-none">
                                        Tú
                                        {#if msg.content}
                                            <button
                                                class="hover:text-primary transition-colors cursor-pointer text-[10px]"
                                                on:click={() => copyToClipboard(msg.content, index)}
                                                title="Copiar mensaje"
                                            >
                                                {#if copiedMessageIndex === index}
                                                    <i class="fa-solid fa-check text-success"></i>
                                                {:else}
                                                    <i class="fa-solid fa-copy"></i>
                                                {/if}
                                            </button>
                                        {/if}
                                    </div>
                                    <div
                                        class="chat-bubble bg-base-300 text-base-content font-normal max-w-[85%] leading-relaxed rounded-2xl rounded-tr-none {
                                            settings.fontSize === 'small' ? 'text-xs' :
                                            settings.fontSize === 'large' ? 'text-base md:text-lg' :
                                            'text-xs md:text-sm'
                                        }"
                                    >
                                        <p class="whitespace-pre-wrap">{msg.content}</p>
                                    </div>
                                </div>
                            {:else}
                                <div class="chat chat-start">
                                    <div class="chat-header text-xs font-semibold opacity-70 mb-1 flex items-center gap-1.5 select-none">
                                        Mai
                                        {#if msg.content}
                                            <button
                                                class="hover:text-primary transition-colors cursor-pointer text-[10px]"
                                                on:click={() => speakText(msg.content, index)}
                                                title="Leer en voz alta"
                                            >
                                                {#if speakingMessageIndex === index}
                                                    <i class="fa-solid fa-volume-xmark text-error animate-pulse"></i>
                                                {:else}
                                                    <i class="fa-solid fa-volume-high"></i>
                                                {/if}
                                            </button>
                                            <button
                                                class="hover:text-primary transition-colors cursor-pointer text-[10px]"
                                                on:click={() => copyToClipboard(msg.content, index)}
                                                title="Copiar mensaje"
                                            >
                                                {#if copiedMessageIndex === index}
                                                    <i class="fa-solid fa-check text-success"></i>
                                                {:else}
                                                    <i class="fa-solid fa-copy"></i>
                                                {/if}
                                            </button>
                                        {/if}
                                    </div>
                                    <div
                                        class="chat-bubble bg-base-300/60 border border-outline-variant/60 text-base-content font-normal max-w-[85%] leading-relaxed rounded-2xl rounded-tl-none shadow-[inset_0_0_20px_rgba(210,187,255,0.05)] {
                                            settings.fontSize === 'small' ? 'text-xs' :
                                            settings.fontSize === 'large' ? 'text-base md:text-lg' :
                                            'text-xs md:text-sm'
                                        }"
                                    >
                                        {#if msg.content}
                                            <div class="markdown-content">
                                                {@html msg.content}
                                            </div>
                                        {/if}
                                        
                                        <!-- Dynamic Interactive Form for Tool Calls -->
                                        {#if msg.interactiveForm}
                                            <div class="mt-3 p-4 rounded-2xl glass-card text-base-content space-y-4 animate-fade-in">
                                                <p class="font-semibold text-xs md:text-sm">
                                                    {msg.interactiveForm.question}
                                                </p>

                                                <!-- Checklist -->
                                                {#if msg.interactiveForm.name === 'ask_user_checklist'}
                                                    <div class="space-y-2">
                                                        {#each msg.interactiveForm.options as opt}
                                                            <label class="flex items-center gap-2.5 text-xs cursor-pointer select-none">
                                                                <input 
                                                                    type="checkbox" 
                                                                    disabled={msg.interactiveForm.submitted}
                                                                    checked={msg.interactiveForm.answer.includes(opt)}
                                                                    on:change={(e) => handleChecklistChange(index, opt, e.currentTarget.checked)}
                                                                    class="checkbox checkbox-primary checkbox-xs border-outline-variant/50"
                                                                />
                                                                <span>{opt}</span>
                                                            </label>
                                                        {/each}
                                                    </div>

                                                <!-- Radio Buttons -->
                                                {:else if msg.interactiveForm.name === 'ask_user_radio'}
                                                    <div class="space-y-2">
                                                        {#each msg.interactiveForm.options as opt}
                                                            <label class="flex items-center gap-2.5 text-xs cursor-pointer select-none">
                                                                <input 
                                                                    type="radio" 
                                                                    name="radio-group-{index}"
                                                                    disabled={msg.interactiveForm.submitted}
                                                                    checked={msg.interactiveForm.answer === opt}
                                                                    on:change={() => handleRadioChange(index, opt)}
                                                                    class="radio radio-primary radio-xs border-outline-variant/50"
                                                                />
                                                                <span>{opt}</span>
                                                            </label>
                                                        {/each}
                                                    </div>

                                                <!-- Text Input -->
                                                {:else if msg.interactiveForm.name === 'ask_user_text'}
                                                <textarea
                                                    disabled={msg.interactiveForm.submitted}
                                                    bind:value={msg.interactiveForm.answer}
                                                    placeholder={msg.interactiveForm.placeholder || "Escribe tu respuesta aquí..."}
                                                    class="textarea textarea-bordered textarea-xs md:textarea-sm w-full min-h-[60px] bg-base-100 border-outline-variant/50"
                                                ></textarea>
                                                {/if}

                                                <!-- Submit / Submitted Status -->
                                                {#if !msg.interactiveForm.submitted}
                                                    <div class="flex justify-end pt-1">
                                                        <button
                                                            type="button"
                                                            on:click={() => submitToolResponse(index)}
                                                            disabled={msg.interactiveForm.name === 'ask_user_checklist' ? msg.interactiveForm.answer.length === 0 : !msg.interactiveForm.answer}
                                                            class="btn btn-primary btn-xs md:btn-sm shadow-sm"
                                                        >
                                                            Enviar respuesta
                                                        </button>
                                                    </div>
                                                {:else}
                                                    <div class="flex items-center gap-1.5 text-[10px] text-success font-medium select-none">
                                                        <i class="fa-solid fa-circle-check"></i> Respuesta enviada: {
                                                            Array.isArray(msg.interactiveForm.answer) 
                                                                ? msg.interactiveForm.answer.join(', ') 
                                                                : msg.interactiveForm.answer
                                                        }
                                                    </div>
                                                {/if}
                                            </div>
                                        {/if}
                                        
                                        <!-- Performance Benchmark metrics line -->
                                        {#if msg.stats}
                                            <div class="chat-footer text-[10px] text-outline mt-2 pt-2 border-t border-outline-variant/20 flex items-center gap-2.5 select-none font-mono">
                                                <div class="tooltip tooltip-top cursor-help" data-tip="t/s: Velocidad de generación de texto. Indica cuántas palabras o fragmentos genera por segundo.">
                                                    <span class="border-b border-dashed border-outline-variant/50 pb-0.5">{msg.stats.tokensPerSec} t/s</span>
                                                </div>
                                                <span>•</span>
                                                <div class="tooltip tooltip-top cursor-help" data-tip="TTFT: Tiempo hasta el primer token. Mide los milisegundos que tarda en empezar a responder.">
                                                    <span class="border-b border-dashed border-outline-variant/50 pb-0.5">TTFT: {msg.stats.ttftMs}ms</span>
                                                </div>
                                            </div>
                                        {/if}
                                    </div>
                                </div>
                            {/if}
                        {/if}
                    {/each}
                {/if}

                <!-- Thinking state loader -->
                {#if thinking && !writtingResponse}
                    <div class="chat chat-start">
                        <div class="chat-header text-xs font-semibold opacity-70 mb-1 select-none">Mai</div>
                        <div class="chat-bubble bg-base-100 border border-outline-variant/30 shadow-sm flex items-center gap-2 text-xs md:text-sm">
                            <span class="loading loading-dots loading-xs text-primary"></span>
                            <span class="text-[11px] font-medium text-base-content/70">{thinkingMessage}</span>
                        </div>
                    </div>
                {/if}

                <!-- Anchor pivot -->
                <div bind:this={pivot}></div>
            </div>
        </div>

        <!-- Elegant Bottom Input bar -->
        <footer class="border-t border-outline-variant/20 glass px-4 py-3 shrink-0">
            <div class="max-w-2xl mx-auto">
                <div class="relative flex items-center glass-card rounded-2xl focus-within:border-primary/50 transition-all duration-150 shadow-lg">
                    <!-- Microphone STT button on the left of input box -->
                    <button
                        type="button"
                        on:click={toggleVoiceRecording}
                        class="p-2 ml-1.5 rounded-lg transition-all shrink-0 clickable {
                            isRecordingVoz 
                                ? 'text-red-500 animate-pulse' 
                                : 'text-outline hover:text-base-content'
                        }"
                        title={isRecordingVoz ? "Escuchando... Haz clic para detener" : "Dictar mensaje"}
                    >
                        <i class="fa-solid fa-microphone text-sm"></i>
                    </button>

                    <!-- Textarea -->
                    <textarea
                        bind:this={inputPromt}
                        bind:value={promt}
                        on:keydown={(e) => handlePromtKeyDown(e)}
                        placeholder={loadingModel || thinking ? "Procesando..." : "Escribe un mensaje aquí..."}
                        disabled={loadingModel || thinking}
                        rows="1"
                        class="flex-1 min-h-[42px] max-h-[120px] resize-none bg-transparent py-3 pl-2 pr-12 text-xs md:text-sm focus:outline-none placeholder-outline"
                    ></textarea>

                    <!-- Floating Send/Stop Actions -->
                    <div class="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center">
                        {#if thinking || writtingResponse}
                                <button
                                    type="button"
                                    on:click={() => stopResponse()}
                                    class="w-7 h-7 flex items-center justify-center rounded-lg bg-base-300 hover:bg-red-500 text-base-content/70 hover:text-white transition-all shadow-sm clickable"
                                    title="Detener generación"
                                >
                                    <i class="fa-solid fa-stop text-xs"></i>
                                </button>
                            {:else}
                                <button
                                    type="button"
                                    on:click={() => processPromt()}
                                    disabled={promt.trim().length === 0 || loadingModel || thinking}
                                    class="w-7 h-7 flex items-center justify-center rounded-lg bg-primary hover:bg-primary/90 disabled:bg-base-300 disabled:text-outline text-primary-content transition-all shadow-sm clickable"
                                    title="Enviar"
                                >
                                <i class="fa-solid fa-paper-plane text-[10px]"></i>
                            </button>
                        {/if}
                    </div>
                </div>
                
                <p class="text-[9px] text-center text-outline mt-2 select-none leading-none">
                    Procesado localmente en tu GPU mediante WebGPU.
                </p>
            </div>
        </footer>
    </main>

    <!-- Floating Centered Settings Modal (90% high, 70% wide on medium+ screens) -->
    {#if settingsVisible}
        <!-- Backdrop overlay -->
        <div class="modal modal-open" on:click={() => settingsVisible = false}>
            <!-- Modal Box -->
            <div
                class="modal-box w-full max-w-4xl h-[90%] p-0 rounded-2xl flex flex-col overflow-hidden text-left bg-base-100"
                on:click|stopPropagation
            >
                <!-- Modal Header -->
                <div class="flex items-center justify-between p-5 border-b border-outline-variant/30 shrink-0">
                    <h2 class="font-display text-sm font-semibold text-base-content flex items-center gap-2">
                        <i class="fa-solid fa-sliders text-primary"></i> Ajustes de la aplicación
                    </h2>
                    <button 
                        type="button"
                        class="btn btn-ghost btn-sm btn-square text-outline" 
                        on:click={() => settingsVisible = false}
                    >
                        <i class="fa-solid fa-xmark text-lg"></i>
                    </button>
                </div>

                <!-- Body: sidebar nav + content panel -->
                <div class="flex-1 flex overflow-hidden">
                    <!-- Settings Category Nav -->
                    <nav class="w-44 md:w-52 shrink-0 border-r border-outline-variant/30 bg-base-100 p-2 space-y-1 overflow-y-auto">
                        <button
                            type="button"
                            class="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors {activeSettingsTab === 'appearance' ? 'bg-primary/10 text-primary' : 'text-outline hover:bg-base-300/60 hover:text-base-content'}"
                            on:click={() => activeSettingsTab = 'appearance'}
                        >
                            <i class="fa-solid fa-palette text-sm w-4 text-center"></i> Apariencia
                        </button>
                        <button
                            type="button"
                            class="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors {activeSettingsTab === 'model' ? 'bg-primary/10 text-primary' : 'text-outline hover:bg-base-300/60 hover:text-base-content'}"
                            on:click={() => activeSettingsTab = 'model'}
                        >
                            <i class="fa-solid fa-microchip text-sm w-4 text-center"></i> Modelo
                        </button>
                        <button
                            type="button"
                            class="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors {activeSettingsTab === 'audio' ? 'bg-primary/10 text-primary' : 'text-outline hover:bg-base-300/60 hover:text-base-content'}"
                            on:click={() => activeSettingsTab = 'audio'}
                        >
                            <i class="fa-solid fa-volume-high text-sm w-4 text-center"></i> Audio
                        </button>
                        <button
                            type="button"
                            class="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors {activeSettingsTab === 'rag' ? 'bg-primary/10 text-primary' : 'text-outline hover:bg-base-300/60 hover:text-base-content'}"
                            on:click={() => activeSettingsTab = 'rag'}
                        >
                            <i class="fa-solid fa-database text-sm w-4 text-center"></i> Conocimiento
                        </button>
                    </nav>

                    <!-- Modal Body -->
                    {#if activeSettingsTab === 'appearance'}
                        <div class="flex-1 overflow-y-auto p-6 space-y-6">
                            <div class="space-y-4">
                                <h3 class="text-xs font-bold text-outline uppercase tracking-wider">Apariencia y comodidad</h3>
                                <div class="divide-y divide-outline-variant/20 rounded-2xl glass-card">
                                    <div class="flex items-center justify-between gap-4 px-3.5 py-3">
                                        <div class="flex flex-col min-w-0 pr-4">
                                            <span class="text-xs font-medium text-base-content">Tema oscuro</span>
                                            <span class="text-[10px] text-outline">Alternar entre apariencia clara y oscura</span>
                                        </div>
                                        <input type="checkbox" bind:checked={isDarkMode} on:change={applyDarkMode} class="toggle toggle-primary toggle-sm shrink-0" />
                                    </div>
                                    <div class="flex items-center justify-between gap-4 px-3.5 py-3">
                                        <div class="flex flex-col min-w-0 pr-4">
                                            <span class="text-xs font-medium text-base-content">Tamaño de letra</span>
                                            <span class="text-[10px] text-outline">Ajustar tamaño del texto de los mensajes</span>
                                        </div>
                                        <Select
                                            value={settings.fontSize}
                                            onselect={(v) => settings.fontSize = v}
                                            class="w-44 sm:w-56 shrink-0"
                                            options={[
                                                { value: 'small', label: 'Pequeño' },
                                                { value: 'medium', label: 'Normal (recomendado)' },
                                                { value: 'large', label: 'Grande' },
                                            ]}
                                        />
                                    </div>
                                    <div class="flex items-center justify-between gap-4 px-3.5 py-3">
                                        <div class="flex flex-col min-w-0 pr-4">
                                            <span class="text-xs font-medium text-base-content">Mostrar animaciones de la interfaz</span>
                                            <span class="text-[10px] text-outline">Habilitar efectos visuales y transiciones dinámicas</span>
                                        </div>
                                        <input type="checkbox" bind:checked={settings.animationsEnabled} class="toggle toggle-primary toggle-sm shrink-0" />
                                    </div>
                                    <div class="flex items-center justify-between gap-4 px-3.5 py-3">
                                        <div class="flex flex-col min-w-0 pr-4">
                                            <span class="text-xs font-medium text-base-content">Color de acento</span>
                                            <span class="text-[10px] text-outline">Personaliza el tono principal de la interfaz, se aplica en vivo</span>
                                        </div>
                                        <div class="flex items-center gap-2 shrink-0">
                                            <span class="text-[10px] font-mono uppercase text-outline w-16 text-right">{settings.accentColor}</span>
                                            <input
                                                type="color"
                                                bind:value={settings.accentColor}
                                                class="h-8 w-10 rounded-md border border-outline-variant/50 bg-transparent cursor-pointer p-0.5"
                                                title="Elegir color de acento"
                                            />
                                            <button
                                                type="button"
                                                on:click={() => settings.accentColor = defaultAccentColor}
                                                class="text-[10px] font-semibold text-outline hover:text-primary transition-colors clickable"
                                                title="Restablecer color por defecto"
                                            >
                                                <i class="fa-solid fa-rotate-left"></i>
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    {:else if activeSettingsTab === 'model'}
                        <div class="flex-1 overflow-y-auto p-6 space-y-6">
                            <!-- Sección: Modelo y rendimiento -->
                        <div class="space-y-4">
                            <h3 class="text-xs font-bold text-outline uppercase tracking-wider">Modelo y rendimiento</h3>
                            <div class="divide-y divide-outline-variant/20 rounded-2xl glass-card">
                                <div class="flex items-center justify-between gap-4 px-3.5 py-3">
                                    <div class="flex flex-col min-w-0 pr-4">
                                        <span class="text-xs font-medium text-base-content">Modelo de lenguaje</span>
                                        <span class="text-[10px] text-outline">Seleccionar el modelo local a ejecutar</span>
                                    </div>
                                    <Select
                                        value={settings.selectedModel}
                                        onselect={(v) => { settings.selectedModel = v; handleSelectedModelUpdated(); }}
                                        disabled={loadingModel || thinking}
                                        class="w-56 sm:w-72 shrink-0"
                                        options={filteredModels.map((model) => ({
                                            value: model.id,
                                            label: `${model.id} (${sizeToString(model.vramRequiredInMB)}) — ${model.supportsToolCalling ? 'Con herramientas' : 'Sin herramientas'}`,
                                        }))}
                                    />
                                </div>
                                <div class="flex items-center justify-between gap-4 px-3.5 py-3">
                                    <div class="flex flex-col min-w-0 pr-4">
                                        <span class="text-xs font-medium text-base-content">Dispositivo liviano</span>
                                        <span class="text-[10px] text-outline">Filtrar modelos de bajo consumo</span>
                                    </div>
                                    <input type="checkbox" bind:checked={settings.lowResources} class="toggle toggle-primary toggle-sm shrink-0" />
                                </div>
                                <div class="flex items-center justify-between gap-4 px-3.5 py-3">
                                    <div class="flex flex-col min-w-0 pr-4">
                                        <span class="text-xs font-medium text-base-content">Cachear en IndexedDB (recomendado)</span>
                                        <span class="text-[10px] text-outline">Guardar modelos localmente para evitar redescargas</span>
                                    </div>
                                    <input type="checkbox" bind:checked={settings.useIndexedDBCache} class="toggle toggle-primary toggle-sm shrink-0" />
                                </div>
                                <div class="flex items-center justify-between gap-4 px-3.5 py-3">
                                    <div class="flex flex-col min-w-0 pr-4">
                                        <span class="text-xs font-medium text-base-content">Streaming (token a token)</span>
                                        <span class="text-[10px] text-outline">Mostrar las respuestas a medida que se generan</span>
                                    </div>
                                    <input type="checkbox" bind:checked={settings.streamResponses} class="toggle toggle-primary toggle-sm shrink-0" />
                                </div>
                                <div class="flex flex-col gap-2.5 px-3.5 py-3">
                                    <div class="flex items-center justify-between gap-4">
                                        <div class="flex flex-col min-w-0 pr-4">
                                            <span class="text-xs font-medium text-base-content">Mostrar solo modelos con herramientas</span>
                                            <span class="text-[10px] text-outline">Filtrar para ver solo los modelos que soportan llamadas a funciones</span>
                                        </div>
                                        <input type="checkbox" bind:checked={showOnlyToolCallingModels} class="toggle toggle-primary toggle-sm shrink-0" />
                                    </div>
                                    <div class="text-[10px] text-base-content/70 leading-relaxed bg-base-100 border border-outline-variant/30 p-2.5 rounded-lg select-none">
                                        <strong>¿Qué son las herramientas?</strong> Son funciones que permiten al asistente Mai interactuar contigo haciendo preguntas interactivas, como cuestionarios de opción múltiple, selección única (radio buttons) o cajas de texto abierto. El asistente decide autónomamente cuándo usar estas herramientas de forma offline y local en tu navegador.
                                    </div>
                                </div>
                            </div>
                        </div>

                        <!-- Sección: Instrucciones del sistema -->
                        <div class="space-y-3 pt-2">
                            <h3 class="text-xs font-bold text-outline uppercase tracking-wider">Instrucciones del sistema</h3>
                            <div class="flex flex-col space-y-1.5">
                                <textarea
                                    bind:value={settings.systemMessageContent}
                                    placeholder={defaultSystemMessageContent}
                                    class="textarea textarea-bordered textarea-md w-full min-h-[100px]"
                                ></textarea>
                                <span class="text-[10px] text-outline select-none">Configura el comportamiento inicial, límites e indicaciones clave para el asistente conversacional.</span>
                            </div>
                        </div>
                    </div>
                {:else if activeSettingsTab === 'audio'}
                    <div class="flex-1 overflow-y-auto p-6 space-y-6">
                        <!-- Sección: Síntesis de voz -->
                        <div class="space-y-4">
                            <h3 class="text-xs font-bold text-outline uppercase tracking-wider">Síntesis de voz (lectura en voz alta)</h3>
                            
                            <!-- Reproducción Automática -->
                            <div class="flex items-center justify-between p-3 rounded-2xl glass-card">
                                <div class="flex flex-col">
                                    <span class="text-xs font-medium text-base-content">Reproducción automática</span>
                                    <span class="text-[10px] text-outline">Reproducir las respuestas automáticamente al finalizar</span>
                                </div>
                                <input type="checkbox" bind:checked={settings.autoPlayAudio} class="toggle toggle-primary toggle-sm" />
                            </div>

                            <div class="grid grid-cols-12 gap-4">
                                <!-- Idioma de la voz -->
                                <div class="p-3 rounded-2xl glass-card flex flex-col justify-between col-span-12 md:col-span-4">
                                    <div class="flex flex-col mb-1.5">
                                        <span class="text-xs font-medium text-base-content">Idioma de la voz</span>
                                        <span class="text-[10px] text-outline">Filtrar voces por idioma</span>
                                    </div>
                                    <Select
                                        value={selectedLanguageFilter}
                                        onselect={(v) => { selectedLanguageFilter = v; selectedCountryFilter = "all"; }}
                                        class="w-full"
                                        options={[
                                            { value: 'all', label: 'Todos los idiomas' },
                                            ...uniqueLanguages.map((lang) => ({ value: lang.code, label: lang.label })),
                                        ]}
                                    />
                                </div>

                                <!-- País / Región de la voz -->
                                <div class="p-3 rounded-2xl glass-card flex flex-col justify-between col-span-12 md:col-span-4">
                                    <div class="flex flex-col mb-1.5">
                                        <span class="text-xs font-medium text-base-content">País / Región</span>
                                        <span class="text-[10px] text-outline">Filtrar voces por origen</span>
                                    </div>
                                    <Select
                                        value={selectedCountryFilter}
                                        onselect={(v) => selectedCountryFilter = v}
                                        disabled={selectedLanguageFilter === "all" || uniqueCountries.length === 0}
                                        class="w-full"
                                        options={[
                                            { value: 'all', label: `Todos los países (${uniqueCountries.length})` },
                                            ...uniqueCountries.map((country) => ({ value: country.code, label: country.label })),
                                        ]}
                                    />
                                </div>

                                <!-- Seleccionar Voz -->
                                <div class="p-3 rounded-2xl glass-card flex flex-col justify-between col-span-12 md:col-span-4">
                                    <div class="flex flex-col mb-1.5">
                                        <span class="text-xs font-medium text-base-content">Seleccionar voz de lectura</span>
                                        <span class="text-[10px] text-outline font-medium text-emerald-600 dark:text-emerald-400 truncate">
                                            {#if settings.audioVoice === PREFERRED_DEFAULT_VOICE}
                                                ✨ Voz Catalina de Chile activa
                                            {:else}
                                                Elegir una de las voces
                                            {/if}
                                        </span>
                                    </div>
                                    <Select
                                        value={settings.audioVoice}
                                        onselect={(v) => settings.audioVoice = v}
                                        class="w-full"
                                        options={[
                                            { value: '', label: 'Predeterminada del sistema' },
                                            ...filteredVoices.map((voice) => ({ value: voice.name, label: `${voice.name} (${voice.lang})` })),
                                        ]}
                                    />
                                </div>

                                <!-- Probar Voz -->
                                <div class="p-3 rounded-2xl glass-card flex items-center justify-between col-span-12">
                                    <div class="flex flex-col">
                                        <span class="text-xs font-medium text-base-content">Probar voz seleccionada</span>
                                        <span class="text-[10px] text-outline">Escucha cómo suena Mai con la configuración actual</span>
                                    </div>
                                    <button
                                        type="button"
                                        on:click={() => speakText("Hola, soy Mai, tu asistente local. ¿En qué pueddo ayudarte?", -1)}
                                        class="btn btn-outline btn-sm font-semibold flex items-center gap-1.5 shadow-sm"
                                    >
                                        {#if speakingMessageIndex === -1}
                                            <i class="fa-solid fa-volume-xmark text-red-500 animate-pulse"></i> Detener prueba
                                        {:else}
                                            <i class="fa-solid fa-play"></i> Probar voz
                                        {/if}
                                    </button>
                                </div>

                                <!-- Velocidad -->
                                <div class="p-3 rounded-2xl glass-card flex flex-col justify-between col-span-12 md:col-span-6">
                                    <div class="flex items-center justify-between mb-1.5">
                                        <span class="text-xs font-medium text-base-content">Velocidad de reproducción</span>
                                        <span class="text-xs font-mono text-outline">{settings.audioRate.toFixed(1)}x</span>
                                    </div>
                                    <input type="range" min="0.5" max="2.0" step="0.1" bind:value={settings.audioRate} class="w-full accent-primary h-1.5 bg-base-300 rounded-lg appearance-none cursor-pointer" />
                                </div>

                                <!-- Tono -->
                                <div class="p-3 rounded-2xl glass-card flex flex-col justify-between col-span-12 md:col-span-6">
                                    <div class="flex items-center justify-between mb-1.5">
                                        <span class="text-xs font-medium text-base-content">Tono de la voz</span>
                                        <span class="text-xs font-mono text-outline">{settings.audioPitch.toFixed(1)}</span>
                                    </div>
                                    <input type="range" min="0.5" max="1.5" step="0.1" bind:value={settings.audioPitch} class="w-full accent-primary h-1.5 bg-base-300 rounded-lg appearance-none cursor-pointer" />
                                </div>

                                <!-- Volumen -->
                                <div class="p-3 rounded-2xl glass-card flex flex-col justify-between col-span-12">
                                    <div class="flex items-center justify-between mb-1.5">
                                        <span class="text-xs font-medium text-base-content">Volumen</span>
                                        <span class="text-xs font-mono text-outline">{Math.round(settings.audioVolume * 100)}%</span>
                                    </div>
                                    <input type="range" min="0.0" max="1.0" step="0.1" bind:value={settings.audioVolume} class="w-full accent-primary h-1.5 bg-base-300 rounded-lg appearance-none cursor-pointer" />
                                </div>
                            </div>
                        </div>

                        <!-- Sección: Reconocimiento de voz -->
                        <div class="space-y-4 pt-2">
                            <h3 class="text-xs font-bold text-outline uppercase tracking-wider">Reconocimiento de voz (dictado)</h3>
                            <div class="p-4 rounded-2xl glass-card space-y-2">
                                <p class="text-[11px] text-outline leading-relaxed">
                                    El dictado de voz te permite hablar para rellenar el cuadro de texto automáticamente. Para usarlo, haz clic en el icono del micrófono <i class="fa-solid fa-microphone mx-1"></i> que aparece al lado de la barra de chat.
                                </p>
                                <p class="text-[10px] text-outline leading-relaxed">
                                    * Requiere que permitas el acceso al micrófono en tu navegador y una conexión a Internet o sistema operativo compatible para el reconocimiento.
                                </p>
                            </div>
                        </div>
                    </div>
                {:else if activeSettingsTab === 'rag'}
                    <div class="flex-1 overflow-y-auto p-6 space-y-6">
                        <!-- drag and drop zone -->
                        <div class="space-y-4">
                            <h3 class="text-xs font-bold text-outline uppercase tracking-wider">Subir documentos o carpetas</h3>
                            
                            <div 
                                class="border-2 border-dashed rounded-2xl p-8 text-center transition-all cursor-pointer relative {
                                    isDragging
                                        ? 'border-primary bg-primary/5 scale-[0.99]'
                                        : 'border-outline-variant/30 bg-base-100 hover:bg-base-300/30 hover:border-outline-variant'
                                }"
                                on:dragover|preventDefault={() => isDragging = true}
                                on:dragleave={() => isDragging = false}
                                on:drop|preventDefault={handleDrop}
                                on:click={() => document.getElementById('rag-file-input')?.click()}
                            >
                                <input 
                                    type="file" 
                                    multiple 
                                    id="rag-file-input" 
                                    class="hidden" 
                                    on:change={handleFileInputChange} 
                                />
                                <input 
                                    type="file" 
                                    webkitdirectory={true} 
                                    multiple 
                                    id="rag-folder-input" 
                                    class="hidden" 
                                    on:change={handleFileInputChange} 
                                />

                                <div class="flex flex-col items-center justify-center space-y-3">
                                    <div class="w-12 h-12 rounded-full bg-base-300 flex items-center justify-center text-outline">
                                        <i class="fa-solid fa-cloud-arrow-up text-xl"></i>
                                    </div>
                                    <div class="space-y-1">
                                        <div class="text-xs font-semibold text-base-content/80">
                                            Arrastra aquí tus archivos o carpetas, o haz clic para seleccionar
                                        </div>
                                        <p class="text-[10px] text-outline max-w-md mx-auto leading-relaxed">
                                            Soporta arrastrar carpetas completas y archivos múltiples. Formatos admitidos: TXT, MD, JS, TS, Svelte, HTML, CSS, PY, etc.
                                        </p>
                                    </div>

                                    <div class="flex items-center gap-2 pt-2" on:click|stopPropagation>
                                        <button
                                            type="button"
                                            class="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold bg-primary hover:bg-primary/90 text-primary-content shadow-sm transition-colors clickable"
                                            on:click={() => document.getElementById('rag-file-input')?.click()}
                                        >
                                            <i class="fa-solid fa-file-circle-plus mr-1"></i> Seleccionar archivos
                                        </button>
                                        <button
                                            type="button"
                                            class="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold bg-primary hover:bg-primary/90 text-primary-content shadow-sm transition-colors clickable"
                                            on:click={() => document.getElementById('rag-folder-input')?.click()}
                                        >
                                            <i class="fa-solid fa-folder-open mr-1"></i> Seleccionar carpeta
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <!-- Native Directory Selector -->
                        <div class="space-y-4 pt-2">
                            <h3 class="text-xs font-bold text-outline uppercase tracking-wider flex items-center gap-1 select-none">
                                Carpeta de conocimiento local (acceso nativo)
                            </h3>
                            <div class="p-4 rounded-2xl glass-card space-y-3">
                                <p class="text-[11px] text-outline leading-relaxed">
                                    Como alternativa, puedes vincular una carpeta del disco directamente con los permisos del explorador de archivos nativo de tu navegador.
                                </p>
                                <div class="flex items-center gap-3">
                                    <button
                                        type="button"
                                        class="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold bg-primary hover:bg-primary/90 text-primary-content shadow-sm transition-colors clickable disabled:opacity-50 disabled:cursor-not-allowed"
                                        on:click={selectLocalFolder}
                                        disabled={isScanningFolder}
                                    >
                                        {#if isScanningFolder}
                                            <i class="fa-solid fa-spinner animate-spin mr-1.5"></i> Escaneando...
                                        {:else}
                                            <i class="fa-solid fa-folder-plus mr-1.5"></i> Vincular carpeta
                                        {/if}
                                    </button>
                                    {#if folderHandle}
                                        <span class="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 truncate max-w-xs">
                                            <i class="fa-solid fa-circle-check text-sm"></i> Carpeta vinculada: {folderHandle.name}
                                        </span>
                                    {/if}
                                </div>
                            </div>
                        </div>

                        <!-- Indexed Files List -->
                        {#if indexedFiles.length > 0}
                            <div class="space-y-3 pt-2">
                                <div class="flex items-center justify-between px-1 select-none">
                                    <span class="text-[10px] font-bold text-outline uppercase tracking-wider">Archivos indexados ({indexedFiles.length})</span>
                                    <div class="flex items-center gap-3">
                                        <button 
                                            type="button"
                                            class="text-[10px] font-bold text-primary hover:text-primary/80 clickable"
                                            on:click={() => {
                                                const allSelected = indexedFiles.every(f => f.selected);
                                                indexedFiles = indexedFiles.map(f => ({ ...f, selected: !allSelected }));
                                            }}
                                        >
                                            {indexedFiles.every(f => f.selected) ? 'Desmarcar todos' : 'Marcar todos'}
                                        </button>
                                        <span class="text-outline-variant">|</span>
                                        <button 
                                            type="button"
                                            class="text-[10px] font-bold text-red-500 hover:text-red-600 dark:hover:text-red-400 clickable"
                                            on:click={() => indexedFiles = []}
                                        >
                                            Limpiar todos
                                        </button>
                                    </div>
                                </div>
                                
                                <div class="border border-outline-variant/30 rounded-xl overflow-hidden max-h-[220px] overflow-y-auto divide-y divide-outline-variant/20 shadow-sm">
                                    {#each indexedFiles as file}
                                        <div class="flex items-center justify-between p-2.5 bg-base-100 hover:bg-base-300 text-xs group">
                                            <label class="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer select-none">
                                                <input type="checkbox" bind:checked={file.selected} class="checkbox checkbox-primary checkbox-xs" />
                                                <i class="fa-regular fa-file-lines text-outline text-sm shrink-0"></i>
                                                <div class="flex flex-col truncate">
                                                    <span class="font-medium text-base-content truncate">{file.name}</span>
                                                    <span class="text-[10px] text-outline truncate">{file.relativePath}</span>
                                                </div>
                                            </label>
                                            <button
                                                type="button"
                                                class="text-outline hover:text-red-500 p-1.5 rounded-lg opacity-0 group-hover:opacity-100 focus:opacity-100 transition-all clickable"
                                                on:click={() => removeIndexedFile(file.relativePath)}
                                                title="Eliminar del índice"
                                            >
                                                <i class="fa-solid fa-trash-can text-xs"></i>
                                            </button>
                                        </div>
                                    {/each}
                                </div>
                            </div>
                        {/if}
                    </div>
                    {/if}
                </div>

                <!-- Modal Footer -->
                <div class="p-5 border-t border-outline-variant/30 flex flex-col sm:flex-row items-center justify-between gap-3 bg-base-100 shrink-0">
                    <div>
                        <button
                            class="bg-white hover:bg-red-50 dark:bg-base-300 dark:hover:bg-base-300/80 text-red-600 dark:text-base-content border border-red-500 rounded-xl px-4 py-2.5 transition-all text-xs flex items-center justify-center gap-2 clickable"
                            on:click={() => clearAllData()}
                        >
                            <i class="fa-solid fa-triangle-exclamation"></i> Limpiar caché y datos
                        </button>
                    </div>
                    <div class="flex items-center gap-2 w-full sm:w-auto">
                        <button
                            class="flex-1 sm:flex-none bg-base-100 hover:bg-base-300/80 text-base-content/80 border border-outline-variant/50 rounded-xl px-4 py-2.5 transition-all text-xs flex items-center justify-center gap-2 clickable font-medium"
                            on:click={() => applyDefaultSettings()}
                        >
                            <i class="fa-solid fa-rotate-left"></i> Restablecer por defecto
                        </button>
                        <button
                            class="flex-1 sm:flex-none bg-primary hover:bg-primary/90 text-primary-content font-medium rounded-xl px-5 py-2.5 transition-all text-xs flex items-center justify-center gap-2 clickable shadow-sm"
                            on:click={() => saveSettings()}
                            disabled={settings.systemMessageContent.length === 0}
                        >
                            <i class="fa-solid fa-check"></i> Guardar ajustes
                        </button>
                    </div>
                </div>
            </div>
        </div>
    {/if}

    <!-- Floating Centered Custom Confirm/Alert Modal -->
    {#if customModalVisible}
        <div class="modal modal-open" on:click={handleModalCancel}>
            <!-- Modal Box -->
            <div
                class="modal-box w-full max-w-sm p-0 rounded-2xl flex flex-col overflow-hidden text-left bg-base-100"
                on:click|stopPropagation
            >
                <!-- Modal Header -->
                <div class="flex items-center gap-3 p-5 border-b border-outline-variant/30 shrink-0">
                    <div class="flex items-center justify-center w-8 h-8 rounded-full bg-base-300 text-base-content/70 shrink-0">
                        {#if customModalType === 'confirm'}
                            <i class="fa-solid fa-circle-question text-base"></i>
                        {:else}
                            <i class="fa-solid fa-circle-info text-base"></i>
                        {/if}
                    </div>
                    <h2 class="text-sm font-semibold text-base-content">
                        {customModalTitle}
                    </h2>
                </div>

                <!-- Modal Body -->
                <div class="p-5 overflow-y-auto text-xs text-base-content/70">
                    <p class="leading-relaxed whitespace-pre-line">
                        {customModalMessage}
                    </p>
                </div>

                <!-- Modal Footer -->
                <div class="flex items-center justify-end gap-2 px-5 py-4 bg-base-100 border-t border-outline-variant/30">
                    {#if customModalType === 'confirm'}
                        <button 
                            type="button"
                            class="btn btn-ghost btn-sm"
                            on:click={handleModalCancel}
                        >
                            Cancelar
                        </button>
                        <button 
                            type="button"
                            class="btn btn-primary btn-sm"
                            on:click={handleModalConfirm}
                        >
                            Confirmar
                        </button>
                    {:else}
                        <button 
                            type="button"
                            class="btn btn-primary btn-sm"
                            on:click={handleModalConfirm}
                        >
                            Aceptar
                        </button>
                    {/if}
                </div>
            </div>
        </div>
    {/if}
</div>

<style>
    textarea {
        line-height: 1.5;
    }
</style>
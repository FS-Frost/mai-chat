import type * as WebLLMType from "@mlc-ai/web-llm";
import { marked } from "marked";
import { tick } from "svelte";
import { tools, type ChatMessage } from "$lib/types/chat";
import { InitProgress, modelSupportsTools } from "$lib/types/settings";
import { capText } from "$lib/utils/format";
import type { ChatSessionsState } from "./chatSessionsState.svelte";
import type { SettingsState } from "./settingsState.svelte";
import type { AttachmentsState } from "./attachmentsState.svelte";
import { toApiContent } from "./attachmentsState.svelte";
import type { RagState } from "./ragState.svelte";
import type { SpeechState } from "./speechState.svelte";

export class ChatEngineState {
    loadedModel: string = $state("");
    downloadProgress: number = $state(0);
    loadingModel: boolean = $state(false);
    infoMessage: string = $state("");
    errorMessage: string = $state("");
    promt: string = $state("");
    writtingResponse: boolean = $state(false);
    thinking: boolean = $state(false);
    thinkingMessage: string = $state("");
    thinkingMessageDots: number = $state(3);
    stopStreaming: boolean = $state(false);
    historyIndex: number = $state(-1);

    // Set by the components that own these elements (InputBar / ChatMessages)
    pivotEl: HTMLElement | null = null;
    inputPromptEl: HTMLTextAreaElement | null = null;

    private webllm: typeof WebLLMType | undefined;
    private engine: WebLLMType.MLCEngine | undefined;

    constructor(
        private sessions: ChatSessionsState,
        private settingsState: SettingsState,
        private attachments: AttachmentsState,
        private rag: RagState,
        private speech: SpeechState,
    ) { }

    private scrollToPivot(): void {
        this.pivotEl?.scrollIntoView({ behavior: "smooth" });
    }

    private focusInput(): void {
        this.inputPromptEl?.focus();
    }

    // The WebGPU device can crash/reset (usually OOM). webllm's engine becomes unusable after
    // that ("has already been disposed" on the next call) — force a fresh engine on next send.
    isDeviceLostError(rawMessage: string): boolean {
        return rawMessage.includes("Device was lost")
            || rawMessage.includes("has already been disposed")
            || rawMessage.includes("GPUDeviceLostInfo")
            || rawMessage.includes("DEVICE_REMOVED")
            || rawMessage.includes("requestDevice");
    }

    describeProcessError(error: unknown): string {
        const rawMessage = error instanceof Error ? error.message : String(error);

        const contextMatch = rawMessage.match(/prompt tokens: (\d+); context window size: (\d+)/);
        if (contextMatch) {
            const [, numPromptTokens, contextWindowSize] = contextMatch;
            return `El mensaje es demasiado grande para el modelo actual (contexto de ${contextWindowSize} tokens, se necesitan ${numPromptTokens}). Prueba: quitar el adjunto o el contexto de conocimiento, acortar el mensaje, o elegir un modelo con más contexto en Configuración.`;
        }

        if (this.isDeviceLostError(rawMessage)) {
            this.loadedModel = "";
            return "Se perdió la conexión con la GPU (memoria insuficiente o el navegador reinició el dispositivo). El modelo se volverá a cargar automáticamente en tu próximo mensaje; si vuelve a pasar, prueba con un modelo más liviano en Configuración.";
        }

        return `Error al procesar la solicitud: ${rawMessage}`;
    }

    private appendErrorAsAssistantMessage(msg: string): void {
        const messages = this.sessions.messages;
        const lastMessage = messages[messages.length - 1];
        if (lastMessage && lastMessage.role === "assistant" && lastMessage.content === "") {
            messages[messages.length - 1].content = msg;
        } else {
            this.sessions.messages = [
                ...messages,
                {
                    role: "assistant",
                    content: msg,
                },
            ];
        }
    }

    handleSelectedModelUpdated(): void {
        console.log(`Model: ${this.settingsState.settings.selectedModel}`);
        this.errorMessage = "";
        this.infoMessage =
            "El próximo mensaje cargará el modelo seleccionado. El historial se mantendrá.";
    }

    async preloadWebllm(): Promise<void> {
        if (!this.webllm) {
            this.webllm = await import("@mlc-ai/web-llm");
        }
    }

    async loadModel(): Promise<void> {
        try {
            const selectedModel = this.settingsState.settings.selectedModel;
            console.log(`Model: ${selectedModel}`);
            if (selectedModel === this.loadedModel) {
                console.log("Model already loaded");
                return;
            }

            await this.preloadWebllm();

            this.loadingModel = true;
            this.downloadProgress = 0;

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

                this.infoMessage = parseResult.data.text.replace(
                    ": 0MB loaded. 0% completed, 0 secs elapsed.",
                    "",
                );

                this.downloadProgress = Math.round(parseResult.data.progress * 100);
            };

            this.infoMessage = `Cargando ${selectedModel}...`;
            const mlConfig = this.webllm!.prebuiltAppConfig as any;
            mlConfig.useIndexedDBCache = this.settingsState.settings.useIndexedDBCache;
            this.engine = await this.webllm!.CreateMLCEngine(selectedModel, {
                appConfig: mlConfig,
                initProgressCallback,
            });

            this.infoMessage = "";
            this.downloadProgress = 0;
            this.loadingModel = false;
            this.loadedModel = selectedModel;
            await tick();
            this.focusInput();

            setInterval(() => {
                if (!this.thinking) {
                    this.thinkingMessageDots = 0;
                    return;
                }

                this.scrollToPivot();

                this.thinkingMessage = "Pensando";
                for (let i = 1; i <= this.thinkingMessageDots; i++) {
                    this.thinkingMessage += ".";
                }

                this.thinkingMessageDots++;
                if (this.thinkingMessageDots > 3) {
                    this.thinkingMessageDots = 1;
                }
            }, 500);
        } catch (error) {
            const rawMessage = error instanceof Error ? error.message : String(error);
            const msg = this.isDeviceLostError(rawMessage)
                ? "El controlador de video perdió el dispositivo GPU y no pudo iniciar el modelo (falla de driver, sobrecarga o falta de VRAM). Prueba: recargar la página, cerrar otras apps/pestañas que usen la GPU, o actualizar el driver de video."
                : `Error al iniciar el modelo: ${error}`;
            console.error(msg, error);
            this.errorMessage = msg;
            this.loadingModel = false;
            this.downloadProgress = 0;
            this.infoMessage = "";
        }
    }

    handlePromtKeyDown(e: KeyboardEvent): void {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            this.processPromt();
            return;
        }

        const userMsgs = this.sessions.messages
            .filter((m) => m.role === "user")
            .map((m) => m.content as string);

        if (e.key === "ArrowUp") {
            if (userMsgs.length > 0) {
                e.preventDefault();
                if (this.historyIndex === -1) {
                    this.historyIndex = userMsgs.length - 1;
                } else if (this.historyIndex > 0) {
                    this.historyIndex--;
                }
                this.promt = userMsgs[this.historyIndex];
                tick().then(() => {
                    if (this.inputPromptEl) {
                        this.inputPromptEl.selectionStart = this.inputPromptEl.selectionEnd = this.promt.length;
                    }
                });
            }
        } else if (e.key === "ArrowDown") {
            if (this.historyIndex !== -1) {
                e.preventDefault();
                if (this.historyIndex < userMsgs.length - 1) {
                    this.historyIndex++;
                    this.promt = userMsgs[this.historyIndex];
                } else {
                    this.historyIndex = -1;
                    this.promt = "";
                }
                tick().then(() => {
                    if (this.inputPromptEl) {
                        this.inputPromptEl.selectionStart = this.inputPromptEl.selectionEnd = this.promt.length;
                    }
                });
            }
        }
    }

    private async handleFullResponse(
        messagesToProcess: WebLLMType.ChatCompletionMessageParam[],
        onToolCallsCaptured?: (tcs: any[]) => void
    ): Promise<string> {
        const useTools = modelSupportsTools(this.settingsState.settings.selectedModel);
        const reply = await this.engine!.chat.completions.create({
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

    private async handleChunksResponse(
        messagesToProcess: WebLLMType.ChatCompletionMessageParam[],
        onToolCallsCaptured?: (tcs: any[]) => void
    ): Promise<string> {
        const startTime = performance.now();
        let firstTokenTime: number | null = null;
        let tokenCount = 0;

        const useTools = modelSupportsTools(this.settingsState.settings.selectedModel);
        const chunks = await this.engine!.chat.completions.create({
            messages: messagesToProcess,
            temperature: 0.7,
            stream: true,
            ...(useTools ? { tools: tools as any } : {}),
        });

        this.writtingResponse = true;
        let fullReplyContent = "";
        let accumulatedToolCalls: any[] = [];

        for await (const chunk of chunks) {
            if (this.stopStreaming) {
                break;
            }

            const text = chunk.choices[0].delta.content ?? "";
            const messages = this.sessions.messages;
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
            this.scrollToPivot();
        }

        const endTime = performance.now();
        const totalTimeSec = (endTime - startTime) / 1000;
        const ttftMs = firstTokenTime ? Math.round(firstTokenTime - startTime) : 0;
        const tokensPerSec = totalTimeSec > 0 ? (tokenCount / totalTimeSec).toFixed(1) : "0.0";

        // Save real-time performance statistics to Assistant message
        const messages = this.sessions.messages;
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

    private buildMessagesToProcess(systemMessageContent: string, extraUserMessage?: ChatMessage): WebLLMType.ChatCompletionMessageParam[] {
        const mapped = this.sessions.messages.map(m => {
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
                    content: toApiContent(m)
                } as WebLLMType.ChatCompletionMessageParam;
            }
        });

        const messagesToProcess: WebLLMType.ChatCompletionMessageParam[] = [
            { role: "system", content: systemMessageContent },
            ...mapped,
        ];

        if (extraUserMessage) {
            messagesToProcess.push({ role: "user", content: toApiContent(extraUserMessage) });
        }

        return messagesToProcess;
    }

    private applyInteractiveForm(msgIndex: number, capturedToolCalls: any[]): void {
        const toolCall = capturedToolCalls[0];
        try {
            const args = typeof toolCall.function.arguments === "string"
                ? JSON.parse(toolCall.function.arguments)
                : toolCall.function.arguments;

            const formName = toolCall.function.name;
            const messages = this.sessions.messages;
            messages[msgIndex].tool_calls = capturedToolCalls;
            messages[msgIndex].interactiveForm = {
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

    async processPromt(): Promise<void> {
        const pendingAttachments = this.attachments.pendingAttachments;
        if (this.promt.trim().length === 0 && pendingAttachments.length === 0) return;

        await this.loadModel();
        this.thinking = true;
        this.stopStreaming = false;

        try {
            const settings = this.settingsState.settings;

            // Read selected local text files for RAG injection
            let contextText = "";
            for (const file of this.rag.indexedFiles) {
                if (file.selected) {
                    try {
                        let text = "";
                        if (file.fileObj) {
                            text = await file.fileObj.text();
                        } else if (file.handle) {
                            const fileData = await file.handle.getFile();
                            text = await fileData.text();
                        }
                        contextText += `\n--- ARCHIVO: ${file.relativePath} ---\n${capText(text, file.relativePath)}\n`;
                    } catch (fileErr) {
                        console.error(`Error reading ${file.relativePath}`, fileErr);
                    }
                }
            }

            const systemMessageContentWithContext = contextText
                ? `${settings.systemMessageContent}\n\n[CONTEXTO LOCAL COMPARTIDO POR EL USUARIO]\nUsa la siguiente información de los archivos locales del usuario para responder su consulta de forma offline y privada:\n${contextText}\n`
                : settings.systemMessageContent;

            const attachmentsForMessage = this.attachments.take();

            const userMessage: ChatMessage = {
                role: "user",
                content: this.promt,
                ragContext: contextText
                    ? {
                        files: this.rag.indexedFiles.filter(f => f.selected).map(f => f.relativePath),
                        text: contextText,
                    }
                    : undefined,
                attachments: attachmentsForMessage.length > 0 ? attachmentsForMessage : undefined,
            };

            const messagesToProcess = this.buildMessagesToProcess(systemMessageContentWithContext, userMessage);

            this.promt = "";

            this.sessions.messages = [
                ...this.sessions.messages,
                userMessage,
                {
                    role: "assistant",
                    content: "",
                },
            ];

            await tick();
            this.scrollToPivot();

            let capturedToolCalls: any[] = [];
            const onToolCallsCaptured = (tcs: any[]) => {
                capturedToolCalls = tcs;
            };

            const handler = settings.streamResponses
                ? (msgs: WebLLMType.ChatCompletionMessageParam[]) => this.handleChunksResponse(msgs, onToolCallsCaptured)
                : (msgs: WebLLMType.ChatCompletionMessageParam[]) => this.handleFullResponse(msgs, onToolCallsCaptured);

            const fullReplyContent = await handler(messagesToProcess);
            const parsedReplyContent = fullReplyContent ? await marked.parse(fullReplyContent) : "";
            console.log(parsedReplyContent);

            const messages = this.sessions.messages;
            messages[messages.length - 1].content = parsedReplyContent;

            if (capturedToolCalls.length > 0) {
                this.applyInteractiveForm(messages.length - 1, capturedToolCalls);
            }

            this.promt = "";
            this.writtingResponse = false;

            if (settings.autoPlayAudio && fullReplyContent) {
                this.speech.speakText(fullReplyContent, messages.length - 1, settings);
            }

            // Save inside current session
            this.sessions.autoTitleFromFirstUserMessage();
            this.sessions.persistMessages();
        } catch (error) {
            const msg = this.describeProcessError(error);
            console.error(msg, error);
            this.appendErrorAsAssistantMessage(msg);
        }

        this.focusInput();
        this.thinking = false;
        this.writtingResponse = false;
        this.stopStreaming = false;
        this.historyIndex = -1;
    }

    async continueGenerationAfterTool(): Promise<void> {
        await this.loadModel();
        this.thinking = true;
        this.stopStreaming = false;

        try {
            const settings = this.settingsState.settings;
            const messagesToProcess = this.buildMessagesToProcess(settings.systemMessageContent);

            this.sessions.messages = [
                ...this.sessions.messages,
                {
                    role: "assistant",
                    content: "",
                },
            ];

            await tick();
            this.scrollToPivot();

            let capturedToolCalls: any[] = [];
            const onToolCallsCaptured = (tcs: any[]) => {
                capturedToolCalls = tcs;
            };

            const handler = settings.streamResponses
                ? (msgs: WebLLMType.ChatCompletionMessageParam[]) => this.handleChunksResponse(msgs, onToolCallsCaptured)
                : (msgs: WebLLMType.ChatCompletionMessageParam[]) => this.handleFullResponse(msgs, onToolCallsCaptured);

            const fullReplyContent = await handler(messagesToProcess);
            const parsedReplyContent = fullReplyContent ? await marked.parse(fullReplyContent) : "";

            const messages = this.sessions.messages;
            messages[messages.length - 1].content = parsedReplyContent;

            if (capturedToolCalls.length > 0) {
                this.applyInteractiveForm(messages.length - 1, capturedToolCalls);
            }

            this.promt = "";
            this.writtingResponse = false;

            if (settings.autoPlayAudio && fullReplyContent) {
                this.speech.speakText(fullReplyContent, messages.length - 1, settings);
            }

            // Save inside current session
            this.sessions.persistMessages();
        } catch (error) {
            const msg = this.describeProcessError(error);
            console.error(msg, error);
            this.appendErrorAsAssistantMessage(msg);
        }

        this.focusInput();
        this.thinking = false;
        this.writtingResponse = false;
        this.stopStreaming = false;
        this.historyIndex = -1;
    }

    async submitToolResponse(msgIndex: number): Promise<void> {
        const messages = this.sessions.messages;
        const msg = messages[msgIndex];
        if (!msg || !msg.interactiveForm) return;

        msg.interactiveForm.submitted = true;
        this.sessions.messages = messages;

        let payload = msg.interactiveForm.name === "ask_user_text"
            ? { answer: msg.interactiveForm.answer }
            : { selected: msg.interactiveForm.answer };

        const toolMessage: ChatMessage = {
            role: "tool",
            tool_call_id: msg.interactiveForm.id,
            name: msg.interactiveForm.name,
            content: JSON.stringify(payload)
        };

        this.sessions.messages = [...this.sessions.messages, toolMessage];

        // Save inside current session
        this.sessions.persistMessages();

        await this.continueGenerationAfterTool();
    }

    handleChecklistChange(msgIndex: number, option: string, checked: boolean): void {
        const messages = this.sessions.messages;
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
            this.sessions.messages = messages;
        }
    }

    handleRadioChange(msgIndex: number, option: string): void {
        const messages = this.sessions.messages;
        const msg = messages[msgIndex];
        if (msg && msg.interactiveForm) {
            msg.interactiveForm.answer = option;
            this.sessions.messages = messages;
        }
    }

    stopResponse(): void {
        console.log("Stopping response...");
        this.stopStreaming = true;
        this.engine?.interruptGenerate();
    }
}

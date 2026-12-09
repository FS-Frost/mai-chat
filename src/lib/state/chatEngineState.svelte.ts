import type * as WebLLMType from "@mlc-ai/web-llm";
import { tick } from "svelte";
import { getTools, type ChatMessage } from "$lib/types/chat";
import { InitProgress } from "$lib/types/settings";
import { defaultModelKey, effectiveContextWindow, findModel, findModelById, modelDisplayName, models, paramsBillions, resolveVariant, type ModelEntry } from "$lib/models";
import { device } from "$lib/hardware/deviceState.svelte";
import { buildKnowledgeContext, type KnowledgeContext, type KnowledgeGroup } from "$lib/context/knowledge";
import { fitHistory } from "$lib/context/history";
import { stripThinking } from "$lib/context/thinking";
import { calibrateTokens, estimateTokens, getCharsPerToken, MESSAGE_OVERHEAD_TOKENS, REPLY_RESERVE_TOKENS } from "$lib/context/tokens";
import { FEED_START_CHARS_PER_TOKEN, prefillCost, singleShotTokens, stepTokens, takePart } from "$lib/context/feeding";
import { findMentions } from "$lib/context/mentions";

// Automatic retries when a request turns out larger than the context window.
const MAX_CONTEXT_RETRIES = 2;
const DEFAULT_TEMPERATURE = 0.7;
// Analysis quick actions: lower temperature = less echoing and fewer made-up details.
const QUICK_ACTION_TEMPERATURE = 0.3;
// Thrown when the user presses Stop while files are being fed.
const FEED_STOPPED = "mai:feed-stopped";
import type { ChatSessionsState } from "./chatSessionsState.svelte";
import type { SettingsState } from "./settingsState.svelte";
import type { AttachmentsState } from "./attachmentsState.svelte";
import { buildAttachmentsBlock, toApiContent } from "./attachmentsState.svelte";
import type { KnowledgeStore } from "./knowledgeStore.svelte";
import type { Project, ProjectsState } from "./projectsState.svelte";
import type { SpeechState } from "./speechState.svelte";
import { t } from "$lib/i18n/index.svelte";

export class ChatEngineState {
    loadedModel: string = $state("");
    cachedModels: string[] = $state([]);
    // False until the first refreshCachedModels() finishes, so the UI doesn't flash the download card.
    cacheChecked: boolean = $state(false);
    deletingModel: string = $state("");
    // null = not checked yet.
    webgpuSupported: boolean | null = $state(null);
    // GPU the browser hands to WebGPU (null = not checked yet, "none" = no adapter available).
    gpuInfo: { vendor: string; architecture: string; description: string } | "none" | null = $state(null);
    // Diagnostics: exactly what the last request sent to the model.
    lastRequest: { at: number; model: string; messages: WebLLMType.ChatCompletionMessageParam[] } | null = $state(null);
    // Diagnostics: token breakdown of the last request (estimates).
    lastContextInfo: {
        window: number; f16: boolean; system: number; knowledge: number; history: number; current: number; dropped: number;
    } | null = $state(null);
    // GPU supports the `shader-f16` feature (null = not detected yet).
    supportsF16: boolean | null = $state(null);
    // Context window the loaded engine was created with.
    loadedContext: number = $state(0);

    // Catalog entry for the selected model (falls back to the default if the key is unknown).
    get selectedEntry(): ModelEntry {
        return findModel(this.settingsState.settings.selectedModel) ?? findModel(defaultModelKey)!;
    }

    get selectedVariant(): { id: string; f16: boolean; vram: number } {
        return resolveVariant(this.selectedEntry, this.supportsF16);
    }

    // web-llm id that will be loaded for the selected model.
    get selectedModelId(): string {
        return this.selectedVariant.id;
    }

    get activeContextWindow(): number {
        return effectiveContextWindow(this.selectedEntry, this.settingsState.settings.contextWindow);
    }

    // Display name for any web-llm id (catalog name, or the raw id for retired models).
    modelLabel(id: string): string {
        const entry = findModelById(id);
        return entry ? modelDisplayName(entry) : id;
    }

    // The selected model can be used without a download (already in memory or in the browser cache).
    get selectedModelReady(): boolean {
        const selected = this.selectedModelId;
        return this.loadedModel === selected || this.cachedModels.includes(selected);
    }

    // Sending is impossible: no WebGPU, or the selected model still has to be downloaded.
    get inputBlocked(): boolean {
        return this.webgpuSupported === false
            || (this.cacheChecked && !this.selectedModelReady && !this.loadingModel);
    }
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
    private thinkingTicker: ReturnType<typeof setInterval> | undefined;
    // Temperature for the request in progress (quick actions use a lower one); default 0.7.
    private requestTemperature: number | undefined;
    // While long context is being fed in steps (see src/lib/context/feeding.ts).
    feedProgress: { done: number; total: number } | null = $state(null);
    // What web-llm holds in its KV cache after a fed request: the exact messages sent plus the raw
    // reply. A follow-up in the same conversation with the same files can then add just the new
    // question (web-llm only prefills it). Cleared whenever anything else uses the engine.
    private kvState: {
        sessionId: string;
        modelId: string;
        window: number;
        feedKey: string;
        messages: WebLLMType.ChatCompletionMessageParam[];
        tokens: number;
        sessionLength: number;
    } | null = null;
    private engine: WebLLMType.MLCEngine | undefined;
    // Requests completed since the model was loaded: the first one includes shader compilation, so
    // its speeds aren't measurements of the device.
    private requestsSinceLoad = 0;
    // The prefill the GPU is working on (until the first token arrives), to learn from a GPU loss.
    private prefillInFlight: { cost: number; paramsB: number } | null = null;
    // Set by the fed flow right before calling the reply handler (see startRequestPrefill).
    private prefillHint: { newTokens: number; contextTokens: number } | null = null;

    constructor(
        private sessions: ChatSessionsState,
        private settingsState: SettingsState,
        private attachments: AttachmentsState,
        private globalKnowledge: KnowledgeStore,
        private projects: ProjectsState,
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
            return t("engine.contextTooLarge", { ctx: contextWindowSize, needed: numPromptTokens });
        }

        if (this.isNoAdapterError(rawMessage)) {
            this.loadedModel = "";
            return t("engine.noAdapter");
        }

        if (this.isDeviceLostError(rawMessage)) {
            // Lost while prefilling: this device can't take steps that big; feed smaller next time.
            if (this.prefillInFlight) {
                device.recordPrefillLoss(this.prefillInFlight.cost, this.prefillInFlight.paramsB);
            }
            this.prefillInFlight = null;
            this.loadedModel = "";
            return t("engine.deviceLost");
        }

        this.prefillInFlight = null;
        return t("engine.processError", { msg: rawMessage });
    }

    // Marks the start of a prefill of `newTokens` over `contextTokens` already cached.
    private startPrefill(newTokens: number, contextTokens = 0): void {
        this.prefillInFlight = { cost: prefillCost(newTokens, contextTokens), paramsB: paramsBillions(this.selectedEntry) };
    }

    // Prefill of a whole request: what the fed flow said it adds (only the question over the files
    // already read), or else the whole request (web-llm may reuse part of it: an upper bound).
    private startRequestPrefill(messages: WebLLMType.ChatCompletionMessageParam[]): void {
        const hint = this.prefillHint;
        this.prefillHint = null;
        if (hint) this.startPrefill(hint.newTokens, hint.contextTokens);
        else this.startPrefill(ChatEngineState.requestTokens(messages));
    }

    private static requestTokens(messages: WebLLMType.ChatCompletionMessageParam[]): number {
        return messages.reduce((sum, m) => sum + ChatEngineState.apiTokens(m), 0);
    }

    // Speeds web-llm reports for a request (usage.extra) -> this device's measurements. Skips the
    // first request after loading (shader compilation) and samples too short to mean anything.
    private recordSpeeds(usage: WebLLMType.CompletionUsage | undefined): void {
        if (!usage) return;
        const warm = this.requestsSinceLoad > 0;
        this.requestsSinceLoad++;
        const entry = findModelById(this.loadedModel);
        if (!warm || !entry || !usage.extra) return;
        device.recordSpeeds(entry, {
            decode: usage.completion_tokens >= 16 ? usage.extra.decode_tokens_per_s : undefined,
            prefill: usage.prompt_tokens >= 128 ? usage.extra.prefill_tokens_per_s : undefined,
        });
    }

    // Until the user picks a model, select the general model that suits this device (or a catalog
    // model already downloaded, so nothing is downloaded again).
    suggestModelForDevice(): void {
        const settings = this.settingsState.settings;
        if (settings.modelChosen) return;
        const recommended = device.recommendedFor("general") ?? findModel(defaultModelKey)!;
        const downloaded = models.filter((m) => this.cachedModels.includes(resolveVariant(m, this.supportsF16).id));
        let pick: ModelEntry;
        if (downloaded.length === 0) {
            pick = recommended;
        } else if (downloaded.some((m) => m.key === settings.selectedModel)) {
            return;
        } else {
            pick = downloaded.find((m) => m.key === recommended.key) ?? downloaded[0];
        }
        if (pick.key === settings.selectedModel) return;
        settings.selectedModel = pick.key;
        this.settingsState.save();
        console.log(`[mai] suggested model for this device: ${pick.key}`);
    }

    // Error messages are flagged so they render as error bubbles and are never sent to the model.
    private appendErrorMessage(msg: string): void {
        const messages = this.sessions.messages;
        const lastMessage = messages[messages.length - 1];
        if (lastMessage && lastMessage.role === "assistant" && lastMessage.content === "") {
            messages[messages.length - 1].content = msg;
            messages[messages.length - 1].error = true;
        } else {
            this.sessions.messages = [
                ...messages,
                {
                    role: "assistant",
                    content: msg,
                    error: true,
                },
            ];
        }
        this.sessions.persistMessages();
    }

    // Retry the request that produced the error bubble at errorIndex (must be the last message).
    async retryFromError(errorIndex: number): Promise<void> {
        const messages = this.sessions.messages;
        if (this.thinking || errorIndex !== messages.length - 1 || !messages[errorIndex]?.error) {
            return;
        }

        const previous = messages[errorIndex - 1];
        if (previous?.role === "tool") {
            this.sessions.messages = messages.slice(0, errorIndex);
            await this.continueGenerationAfterTool();
            return;
        }

        if (previous?.role !== "user") {
            return;
        }

        // Drop the failed user turn and resend it as-is, so it isn't duplicated.
        this.sessions.messages = messages.slice(0, errorIndex - 1);
        this.promt = previous.content;
        this.attachments.pendingAttachments = previous.attachments ?? [];
        await this.processPromt();
    }

    // Animates "Thinking..." dots. Started once; loading another model must not stack intervals.
    private startThinkingTicker(): void {
        if (this.thinkingTicker) {
            return;
        }

        this.thinkingTicker = setInterval(() => {
            if (!this.thinking) {
                this.thinkingMessageDots = 0;
                return;
            }

            this.scrollToPivot();

            this.thinkingMessage = this.feedProgress
                ? t("feed.reading", { done: this.feedProgress.done, total: this.feedProgress.total })
                : t("message.thinking");
            for (let i = 1; i <= this.thinkingMessageDots; i++) {
                this.thinkingMessage += ".";
            }

            this.thinkingMessageDots++;
            if (this.thinkingMessageDots > 3) {
                this.thinkingMessageDots = 1;
            }
        }, 500);
    }

    detectWebgpu(): void {
        this.webgpuSupported = typeof navigator !== "undefined" && "gpu" in navigator;
    }

    // Same request web-llm makes (high-performance), so this reports the GPU the model will use.
    async detectGpuInfo(): Promise<void> {
        if (typeof navigator === "undefined" || !("gpu" in navigator)) {
            this.gpuInfo = "none";
            return;
        }
        try {
            const gpu = (navigator as any).gpu;
            const adapter = await gpu.requestAdapter({ powerPreference: "high-performance" });
            if (!adapter) {
                this.gpuInfo = "none";
                return;
            }
            const info = adapter.info ?? (await adapter.requestAdapterInfo?.()) ?? {};
            // Picks the q4f16 or q4f32 variant of each model.
            this.supportsF16 = adapter.features?.has?.("shader-f16") ?? null;
            this.gpuInfo = {
                vendor: info.vendor ?? "",
                architecture: info.architecture ?? "",
                description: info.description ?? "",
            };
            // Classifies the device and restores what was measured on this GPU before.
            device.setAdapter({
                ...this.gpuInfo,
                isFallback: Boolean(info.isFallbackAdapter ?? adapter.isFallbackAdapter),
            });
        } catch (error) {
            console.warn("Failed to read GPU adapter info", error);
            this.gpuInfo = "none";
        }
    }

    private isNoAdapterError(rawMessage: string): boolean {
        return rawMessage.includes("Unable to find a compatible GPU");
    }

    private recordRequest(messages: WebLLMType.ChatCompletionMessageParam[]): void {
        this.lastRequest = {
            at: Date.now(),
            model: this.loadedModel,
            // JSON round-trip: the messages may be Svelte state proxies (structuredClone rejects those).
            messages: JSON.parse(JSON.stringify(messages)),
        };
        // Snapshot: logging the $state field directly would show a Proxy in the console.
        console.debug("[mai] context sent to the model", $state.snapshot(this.lastRequest));
    }

    handleSelectedModelUpdated(): void {
        console.log(`Model: ${this.selectedModelId}`);
        this.errorMessage = "";
        this.infoMessage = t("engine.modelChanged");
    }

    async preloadWebllm(): Promise<void> {
        if (!this.webllm) {
            this.webllm = await import("@mlc-ai/web-llm");
        }
    }

    async loadModel(): Promise<void> {
        let loadingParams = 0;
        try {
            // Resolve the f16/f32 variant first: it depends on the GPU's features.
            if (this.supportsF16 === null) {
                await this.detectGpuInfo();
            }
            const selectedModel = this.selectedModelId;
            const contextWindow = this.activeContextWindow;
            console.log(`Model: ${selectedModel} @ ${contextWindow} tokens`);
            if (selectedModel === this.loadedModel && contextWindow === this.loadedContext) {
                console.log("Model already loaded");
                return;
            }

            await this.preloadWebllm();

            loadingParams = paramsBillions(this.selectedEntry);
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

            this.infoMessage = t("banner.loading", { model: this.modelLabel(selectedModel) });
            // Free the previous model's VRAM before loading another one.
            if (this.engine) {
                try {
                    await this.engine.unload();
                } catch (unloadError) {
                    // After a GPU device loss the engine is already disposed; nothing left to free.
                    console.warn("Failed to unload previous engine", unloadError);
                }
                this.engine = undefined;
                this.loadedModel = "";
                this.loadedContext = 0;
            }

            const cacheBackend = this.settingsState.settings.useIndexedDBCache ? "indexeddb" : "cache";
            this.engine = await this.webllm!.CreateMLCEngine(
                selectedModel,
                { appConfig: this.appConfigFor(cacheBackend), initProgressCallback },
                // Note: prefill_chunk_size can't be overridden here; web-llm takes it from the
                // compiled model metadata (2048 for most models).
                { context_window_size: contextWindow },
            );
            this.loadedContext = contextWindow;
            this.kvState = null;
            this.requestsSinceLoad = 0;
            device.recordLoaded(loadingParams);

            this.infoMessage = "";
            this.downloadProgress = 0;
            this.loadingModel = false;
            this.loadedModel = selectedModel;
            void this.refreshCachedModels();
            await tick();
            this.focusInput();
            this.startThinkingTicker();
        } catch (error) {
            const rawMessage = error instanceof Error ? error.message : String(error);
            // Losing the GPU while loading usually means the model doesn't fit in its memory.
            if (loadingParams > 0 && this.isDeviceLostError(rawMessage)) {
                device.recordLoadFailure(loadingParams);
            }
            const msg = this.isNoAdapterError(rawMessage)
                ? t("engine.noAdapter")
                : this.isDeviceLostError(rawMessage)
                    ? t("engine.deviceLostOnLoad")
                    : t("engine.loadError", { msg: rawMessage });
            void this.detectGpuInfo();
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
        const useTools = this.selectedEntry.category === "tools";
        this.recordRequest(messagesToProcess);
        this.startRequestPrefill(messagesToProcess);
        const reply = await this.engine!.chat.completions.create({
            stream: false,
            temperature: this.requestTemperature ?? DEFAULT_TEMPERATURE,
            messages: messagesToProcess,
            ...(useTools ? { tools: getTools() as any } : {}),
        });
        this.prefillInFlight = null;
        this.learnFromUsage(messagesToProcess, reply.usage?.prompt_tokens);
        this.recordSpeeds(reply.usage);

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

        const useTools = this.selectedEntry.category === "tools";
        this.recordRequest(messagesToProcess);
        this.startRequestPrefill(messagesToProcess);
        const chunks = await this.engine!.chat.completions.create({
            messages: messagesToProcess,
            temperature: this.requestTemperature ?? DEFAULT_TEMPERATURE,
            stream: true,
            // The last chunk then carries the real prompt token count (and no choices).
            stream_options: { include_usage: true },
            ...(useTools ? { tools: getTools() as any } : {}),
        });

        this.writtingResponse = true;
        let fullReplyContent = "";
        let accumulatedToolCalls: any[] = [];

        for await (const chunk of chunks) {
            // The first chunk means the prefill is over.
            this.prefillInFlight = null;
            if (chunk.usage) {
                this.learnFromUsage(messagesToProcess, chunk.usage.prompt_tokens);
                this.recordSpeeds(chunk.usage);
            }
            if (this.stopStreaming) {
                break;
            }
            if (chunk.choices.length === 0) {
                continue;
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

    private toApiMessage(m: ChatMessage): WebLLMType.ChatCompletionMessageParam {
        if (m.role === "tool") {
            return { role: "tool", tool_call_id: m.tool_call_id, name: m.name, content: m.content } as WebLLMType.ChatCompletionMessageParam;
        }
        if (m.role === "assistant") {
            // Reasoning (<think>) is never sent back to the model.
            const content = stripThinking(m.content);
            return (m.tool_calls
                ? { role: "assistant", content: content || null, tool_calls: m.tool_calls }
                : { role: "assistant", content }) as WebLLMType.ChatCompletionMessageParam;
        }
        return { role: m.role, content: toApiContent(m) } as WebLLMType.ChatCompletionMessageParam;
    }

    private static apiTokens(m: WebLLMType.ChatCompletionMessageParam): number {
        const content = typeof m.content === "string" ? m.content : JSON.stringify(m.content ?? "");
        const toolCalls = "tool_calls" in m && m.tool_calls ? JSON.stringify(m.tool_calls) : "";
        return estimateTokens(content + toolCalls) + MESSAGE_OVERHEAD_TOKENS;
    }

    // Builds the request so it never exceeds the context window:
    //   window = reply reserve + system prompt + knowledge + history + current message.
    // Knowledge gets what's left after reserving up to 40% for history; history keeps the most
    // recent turns that fit (oldest dropped first).
    // `excludeTail`: trailing session messages that aren't history yet (when rebuilding a request
    // after the turn's user message and reply placeholder were already appended).
    private buildRequest(
        knowledgeGroups: KnowledgeGroup[],
        query: string,
        currentUser?: ChatMessage,
        excludeTail = 0,
    ): { messages: WebLLMType.ChatCompletionMessageParam[]; knowledge: KnowledgeContext; dropped: number } {
        const window = this.loadedContext || this.activeContextWindow;
        const systemPrompt = this.systemPromptForCurrentConversation;
        const hasKnowledge = knowledgeGroups.some((g) => g.files.length > 0);
        const sessionMessages = excludeTail > 0 ? this.sessions.messages.slice(0, -excludeTail) : this.sessions.messages;
        const history = sessionMessages.filter((m) => !m.error).map((m) => this.toApiMessage(m));
        const current = currentUser ? this.toApiMessage(currentUser) : null;

        const systemTokens = estimateTokens(systemPrompt) + MESSAGE_OVERHEAD_TOKENS;
        const currentTokens = current ? ChatEngineState.apiTokens(current) : 0;
        const historyTokens = history.reduce((sum, m) => sum + ChatEngineState.apiTokens(m), 0);
        const available = Math.max(0, window - REPLY_RESERVE_TOKENS - systemTokens - currentTokens);

        const header = `\n\n${t("llm.ragHeader")}\n`;
        const knowledgeBudget = hasKnowledge
            ? available - Math.min(historyTokens, Math.floor(available * 0.4)) - estimateTokens(header)
            : 0;
        const knowledge = buildKnowledgeContext(knowledgeGroups, query, knowledgeBudget);
        // Mentioned files go right before the question (small models follow the user turn far
        // better than a long system prompt); without a current message they stay in the system.
        const mentionedInUser = !!(current && knowledge.mentionedText);
        const systemKnowledge = mentionedInUser ? knowledge.text : knowledge.text + knowledge.mentionedText;
        const system = systemKnowledge ? `${systemPrompt}${header}${systemKnowledge}` : systemPrompt;
        if (current && mentionedInUser) {
            current.content = `${t("llm.mentionedHeader")}\n${knowledge.mentionedText}\n${t("llm.messageHeader")}\n${current.content}`;
        }
        const knowledgeTokens = knowledge.tokens ? knowledge.tokens + estimateTokens(header) : 0;

        const fitted = fitHistory(history, ChatEngineState.apiTokens, available - knowledgeTokens);
        const keptTokens = fitted.kept.reduce((sum, m) => sum + ChatEngineState.apiTokens(m), 0);

        this.lastContextInfo = {
            window,
            f16: this.selectedVariant.f16,
            system: systemTokens,
            knowledge: knowledgeTokens,
            history: keptTokens,
            current: currentTokens,
            dropped: fitted.dropped,
        };

        const messages: WebLLMType.ChatCompletionMessageParam[] = [
            { role: "system", content: system },
            ...fitted.kept,
            ...(current ? [current] : []),
        ];
        return { messages, knowledge, dropped: fitted.dropped };
    }

    private static requestChars(messages: WebLLMType.ChatCompletionMessageParam[]): number {
        return messages.reduce((sum, m) => {
            const content = typeof m.content === "string" ? m.content : JSON.stringify(m.content ?? "");
            const toolCalls = "tool_calls" in m && m.tool_calls ? JSON.stringify(m.tool_calls) : "";
            return sum + content.length + toolCalls.length;
        }, 0);
    }

    // Real prompt token count reported by the model -> better estimates next time.
    private learnFromUsage(messages: WebLLMType.ChatCompletionMessageParam[], promptTokens: number | undefined): void {
        if (!promptTokens) return;
        const contentTokens = promptTokens - messages.length * MESSAGE_OVERHEAD_TOKENS;
        calibrateTokens(ChatEngineState.requestChars(messages), contentTokens);
    }

    // "prompt tokens: N; context window size: W" from web-llm when the request doesn't fit.
    private static parseOverflow(error: unknown): { needed: number; window: number } | null {
        const raw = error instanceof Error ? error.message : String(error);
        const match = raw.match(/prompt tokens: (\d+); context window size: (\d+)/);
        return match ? { needed: Number(match[1]), window: Number(match[2]) } : null;
    }

    // A follow-up that mentions no files and has no attachments continues the previous fed
    // conversation as-is (the files stay in context and only the new question is prefilled).
    private canContinueFed(userMessage: ChatMessage): boolean {
        const kv = this.kvState;
        if (!kv || userMessage.attachments?.length) return false;
        const question: WebLLMType.ChatCompletionMessageParam = { role: "user", content: userMessage.content };
        return kv.sessionId === this.sessions.currentSessionId
            && kv.modelId === this.loadedModel
            && kv.window === (this.loadedContext || this.activeContextWindow)
            // Nothing else happened in the conversation since (user message + placeholder appended).
            && kv.sessionLength === this.sessions.messages.length - 2
            && findMentions(userMessage.content, this.mentionablePaths).length === 0
            && kv.tokens + ChatEngineState.apiTokens(question) + REPLY_RESERVE_TOKENS <= kv.window;
    }

    private async continueFed(
        userMessage: ChatMessage,
        handler: (msgs: WebLLMType.ChatCompletionMessageParam[]) => Promise<string>,
    ): Promise<string> {
        const kv = this.kvState!;
        const question: WebLLMType.ChatCompletionMessageParam = { role: "user", content: userMessage.content };
        const messages = [...kv.messages, question];
        this.prefillHint = { newTokens: ChatEngineState.apiTokens(question), contextTokens: kv.tokens };
        const reply = await handler(messages);
        this.kvState = {
            ...kv,
            messages: [...messages, { role: "assistant", content: reply }],
            tokens: kv.tokens + ChatEngineState.apiTokens(question) + estimateTokens(reply),
            sessionLength: kv.sessionLength + 2,
        };
        return reply;
    }

    // Whether this request is too big to prefill in one go for the selected model (GPU timeout).
    private needsFeeding(messages: WebLLMType.ChatCompletionMessageParam[]): boolean {
        const total = messages.reduce((sum, m) => sum + ChatEngineState.apiTokens(m), 0);
        return total > singleShotTokens(parseFloat(this.selectedEntry.params));
    }

    // Generates the reply for a request whose context is too big for one prefill: system + a short
    // history first, then the files in steps sized for the model (each answered with one token),
    // then the question as the single new message. Reuses the previous fed conversation when the
    // user just continues it with the same files.
    private async generateFed(
        knowledge: KnowledgeContext,
        userMessage: ChatMessage,
        handler: (msgs: WebLLMType.ChatCompletionMessageParam[]) => Promise<string>,
    ): Promise<string> {
        const paramsB = parseFloat(this.selectedEntry.params);
        const window = this.loadedContext || this.activeContextWindow;
        const useTools = this.selectedEntry.category === "tools";
        const attachments = buildAttachmentsBlock(userMessage.attachments);
        const feedText = [knowledge.mentionedText, knowledge.text, attachments ? `${t("llm.attachmentsHeader")}\n${attachments}` : ""]
            .filter(Boolean)
            .join("\n");
        const system = `${this.systemPromptForCurrentConversation}\n\n${t("llm.feedIntro")}`;
        const question: WebLLMType.ChatCompletionMessageParam = { role: "user", content: userMessage.content };
        const feedKey = `${system}\n${feedText}`;
        const sessionId = this.sessions.currentSessionId;
        // Session messages before this turn (the user message and reply placeholder are appended).
        const previousLength = this.sessions.messages.length - 2;

        const reusable = this.kvState
            && this.kvState.sessionId === sessionId
            && this.kvState.modelId === this.loadedModel
            && this.kvState.window === window
            && this.kvState.feedKey === feedKey
            && this.kvState.sessionLength === previousLength
            && this.kvState.tokens + ChatEngineState.apiTokens(question) + REPLY_RESERVE_TOKENS <= window;

        let messages: WebLLMType.ChatCompletionMessageParam[];
        if (reusable) {
            messages = [...this.kvState!.messages, question];
            this.prefillHint = { newTokens: ChatEngineState.apiTokens(question), contextTokens: this.kvState!.tokens };
        } else {
            this.kvState = null;
            // History must fit in the first step together with the system prompt.
            const systemTokens = estimateTokens(system) + MESSAGE_OVERHEAD_TOKENS;
            const history = this.sessions.messages.slice(0, previousLength).filter((m) => !m.error).map((m) => this.toApiMessage(m));
            const historyBudget = Math.max(0, Math.floor(singleShotTokens(paramsB) * 0.5) - systemTokens);
            const fitted = fitHistory(history, ChatEngineState.apiTokens, historyBudget);
            messages = [{ role: "system", content: system }, ...fitted.kept];

            const ack = t("llm.feedAck");
            const overhead = estimateTokens(ack) + 3 * MESSAGE_OVERHEAD_TOKENS;
            // Room left for files: the question and the reply must still fit afterwards.
            const maxContext = window - REPLY_RESERVE_TOKENS - ChatEngineState.apiTokens(question);
            // Conservative until measured: an oversized step is what crashes the GPU.
            let ratio = Math.min(getCharsPerToken(), FEED_START_CHARS_PER_TOKEN);
            let contextTokens = Math.ceil(messages.reduce((sum, m) => {
                const text = typeof m.content === "string" ? m.content : "";
                return sum + text.length;
            }, 0) / ratio) + messages.length * MESSAGE_OVERHEAD_TOKENS;
            let rest = feedText;
            let done = 0;
            const estimateTotal = (lastChars: number) => done + Math.max(1, Math.ceil(rest.length / Math.max(lastChars, 1)));

            this.feedProgress = { done: 0, total: estimateTotal(stepTokens(paramsB, contextTokens) * ratio * 0.85) };
            while (rest.length > 0) {
                if (this.stopStreaming) throw new Error(FEED_STOPPED);
                // Each step sized live: GPU-safe for the current context, and within the window.
                const budget = Math.min(stepTokens(paramsB, contextTokens), maxContext - contextTokens) - overhead;
                const [part, remaining] = takePart(rest, budget, ratio);
                if (!part) break; // window full for this model: answer with what was read
                const content = `${part}\n\n${ack}`;
                messages.push({ role: "user", content });
                let reply: WebLLMType.ChatCompletion;
                try {
                    // The first step prefills everything sent so far; later ones only the new part.
                    if (done === 0) this.startPrefill(ChatEngineState.requestTokens(messages));
                    else this.startPrefill(ChatEngineState.apiTokens(messages[messages.length - 1]), contextTokens);
                    reply = await this.engine!.chat.completions.create({
                        messages,
                        temperature: 0,
                        max_tokens: 1,
                        ...(useTools ? { tools: getTools() as any } : {}),
                    });
                    this.prefillInFlight = null;
                    this.recordSpeeds(reply.usage);
                } catch (error) {
                    if (!ChatEngineState.parseOverflow(error)) throw error;
                    this.prefillInFlight = null;
                    messages.pop();
                    break;
                }
                messages.push({ role: "assistant", content: reply.choices[0]?.message.content ?? "" });
                this.learnFromUsage(messages.slice(-2), reply.usage?.prompt_tokens);
                // Real count of what's now cached: prefilled tokens (+ the reply token). The first step
                // prefills everything (system + history + part), later ones only the new part.
                const prefilled = (reply.usage?.prompt_tokens ?? Math.ceil(content.length / ratio)) + (reply.usage?.completion_tokens ?? 1);
                contextTokens = done === 0 ? prefilled : contextTokens + prefilled;
                // Measured chars/token of this content (later steps only prefill the new part).
                if (done > 0 && reply.usage?.prompt_tokens) {
                    ratio = Math.max(1.2, content.length / Math.max(1, reply.usage.prompt_tokens - 2 * MESSAGE_OVERHEAD_TOKENS));
                }
                rest = remaining;
                done++;
                console.debug(`[mai] feed ${done}: +${prefilled} tokens (${part.length} chars, ${ratio.toFixed(2)} chars/token), context ${contextTokens}/${maxContext}`);
                this.feedProgress = { done, total: estimateTotal(part.length) };
            }
            this.feedProgress = null;
            if (rest.length > 0) {
                // The files didn't fit in the window: tell the model (so it doesn't invent what it
                // didn't read) and the user.
                const readPercent = Math.max(1, Math.floor(((feedText.length - rest.length) / feedText.length) * 100));
                question.content = `${t("llm.feedTruncated", { percent: readPercent })}\n\n${question.content}`;
                const placeholder = this.sessions.messages[this.sessions.messages.length - 1];
                placeholder.contextNote = { dropped: placeholder.contextNote?.dropped ?? 0, readPercent };
            }
            messages.push(question);
            this.prefillHint = { newTokens: ChatEngineState.apiTokens(question), contextTokens };
        }

        const reply = await handler(messages);
        this.kvState = {
            sessionId,
            modelId: this.loadedModel,
            window,
            feedKey,
            messages: [...messages, { role: "assistant", content: reply }],
            tokens: messages.reduce((sum, m) => sum + ChatEngineState.apiTokens(m), 0) + estimateTokens(reply),
            sessionLength: previousLength + 2,
        };
        return reply;
    }

    // Runs the generation; if the request turned out bigger than the window (the estimate was too
    // optimistic, e.g. dense text), learns the real ratio, rebuilds a smaller request and retries.
    private async generateFitting(
        initial: { messages: WebLLMType.ChatCompletionMessageParam[]; knowledge: KnowledgeContext; dropped: number },
        rebuild: () => { messages: WebLLMType.ChatCompletionMessageParam[]; knowledge: KnowledgeContext; dropped: number },
        handler: (msgs: WebLLMType.ChatCompletionMessageParam[]) => Promise<string>,
        onRebuilt: (request: { knowledge: KnowledgeContext; dropped: number }) => void,
    ): Promise<string> {
        // A single request replaces whatever a previous fed conversation left in the KV cache.
        this.kvState = null;
        let request = initial;
        for (let attempt = 0; ; attempt++) {
            try {
                return await handler(request.messages);
            } catch (error) {
                const overflow = ChatEngineState.parseOverflow(error);
                if (!overflow || attempt >= MAX_CONTEXT_RETRIES) throw error;
                console.warn(`[mai] request needed ${overflow.needed} tokens (window ${overflow.window}); recalibrating and retrying`);
                calibrateTokens(
                    ChatEngineState.requestChars(request.messages),
                    overflow.needed - request.messages.length * MESSAGE_OVERHEAD_TOKENS,
                    true,
                );
                request = rebuild();
                onRebuilt(request);
            }
        }
    }

    // Project of the open conversation (undefined = "No project").
    get currentProject(): Project | undefined {
        return this.projects.get(this.sessions.currentProjectId);
    }

    // Knowledge stores that apply to the open conversation, in priority order.
    get activeKnowledgeStores(): { label: string; store: KnowledgeStore }[] {
        const project = this.currentProject;
        const stores: { label: string; store: KnowledgeStore }[] = [];
        if (project) stores.push({ label: t("llm.projectFiles", { name: project.name }), store: this.projects.knowledge(project.id) });
        if (!project || project.useGlobalKnowledge) stores.push({ label: t("llm.globalFiles"), store: this.globalKnowledge });
        return stores;
    }

    // Paths offered by the @mention autocomplete (project first, then global).
    get mentionablePaths(): string[] {
        return [...new Set(this.activeKnowledgeStores.flatMap(({ store }) => store.includedFiles.map((f) => f.path)))];
    }

    // Global/default prompt plus the project's own instructions.
    get systemPromptForCurrentConversation(): string {
        const base = this.settingsState.effectiveSystemPrompt;
        const instructions = this.currentProject?.instructions.trim();
        return instructions ? `${base}\n\n${t("llm.projectInstructions")}\n${instructions}` : base;
    }

    private async readKnowledgeGroups(): Promise<KnowledgeGroup[]> {
        return Promise.all(this.activeKnowledgeStores.map(async ({ label, store }) => ({ label, files: await store.readAll() })));
    }

    // Rough usage for the input counter (knowledge relevance is only known at send time,
    // so this counts the file tree).
    estimateUsage(prompt: string): { used: number; window: number; trimmed: boolean } {
        const window = this.loadedContext || this.activeContextWindow;
        const system = estimateTokens(this.systemPromptForCurrentConversation) + MESSAGE_OVERHEAD_TOKENS;
        const current = estimateTokens(prompt + this.attachments.pendingAttachments.map((a) => a.text).join("")) + MESSAGE_OVERHEAD_TOKENS;
        const paths = this.mentionablePaths;
        const tree = paths.length > 0 ? estimateTokens(paths.map((p) => `- ${p}\n`).join("")) + 40 : 0;
        const history = this.sessions.messages
            .filter((m) => !m.error)
            .reduce((sum, m) => sum + ChatEngineState.apiTokens(this.toApiMessage(m)), 0);
        const room = Math.max(0, window - REPLY_RESERVE_TOKENS - system - current - tree);
        return { used: system + current + tree + Math.min(history, room), window, trimmed: history > room };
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

    // Sends a prepared analysis prompt (quick actions) with a lower temperature.
    async sendQuickAction(prompt: string): Promise<void> {
        this.promt = prompt;
        this.requestTemperature = QUICK_ACTION_TEMPERATURE;
        try {
            await this.processPromt();
        } finally {
            this.requestTemperature = undefined;
        }
    }

    async processPromt(): Promise<void> {
        const pendingAttachments = this.attachments.pendingAttachments;
        if (this.promt.trim().length === 0 && pendingAttachments.length === 0) return;
        if (this.inputBlocked) return;

        await this.loadModel();
        // loadModel reports its own failure through errorMessage; don't send to a missing engine.
        if (this.loadedModel !== this.selectedModelId) return;
        this.thinking = true;
        this.stopStreaming = false;

        try {
            const settings = this.settingsState.settings;
            const knowledgeGroups = await this.readKnowledgeGroups();
            const attachmentsForMessage = this.attachments.take();

            const userMessage: ChatMessage = {
                role: "user",
                content: this.promt,
                attachments: attachmentsForMessage.length > 0 ? attachmentsForMessage : undefined,
            };

            const query = this.promt;
            const request = this.buildRequest(knowledgeGroups, query, userMessage);
            const { knowledge, dropped } = request;
            if (knowledge.text || knowledge.mentionedText) {
                userMessage.ragContext = { files: knowledge.includedPaths, text: knowledge.mentionedText + knowledge.text };
            }

            this.promt = "";

            this.sessions.messages = [
                ...this.sessions.messages,
                userMessage,
                {
                    role: "assistant",
                    content: "",
                    ...(dropped > 0 ? { contextNote: { dropped } } : {}),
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

            // Replies are stored as Markdown; MessageBubble renders them.
            // Too much to prefill at once for this model (GPU timeout): feed it in steps.
            // Otherwise a single request; the user message and reply placeholder are already
            // appended, so rebuilds exclude them.
            const continuing = this.canContinueFed(userMessage);
            if (continuing) {
                // The previous files are still in context; this turn adds no new knowledge.
                userMessage.ragContext = undefined;
                this.sessions.messages[this.sessions.messages.length - 1].contextNote = undefined;
            }
            const fullReplyContent = continuing
                ? await this.continueFed(userMessage, handler)
                : this.needsFeeding(request.messages)
                ? await this.generateFed(knowledge, userMessage, handler)
                : await this.generateFitting(
                request,
                () => this.buildRequest(knowledgeGroups, query, userMessage, 2),
                handler,
                (rebuilt) => {
                    const messages = this.sessions.messages;
                    const user = messages[messages.length - 2];
                    user.ragContext = rebuilt.knowledge.text || rebuilt.knowledge.mentionedText
                        ? { files: rebuilt.knowledge.includedPaths, text: rebuilt.knowledge.mentionedText + rebuilt.knowledge.text }
                        : undefined;
                    const reply = messages[messages.length - 1];
                    reply.content = "";
                    reply.contextNote = rebuilt.dropped > 0 ? { dropped: rebuilt.dropped } : undefined;
                },
            );

            const messages = this.sessions.messages;
            messages[messages.length - 1].content = fullReplyContent;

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
            this.feedProgress = null;
            this.kvState = null;
            if (error instanceof Error && error.message === FEED_STOPPED) {
                // Stopped while reading files: keep the question, drop the empty reply.
                this.sessions.messages = this.sessions.messages.slice(0, -1);
                this.sessions.persistMessages();
            } else {
                const msg = this.describeProcessError(error);
                console.error(msg, error);
                this.appendErrorMessage(msg);
            }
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
            // Same knowledge selection as the user turn that triggered the tool call.
            const lastUser = [...this.sessions.messages].reverse().find((m) => m.role === "user");
            const knowledgeGroups = await this.readKnowledgeGroups();
            const request = this.buildRequest(knowledgeGroups, lastUser?.content ?? "");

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

            // The reply placeholder is already appended: rebuilds exclude it.
            const fullReplyContent = await this.generateFitting(
                request,
                () => this.buildRequest(knowledgeGroups, lastUser?.content ?? "", undefined, 1),
                handler,
                () => { this.sessions.messages[this.sessions.messages.length - 1].content = ""; },
            );

            const messages = this.sessions.messages;
            messages[messages.length - 1].content = fullReplyContent;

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
            this.appendErrorMessage(msg);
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

    // webllm picks the storage via appConfig.cacheBackend ("cache" = Cache API by default).
    // Models may live in either store the app can use, so always check/delete in both.
    private static readonly cacheBackends: NonNullable<WebLLMType.AppConfig["cacheBackend"]>[] = ["cache", "indexeddb"];

    private appConfigFor(cacheBackend: NonNullable<WebLLMType.AppConfig["cacheBackend"]>): WebLLMType.AppConfig {
        return { ...this.webllm!.prebuiltAppConfig, cacheBackend };
    }

    // Checks every model web-llm knows (not just the catalog), so downloads of models retired
    // from the catalog stay visible and can be deleted.
    async refreshCachedModels(): Promise<void> {
        await this.preloadWebllm();
        const ids = this.webllm!.prebuiltAppConfig.model_list.map((m) => m.model_id);
        const results = await Promise.all(ids.map(async (id) => {
            for (const cacheBackend of ChatEngineState.cacheBackends) {
                try {
                    if (await this.webllm!.hasModelInCache(id, this.appConfigFor(cacheBackend))) {
                        return id;
                    }
                } catch (error) {
                    console.warn(`hasModelInCache failed for ${id}`, error);
                }
            }
            return null;
        }));
        this.cachedModels = results.filter((id): id is string => id !== null);
        this.cacheChecked = true;
    }

    async deleteModel(modelId: string): Promise<void> {
        if (this.loadingModel || this.thinking || this.deletingModel) {
            return;
        }

        this.deletingModel = modelId;
        try {
            await this.preloadWebllm();

            if (modelId === this.loadedModel) {
                await this.engine?.unload();
                this.engine = undefined;
                this.loadedModel = "";
                this.loadedContext = 0;
                this.kvState = null;
            }

            for (const cacheBackend of ChatEngineState.cacheBackends) {
                await this.webllm!.deleteModelAllInfoInCache(modelId, this.appConfigFor(cacheBackend));
            }
        } finally {
            this.deletingModel = "";
            await this.refreshCachedModels();
        }
    }
}

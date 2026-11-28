import { maxUsefulContext } from "./context/feeding";

// Model catalog. One entry per model; the q4f16 / q4f32 variant is picked at load time
// (q4f16 when the GPU supports `shader-f16`).
//
// Rules (see CLAUDE.md):
// - Every id16/id32 must exist in web-llm's prebuiltAppConfig.model_list for the installed
//   version (check with a script when upgrading web-llm).
// - vram* is web-llm's vram_required_MB at its default 4096-token window.
// - kvBytesPerToken = 2 (K,V) * layers * kv_heads * head_dim * 2 bytes (f16), from each model's
//   mlc-chat-config.json. Qwen3.5 is hybrid (not every layer keeps a KV cache), so its value
//   counts every layer: a conservative upper bound.
// - maxContext is the model's supported window, capped at 32768.

export type ModelCategory = "code" | "reasoning" | "general" | "tools";
export type ModelTag = "recommended" | "fast" | "best";

export interface ModelEntry {
    key: string;
    name: string;
    params: string;
    category: ModelCategory;
    id16: string;
    id32: string | null;
    vram16: number;
    vram32: number | null;
    maxContext: number;
    kvBytesPerToken: number;
    // Writes its reasoning inside <think>...</think> before answering.
    thinks?: boolean;
    tags?: ModelTag[];
}

export const modelCategories: ModelCategory[] = ["code", "reasoning", "general", "tools"];

// Windows a user can pick. Each model only offers the ones it can actually fill without tripping
// the Windows GPU timeout: long context is fed in GPU-safe steps (src/lib/context/feeding.ts), and
// those steps shrink as context grows, so smaller models reach bigger windows. See
// availableContextWindows.
export const contextWindowOptions = [4096, 8192, 16384, 32768] as const;
export const defaultContextWindow = 8192;
// web-llm's prebuilt vram figures are measured at this window.
const baseContextWindow = 4096;

export const defaultModelKey = "qwen2.5-0.5b";

export const models: ModelEntry[] = [
    // Code
    { key: "qwen2.5-coder-0.5b", name: "Qwen2.5 Coder", params: "0.5B", category: "code", id16: "Qwen2.5-Coder-0.5B-Instruct-q4f16_1-MLC", id32: "Qwen2.5-Coder-0.5B-Instruct-q4f32_1-MLC", vram16: 945, vram32: 1060, maxContext: 32768, kvBytesPerToken: 12288, tags: ["fast"] },
    { key: "qwen2.5-coder-1.5b", name: "Qwen2.5 Coder", params: "1.5B", category: "code", id16: "Qwen2.5-Coder-1.5B-Instruct-q4f16_1-MLC", id32: "Qwen2.5-Coder-1.5B-Instruct-q4f32_1-MLC", vram16: 1630, vram32: 1889, maxContext: 32768, kvBytesPerToken: 28672, tags: ["recommended"] },
    { key: "qwen2.5-coder-3b", name: "Qwen2.5 Coder", params: "3B", category: "code", id16: "Qwen2.5-Coder-3B-Instruct-q4f16_1-MLC", id32: "Qwen2.5-Coder-3B-Instruct-q4f32_1-MLC", vram16: 2505, vram32: 2894, maxContext: 32768, kvBytesPerToken: 36864 },
    { key: "qwen2.5-coder-7b", name: "Qwen2.5 Coder", params: "7B", category: "code", id16: "Qwen2.5-Coder-7B-Instruct-q4f16_1-MLC", id32: "Qwen2.5-Coder-7B-Instruct-q4f32_1-MLC", vram16: 5107, vram32: 5900, maxContext: 32768, kvBytesPerToken: 57344, tags: ["best"] },

    // Reasoning
    { key: "qwen3-0.6b", name: "Qwen3", params: "0.6B", category: "reasoning", id16: "Qwen3-0.6B-q4f16_1-MLC", id32: "Qwen3-0.6B-q4f32_1-MLC", vram16: 1403, vram32: 1925, maxContext: 32768, kvBytesPerToken: 114688, thinks: true, tags: ["fast"] },
    { key: "qwen3-1.7b", name: "Qwen3", params: "1.7B", category: "reasoning", id16: "Qwen3-1.7B-q4f16_1-MLC", id32: "Qwen3-1.7B-q4f32_1-MLC", vram16: 2037, vram32: 2635, maxContext: 32768, kvBytesPerToken: 114688, thinks: true },
    { key: "qwen3-4b", name: "Qwen3", params: "4B", category: "reasoning", id16: "Qwen3-4B-q4f16_1-MLC", id32: "Qwen3-4B-q4f32_1-MLC", vram16: 3432, vram32: 4328, maxContext: 32768, kvBytesPerToken: 147456, thinks: true, tags: ["recommended"] },
    { key: "qwen3-8b", name: "Qwen3", params: "8B", category: "reasoning", id16: "Qwen3-8B-q4f16_1-MLC", id32: "Qwen3-8B-q4f32_1-MLC", vram16: 5696, vram32: 6853, maxContext: 32768, kvBytesPerToken: 147456, thinks: true, tags: ["best"] },
    { key: "qwen3.5-0.8b", name: "Qwen3.5", params: "0.8B", category: "reasoning", id16: "Qwen3.5-0.8B-q4f16_1-MLC", id32: "Qwen3.5-0.8B-q4f32_1-MLC", vram16: 1629, vram32: 1894, maxContext: 32768, kvBytesPerToken: 49152, thinks: true },
    { key: "qwen3.5-2b", name: "Qwen3.5", params: "2B", category: "reasoning", id16: "Qwen3.5-2B-q4f16_1-MLC", id32: "Qwen3.5-2B-q4f32_1-MLC", vram16: 2245, vram32: 2592, maxContext: 32768, kvBytesPerToken: 49152, thinks: true },
    { key: "qwen3.5-4b", name: "Qwen3.5", params: "4B", category: "reasoning", id16: "Qwen3.5-4B-q4f16_1-MLC", id32: "Qwen3.5-4B-q4f32_1-MLC", vram16: 3868, vram32: 4680, maxContext: 32768, kvBytesPerToken: 131072, thinks: true },
    { key: "qwen3.5-9b", name: "Qwen3.5", params: "9B", category: "reasoning", id16: "Qwen3.5-9B-q4f16_1-MLC", id32: "Qwen3.5-9B-q4f32_1-MLC", vram16: 6433, vram32: 7545, maxContext: 32768, kvBytesPerToken: 131072, thinks: true },

    // General
    { key: "qwen2.5-0.5b", name: "Qwen2.5", params: "0.5B", category: "general", id16: "Qwen2.5-0.5B-Instruct-q4f16_1-MLC", id32: "Qwen2.5-0.5B-Instruct-q4f32_1-MLC", vram16: 945, vram32: 1060, maxContext: 32768, kvBytesPerToken: 12288, tags: ["fast"] },
    { key: "qwen2.5-1.5b", name: "Qwen2.5", params: "1.5B", category: "general", id16: "Qwen2.5-1.5B-Instruct-q4f16_1-MLC", id32: "Qwen2.5-1.5B-Instruct-q4f32_1-MLC", vram16: 1630, vram32: 1889, maxContext: 32768, kvBytesPerToken: 28672 },
    { key: "qwen2.5-3b", name: "Qwen2.5", params: "3B", category: "general", id16: "Qwen2.5-3B-Instruct-q4f16_1-MLC", id32: "Qwen2.5-3B-Instruct-q4f32_1-MLC", vram16: 2505, vram32: 2894, maxContext: 32768, kvBytesPerToken: 36864, tags: ["recommended"] },
    { key: "qwen2.5-7b", name: "Qwen2.5", params: "7B", category: "general", id16: "Qwen2.5-7B-Instruct-q4f16_1-MLC", id32: "Qwen2.5-7B-Instruct-q4f32_1-MLC", vram16: 5107, vram32: 5900, maxContext: 32768, kvBytesPerToken: 57344, tags: ["best"] },
    { key: "llama-3.2-1b", name: "Llama 3.2", params: "1B", category: "general", id16: "Llama-3.2-1B-Instruct-q4f16_1-MLC", id32: "Llama-3.2-1B-Instruct-q4f32_1-MLC", vram16: 879, vram32: 1129, maxContext: 32768, kvBytesPerToken: 32768 },
    { key: "llama-3.2-3b", name: "Llama 3.2", params: "3B", category: "general", id16: "Llama-3.2-3B-Instruct-q4f16_1-MLC", id32: "Llama-3.2-3B-Instruct-q4f32_1-MLC", vram16: 2264, vram32: 2952, maxContext: 32768, kvBytesPerToken: 114688 },
    { key: "llama-3.1-8b", name: "Llama 3.1", params: "8B", category: "general", id16: "Llama-3.1-8B-Instruct-q4f16_1-MLC", id32: "Llama-3.1-8B-Instruct-q4f32_1-MLC", vram16: 5001, vram32: 6101, maxContext: 32768, kvBytesPerToken: 131072 },

    // Tools (web-llm native function calling: interactive forms)
    { key: "hermes-2-pro-llama-3-8b", name: "Hermes 2 Pro (Llama 3)", params: "8B", category: "tools", id16: "Hermes-2-Pro-Llama-3-8B-q4f16_1-MLC", id32: "Hermes-2-Pro-Llama-3-8B-q4f32_1-MLC", vram16: 4976, vram32: 6051, maxContext: 8192, kvBytesPerToken: 131072, tags: ["recommended"] },
    { key: "hermes-2-pro-mistral-7b", name: "Hermes 2 Pro (Mistral)", params: "7B", category: "tools", id16: "Hermes-2-Pro-Mistral-7B-q4f16_1-MLC", id32: null, vram16: 4033, vram32: null, maxContext: 8192, kvBytesPerToken: 131072 },
];

export function findModel(key: string): ModelEntry | undefined {
    return models.find((m) => m.key === key);
}

// Maps a raw web-llm id (older saved settings, cached files) to its catalog entry.
export function findModelById(id: string): ModelEntry | undefined {
    return models.find((m) => m.id16 === id || m.id32 === id);
}

// q4f16 needs the `shader-f16` GPU feature; fall back to q4f32 when it's missing.
// `supportsF16 === null` (not detected yet) assumes f16, as most WebGPU GPUs support it.
export function resolveVariant(entry: ModelEntry, supportsF16: boolean | null): { id: string; f16: boolean; vram: number } {
    if (supportsF16 === false && entry.id32) {
        return { id: entry.id32, f16: false, vram: entry.vram32 ?? entry.vram16 };
    }
    return { id: entry.id16, f16: true, vram: entry.vram16 };
}

export function paramsBillions(entry: ModelEntry): number {
    return parseFloat(entry.params);
}

// Windows this model can use: within its supported context and within what can be fed to it
// without the GPU timeout. The smallest option is always available.
export function availableContextWindows(entry: ModelEntry): number[] {
    const useful = maxUsefulContext(paramsBillions(entry));
    const options = contextWindowOptions.filter((w) => w <= entry.maxContext && w <= useful);
    return options.length > 0 ? options : [contextWindowOptions[0]];
}

export function effectiveContextWindow(entry: ModelEntry, requested: number): number {
    const available = availableContextWindows(entry);
    return available.filter((w) => w <= requested).pop() ?? available[0];
}

// Approximate VRAM for a window: web-llm's base figure (at 4096) plus the extra KV cache.
// f32 variants keep the KV cache in f32 (twice the bytes).
export function estimateVramMB(entry: ModelEntry, contextWindow: number, f16: boolean): number {
    const base = f16 ? entry.vram16 : (entry.vram32 ?? entry.vram16);
    const kvBytes = entry.kvBytesPerToken * (f16 ? 1 : 2);
    const extraTokens = Math.max(0, contextWindow - baseContextWindow);
    return base + (kvBytes * extraTokens) / (1024 * 1024);
}

export function modelDisplayName(entry: ModelEntry): string {
    return `${entry.name} ${entry.params}`;
}

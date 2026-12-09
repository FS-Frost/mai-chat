// "Feeding": sending long context in short steps so each GPU prefill stays small.
//
// Why: web-llm prefills in fixed 2048-token chunks, and on Windows a GPU submission that takes
// more than ~2 s trips the driver timeout (TDR) -> DXGI_ERROR_DEVICE_HUNG / "Device was lost".
// A prefill step's cost grows with (new tokens) x (tokens already in context), and with model size.
// Measured (NVIDIA Ampere notebook GPU; other GPUs scale the budget, see setPrefillScaleSource):
//   - Qwen2.5 0.5B: a single ~7k-token prompt is fine, ~9k crashes.
//   - Qwen2.5 3B: a single ~1.3k-token prompt is fine, ~2.3k crashes; fed in ~300-token steps it
//     handled ~3.6k tokens (each step 1-2 s) and answered correctly.
// web-llm reuses its KV cache when a request equals the previous one + its reply + ONE new user
// message, so each step only prefills the new part (adding several messages at once re-prefills
// everything).

// Budget for one prefill step: newTokens * (contextTokens + newTokens) <= limit.
// Fitted to the measurements above (0.5B ~12M, 3B ~1.2M).
const LIMIT_SCALE = 5_000_000;
const LIMIT_EXPONENT = 1.3;

// web-llm's internal prefill chunk.
const ENGINE_CHUNK = 2048;
const MAX_STEP_TOKENS = 1024;
const MIN_STEP_TOKENS = 96;

// The budget above is for the reference GPU. Each device scales it (src/lib/hardware: by GPU class,
// lowered after a GPU loss). A source function, so reactive state can provide it without this
// module importing it (that would be an import cycle through models.ts).
let prefillScaleSource: () => number = () => 1;

export function setPrefillScaleSource(source: () => number): void {
    prefillScaleSource = source;
}

export function prefillLimit(paramsB: number): number {
    return (LIMIT_SCALE * prefillScaleSource()) / Math.pow(Math.max(paramsB, 0.1), LIMIT_EXPONENT);
}

// Heaviest prefill step of a request adding `newTokens` to `contextTokens` already cached (same
// measure as the budget). Beyond ENGINE_CHUNK, web-llm's last chunk is the heaviest.
export function prefillCost(newTokens: number, contextTokens: number): number {
    const chunk = Math.min(newTokens, ENGINE_CHUNK);
    return chunk * (contextTokens + newTokens);
}

// Scale at which a step of `cost` would have been within budget for a model of `paramsB`, with a
// safety margin: used to lower the device's scale after the GPU was lost on that step.
export function scaleBelowCost(cost: number, paramsB: number): number {
    return (0.7 * cost * Math.pow(Math.max(paramsB, 0.1), LIMIT_EXPONENT)) / LIMIT_SCALE;
}

// Largest prompt that can be prefilled in one request from an empty context.
// Beyond ENGINE_CHUNK, web-llm processes 2048-token chunks whose context grows up to the prompt.
export function singleShotTokens(paramsB: number): number {
    const limit = prefillLimit(paramsB);
    const square = Math.floor(Math.sqrt(limit));
    return square <= ENGINE_CHUNK ? square : Math.floor(limit / ENGINE_CHUNK);
}

// Tokens a step may add when `contextTokens` are already cached: largest c with
// c * (contextTokens + c) <= limit.
export function stepTokens(paramsB: number, contextTokens: number): number {
    const limit = prefillLimit(paramsB);
    const c = Math.floor((-contextTokens + Math.sqrt(contextTokens * contextTokens + 4 * limit)) / 2);
    return Math.min(MAX_STEP_TOKENS, ENGINE_CHUNK, c);
}

// Largest context worth filling for a model: beyond it, GPU-safe steps get too small to be useful
// (each step also carries a fixed overhead). ~32k for 0.5B, ~22k for 1.5B, ~9k for 3B, ~3k for 7B.
const USEFUL_STEP_TOKENS = MIN_STEP_TOKENS + 40;

export function maxUsefulContext(paramsB: number): number {
    return Math.floor(prefillLimit(paramsB) / USEFUL_STEP_TOKENS - USEFUL_STEP_TOKENS);
}

// Conservative starting ratio for feeding: dense text (subtitles with timestamps and names,
// data) can be < 2 chars/token, and an oversized step is exactly what crashes the GPU.
export const FEED_START_CHARS_PER_TOKEN = 2.0;

// Takes the next part of `rest` for a step allowed `budgetTokens`, at `charsPerToken`.
// Cuts at a line break when possible. Returns [part, remaining].
export function takePart(rest: string, budgetTokens: number, charsPerToken: number): [string, string] {
    if (budgetTokens < MIN_STEP_TOKENS) return ["", rest];
    const maxChars = Math.max(1, Math.floor(budgetTokens * charsPerToken * 0.85));
    let cut = rest.length <= maxChars ? rest.length : rest.lastIndexOf("\n", maxChars);
    if (cut < maxChars * 0.5) cut = maxChars;
    return [rest.slice(0, cut).replace(/^\n+/, ""), rest.slice(cut).replace(/^\n+/, "")];
}

// Splits `text` into parts sized for successive steps. Cuts at line breaks when possible.
// (Planning with a fixed ratio; the engine sizes each step live with the measured ratio.)
// `startTokens`: context already present before the first part (system + history).
// `overheadTokens`: tokens each step adds besides the part (ack instruction + reply + markers).
// `maxContextTokens`: the plan never goes beyond this (window minus question and reply reserve).
export function planParts(
    text: string,
    paramsB: number,
    startTokens: number,
    overheadTokens: number,
    charsPerToken: number,
    maxContextTokens = Number.POSITIVE_INFINITY,
): string[] {
    const parts: string[] = [];
    let rest = text;
    let context = startTokens;
    while (rest.length > 0) {
        const budget = Math.min(stepTokens(paramsB, context), maxContextTokens - context) - overheadTokens;
        if (budget < MIN_STEP_TOKENS) break; // context is full for this model
        const maxChars = Math.max(1, Math.floor(budget * charsPerToken * 0.85));
        let cut = rest.length <= maxChars ? rest.length : rest.lastIndexOf("\n", maxChars);
        if (cut < maxChars * 0.5) cut = maxChars;
        const part = rest.slice(0, cut).replace(/^\n+/, "");
        rest = rest.slice(cut).replace(/^\n+/, "");
        if (part) parts.push(part);
        context += Math.ceil(part.length / charsPerToken) + overheadTokens;
    }
    return parts;
}

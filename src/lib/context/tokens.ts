// Token estimate without a tokenizer. Starts at ~3.5 characters per token (prose and code with
// the Qwen/Llama tokenizers) and learns from the real counts the model reports: dense text such as
// raw subtitles can be ~2 chars/token. Used only for budgeting.
export const DEFAULT_CHARS_PER_TOKEN = 3.5;
const MIN_CHARS_PER_TOKEN = 1.2;

let charsPerToken = DEFAULT_CHARS_PER_TOKEN;

// Tokens reserved for the model's reply.
export const REPLY_RESERVE_TOKENS = 1024;

// Per-message overhead of chat templates (role markers, separators).
export const MESSAGE_OVERHEAD_TOKENS = 8;

export function getCharsPerToken(): number {
    return charsPerToken;
}

export function estimateTokens(text: string): number {
    return text ? Math.ceil(text.length / charsPerToken) : 0;
}

export function charsForTokens(tokens: number): number {
    return Math.max(0, Math.floor(tokens * charsPerToken));
}

// Learn from a real count (prompt characters vs. tokens the model reported).
// `strict` (after an overflow) adopts the observed ratio with a 10% safety margin right away;
// otherwise the estimate moves gradually toward it, never above the default.
export function calibrateTokens(chars: number, tokens: number, strict = false): void {
    if (chars <= 0 || tokens <= 0) return;
    const observed = chars / tokens;
    const next = strict ? observed * 0.9 : charsPerToken * 0.7 + observed * 0.3;
    charsPerToken = Math.min(DEFAULT_CHARS_PER_TOKEN, Math.max(MIN_CHARS_PER_TOKEN, next));
}

export function resetTokenCalibration(): void {
    charsPerToken = DEFAULT_CHARS_PER_TOKEN;
}

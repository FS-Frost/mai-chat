// Token estimate without a tokenizer: ~3.5 characters per token is a reasonable average for
// code and mixed English/Spanish with the Qwen/Llama tokenizers. Used only for budgeting, so it
// errs slightly high (ceil).
export const CHARS_PER_TOKEN = 3.5;

// Tokens reserved for the model's reply.
export const REPLY_RESERVE_TOKENS = 1024;

// Per-message overhead of chat templates (role markers, separators).
export const MESSAGE_OVERHEAD_TOKENS = 8;

export function estimateTokens(text: string): number {
    return text ? Math.ceil(text.length / CHARS_PER_TOKEN) : 0;
}

export function charsForTokens(tokens: number): number {
    return Math.max(0, Math.floor(tokens * CHARS_PER_TOKEN));
}

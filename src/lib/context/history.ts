// Keeps the most recent turns that fit in the token budget, dropping the oldest first.
// The kept slice always starts at a user message, so the model never sees an orphan
// assistant reply or tool result without the turn that produced it.

export interface FitResult<T> {
    kept: T[];
    dropped: number;
}

export function fitHistory<T extends { role: string }>(
    messages: T[],
    tokensOf: (message: T) => number,
    budgetTokens: number,
): FitResult<T> {
    let start = 0;
    let total = messages.reduce((sum, m) => sum + tokensOf(m), 0);

    while (start < messages.length && total > budgetTokens) {
        total -= tokensOf(messages[start]);
        start++;
    }

    while (start < messages.length && messages[start].role !== "user") {
        start++;
    }

    return { kept: messages.slice(start), dropped: start };
}

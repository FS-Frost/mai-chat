// Reasoning models (Qwen3, Qwen3.5) write their thinking inside <think>...</think> before the
// answer. It is shown collapsed, and never sent back to the model, read aloud or copied.

export interface SplitReply {
    thinking: string | null;
    // True while the closing </think> hasn't arrived yet (still thinking).
    thinkingOpen: boolean;
    answer: string;
}

const openTag = "<think>";
const closeTag = "</think>";

export function splitThinking(content: string): SplitReply {
    const start = content.indexOf(openTag);
    // Only a leading think block counts (the model emits it first).
    if (start === -1 || content.slice(0, start).trim() !== "") {
        return { thinking: null, thinkingOpen: false, answer: content };
    }

    const afterOpen = start + openTag.length;
    const end = content.indexOf(closeTag, afterOpen);
    if (end === -1) {
        return { thinking: content.slice(afterOpen).trim(), thinkingOpen: true, answer: "" };
    }

    return {
        thinking: content.slice(afterOpen, end).trim(),
        thinkingOpen: false,
        answer: content.slice(end + closeTag.length).replace(/^\s+/, ""),
    };
}

export function stripThinking(content: string): string {
    return splitThinking(content).answer;
}

// "@file" mentions in a prompt, resolved against the known knowledge paths.

export interface MentionMatch {
    path: string;
    // Span of "@…" in the prompt (start at "@", end exclusive).
    start: number;
    end: number;
}

// After each "@", the longest known path (full path or file name) the text starts with, so
// names with spaces or parentheses work: "@Magic Knight Rayearth (2026) 01 - Subs.ass".
// A match must end at a word boundary ("@app.ts" doesn't match inside "@app.tsx").
export function findMentions(prompt: string, paths: string[]): MentionMatch[] {
    const lowerPrompt = prompt.toLowerCase();
    const candidates = paths
        .flatMap((path) => {
            const name = path.split("/").pop() ?? path;
            return name === path ? [{ path, key: path }] : [{ path, key: path }, { path, key: name }];
        })
        .map((c) => ({ ...c, key: c.key.toLowerCase() }))
        .sort((a, b) => b.key.length - a.key.length);

    const found: MentionMatch[] = [];
    let index = lowerPrompt.indexOf("@");
    while (index !== -1) {
        const rest = lowerPrompt.slice(index + 1);
        const hit = candidates.find((c) => rest.startsWith(c.key) && !/[\p{L}\p{N}_]/u.test(rest.charAt(c.key.length)));
        if (hit) {
            if (!found.some((f) => f.path === hit.path)) {
                found.push({ path: hit.path, start: index, end: index + 1 + hit.key.length });
            }
            index = lowerPrompt.indexOf("@", index + 1 + hit.key.length);
        } else {
            index = lowerPrompt.indexOf("@", index + 1);
        }
    }
    return found;
}

// The prompt without its resolved mentions (their words shouldn't drive relevance).
export function withoutMentions(prompt: string, mentions: MentionMatch[]): string {
    let out = prompt;
    for (const m of [...mentions].sort((a, b) => b.start - a.start)) {
        out = out.slice(0, m.start) + " " + out.slice(m.end);
    }
    return out;
}

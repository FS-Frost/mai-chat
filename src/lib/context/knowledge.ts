import { t } from "$lib/i18n/index.svelte";
import { charsForTokens, estimateTokens } from "./tokens";

// Knowledge files are sent as: the tree of selected files, then @mentioned files in full, then
// the files most relevant to the question (keyword score), all within a token budget.

export interface KnowledgeFile {
    path: string;
    text: string;
}

export interface KnowledgeContext {
    text: string;
    tokens: number;
    // Paths whose content (full or partial) went into the context.
    includedPaths: string[];
}

// "@src/app.ts" style mentions; paths may contain letters, digits, . _ - / and accents.
const mentionPattern = /@([\p{L}\p{N}._\-/]+)/gu;

export function extractMentions(prompt: string): string[] {
    return [...prompt.matchAll(mentionPattern)].map((m) => m[1].replace(/[.,;:]+$/, ""));
}

// A mention matches the exact path or a path ending in "/mention" (so "@app.ts" finds src/app.ts).
export function resolveMentions(mentions: string[], paths: string[]): string[] {
    const found = new Set<string>();
    for (const mention of mentions) {
        const lower = mention.toLowerCase();
        const match = paths.find((p) => p.toLowerCase() === lower)
            ?? paths.find((p) => p.toLowerCase().endsWith(`/${lower}`));
        if (match) found.add(match);
    }
    return [...found];
}

function normalize(text: string): string {
    return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

const stopWords = new Set([
    "the", "and", "for", "with", "that", "this", "from", "what", "how", "are", "can", "you", "your", "not", "but", "all", "use",
    "que", "con", "para", "por", "una", "los", "las", "del", "como", "esta", "este", "esto", "pero", "mas", "sus", "hay", "son", "puedes", "quiero", "dame",
]);

function keywords(query: string): string[] {
    const words = normalize(query.replace(mentionPattern, " ")).match(/[a-z0-9_]{3,}/g) ?? [];
    return [...new Set(words.filter((w) => !stopWords.has(w)))];
}

function countOccurrences(haystack: string, needle: string): number {
    let count = 0;
    let index = haystack.indexOf(needle);
    while (index !== -1) {
        count++;
        index = haystack.indexOf(needle, index + needle.length);
    }
    return count;
}

// Path hits weigh more than content hits; content hits are dampened so one huge file
// doesn't win just by size.
function score(file: KnowledgeFile, terms: string[]): number {
    const path = normalize(file.path);
    const text = normalize(file.text);
    let total = 0;
    for (const term of terms) {
        if (path.includes(term)) total += 5;
        const hits = countOccurrences(text, term);
        if (hits > 0) total += 1 + Math.log2(hits);
    }
    return total;
}

function fileBlock(path: string, text: string): string {
    return `\n${t("llm.ragFile", { path })}\n${text}\n`;
}

function truncatedBlock(path: string, text: string, tokens: number): string {
    const header = fileBlock(path, "");
    const room = charsForTokens(tokens) - header.length - 80;
    if (room <= 200) return "";
    return fileBlock(path, `${text.slice(0, room)}\n${t("llm.truncated", { label: path })}`);
}

// A named set of files (the project's, the global ones). Earlier groups have priority.
export interface KnowledgeGroup {
    label: string;
    files: KnowledgeFile[];
}

// Priority: @mentions (searched group by group) -> relevant files of the first group -> of the
// next ones. Everything within the token budget.
export function buildKnowledgeContext(groups: KnowledgeGroup[], query: string, budgetTokens: number): KnowledgeContext {
    const nonEmpty = groups.filter((g) => g.files.length > 0);
    if (nonEmpty.length === 0 || budgetTokens <= 0) {
        return { text: "", tokens: 0, includedPaths: [] };
    }

    const tree = nonEmpty.map((g) => {
        const lines = g.files.map((f) => f.path).sort().map((p) => `- ${p}`).join("\n");
        return nonEmpty.length > 1 ? `${g.label}:\n${lines}` : lines;
    }).join("\n");
    let text = `${t("llm.ragTree")}\n${tree}\n`;
    let used = estimateTokens(text);
    const included: string[] = [];

    if (used > budgetTokens) {
        // Even the tree doesn't fit: send as much of it as possible.
        const cut = text.slice(0, charsForTokens(budgetTokens));
        return { text: cut, tokens: estimateTokens(cut), includedPaths: [] };
    }

    const added = new Set<KnowledgeFile>();
    const tryAdd = (file: KnowledgeFile): boolean => {
        const block = fileBlock(file.path, file.text);
        const cost = estimateTokens(block);
        if (used + cost <= budgetTokens) {
            text += block;
            used += cost;
            included.push(file.path);
            added.add(file);
            return true;
        }
        const partial = truncatedBlock(file.path, file.text, budgetTokens - used);
        if (partial) {
            text += partial;
            used += estimateTokens(partial);
            included.push(file.path);
            added.add(file);
        }
        return false;
    };
    const done = (): KnowledgeContext => ({ text, tokens: used, includedPaths: included });

    // 1. Mentioned files, in full when they fit (first group wins on equal paths).
    const mentions = extractMentions(query);
    const pending = new Set(mentions);
    for (const group of nonEmpty) {
        const matches = resolveMentions([...pending], group.files.map((f) => f.path));
        for (const path of matches) {
            const file = group.files.find((f) => f.path === path);
            if (!file) continue;
            for (const m of pending) {
                const lower = m.toLowerCase();
                if (path.toLowerCase() === lower || path.toLowerCase().endsWith(`/${lower}`)) pending.delete(m);
            }
            if (!tryAdd(file)) return done();
        }
    }

    // 2. Most relevant remaining files by keyword score, group by group.
    const terms = keywords(query);
    if (terms.length > 0) {
        for (const group of nonEmpty) {
            const ranked = group.files
                .filter((f) => !added.has(f))
                .map((f) => ({ file: f, score: score(f, terms) }))
                .filter((r) => r.score > 0)
                .sort((a, b) => b.score - a.score);
            for (const { file } of ranked) {
                if (!tryAdd(file)) return done();
            }
        }
    }

    return done();
}

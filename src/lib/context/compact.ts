import { parseContent, tryParseASSFile, type Time } from "@fs-frost/asu";

// Compacts files before they go into the model's context. Subtitles keep only what matters for
// analysis — one "[h:mm:ss] Actor: text" line per dialogue — dropping styles, timing ranges and
// override tags (typically 25–35% of the original size). Anything that can't be parsed is sent
// unchanged.

function formatStart(hours: number, minutes: number, seconds: number): string {
    const s = Math.floor(seconds);
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function timeLabel(time: Time): string {
    return formatStart(time.hours, time.minutes, time.seconds);
}

// Joins consecutive identical lines (signs/karaoke often repeat the same text).
function dedupe(lines: string[]): string[] {
    const out: string[] = [];
    let previousText = "";
    for (const line of lines) {
        const text = line.replace(/^\[[^\]]*\]\s*/, "");
        if (text && text !== previousText) out.push(line);
        previousText = text;
    }
    return out;
}

function assText(content: string): string {
    try {
        return parseContent(content)
            .filter((item) => item.name === "text")
            .map((item) => (item as { value: string }).value)
            .join("");
    } catch {
        // Malformed tags: drop anything between braces.
        return content.replace(/\{[^}]*\}/g, "");
    }
}

function cleanAssText(text: string): string {
    return text.replace(/\\N|\\n/g, "\n").replace(/\\h/g, " ").replace(/[ \t]+/g, " ").trim();
}

export function compactAss(text: string): string | null {
    const { file } = tryParseASSFile(text);
    const lines = file?.events?.lines ?? [];
    const dialogue = lines
        .filter((line) => line.type === "Dialogue")
        .map((line) => {
            const body = cleanAssText(assText(line.content));
            if (!body) return "";
            const actor = line.actor?.trim();
            return `[${timeLabel(line.start)}] ${actor ? `${actor}: ` : ""}${body.replace(/\n/g, " / ")}`;
        })
        .filter(Boolean);
    return dialogue.length > 0 ? dedupe(dialogue).join("\n") : null;
}

// SRT and WebVTT share the shape: optional cue id, "start --> end" line, text lines, blank line.
const cueTiming = /^(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})\s*-->/;

export function compactSrtOrVtt(text: string): string | null {
    const out: string[] = [];
    const blocks = text.replace(/\r\n?/g, "\n").split(/\n{2,}/);
    for (const block of blocks) {
        const lines = block.split("\n");
        const timingIndex = lines.findIndex((l) => cueTiming.test(l.trim()));
        if (timingIndex === -1) continue;
        const match = cueTiming.exec(lines[timingIndex].trim())!;
        const start = formatStart(Number(match[1] ?? 0), Number(match[2]), Number(match[3]));
        const body = lines
            .slice(timingIndex + 1)
            .map((l) => l.replace(/<[^>]*>/g, "").replace(/\{\\[^}]*\}/g, "").trim())
            .filter(Boolean)
            .join(" / ");
        if (body) out.push(`[${start}] ${body}`);
    }
    return out.length > 0 ? dedupe(out).join("\n") : null;
}

const compactors: Record<string, (text: string) => string | null> = {
    ass: compactAss,
    ssa: compactAss,
    srt: compactSrtOrVtt,
    vtt: compactSrtOrVtt,
};

export function isSubtitlePath(path: string): boolean {
    return (path.split(".").pop()?.toLowerCase() ?? "") in compactors;
}

// Returns the compacted text for supported formats, or the original text otherwise.
export function compactForContext(path: string, text: string): string {
    const extension = path.split(".").pop()?.toLowerCase() ?? "";
    const compactor = compactors[extension];
    if (!compactor) return text;
    try {
        return compactor(text) ?? text;
    } catch (error) {
        console.warn(`Could not compact ${path}; sending it as-is`, error);
        return text;
    }
}

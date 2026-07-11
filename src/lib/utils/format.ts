export function sizeToString(sizeInMB: number): string {
    if (sizeInMB < 1000) {
        return `${sizeInMB.toFixed(1)} MB`;
    }

    const sizeInGB = sizeInMB / 1024;
    return `${sizeInGB.toFixed(1)} GB`;
}

export function getContrastTextColor(hex: string): string {
    const clean = hex.replace("#", "");
    const r = parseInt(clean.substring(0, 2), 16) / 255;
    const g = parseInt(clean.substring(2, 4), 16) / 255;
    const b = parseInt(clean.substring(4, 6), 16) / 255;
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return luminance > 0.5 ? "#0b1120" : "#ffffff";
}

// Injected file content (attachments, RAG) is capped so a single large file can't
// blow past the model's context window (small local models are ~4096 tokens).
export const MAX_INJECTED_FILE_CHARS = 6000;

export function capText(text: string, label: string): string {
    if (text.length <= MAX_INJECTED_FILE_CHARS) return text;
    return text.slice(0, MAX_INJECTED_FILE_CHARS) +
        `\n[... contenido truncado: "${label}" excede el límite de contexto del modelo actual ...]`;
}

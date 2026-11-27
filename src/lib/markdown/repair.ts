// Display-only repair of Markdown that is still being streamed: closes or hides syntax that is
// open at the end of the text so the partial reply renders like finished Markdown.
// The stored text is never modified; the final render uses the raw text without repairs.

const fencePattern = /^ {0,3}(`{3,}|~{3,})/;

// Returns the fence marker if the text ends inside an unclosed fenced code block.
function openFence(lines: string[]): string | null {
    let open: string | null = null;
    for (const line of lines) {
        const match = fencePattern.exec(line);
        if (!match) continue;
        const marker = match[1];
        if (open === null) {
            open = marker;
        } else if (marker[0] === open[0] && marker.length >= open.length && line.trim() === marker) {
            open = null;
        }
    }
    return open;
}

// "[text](partial" / "[text" -> "text"; "![alt](partial" -> "" (half-written links and images).
function repairTrailingLink(line: string): string {
    const start = line.lastIndexOf("[");
    if (start === -1) return line;

    const tail = line.slice(start);
    // Complete link or image at the end: nothing to repair.
    if (/^\[[^\]]*\]\([^)]*\)/.test(tail)) return line;

    const isImage = start > 0 && line[start - 1] === "!";
    const head = line.slice(0, isImage ? start - 1 : start);
    const match = /^\[([^\]]*)\]?(\([^)]*)?$/.exec(tail);
    if (!match) return line;

    return isImage ? head : head + match[1];
}

function countOccurrences(text: string, token: string): number {
    let count = 0;
    let index = text.indexOf(token);
    while (index !== -1) {
        count++;
        index = text.indexOf(token, index + token.length);
    }
    return count;
}

// Closes inline markers left open on the last line: `code`, **bold**, *italic*, ~~strike~~.
function repairInline(line: string): string {
    let repaired = line;

    // A marker with nothing after it yet ("texto **") is dropped instead of closed.
    repaired = repaired.replace(/(\s|^)(\*\*|\*|~~|`)$/, "$1");

    const backticks = countOccurrences(repaired, "`");
    if (backticks % 2 === 1) {
        repaired += "`";
    }

    // Emphasis markers inside inline code are literal: ignore them when counting.
    const outsideCode = repaired.replace(/`[^`]*`/g, "");
    // A leading "* " is a list bullet, not emphasis.
    const withoutBullet = outsideCode.replace(/^\s*\*\s/, "");

    const closers: string[] = [];
    if (countOccurrences(withoutBullet, "~~") % 2 === 1) closers.push("~~");
    const doubleStars = countOccurrences(withoutBullet, "**");
    if (doubleStars % 2 === 1) closers.push("**");
    const singleStars = countOccurrences(withoutBullet.replaceAll("**", ""), "*");
    if (singleStars % 2 === 1) closers.unshift("*");

    return repaired + closers.join("");
}

export function repairPartialMarkdown(markdown: string): string {
    if (!markdown) return markdown;

    const lines = markdown.split("\n");
    const fence = openFence(lines);
    if (fence !== null) {
        // marked already treats an unclosed fence as running to the end; closing it explicitly
        // keeps following content (none yet) out of the block and stabilizes the render.
        return `${markdown}\n${fence}`;
    }

    const last = lines[lines.length - 1];

    // Half-written table row: hide it until the line is complete.
    if (/^\s*\|/.test(last)) {
        return lines.slice(0, -1).join("\n");
    }

    lines[lines.length - 1] = repairInline(repairTrailingLink(last));
    return lines.join("\n");
}

import { Marked, type Tokens } from "marked";
import DOMPurify from "dompurify";
import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import c from "highlight.js/lib/languages/c";
import cpp from "highlight.js/lib/languages/cpp";
import csharp from "highlight.js/lib/languages/csharp";
import css from "highlight.js/lib/languages/css";
import go from "highlight.js/lib/languages/go";
import java from "highlight.js/lib/languages/java";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import markdownLang from "highlight.js/lib/languages/markdown";
import plaintext from "highlight.js/lib/languages/plaintext";
import python from "highlight.js/lib/languages/python";
import rust from "highlight.js/lib/languages/rust";
import sql from "highlight.js/lib/languages/sql";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";
import { t } from "$lib/i18n/index.svelte";
import { repairPartialMarkdown } from "./repair";

// Common languages only (keeps the bundle small); anything else renders unhighlighted.
const languages = { bash, c, cpp, csharp, css, go, java, javascript, json, markdown: markdownLang, plaintext, python, rust, sql, typescript, xml, yaml };
for (const [name, definition] of Object.entries(languages)) {
    hljs.registerLanguage(name, definition);
}

function escapeHtml(text: string): string {
    return text
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

function highlight(code: string, lang: string): string {
    if (lang && hljs.getLanguage(lang)) {
        try {
            return hljs.highlight(code, { language: lang, ignoreIllegals: true }).value;
        } catch {
            // Fall through to plain escaping.
        }
    }
    return escapeHtml(code);
}

function createMarked(streaming: boolean): Marked {
    const instance = new Marked({ gfm: true });
    instance.use({
        renderer: {
            code({ text, lang }: Tokens.Code): string {
                const language = (lang ?? "").trim().split(/\s+/)[0].toLowerCase();
                const label = language || "text";
                const copyLabel = t("message.copyCode");
                // Copy stays disabled until the block can no longer change.
                return `<div class="code-block">`
                    + `<div class="code-block-header">`
                    + `<span class="code-block-lang">${escapeHtml(label)}</span>`
                    + `<button type="button" class="code-copy" data-copy-code aria-label="${escapeHtml(copyLabel)}"${streaming ? " disabled" : ""}>`
                    + `<i class="fa-solid fa-copy" aria-hidden="true"></i><span>${escapeHtml(copyLabel)}</span>`
                    + `</button></div>`
                    + `<pre><code class="hljs${language ? ` language-${escapeHtml(language)}` : ""}">${highlight(text, language)}</code></pre>`
                    + `</div>`;
            },
        },
    });
    return instance;
}

const finalMarked = createMarked(false);
const streamingMarked = createMarked(true);

// Assistant replies saved before replies were stored as Markdown are already-rendered HTML.
const legacyHtmlPattern = /^\s*<(p|pre|ul|ol|h[1-6]|blockquote|table|hr|div)[\s>/]/i;

export function isLegacyHtml(content: string): boolean {
    return legacyHtmlPattern.test(content);
}

// Images in replies often come without alt text; mark them decorative so screen readers skip them.
if (typeof window !== "undefined") {
    DOMPurify.addHook("afterSanitizeAttributes", (node) => {
        if (node.tagName === "IMG" && !node.hasAttribute("alt")) {
            node.setAttribute("alt", "");
        }
    });
}

function sanitize(html: string): string {
    return DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
}

// Markdown (or legacy HTML) -> sanitized HTML. With streaming, open syntax at the end is
// closed for display only.
export function renderMarkdown(content: string, options: { streaming?: boolean } = {}): string {
    if (!content) return "";
    if (isLegacyHtml(content)) return sanitize(content);

    const streaming = options.streaming ?? false;
    const source = streaming ? repairPartialMarkdown(content) : content;
    const parser = streaming ? streamingMarked : finalMarked;
    return sanitize(parser.parse(source, { async: false }) as string);
}

// Plain text for read-aloud and copying legacy HTML replies.
export function toPlainText(content: string): string {
    if (typeof document === "undefined") return content;
    const container = document.createElement("div");
    container.innerHTML = renderMarkdown(content);
    container.querySelectorAll(".code-block-header").forEach((el) => el.remove());
    return (container.textContent ?? "").trim();
}

export { repairPartialMarkdown };

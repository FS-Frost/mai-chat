import type { ChatMessage } from "$lib/types/chat";
import { capText } from "$lib/utils/format";

export interface PendingAttachment {
    name: string;
    text: string;
}

export class AttachmentsState {
    // Per-message chat attachments (conversation-scoped, not part of the knowledge base)
    pendingAttachments: PendingAttachment[] = $state([]);

    async handleAttachmentInputChange(e: Event): Promise<void> {
        const input = e.target as HTMLInputElement;
        if (!input.files) return;
        const files = Array.from(input.files);
        for (const file of files) {
            try {
                const text = await file.text();
                this.pendingAttachments = [...this.pendingAttachments, { name: file.name, text: capText(text, file.name) }];
            } catch (err) {
                console.error(`Error al leer archivo adjunto ${file.name}`, err);
            }
        }
        input.value = "";
    }

    removePendingAttachment(name: string): void {
        this.pendingAttachments = this.pendingAttachments.filter(a => a.name !== name);
    }

    take(): PendingAttachment[] {
        const attachments = this.pendingAttachments;
        this.pendingAttachments = [];
        return attachments;
    }
}

export function buildAttachmentsBlock(attachments?: PendingAttachment[]): string {
    if (!attachments || attachments.length === 0) return "";
    return attachments.map(a => `\n--- ARCHIVO ADJUNTO: ${a.name} ---\n${a.text}\n`).join("");
}

export function toApiContent(m: ChatMessage): string {
    const attachmentsBlock = buildAttachmentsBlock(m.attachments);
    return attachmentsBlock
        ? `${m.content}\n\n[ARCHIVOS ADJUNTOS POR EL USUARIO]\n${attachmentsBlock}`
        : m.content;
}

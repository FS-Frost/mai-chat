// Minimal toast notifications (bottom-right; bottom-center on phones).
export type ToastKind = "info" | "success" | "warning" | "error";

export interface ToastAction {
    label: string;
    run: () => void | Promise<void>;
}

export interface Toast {
    id: number;
    // Toasts with the same key replace each other (e.g. one "version" toast at a time).
    key?: string;
    kind: ToastKind;
    title: string;
    detail?: string;
    actions: ToastAction[];
    dismissible: boolean;
}

interface ShowOptions {
    key?: string;
    detail?: string;
    actions?: ToastAction[];
    // Milliseconds; null keeps it until closed or replaced.
    duration?: number | null;
    dismissible?: boolean;
}

class ToastState {
    items: Toast[] = $state([]);
    private nextId = 1;
    private timers = new Map<number, ReturnType<typeof setTimeout>>();

    show(kind: ToastKind, title: string, options: ShowOptions = {}): number {
        if (options.key) {
            for (const item of this.items.filter((t) => t.key === options.key)) this.dismiss(item.id);
        }
        const id = this.nextId++;
        this.items = [...this.items, {
            id,
            key: options.key,
            kind,
            title,
            detail: options.detail,
            actions: options.actions ?? [],
            dismissible: options.dismissible ?? true,
        }];
        const duration = options.duration === undefined ? 6000 : options.duration;
        if (duration !== null) this.timers.set(id, setTimeout(() => this.dismiss(id), duration));
        return id;
    }

    dismiss(id: number): void {
        clearTimeout(this.timers.get(id));
        this.timers.delete(id);
        this.items = this.items.filter((t) => t.id !== id);
    }
}

export const toast = new ToastState();

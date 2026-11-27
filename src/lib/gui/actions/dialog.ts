const focusableSelector = [
    "a[href]",
    "button:not([disabled])",
    "input:not([disabled]):not([type='hidden'])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    "[tabindex]:not([tabindex='-1'])",
].join(",");

// Modal a11y: focus moves into the dialog, Tab stays trapped inside, Escape closes it,
// and focus returns to the element that opened it.
export function dialog(node: HTMLElement, onClose: () => void) {
    let close = onClose;
    const previouslyFocused = document.activeElement as HTMLElement | null;

    const focusables = (): HTMLElement[] =>
        Array.from(node.querySelectorAll<HTMLElement>(focusableSelector)).filter(
            (el) => el.offsetParent !== null || el === document.activeElement,
        );

    queueMicrotask(() => {
        const preferred = node.querySelector<HTMLElement>("[data-autofocus]");
        (preferred ?? focusables()[0] ?? node).focus();
    });

    function onKeydown(e: KeyboardEvent): void {
        if (e.key === "Escape") {
            e.stopPropagation();
            close();
            return;
        }

        if (e.key !== "Tab") {
            return;
        }

        const items = focusables();
        if (items.length === 0) {
            e.preventDefault();
            return;
        }

        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
        }
    }

    node.addEventListener("keydown", onKeydown);

    return {
        update(newOnClose: () => void) {
            close = newOnClose;
        },
        destroy() {
            node.removeEventListener("keydown", onKeydown);
            previouslyFocused?.focus?.();
        },
    };
}

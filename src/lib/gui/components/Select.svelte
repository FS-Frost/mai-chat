<script lang="ts">
    import { tick } from "svelte";

    let {
        id = "",
        disabled = false,
        options,
        value,
        placeholder = "",
        onselect,
        class: className = "",
        expandOnOpen = false,
        ariaLabel = "",
    }: {
        id?: string;
        disabled?: boolean;
        options: { value: string; label: string }[];
        value: string;
        placeholder?: string;
        onselect: (value: string) => void;
        class?: string;
        expandOnOpen?: boolean;
        ariaLabel?: string;
    } = $props();

    // Unique id for aria-controls / aria-activedescendant.
    const listId = `select-list-${Math.random().toString(36).slice(2, 9)}`;

    let search = $state("");
    let open = $state(false);
    let activeIndex = $state(-1);
    let inputEl = $state<HTMLInputElement | null>(null);
    let dropdownStyle = $state("");

    function portal(node: HTMLElement) {
        document.body.appendChild(node);
        return {
            destroy() {
                node.remove();
            },
        };
    }

    function normalize(s: string): string {
        return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
    }

    let selectedLabel = $derived(options.find((o) => o.value === value)?.label ?? "");

    let filteredOptions = $derived(
        search ? options.filter((o) => normalize(o.label).includes(normalize(search))) : options,
    );

    function updateDropdownPosition(): void {
        if (!inputEl) {
            return;
        }

        const rect = inputEl.getBoundingClientRect();
        dropdownStyle = `top:${rect.bottom + 4}px; left:${rect.left}px; width:${rect.width}px`;
    }

    async function openList(): Promise<void> {
        if (disabled) {
            return;
        }

        search = "";
        open = true;
        activeIndex = Math.max(0, options.findIndex((o) => o.value === value));
        await tick();
        updateDropdownPosition();
    }

    function closeList(): void {
        open = false;
        search = "";
        activeIndex = -1;
    }

    function onBlur(): void {
        setTimeout(closeList, 150);
    }

    function scrollActiveIntoView(): void {
        tick().then(() => document.getElementById(`${listId}-${activeIndex}`)?.scrollIntoView({ block: "nearest" }));
    }

    function onKeydown(e: KeyboardEvent): void {
        if (e.key === "Escape") {
            if (open) {
                // Close only the list, not the surrounding dialog.
                e.stopPropagation();
                closeList();
            }
            return;
        }

        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (!open) {
                openList();
                return;
            }
            const count = filteredOptions.length;
            if (count === 0) {
                return;
            }
            const delta = e.key === "ArrowDown" ? 1 : -1;
            activeIndex = (activeIndex + delta + count) % count;
            scrollActiveIntoView();
            return;
        }

        if (e.key === "Enter" && open) {
            e.preventDefault();
            const opt = filteredOptions[activeIndex];
            if (opt) {
                pick(opt.value);
            }
        }
    }

    function onInput(e: Event): void {
        search = (e.currentTarget as HTMLInputElement).value;
        activeIndex = 0;
        if (!open) {
            openList();
        }
    }

    function pick(optValue: string): void {
        onselect(optValue);
        closeList();
    }
</script>

<div
    class="relative {className} {expandOnOpen && open ? 'flex items-center bg-base-100 rounded-field' : ''}"
    style={expandOnOpen && open ? "position:absolute; inset:0; width:auto; z-index:30;" : ""}
>
    <input
        bind:this={inputEl}
        {id}
        type="text"
        role="combobox"
        aria-label={ariaLabel || undefined}
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
        {disabled}
        placeholder={placeholder || selectedLabel}
        value={open ? search : selectedLabel}
        oninput={onInput}
        onfocus={openList}
        onblur={onBlur}
        onkeydown={onKeydown}
        autocomplete="off"
        class="w-full truncate rounded-field border border-outline-variant bg-base-100 text-base-content text-sm px-3 py-1.5 cursor-pointer transition-colors focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 focus:cursor-text disabled:bg-base-200 disabled:text-outline disabled:cursor-not-allowed placeholder:text-outline"
    />
</div>

{#if open && filteredOptions.length > 0}
    <ul
        use:portal
        id={listId}
        role="listbox"
        style={dropdownStyle}
        class="fixed z-[1200] max-h-64 overflow-y-auto rounded-field border border-outline-variant bg-base-100 shadow-lg py-1 text-sm"
    >
        {#each filteredOptions as opt, index (opt.value)}
            <li
                id="{listId}-{index}"
                role="option"
                aria-selected={opt.value === value}
                class="w-full text-left px-3 py-1.5 whitespace-normal break-words cursor-pointer transition-colors {index === activeIndex ? 'bg-base-300/60' : 'hover:bg-base-300/40'} {opt.value === value ? 'font-semibold text-primary' : 'text-base-content'}"
                onmousedown={() => pick(opt.value)}
            >
                {opt.label}
            </li>
        {/each}
    </ul>
{/if}

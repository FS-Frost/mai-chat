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
    }: {
        id?: string;
        disabled?: boolean;
        options: { value: string; label: string }[];
        value: string;
        placeholder?: string;
        onselect: (value: string) => void;
        class?: string;
        expandOnOpen?: boolean;
    } = $props();

    let search = $state("");
    let open = $state(false);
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

    async function onFocus(): Promise<void> {
        if (disabled) {
            return;
        }

        search = "";
        open = true;
        await tick();
        updateDropdownPosition();
    }

    function onBlur(): void {
        setTimeout(() => {
            open = false;
            search = "";
        }, 150);
    }

    function onKeydown(e: KeyboardEvent): void {
        if (e.key === "Escape") {
            open = false;
            search = "";
            inputEl?.blur();
        }
    }

    function pick(optValue: string): void {
        onselect(optValue);
        open = false;
        search = "";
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
        {disabled}
        placeholder={placeholder || selectedLabel}
        value={open ? search : selectedLabel}
        oninput={(e) => (search = (e.currentTarget as HTMLInputElement).value)}
        onfocus={onFocus}
        onblur={onBlur}
        onkeydown={onKeydown}
        autocomplete="off"
        class="w-full truncate rounded-field border border-outline-variant/40 bg-base-100 text-base-content text-xs px-3 py-1.5 cursor-pointer transition-colors focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 focus:cursor-text disabled:opacity-50 disabled:cursor-not-allowed placeholder:text-outline"
    />
</div>

{#if open && filteredOptions.length > 0}
    <ul
        use:portal
        style={dropdownStyle}
        class="fixed z-[1200] max-h-64 overflow-y-auto rounded-field border border-outline-variant/40 bg-base-100 shadow-lg py-1 text-xs"
    >
        {#each filteredOptions as opt (opt.value)}
            <li>
                <button
                    type="button"
                    onmousedown={() => pick(opt.value)}
                    class="w-full text-left px-3 py-1.5 whitespace-normal break-words transition-colors hover:bg-base-300/30 {opt.value === value ? 'font-semibold text-primary' : 'text-base-content'}"
                >
                    {opt.label}
                </button>
            </li>
        {/each}
    </ul>
{/if}

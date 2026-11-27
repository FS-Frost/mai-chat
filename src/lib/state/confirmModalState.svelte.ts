import { t } from "$lib/i18n/index.svelte";

export type ConfirmModalType = "confirm" | "alert";

export class ConfirmModalState {
    visible: boolean = $state(false);
    title: string = $state("");
    message: string = $state("");
    type: ConfirmModalType = $state("confirm");

    private resolve: ((val: boolean) => void) | null = null;

    show(message: string, type: ConfirmModalType = "confirm", title?: string): Promise<boolean> {
        return new Promise((resolve) => {
            this.message = message;
            this.type = type;
            this.title = title || (type === "confirm" ? t("common.confirmTitle") : t("common.alertTitle"));
            this.visible = true;
            this.resolve = resolve;
        });
    }

    confirm(): void {
        this.visible = false;
        if (this.resolve) {
            this.resolve(true);
            this.resolve = null;
        }
    }

    cancel(): void {
        this.visible = false;
        if (this.resolve) {
            this.resolve(false);
            this.resolve = null;
        }
    }
}

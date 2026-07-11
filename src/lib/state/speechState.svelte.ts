import { browser } from "$app/environment";
import type { Settings } from "$lib/types/settings";
import type { ConfirmModalState } from "./confirmModalState.svelte";

export const PREFERRED_DEFAULT_VOICE = "Microsoft Catalina Online (Natural) - Spanish (Chile) (es-CL)";

export class SpeechState {
    // Speech-to-Text (voice dictation)
    isRecordingVoz: boolean = $state(false);
    private recognition: any = null;

    // Text-to-Speech (voice reading)
    availableVoices: SpeechSynthesisVoice[] = $state([]);
    selectedLanguageFilter: string = $state("es");
    selectedCountryFilter: string = $state("all");
    speakingMessageIndex: number | null = $state(null);
    private isLanguageInitialized = false;

    constructor(private confirmModal: ConfirmModalState) { }

    uniqueLanguages = $derived.by(() => {
        const langs = new Set<string>();
        for (const voice of this.availableVoices) {
            const code = voice.lang.split('-')[0].toLowerCase();
            langs.add(code);
        }
        return Array.from(langs).map(code => {
            let label = code.toUpperCase();
            if (browser) {
                try {
                    const displayNames = new Intl.DisplayNames(['es'], { type: 'language' });
                    const name = displayNames.of(code);
                    if (name) {
                        label = name.charAt(0).toUpperCase() + name.slice(1);
                    }
                } catch (e) {
                    const fallbacks: Record<string, string> = {
                        es: "Español",
                        en: "Inglés",
                        fr: "Francés",
                        de: "Alemán",
                        it: "Italiano",
                        pt: "Portugués",
                        zh: "Chino",
                        ja: "Japonés",
                        ru: "Ruso",
                        ko: "Coreano"
                    };
                    if (fallbacks[code]) {
                        label = fallbacks[code];
                    }
                }
            }
            return { code, label };
        }).sort((a, b) => a.label.localeCompare(b.label));
    });

    uniqueCountries = $derived.by(() => {
        if (!this.selectedLanguageFilter || this.selectedLanguageFilter === "all") {
            return [];
        }
        const countries = new Set<string>();
        for (const voice of this.availableVoices) {
            const parts = voice.lang.split('-');
            const langCode = parts[0].toLowerCase();
            if (langCode === this.selectedLanguageFilter && parts[1]) {
                countries.add(parts[1].toUpperCase());
            }
        }
        return Array.from(countries).map(code => {
            let label = code;
            if (browser) {
                try {
                    const displayNames = new Intl.DisplayNames(['es'], { type: 'region' });
                    const name = displayNames.of(code);
                    if (name) {
                        label = name;
                    }
                } catch (e) {
                    const fallbacks: Record<string, string> = {
                        CL: "Chile",
                        ES: "España",
                        MX: "México",
                        AR: "Argentina",
                        CO: "Colombia",
                        US: "Estados Unidos",
                        UY: "Uruguay",
                        VE: "Venezuela",
                        PE: "Perú"
                    };
                    if (fallbacks[code]) {
                        label = fallbacks[code];
                    }
                }
            }
            return { code, label };
        }).sort((a, b) => a.label.localeCompare(b.label));
    });

    filteredVoices = $derived.by(() => {
        let voices = this.availableVoices;
        if (this.selectedLanguageFilter !== "all") {
            voices = voices.filter(v => v.lang.split('-')[0].toLowerCase() === this.selectedLanguageFilter);
            if (this.selectedCountryFilter !== "all") {
                voices = voices.filter(v => {
                    const parts = v.lang.split('-');
                    return parts[1] && parts[1].toUpperCase() === this.selectedCountryFilter;
                });
            }
        }
        return voices;
    });

    loadVoices(settings: Settings): void {
        if (!browser) return;
        if (typeof window.speechSynthesis === "undefined") return;

        this.availableVoices = window.speechSynthesis.getVoices();
        if (this.availableVoices.length === 0 || this.isLanguageInitialized) {
            return;
        }

        if (settings.audioVoice) {
            const savedVoice = this.availableVoices.find(v => v.name === settings.audioVoice);
            if (savedVoice) {
                this.selectedLanguageFilter = savedVoice.lang.split('-')[0].toLowerCase();
                const parts = savedVoice.lang.split('-');
                this.selectedCountryFilter = parts[1] ? parts[1].toUpperCase() : "all";
                this.isLanguageInitialized = true;
            }
        }

        if (!this.isLanguageInitialized) {
            let preferredVoice = this.availableVoices.find(v => v.name === PREFERRED_DEFAULT_VOICE);

            if (!preferredVoice) {
                preferredVoice = this.availableVoices.find(v =>
                    v.lang.toLowerCase().replace('_', '-').startsWith("es-cl") &&
                    v.name.toLowerCase().includes("catalina")
                );
            }

            if (!preferredVoice) {
                preferredVoice = this.availableVoices.find(v =>
                    v.lang.toLowerCase().replace('_', '-').startsWith("es-cl")
                );
            }

            if (preferredVoice) {
                settings.audioVoice = preferredVoice.name;
                this.selectedLanguageFilter = "es";
                this.selectedCountryFilter = "CL";
                this.isLanguageInitialized = true;
            }
        }

        if (!this.isLanguageInitialized) {
            const hasSpanish = this.availableVoices.some(v => v.lang.split('-')[0].toLowerCase() === "es");
            if (hasSpanish) {
                this.selectedLanguageFilter = "es";
                this.selectedCountryFilter = "all";
            } else {
                this.selectedLanguageFilter = "all";
                this.selectedCountryFilter = "all";
            }
            this.isLanguageInitialized = true;
        }
    }

    async toggleVoiceRecording(onResult: (text: string) => void): Promise<void> {
        if (!browser) return;
        const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
        if (!SpeechRecognition) {
            await this.confirmModal.show("El reconocimiento de voz no está soportado en este navegador.", "alert", "Función no disponible");
            return;
        }

        if (this.isRecordingVoz) {
            this.recognition?.stop();
            this.isRecordingVoz = false;
            return;
        }

        try {
            this.recognition = new SpeechRecognition();
            this.recognition.lang = "es-ES";
            this.recognition.continuous = false;
            this.recognition.interimResults = false;

            this.recognition.onstart = () => {
                this.isRecordingVoz = true;
            };

            this.recognition.onresult = (event: any) => {
                const text = event.results[0][0].transcript;
                onResult(text);
            };

            this.recognition.onerror = (event: any) => {
                console.error("Speech recognition error", event.error);
                this.isRecordingVoz = false;
            };

            this.recognition.onend = () => {
                this.isRecordingVoz = false;
            };

            this.recognition.start();
        } catch (err) {
            console.error("Speech recognition start failed", err);
            this.isRecordingVoz = false;
        }
    }

    speakText(text: string, index: number, settings: Settings): void {
        if (!browser) return;

        if (this.speakingMessageIndex === index) {
            window.speechSynthesis.cancel();
            this.speakingMessageIndex = null;
            return;
        }

        window.speechSynthesis.cancel();

        const cleanText = text.replace(/<[^>]*>/g, "");
        const utterance = new SpeechSynthesisUtterance(cleanText);

        if (settings.audioVoice) {
            const voice = this.availableVoices.find(v => v.name === settings.audioVoice);
            if (voice) {
                utterance.voice = voice;
            } else {
                utterance.lang = "es-ES";
            }
        } else {
            utterance.lang = "es-ES";
        }

        utterance.rate = settings.audioRate ?? 1.0;
        utterance.pitch = settings.audioPitch ?? 1.0;
        utterance.volume = settings.audioVolume ?? 1.0;

        utterance.onend = () => {
            this.speakingMessageIndex = null;
        };

        utterance.onerror = () => {
            this.speakingMessageIndex = null;
        };

        this.speakingMessageIndex = index;
        window.speechSynthesis.speak(utterance);
    }

    cancelSpeaking(): void {
        if (!browser) return;
        window.speechSynthesis.cancel();
        this.speakingMessageIndex = null;
    }
}

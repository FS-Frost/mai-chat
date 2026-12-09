// Diagnosis of the device running the app: GPU class from the WebGPU adapter plus what the app
// measured here. Persisted per GPU in localStorage["maichat.device"]; a different GPU (another
// computer with the same browser profile, or the system switching GPUs) starts over.

import { setPrefillScaleSource, scaleBelowCost } from "$lib/context/feeding";
import type { ModelCategory, ModelEntry } from "$lib/models";
import {
    classifyAdapter,
    emptyMeasurements,
    estimateDecode,
    recommendedFor,
    type AdapterSummary,
    type ClassProfile,
    type DeviceMeasurements,
    type SpeedEstimate,
} from "./profile";

const storageKey = "maichat.device";
// Weight of a new speed sample in the moving average.
const SAMPLE_WEIGHT = 0.4;
// Lowest prefill scale a GPU loss can push the device to (feeding still makes progress).
const MIN_PREFILL_SCALE = 0.02;

interface Stored {
    signature: string;
    measurements: DeviceMeasurements;
}

function signatureOf(adapter: AdapterSummary): string {
    return [adapter.vendor, adapter.architecture, adapter.description, adapter.isFallback ? "fallback" : ""].join("|");
}

export class DeviceState {
    // null = not detected yet (or no WebGPU adapter).
    adapter: AdapterSummary | null = $state(null);
    measurements: DeviceMeasurements = $state(emptyMeasurements());

    profile: ClassProfile = $derived(classifyAdapter(this.adapter));

    // Prefill budget multiplier for feeding: the class value, lowered by GPU losses seen here.
    get prefillScale(): number {
        const learned = this.measurements.learnedPrefillScale;
        return learned !== null ? Math.min(this.profile.prefillScale, learned) : this.profile.prefillScale;
    }

    // Some speed was measured on this device (otherwise everything is a class estimate).
    get hasMeasurements(): boolean {
        return Object.keys(this.measurements.decode).length > 0;
    }

    setAdapter(adapter: AdapterSummary): void {
        this.adapter = adapter;
        const signature = signatureOf(adapter);
        const stored = this.read();
        this.measurements = stored && stored.signature === signature
            ? { ...emptyMeasurements(), ...stored.measurements }
            : emptyMeasurements();
    }

    estimateDecode(entry: ModelEntry): SpeedEstimate {
        return estimateDecode(entry, this.profile, this.measurements);
    }

    recommendedFor(category: ModelCategory): ModelEntry | undefined {
        return recommendedFor(category, this.profile, this.measurements);
    }

    // Speeds of a warm reply (never the first one after loading: it includes shader compilation).
    recordSpeeds(entry: ModelEntry, sample: { decode?: number; prefill?: number }): void {
        const m = this.measurements;
        const blend = (old: number | undefined, value: number) => (old ? old * (1 - SAMPLE_WEIGHT) + value * SAMPLE_WEIGHT : value);
        if (sample.decode && Number.isFinite(sample.decode)) m.decode[entry.key] = blend(m.decode[entry.key], sample.decode);
        if (sample.prefill && Number.isFinite(sample.prefill)) m.prefill[entry.key] = blend(m.prefill[entry.key], sample.prefill);
        this.save();
    }

    recordLoaded(paramsB: number): void {
        if (paramsB <= this.measurements.maxLoadedParams) return;
        this.measurements.maxLoadedParams = paramsB;
        // Loading fine contradicts an older failure at that size (e.g. other tabs were using VRAM).
        if (this.measurements.minFailedLoadParams !== null && this.measurements.minFailedLoadParams <= paramsB) {
            this.measurements.minFailedLoadParams = null;
        }
        this.save();
    }

    // The GPU was lost while loading a model of this size: most likely out of memory.
    recordLoadFailure(paramsB: number): void {
        const current = this.measurements.minFailedLoadParams;
        if (paramsB <= this.measurements.maxLoadedParams) return; // a bigger one loaded before: not memory
        this.measurements.minFailedLoadParams = current === null ? paramsB : Math.min(current, paramsB);
        this.save();
    }

    // The GPU was lost during a prefill of this cost: keep future steps safely below it.
    recordPrefillLoss(cost: number, paramsB: number): void {
        const scale = Math.max(MIN_PREFILL_SCALE, scaleBelowCost(cost, paramsB));
        if (scale >= this.prefillScale) return;
        this.measurements.learnedPrefillScale = scale;
        this.save();
        console.warn(`[mai] GPU lost during a prefill (cost ${cost}, ${paramsB}B): prefill scale for this device is now ${scale.toFixed(3)}`);
    }

    // Forget what was measured on this device (the GPU class estimate stays).
    reset(): void {
        this.measurements = emptyMeasurements();
        this.save();
    }

    private read(): Stored | null {
        try {
            const raw = localStorage.getItem(storageKey);
            const parsed = raw ? JSON.parse(raw) : null;
            const m = parsed?.measurements;
            const valid = typeof parsed?.signature === "string"
                && typeof m?.decode === "object" && m.decode !== null
                && typeof m?.prefill === "object" && m.prefill !== null;
            return valid ? (parsed as Stored) : null;
        } catch {
            return null;
        }
    }

    private save(): void {
        if (!this.adapter) return;
        try {
            const stored: Stored = { signature: signatureOf(this.adapter), measurements: $state.snapshot(this.measurements) };
            localStorage.setItem(storageKey, JSON.stringify(stored));
        } catch (error) {
            console.warn("Failed to save device measurements", error);
        }
    }
}

// One device per page. Registered as the feeding budget's scale (see setPrefillScaleSource).
export const device = new DeviceState();
setPrefillScaleSource(() => device.prefillScale);

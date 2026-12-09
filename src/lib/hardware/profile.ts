// What this device can run: a GPU class from the WebGPU adapter (instant, no download), refined by
// what the app measures on this device (reply speeds, GPU losses, loads that worked or failed).
//
// WebGPU exposes no VRAM or compute figures: only vendor/architecture (description is often empty)
// and limits that are the same on integrated and dedicated GPUs. So the class only gives a first
// guess; live measurements replace it as soon as the user gets replies.

import { models, paramsBillions, type ModelCategory, type ModelEntry } from "$lib/models";

export type GpuClass = "fallback" | "integratedLow" | "integrated" | "mobile" | "apple" | "discrete" | "unknown";

export interface AdapterSummary {
    vendor: string;
    architecture: string;
    description: string;
    isFallback: boolean;
}

export interface ClassProfile {
    gpuClass: GpuClass;
    // Estimated decode speed (tokens/s) of a 1B model; other sizes scale as params^-decodeExponent.
    decodeAt1B: number;
    decodeExponent: number;
    // Multiplies the GPU-safe prefill budget (src/lib/context/feeding.ts, calibrated on an NVIDIA
    // Ampere notebook GPU = 1).
    prefillScale: number;
    // Largest model (B params) recommended before any model has been loaded on this device: VRAM
    // is unknown, so stay where a typical device of the class has room.
    sizeCap: number;
}

// Measured (2026-12, web-llm 0.2.84, Chrome on Windows):
// - Intel Iris Xe (gen-12lp): Qwen2.5 decode 7.3 / 5.5 / 3.3 tokens/s at 0.5B / 1.5B / 3B (bound by
//   a fixed cost per layer, not by bandwidth); the GPU is lost on a single prefill between ~1.7k
//   and ~2k tokens with 0.5B (budget ~4x below the NVIDIA reference), while 11-16 s prefills
//   survived (no Windows 2 s timeout there).
// - NVIDIA Ampere notebook: the prefill budget in feeding.ts (scale 1).
// Everything else is an estimate until measured on the device.
const classProfiles: Record<GpuClass, Omit<ClassProfile, "gpuClass">> = {
    fallback: { decodeAt1B: 0.3, decodeExponent: 1, prefillScale: 0.05, sizeCap: 0.5 },
    // 0.2 rather than the measured ~0.25: one-shot prefills up to ~1.6k tokens with 0.5B, a margin
    // below the ~1.7k that worked.
    integratedLow: { decodeAt1B: 6.3, decodeExponent: 0.45, prefillScale: 0.2, sizeCap: 1.5 },
    integrated: { decodeAt1B: 15, decodeExponent: 0.6, prefillScale: 0.35, sizeCap: 3 },
    mobile: { decodeAt1B: 4, decodeExponent: 0.6, prefillScale: 0.25, sizeCap: 1 },
    apple: { decodeAt1B: 35, decodeExponent: 0.8, prefillScale: 0.5, sizeCap: 4 },
    discrete: { decodeAt1B: 60, decodeExponent: 0.85, prefillScale: 1, sizeCap: 4 },
    unknown: { decodeAt1B: 10, decodeExponent: 0.6, prefillScale: 0.35, sizeCap: 1.5 },
};

export function classifyAdapter(adapter: AdapterSummary | null): ClassProfile {
    const gpuClass = adapterClass(adapter);
    const profile: ClassProfile = { gpuClass, ...classProfiles[gpuClass] };
    // Only the NVIDIA budget was measured; other dedicated GPUs get a safer one until a GPU loss
    // (or its absence) tells more.
    if (gpuClass === "discrete" && adapter?.vendor.toLowerCase() !== "nvidia") {
        profile.prefillScale = 0.5;
    }
    return profile;
}

function adapterClass(adapter: AdapterSummary | null): GpuClass {
    if (!adapter) return "unknown";
    const vendor = adapter.vendor.toLowerCase();
    const arch = adapter.architecture.toLowerCase();
    const description = adapter.description.toLowerCase();
    if (adapter.isFallback || /swiftshader|llvmpipe|software|basic render/.test(description)) return "fallback";
    if (vendor === "intel") {
        // gen-9 ... gen-12lp: HD / UHD / Iris Xe. xe-hpg / xe-hpc: Arc and data-center cards.
        // Newer integrated ones (xe-lpg, xe2-lpg...) are in between.
        if (arch.startsWith("gen-")) return "integratedLow";
        if (/hp[gc]/.test(arch) || /\barc\b/.test(description)) return "discrete";
        return "integrated";
    }
    if (vendor === "apple") return "apple";
    if (vendor === "nvidia") return "discrete";
    // AMD reports the same architectures for APUs and cards; the description sometimes tells.
    // ("AMD Radeon(TM) Graphics", "Radeon 780M Graphics", "Radeon Vega 8 Graphics" are APUs).
    if (vendor === "amd") return /radeon\(tm\) graphics|\d{3}m graphics|vega \d+ graphics/.test(description) ? "integrated" : "discrete";
    if (["qualcomm", "arm", "imagination", "samsung", "mali"].some((v) => vendor.includes(v))) return "mobile";
    return "unknown";
}

// Speed of a reply, as the user perceives it.
export type SpeedClass = "fast" | "ok" | "slow";
export const FAST_TOKENS_PER_S = 15;
export const USABLE_TOKENS_PER_S = 5;
// Reasoning models write hundreds of tokens before answering: they need twice the speed.
export const USABLE_THINKING_TOKENS_PER_S = 10;

// For display: one decimal below 10 tokens/s, whole numbers above.
export function formatTokensPerS(tokensPerS: number): string {
    return tokensPerS < 10 ? tokensPerS.toFixed(1) : String(Math.round(tokensPerS));
}

export function speedClass(tokensPerS: number): SpeedClass {
    if (tokensPerS >= FAST_TOKENS_PER_S) return "fast";
    if (tokensPerS >= USABLE_TOKENS_PER_S) return "ok";
    return "slow";
}

// What the app learned on this device.
export interface DeviceMeasurements {
    // Model key -> decode tokens/s (moving average of warm replies).
    decode: Record<string, number>;
    // Model key -> prefill tokens/s (informative).
    prefill: Record<string, number>;
    // Largest model (B params) that loaded and answered on this device.
    maxLoadedParams: number;
    // Smallest model (B params) whose load lost the GPU (likely out of memory), or null.
    minFailedLoadParams: number | null;
    // Prefill scale learned from a GPU loss during a prefill (only ever lowers the class value).
    learnedPrefillScale: number | null;
}

export function emptyMeasurements(): DeviceMeasurements {
    return { decode: {}, prefill: {}, maxLoadedParams: 0, minFailedLoadParams: null, learnedPrefillScale: null };
}

export type EstimateSource = "measured" | "derived" | "guess";

export interface SpeedEstimate {
    tokensPerS: number;
    source: EstimateSource;
}

// Decode speed of `entry` on this device: measured if it was used here; otherwise scaled from the
// measured model closest in size; otherwise the class guess.
export function estimateDecode(entry: ModelEntry, profile: ClassProfile, measured: DeviceMeasurements): SpeedEstimate {
    const own = measured.decode[entry.key];
    if (own) return { tokensPerS: own, source: "measured" };

    const params = paramsBillions(entry);
    const points = Object.entries(measured.decode)
        .map(([key, tps]) => ({ params: paramsOf(key), tps }))
        .filter((p): p is { params: number; tps: number } => p.params !== null && p.tps > 0);
    if (points.length === 0) {
        return { tokensPerS: profile.decodeAt1B * Math.pow(params, -profile.decodeExponent), source: "guess" };
    }
    const exponent = fitExponent(points) ?? profile.decodeExponent;
    const nearest = points.reduce((a, b) => (Math.abs(Math.log(b.params / params)) < Math.abs(Math.log(a.params / params)) ? b : a));
    return { tokensPerS: nearest.tps * Math.pow(nearest.params / params, exponent), source: "derived" };
}

function paramsOf(key: string): number | null {
    const entry = models.find((m) => m.key === key);
    return entry ? paramsBillions(entry) : null;
}

// Least-squares slope of log(speed) over log(params), from models of at least two sizes.
function fitExponent(points: { params: number; tps: number }[]): number | null {
    const xs = points.map((p) => Math.log(p.params));
    const ys = points.map((p) => Math.log(p.tps));
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
    const my = ys.reduce((a, b) => a + b, 0) / ys.length;
    const sxx = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
    if (sxx < 0.05) return null; // all the same size
    const sxy = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0);
    return Math.min(1.2, Math.max(0.2, -sxy / sxx));
}

// Largest model size worth recommending on this device: the class cap, raised by what already
// loaded fine here, and kept below a size whose load lost the GPU.
export function recommendSizeCap(profile: ClassProfile, measured: DeviceMeasurements): number {
    const cap = Math.max(profile.sizeCap, measured.maxLoadedParams);
    return measured.minFailedLoadParams !== null ? Math.min(cap, measured.minFailedLoadParams * 0.99) : cap;
}

// Recommended model of a category: the largest that runs fluently here (and fits the size cap).
export function recommendedFor(category: ModelCategory, profile: ClassProfile, measured: DeviceMeasurements): ModelEntry | undefined {
    const cap = recommendSizeCap(profile, measured);
    const candidates = models.filter((m) => {
        if (m.category !== category || paramsBillions(m) > cap) return false;
        const needed = m.thinks ? USABLE_THINKING_TOKENS_PER_S : USABLE_TOKENS_PER_S;
        return estimateDecode(m, profile, measured).tokensPerS >= needed;
    });
    return candidates.reduce<ModelEntry | undefined>((best, m) => (!best || paramsBillions(m) > paramsBillions(best) ? m : best), undefined);
}

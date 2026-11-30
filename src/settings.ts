import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Dpi, Layout, Mode, OutFmt, PrintFormat } from "./types";
import { DEFAULT_FORMATS } from "./lib/geometry";
import { DEFAULT_PROFILES } from "./lib/quality";
import type { PrinterId, Tier } from "./lib/quality";

export interface AiSettings {
  modelId: string;
  dtype: "q8" | "fp16" | "fp32";
  storage: "browser" | "disk";
  dirName: string;
  downloadedAt: number | null;
}

export interface Settings {
  layout: Layout;
  editorView: "overlay" | "frame";
  formats: PrintFormat[];
  outFmt: OutFmt;
  jpgQuality: number;
  defMode: Mode;
  defFormatId: string;
  defDpi: Dpi;
  strokeOn: boolean;
  strokeMm: number;
  strokeColor: string;
  noritsuMaxCm: number;
  profiles: Record<PrinterId, Tier[]>;
  ai: AiSettings;
}

interface Actions {
  set: (p: Partial<Settings>) => void;
  setAi: (p: Partial<AiSettings>) => void;
  addFormat: (name: string, w: number, h: number) => string;
  updateFormat: (id: string, p: Partial<PrintFormat>) => void;
  removeFormat: (id: string) => void;
  moveFormat: (id: string, dir: -1 | 1) => void;
  resetFormats: () => void;
  resetProfiles: () => void;
}

const defaults: Settings = {
  layout: "grid",
  editorView: "overlay",
  formats: DEFAULT_FORMATS,
  outFmt: "jpg",
  jpgQuality: 0.98,
  defMode: "free",
  defFormatId: "10x15",
  defDpi: 320,
  strokeOn: true,
  strokeMm: 0.3,
  strokeColor: "#000000",
  noritsuMaxCm: 30.5,
  profiles: DEFAULT_PROFILES,
  ai: {
    modelId: "Xenova/clip-vit-base-patch32",
    dtype: "q8",
    storage: "browser",
    dirName: "",
    downloadedAt: null,
  },
};

export const useSettings = create<Settings & Actions>()(
  persist(
    (set, get) => ({
      ...defaults,
      set: (p) => set(p),
      setAi: (p) => set({ ai: { ...get().ai, ...p } }),
      addFormat: (name, w, h) => {
        const id = "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
        set({ formats: [...get().formats, { id, name, w, h }] });
        return id;
      },
      updateFormat: (id, p) => set({ formats: get().formats.map((f) => (f.id === id ? { ...f, ...p } : f)) }),
      removeFormat: (id) => set({ formats: get().formats.filter((f) => f.id !== id) }),
      moveFormat: (id, dir) => {
        const list = [...get().formats];
        const i = list.findIndex((f) => f.id === id);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= list.length) return;
        [list[i], list[j]] = [list[j], list[i]];
        set({ formats: list });
      },
      resetFormats: () => set({ formats: DEFAULT_FORMATS }),
      resetProfiles: () => set({ profiles: DEFAULT_PROFILES, noritsuMaxCm: 30.5 }),
    }),
    {
      name: "foto-kadravimas.settings.v1",
      version: 1,
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<Settings>;
        return {
          ...current,
          ...p,
          ai: { ...current.ai, ...(p.ai ?? {}) },
          profiles: { ...current.profiles, ...(p.profiles ?? {}) },
        };
      },
    }
  )
);

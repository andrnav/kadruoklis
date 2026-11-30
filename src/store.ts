import { create } from "zustand";
import { Zip, ZipPassThrough } from "fflate";
import type { Photo, Rect, Rot } from "./types";
import { useSettings } from "./settings";
import { dropPdfDocs, ingest, isSupported } from "./lib/loaders";
import { exportPhoto, outName } from "./lib/render";
import { CUSTOM_ID, FULL, reframe, rotateRect } from "./lib/geometry";
import { analyzeWithAi } from "./lib/ai";

export interface Busy {
  label: string;
  done: number;
  total: number;
}
export interface Toast {
  id: number;
  msg: string;
  kind: "info" | "error" | "ok";
}

type Framing = Pick<Photo, "mode" | "formatId" | "customW" | "customH" | "dpi" | "realFit">;

interface State {
  photos: Photo[];
  selectedId: string | null;
  modalId: string | null;
  busy: Busy | null;
  toasts: Toast[];
  settingsOpen: boolean;
  settingsTab: string;
  renameOpen: boolean;
  lastApplied: Framing | null;

  notify: (msg: string, kind?: Toast["kind"]) => void;
  addFiles: (files: File[]) => Promise<void>;
  select: (id: string | null) => void;
  openModal: (id: string | null) => void;
  setCrop: (id: string, crop: Rect) => void;
  edit: (id: string, patch: Partial<Photo>) => void;
  rotate: (id: string, dir: 1 | -1) => void;
  rotateAll: (dir: 1 | -1) => void;
  applyAll: (fromId: string) => void;
  setQty: (id: string, n: number) => void;
  remove: (id: string) => void;
  clear: () => void;
  rename: (text: string, start: number) => void;
  downloadOne: (id: string) => Promise<void>;
  downloadZip: () => Promise<void>;
  runAi: (id: string) => Promise<void>;
  runAiAll: () => Promise<void>;
  openSettings: (tab?: string) => void;
  closeSettings: () => void;
  setRenameOpen: (v: boolean) => void;
}

let pid = 0;
let tid = 0;
let queue: Promise<void> = Promise.resolve();
let pendingTotal = 0;
let pendingDone = 0;

const fmts = () => useSettings.getState().formats;

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

const pad2 = (n: number) => String(n).padStart(2, "0");
export function zipName(d = new Date()) {
  return `${pad2(d.getFullYear() % 100)}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}.zip`;
}

function renderSettings() {
  const s = useSettings.getState();
  return {
    outFmt: s.outFmt,
    jpgQuality: s.jpgQuality,
    strokeOn: s.strokeOn,
    strokeMm: s.strokeMm,
    strokeColor: s.strokeColor,
  };
}

/** Pritaiko pakeitimus ir perskaičiuoja kadrą */
function applyEdit(p: Photo, patch: Partial<Photo>): Photo {
  const formats = fmts();
  const np: Photo = { ...p, ...patch };
  if (patch.mode && patch.mode !== "free" && np.formatId !== CUSTOM_ID && !formats.some((f) => f.id === np.formatId)) {
    np.formatId = formats[0]?.id ?? CUSTOM_ID;
  }
  if (
    "mode" in patch ||
    "formatId" in patch ||
    "customW" in patch ||
    "customH" in patch ||
    "flip" in patch ||
    "realFit" in patch
  ) {
    np.crop = reframe(np, formats);
  }
  return np;
}

export const useStore = create<State>()((set, get) => ({
  photos: [],
  selectedId: null,
  modalId: null,
  busy: null,
  toasts: [],
  settingsOpen: false,
  settingsTab: "general",
  renameOpen: false,
  lastApplied: null,

  notify: (msg, kind = "info") => {
    const id = ++tid;
    set((s) => ({ toasts: [...s.toasts, { id, msg, kind }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), kind === "error" ? 9000 : 4500);
  },

  addFiles: (files) => {
    const list = files.filter(isSupported);
    const skipped = files.length - list.length;
    if (skipped > 0) get().notify(`Praleista nepalaikomų failų: ${skipped}`, "error");
    if (!list.length) return Promise.resolve();
    pendingTotal += list.length;
    set({ busy: { label: "Kraunama…", done: pendingDone, total: pendingTotal } });
    queue = queue.then(async () => {
      for (const file of list) {
        try {
          for await (const prep of ingest(file, (label) =>
            set({ busy: { label, done: pendingDone, total: pendingTotal } })
          )) {
            const st = useSettings.getState();
            const la = get().lastApplied;
            const base: Photo = {
              id: `p${Date.now().toString(36)}${(pid++).toString(36)}`,
              name: prep.name,
              origName: prep.origName,
              source: prep.source,
              width: prep.width,
              height: prep.height,
              bytes: prep.bytes,
              thumb: URL.createObjectURL(prep.thumb),
              view: URL.createObjectURL(prep.view),
              rot: 0,
              mode: la?.mode ?? st.defMode,
              formatId: la?.formatId ?? st.defFormatId,
              customW: la?.customW ?? 10,
              customH: la?.customH ?? 15,
              dpi: la?.dpi ?? st.defDpi,
              flip: false,
              realFit: la?.realFit ?? false,
              crop: FULL,
              qty: 1,
              analysis: prep.analysis,
            };
            const photo = applyEdit(base, { mode: base.mode });
            set((s) => ({
              photos: [...s.photos, photo],
              selectedId: s.selectedId ?? photo.id,
            }));
          }
        } catch (e: any) {
          console.error(e);
          get().notify(`Nepavyko įkelti „${file.name}“: ${e?.message ?? e}`, "error");
        }
        pendingDone++;
        set({ busy: { label: "Kraunama…", done: pendingDone, total: pendingTotal } });
      }
      if (pendingDone >= pendingTotal) {
        pendingDone = 0;
        pendingTotal = 0;
        set({ busy: null });
      }
    });
    return queue;
  },

  select: (id) => set({ selectedId: id }),
  openModal: (id) => set({ modalId: id, selectedId: id ?? get().selectedId }),

  setCrop: (id, crop) => set((s) => ({ photos: s.photos.map((p) => (p.id === id ? { ...p, crop } : p)) })),

  edit: (id, patch) => set((s) => ({ photos: s.photos.map((p) => (p.id === id ? applyEdit(p, patch) : p)) })),

  rotate: (id, dir) =>
    set((s) => ({
      photos: s.photos.map((p) => {
        if (p.id !== id) return p;
        const rot = ((p.rot + dir * 90 + 360) % 360) as Rot;
        const np: Photo = { ...p, rot, flip: false, crop: rotateRect(p.crop, dir) };
        np.crop = reframe(np, fmts());
        return np;
      }),
    })),

  rotateAll: (dir) =>
    set((s) => ({
      photos: s.photos.map((p) => {
        const rot = ((p.rot + dir * 90 + 360) % 360) as Rot;
        const np: Photo = { ...p, rot, flip: false, crop: rotateRect(p.crop, dir) };
        np.crop = reframe(np, fmts());
        return np;
      }),
    })),

  applyAll: (fromId) => {
    const src = get().photos.find((p) => p.id === fromId);
    if (!src) return;
    const framing: Framing = {
      mode: src.mode,
      formatId: src.formatId,
      customW: src.customW,
      customH: src.customH,
      dpi: src.dpi,
      realFit: src.realFit,
    };
    set((s) => ({
      lastApplied: framing,
      photos: s.photos.map((p) => applyEdit({ ...p, flip: false }, { ...framing, flip: false })),
    }));
    get().notify(`Nustatymai pritaikyti visoms nuotraukoms (${get().photos.length})`, "ok");
  },

  setQty: (id, n) =>
    set((s) => ({
      photos: s.photos.map((p) => (p.id === id ? { ...p, qty: Math.max(1, Math.min(999, Math.round(n) || 1)) } : p)),
    })),

  remove: (id) =>
    set((s) => {
      const idx = s.photos.findIndex((p) => p.id === id);
      if (idx < 0) return s;
      const p = s.photos[idx];
      URL.revokeObjectURL(p.thumb);
      URL.revokeObjectURL(p.view);
      const photos = s.photos.filter((x) => x.id !== id);
      const next = photos[Math.min(idx, photos.length - 1)]?.id ?? null;
      return {
        photos,
        selectedId: s.selectedId === id ? next : s.selectedId,
        modalId: s.modalId === id ? (photos.length ? next : null) : s.modalId,
      };
    }),

  clear: () => {
    get().photos.forEach((p) => {
      URL.revokeObjectURL(p.thumb);
      URL.revokeObjectURL(p.view);
    });
    dropPdfDocs();
    set({ photos: [], selectedId: null, modalId: null, lastApplied: null });
  },

  rename: (text, start) => {
    const t = text.trim();
    if (!t) return;
    set((s) => ({
      photos: s.photos.map((p, i) => ({ ...p, name: `${t} ${String(start + i).padStart(4, "0")}` })),
    }));
    get().notify("Failai pervadinti", "ok");
  },

  downloadOne: async (id) => {
    const p = get().photos.find((x) => x.id === id);
    if (!p) return;
    set({ busy: { label: `Ruošiama: ${p.name}`, done: 0, total: 1 } });
    try {
      const r = await exportPhoto(p, fmts(), renderSettings());
      saveBlob(r.blob, r.name);
      get().notify(`Išsaugota: ${r.name} (${r.w}×${r.h}px, ${r.dpi} dpi)`, "ok");
    } catch (e: any) {
      console.error(e);
      get().notify(`Klaida: ${e?.message ?? e}`, "error");
    } finally {
      set({ busy: null });
    }
  },

  downloadZip: async () => {
    const photos = get().photos;
    if (!photos.length) return;
    const chunks: BlobPart[] = [];
    let zipErr: unknown = null;
    const zip = new Zip((err, chunk) => {
      if (err) zipErr = err;
      else chunks.push(chunk);
    });
    const used = new Set<string>();
    try {
      for (let i = 0; i < photos.length; i++) {
        const p = photos[i];
        set({ busy: { label: `Ruošiama: ${p.name}`, done: i, total: photos.length } });
        const r = await exportPhoto(p, fmts(), renderSettings());
        let name = r.name;
        let n = 2;
        while (used.has(name.toLowerCase())) {
          name = r.name.replace(/(\.[^.]+)$/, ` (${n++})$1`);
        }
        used.add(name.toLowerCase());
        const f = new ZipPassThrough(name);
        zip.add(f);
        f.push(new Uint8Array(await r.blob.arrayBuffer()), true);
      }
      zip.end();
      if (zipErr) throw zipErr;
      const blob = new Blob(chunks, { type: "application/zip" });
      saveBlob(blob, zipName());
      get().notify(`ZIP paruoštas: ${photos.length} failai (${(blob.size / 1048576).toFixed(1)} MB)`, "ok");
    } catch (e: any) {
      console.error(e);
      get().notify(`Klaida kuriant ZIP: ${e?.message ?? e}`, "error");
    } finally {
      set({ busy: null });
    }
  },

  runAi: async (id) => {
    const p = get().photos.find((x) => x.id === id);
    if (!p) return;
    try {
      const ai = await analyzeWithAi(p.view);
      set((s) => ({ photos: s.photos.map((x) => (x.id === id ? { ...x, ai } : x)) }));
    } catch (e: any) {
      get().notify(`AI klaida: ${e?.message ?? e}`, "error");
    }
  },

  runAiAll: async () => {
    const photos = get().photos;
    for (let i = 0; i < photos.length; i++) {
      set({ busy: { label: `AI patikra: ${photos[i].name}`, done: i, total: photos.length } });
      try {
        const ai = await analyzeWithAi(photos[i].view);
        set((s) => ({ photos: s.photos.map((x) => (x.id === photos[i].id ? { ...x, ai } : x)) }));
      } catch (e: any) {
        get().notify(`AI klaida: ${e?.message ?? e}`, "error");
        break;
      }
    }
    set({ busy: null });
  },

  openSettings: (tab) => set({ settingsOpen: true, settingsTab: tab ?? get().settingsTab }),
  closeSettings: () => set({ settingsOpen: false }),
  setRenameOpen: (v) => set({ renameOpen: v }),
}));

export { outName };

import { create } from "zustand";
import { useSettings } from "../settings";
import type { AiItem, AiResult } from "../types";

/**
 * AI patikra naudoja CLIP modelį (CLIP-IQA principas: antonimų poros "Sharp / Blurry" ir pan.)
 * per Transformers.js. Biblioteka kraunama tik reikalui esant (CDN), o modelio failai gali būti
 * saugomi naršyklės talpykloje arba vartotojo pasirinktame aplanke diske (File System Access API).
 */
const TX_URL = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1";

export const AI_PAIRS: { key: string; label: string; good: string; bad: string }[] = [
  { key: "quality", label: "Bendra kokybė", good: "Good photo.", bad: "Bad photo." },
  { key: "sharp", label: "Ryškumas", good: "Sharp photo.", bad: "Blurry photo." },
  { key: "noise", label: "Švarumas (be triukšmo)", good: "Clean photo.", bad: "Noisy photo." },
  { key: "exposure", label: "Ekspozicija", good: "A well exposed photo.", bad: "An underexposed or overexposed photo." },
  {
    key: "detail",
    label: "Detalės / suspaudimas",
    good: "A photo with fine details.",
    bad: "A pixelated low resolution photo with jpeg artifacts.",
  },
  { key: "content", label: "Tikra nuotrauka (ne ekrano kopija)", good: "A real photograph.", bad: "A screenshot or a scanned document." },
];

/* ---------------- IndexedDB (aplanko rankenėlei saugoti) ---------------- */

function idb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open("foto-kadravimas", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await idb();
  return new Promise((res, rej) => {
    const q = db.transaction("kv").objectStore("kv").get(key);
    q.onsuccess = () => res(q.result as T);
    q.onerror = () => rej(q.error);
  });
}
async function idbSet(key: string, val: unknown) {
  const db = await idb();
  return new Promise<void>((res, rej) => {
    const tx = db.transaction("kv", "readwrite");
    tx.objectStore("kv").put(val, key);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}
async function idbDel(key: string) {
  const db = await idb();
  return new Promise<void>((res, rej) => {
    const tx = db.transaction("kv", "readwrite");
    tx.objectStore("kv").delete(key);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

export const diskSupported = () => typeof (window as any).showDirectoryPicker === "function";

export async function getDirHandle(): Promise<any | null> {
  try {
    return (await idbGet<any>("modelDir")) ?? null;
  } catch {
    return null;
  }
}

export async function pickDir(): Promise<any> {
  const h = await (window as any).showDirectoryPicker({ id: "foto-ai-models", mode: "readwrite" });
  await idbSet("modelDir", h);
  useSettings.getState().setAi({ storage: "disk", dirName: h.name });
  return h;
}

export async function forgetDir() {
  await idbDel("modelDir");
  useSettings.getState().setAi({ storage: "browser", dirName: "" });
}

export async function dirPermission(h: any, request: boolean): Promise<boolean> {
  const opts = { mode: "readwrite" };
  if ((await h.queryPermission?.(opts)) === "granted") return true;
  if (!request) return false;
  return (await h.requestPermission?.(opts)) === "granted";
}

async function countFiles(dir: any): Promise<{ n: number; bytes: number }> {
  let n = 0;
  let bytes = 0;
  for await (const [, h] of dir.entries()) {
    if (h.kind === "file") {
      n++;
      bytes += (await h.getFile()).size;
    } else {
      const r = await countFiles(h);
      n += r.n;
      bytes += r.bytes;
    }
  }
  return { n, bytes };
}

export async function diskInfo(): Promise<{ n: number; bytes: number } | null> {
  const h = await getDirHandle();
  if (!h || !(await dirPermission(h, false))) return null;
  try {
    return await countFiles(h);
  } catch {
    return null;
  }
}

function keyToPath(key: string): string[] | null {
  let k = key;
  if (/^https?:\/\//.test(k)) {
    const u = new URL(k);
    k = u.pathname.replace(/^\//, "").replace(/\/resolve\/[^/]+\//, "/");
  } else if (k.startsWith("/models/") || k.startsWith("models/")) {
    return null;
  }
  const parts = k.split("/").filter(Boolean).map((s) => s.replace(/[^\w.\-@+]/g, "_"));
  return parts.length ? parts : null;
}

async function fileHandleFor(root: any, parts: string[], create: boolean) {
  let dir = root;
  for (let i = 0; i < parts.length - 1; i++) dir = await dir.getDirectoryHandle(parts[i], { create });
  return dir.getFileHandle(parts[parts.length - 1], { create });
}

function diskCache(root: any) {
  return {
    async match(key: string) {
      const parts = keyToPath(String(key));
      if (!parts) return undefined;
      try {
        const fh = await fileHandleFor(root, parts, false);
        const file = await fh.getFile();
        return new Response(file, { status: 200, headers: { "content-length": String(file.size) } });
      } catch {
        return undefined;
      }
    },
    async put(key: string, response: Response) {
      const parts = keyToPath(String(key));
      if (!parts) return;
      const fh = await fileHandleFor(root, parts, true);
      const w = await fh.createWritable();
      await w.write(await response.blob());
      await w.close();
    },
  };
}

/* ---------------- Modelio būsena ---------------- */

interface AiState {
  status: "idle" | "loading" | "ready" | "error";
  message: string;
  progress: number;
}
export const useAi = create<AiState>(() => ({ status: "idle", message: "", progress: 0 }));
const setAiState = (p: Partial<AiState>) => useAi.setState(p);

interface Loaded {
  key: string;
  tx: any;
  processor: any;
  visionModel: any;
  textEmb: Float32Array;
  dim: number;
}
let loaded: Loaded | null = null;

function norm(v: Float32Array, off: number, dim: number) {
  let s = 0;
  for (let i = 0; i < dim; i++) s += v[off + i] * v[off + i];
  const k = 1 / (Math.sqrt(s) || 1);
  const out = new Float32Array(dim);
  for (let i = 0; i < dim; i++) out[i] = v[off + i] * k;
  return out;
}

export function unloadModel() {
  loaded = null;
  setAiState({ status: "idle", message: "", progress: 0 });
}

export async function loadModel(): Promise<Loaded> {
  const s = useSettings.getState().ai;
  const key = `${s.modelId}|${s.dtype}|${s.storage}`;
  if (loaded && loaded.key === key) return loaded;
  loaded = null;
  setAiState({ status: "loading", message: "Kraunama AI biblioteka…", progress: 0 });
  try {
    const tx: any = await import(/* @vite-ignore */ TX_URL);
    const env = tx.env;
    env.allowLocalModels = false;
    if (s.storage === "disk") {
      const h = await getDirHandle();
      if (!h) throw new Error("Nepasirinktas modelių aplankas diske.");
      if (!(await dirPermission(h, true))) throw new Error("Nesuteiktas leidimas rašyti į aplanką.");
      env.useCustomCache = true;
      env.customCache = diskCache(h);
    } else {
      env.useCustomCache = false;
      env.useBrowserCache = true;
    }
    const files = new Map<string, { loaded: number; total: number }>();
    const progress_callback = (p: any) => {
      if (p.status === "progress" && p.file) {
        files.set(p.file, { loaded: p.loaded ?? 0, total: p.total ?? 0 });
        let l = 0;
        let t = 0;
        files.forEach((v) => {
          l += v.loaded;
          t += v.total;
        });
        setAiState({
          status: "loading",
          progress: t ? l / t : 0,
          message: `Siunčiama / skaitoma: ${String(p.file).split("/").pop()} (${(l / 1048576).toFixed(0)} / ${(t / 1048576).toFixed(0)} MB)`,
        });
      } else if (p.status === "initiate") {
        setAiState({ message: `Ruošiama: ${String(p.file).split("/").pop()}` });
      }
    };
    const opts = { dtype: s.dtype, progress_callback };
    const tokenizer = await tx.AutoTokenizer.from_pretrained(s.modelId, { progress_callback });
    const textModel = await tx.CLIPTextModelWithProjection.from_pretrained(s.modelId, opts);
    const processor = await tx.AutoProcessor.from_pretrained(s.modelId, { progress_callback });
    const visionModel = await tx.CLIPVisionModelWithProjection.from_pretrained(s.modelId, opts);

    setAiState({ message: "Skaičiuojami tekstiniai šablonai…" });
    const texts: string[] = [];
    AI_PAIRS.forEach((p) => texts.push(p.good, p.bad));
    const inputs = tokenizer(texts, { padding: true, truncation: true });
    const { text_embeds } = await textModel(inputs);
    const dim = text_embeds.dims[1] as number;
    const data = text_embeds.data as Float32Array;
    const textEmb = new Float32Array(texts.length * dim);
    for (let i = 0; i < texts.length; i++) textEmb.set(norm(data, i * dim, dim), i * dim);

    loaded = { key, tx, processor, visionModel, textEmb, dim };
    useSettings.getState().setAi({ downloadedAt: Date.now() });
    setAiState({ status: "ready", message: "Modelis paruoštas", progress: 1 });
    return loaded;
  } catch (e: any) {
    console.error(e);
    setAiState({ status: "error", message: e?.message ?? String(e), progress: 0 });
    throw e;
  }
}

export async function analyzeWithAi(url: string): Promise<AiResult> {
  const m = await loadModel();
  const image = await m.tx.RawImage.fromURL(url);
  const inputs = await m.processor(image);
  const { image_embeds } = await m.visionModel(inputs);
  const emb = norm(image_embeds.data as Float32Array, 0, m.dim);
  const items: AiItem[] = AI_PAIRS.map((p, i) => {
    let g = 0;
    let b = 0;
    for (let d = 0; d < m.dim; d++) {
      g += emb[d] * m.textEmb[2 * i * m.dim + d];
      b += emb[d] * m.textEmb[(2 * i + 1) * m.dim + d];
    }
    const lg = 100 * g;
    const lb = 100 * b;
    const mx = Math.max(lg, lb);
    const eg = Math.exp(lg - mx);
    const eb = Math.exp(lb - mx);
    return { key: p.key, label: p.label, good: eg / (eg + eb) };
  });
  const score = items.reduce((a, b) => a + b.good, 0) / items.length;
  return { items, score, at: Date.now(), model: useSettings.getState().ai.modelId };
}

export async function clearBrowserModelCache() {
  try {
    await caches.delete("transformers-cache");
  } catch {
    /* ignore */
  }
  unloadModel();
  useSettings.getState().setAi({ downloadedAt: null });
}

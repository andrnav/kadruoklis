import UTIF from "utif2";
import type { Prepared, Source } from "../types";
import { analyzeImage, estimateJpegQuality } from "./quality";
import { canvasToBlob, ctxOf, freeCanvas, makeCanvas, resample } from "./canvas";
import type { AnyCanvas } from "./canvas";

export const ACCEPT =
  ".jpg,.jpeg,.jpe,.jfif,.png,.webp,.gif,.bmp,.avif,.tif,.tiff,.heic,.heif,.pdf,image/*,application/pdf";

const VIEW_MAX = 2400;
const THUMB_MAX = 800;
const PDF_MAX_PIXELS = 90_000_000;

const extOf = (n: string) => (n.split(".").pop() || "").toLowerCase();
const baseOf = (n: string) => n.replace(/\.[^.]+$/, "");

export function isSupported(f: File) {
  const e = extOf(f.name);
  return (
    f.type.startsWith("image/") ||
    f.type === "application/pdf" ||
    ["jpg", "jpeg", "jpe", "jfif", "png", "webp", "gif", "bmp", "avif", "tif", "tiff", "heic", "heif", "pdf"].includes(e)
  );
}

/* ------------------------------------------------------------------ */
/* PDF                                                                 */
/* ------------------------------------------------------------------ */

let pdfLib: Promise<any> | null = null;
async function getPdf() {
  if (!pdfLib) {
    pdfLib = (async () => {
      const lib: any = await import("pdfjs-dist/legacy/build/pdf.min.mjs");
      // Darbas be atskiro worker failo (veikia ir atidarius failą lokaliai / viename HTML faile)
      (globalThis as any).pdfjsWorker = await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs");
      return lib;
    })();
  }
  return pdfLib;
}

const pdfDocs = new Map<string, Promise<any>>();
async function getPdfDoc(sourceId: string, blob: Blob) {
  let p = pdfDocs.get(sourceId);
  if (!p) {
    p = (async () => {
      const lib = await getPdf();
      const data = new Uint8Array(await blob.arrayBuffer());
      return lib.getDocument({ data, useSystemFonts: true, isEvalSupported: false }).promise;
    })();
    pdfDocs.set(sourceId, p);
  }
  return p;
}

export function dropPdfDocs() {
  pdfDocs.forEach((p) => p.then((d) => d.destroy()).catch(() => {}));
  pdfDocs.clear();
}

type M = number[];
const mul = (a: M, b: M): M => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
];

/** Apskaičiuoja PDF puslapio atvaizdavimo mastelį, kad būtų išsaugota įterptų nuotraukų raiška (be dirbtinio didinimo) */
async function pdfScaleFor(page: any, lib: any): Promise<number> {
  const vp1 = page.getViewport({ scale: 1 });
  const fallback = 300 / 72;
  try {
    const ops = await page.getOperatorList();
    const OPS = lib.OPS;
    let ctm: M = [1, 0, 0, 1, 0, 0];
    const stack: M[] = [];
    let maxDensity = 0;
    let coverage = 0;
    const grab = async (id: string) => {
      const store = id.startsWith("g_") ? page.commonObjs : page.objs;
      return new Promise<any>((resolve) => {
        const t = setTimeout(() => resolve(null), 1500);
        try {
          store.get(id, (o: any) => {
            clearTimeout(t);
            resolve(o);
          });
        } catch {
          clearTimeout(t);
          resolve(null);
        }
      });
    };
    for (let i = 0; i < ops.fnArray.length; i++) {
      const fn = ops.fnArray[i];
      const args = ops.argsArray[i];
      if (fn === OPS.save) stack.push(ctm);
      else if (fn === OPS.restore) ctm = stack.pop() ?? ctm;
      else if (fn === OPS.transform) ctm = mul(ctm, args as M);
      else if (fn === OPS.paintFormXObjectBegin) {
        stack.push(ctm);
        if (args?.[0]) ctm = mul(ctm, args[0] as M);
      } else if (fn === OPS.paintFormXObjectEnd) ctm = stack.pop() ?? ctm;
      else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject) {
        let iw = 0;
        let ih = 0;
        if (fn === OPS.paintImageXObject) {
          const o = await grab(args[0]);
          iw = o?.width ?? 0;
          ih = o?.height ?? 0;
        } else {
          iw = args[0]?.width ?? 0;
          ih = args[0]?.height ?? 0;
        }
        const dw = Math.hypot(ctm[0], ctm[1]);
        const dh = Math.hypot(ctm[2], ctm[3]);
        if (iw && ih && dw > 1 && dh > 1) {
          maxDensity = Math.max(maxDensity, iw / dw, ih / dh);
          coverage += (dw * dh) / (vp1.width * vp1.height);
        }
      }
    }
    if (maxDensity > 0 && coverage > 0.3) {
      return Math.max(1, maxDensity);
    }
  } catch {
    /* fallback */
  }
  return fallback;
}

async function renderPdfPage(doc: any, pageNo: number, scale: number): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(pageNo);
  let vp = page.getViewport({ scale });
  const px = vp.width * vp.height;
  if (px > PDF_MAX_PIXELS) {
    scale *= Math.sqrt(PDF_MAX_PIXELS / px);
    vp = page.getViewport({ scale });
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(vp.width));
  canvas.height = Math.max(1, Math.floor(vp.height));
  const ctx = canvas.getContext("2d")!;
  await page.render({ canvasContext: ctx, canvas, viewport: vp, background: "#ffffff" }).promise;
  page.cleanup?.();
  return canvas;
}

/* ------------------------------------------------------------------ */
/* Pilno dydžio nuotraukos dekodavimas (eksportui)                     */
/* ------------------------------------------------------------------ */

export interface FullImage {
  img: CanvasImageSource;
  w: number;
  h: number;
  dispose: () => void;
}

async function decodeBlob(blob: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(blob);
  } catch {
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.decoding = "async";
      img.src = url;
      await img.decode();
      return img;
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }
}

function tiffPages(buf: ArrayBuffer) {
  const ifds: any[] = UTIF.decode(buf);
  return ifds.filter((ifd) => {
    const sub = ifd.t254 ? ifd.t254[0] : 0;
    return ifd.t256 && ifd.t257 && !(sub & 1);
  });
}

function tiffToCanvas(buf: ArrayBuffer, ifd: any): AnyCanvas {
  UTIF.decodeImage(buf, ifd);
  const rgba: Uint8Array = UTIF.toRGBA8(ifd);
  const c = makeCanvas(ifd.width, ifd.height);
  const ctx = ctxOf(c);
  const clamped = new Uint8ClampedArray(rgba.buffer as ArrayBuffer, rgba.byteOffset, rgba.byteLength);
  ctx.putImageData(new ImageData(clamped as any, ifd.width, ifd.height), 0, 0);
  return c;
}

export async function loadFull(src: Source): Promise<FullImage> {
  if (src.kind === "image") {
    const b = await decodeBlob(src.blob);
    const w = (b as any).naturalWidth ?? b.width;
    const h = (b as any).naturalHeight ?? b.height;
    return { img: b, w, h, dispose: () => (b as ImageBitmap).close?.() };
  }
  if (src.kind === "tiff") {
    const buf = await src.blob.arrayBuffer();
    const pages = tiffPages(buf);
    const c = tiffToCanvas(buf, pages[src.page]);
    return { img: c as unknown as CanvasImageSource, w: c.width, h: c.height, dispose: () => freeCanvas(c) };
  }
  const doc = await getPdfDoc(src.sourceId, src.blob);
  const c = await renderPdfPage(doc, src.page, src.scale);
  return { img: c, w: c.width, h: c.height, dispose: () => freeCanvas(c) };
}

/* ------------------------------------------------------------------ */
/* Įkėlimas                                                            */
/* ------------------------------------------------------------------ */

async function finish(
  img: CanvasImageSource,
  w: number,
  h: number,
  name: string,
  origName: string,
  source: Source,
  bytes: number,
  jpegQ?: number
): Promise<Prepared> {
  const vs = Math.min(1, VIEW_MAX / Math.max(w, h));
  const viewC = vs < 1 ? resample(img, w, h, w * vs, h * vs, "#ffffff") : resample(img, w, h, w, h, "#ffffff");
  const ts = Math.min(1, THUMB_MAX / Math.max(viewC.width, viewC.height));
  const thumbC = resample(viewC as unknown as CanvasImageSource, viewC.width, viewC.height, viewC.width * ts, viewC.height * ts);
  const analysis = analyzeImage(thumbC, img, w, h, bytes, jpegQ);
  const [view, thumb] = await Promise.all([
    canvasToBlob(viewC, "image/jpeg", 0.9),
    canvasToBlob(thumbC, "image/jpeg", 0.85),
  ]);
  freeCanvas(viewC);
  freeCanvas(thumbC);
  return { name, origName, source, width: w, height: h, bytes, thumb, view, analysis };
}

let uid = 0;
const newSourceId = () => `s${Date.now().toString(36)}${(uid++).toString(36)}`;

export type ProgressCb = (label: string) => void;

export async function* ingest(file: File, progress?: ProgressCb): AsyncGenerator<Prepared> {
  const ext = extOf(file.name);
  const base = baseOf(file.name);
  const sourceId = newSourceId();
  const isPdf = ext === "pdf" || file.type === "application/pdf";
  const isTiff = ext === "tif" || ext === "tiff" || file.type === "image/tiff";
  const isHeic = ["heic", "heif"].includes(ext) || /image\/hei[cf]/.test(file.type);

  if (isPdf) {
    progress?.(`PDF: ${file.name}`);
    const doc = await getPdfDoc(sourceId, file);
    const lib = await getPdf();
    const n: number = doc.numPages;
    for (let i = 1; i <= n; i++) {
      progress?.(`PDF ${file.name} – puslapis ${i}/${n}`);
      const page = await doc.getPage(i);
      const scale = await pdfScaleFor(page, lib);
      const canvas = await renderPdfPage(doc, i, scale);
      const finalScale = scale * Math.min(1, Math.sqrt(PDF_MAX_PIXELS / (page.getViewport({ scale }).width * page.getViewport({ scale }).height)));
      const name = n > 1 ? `${base}_p${String(i).padStart(String(n).length, "0")}` : base;
      try {
        yield await finish(
          canvas,
          canvas.width,
          canvas.height,
          name,
          file.name,
          { kind: "pdf", blob: file, page: i, scale: finalScale, sourceId },
          Math.round(file.size / n)
        );
      } finally {
        freeCanvas(canvas);
      }
    }
    return;
  }

  if (isTiff) {
    const buf = await file.arrayBuffer();
    const pages = tiffPages(buf);
    if (!pages.length) throw new Error(`Nepavyko nuskaityti TIFF: ${file.name}`);
    for (let i = 0; i < pages.length; i++) {
      progress?.(`TIFF: ${file.name}${pages.length > 1 ? ` (${i + 1}/${pages.length})` : ""}`);
      const c = tiffToCanvas(buf, pages[i]);
      try {
        const name = pages.length > 1 ? `${base}_p${i + 1}` : base;
        yield await finish(
          c as unknown as CanvasImageSource,
          c.width,
          c.height,
          name,
          file.name,
          { kind: "tiff", blob: file, page: i, scale: 1, sourceId },
          Math.round(file.size / pages.length)
        );
      } finally {
        freeCanvas(c);
      }
    }
    return;
  }

  let blobs: Blob[] = [file];
  if (isHeic) {
    progress?.(`HEIC konvertuojamas be nuostolių: ${file.name}`);
    const heic2any: any = (await import("heic2any")).default;
    const out = await heic2any({ blob: file, toType: "image/png" });
    blobs = Array.isArray(out) ? out : [out];
  }

  for (let i = 0; i < blobs.length; i++) {
    progress?.(`Kraunama: ${file.name}`);
    const blob = blobs[i];
    const dec = await decodeBlob(blob);
    const w = (dec as any).naturalWidth ?? dec.width;
    const h = (dec as any).naturalHeight ?? dec.height;
    const jq = !isHeic && (ext === "jpg" || ext === "jpeg" || file.type === "image/jpeg") ? await estimateJpegQuality(file) : undefined;
    try {
      const name = blobs.length > 1 ? `${base}_${i + 1}` : base;
      yield await finish(
        dec,
        w,
        h,
        name,
        file.name,
        { kind: "image", blob, page: 1, scale: 1, sourceId },
        file.size,
        jq
      );
    } finally {
      (dec as ImageBitmap).close?.();
    }
  }
}

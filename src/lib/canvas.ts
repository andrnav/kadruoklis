export type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;
export type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Chrome limit ~268M px, Safari mažesnis – naudojame saugų limitą */
export const MAX_AREA = 268_000_000;
export const MAX_SIDE = 32767;

export function makeCanvas(w: number, h: number): AnyCanvas {
  w = Math.max(1, Math.round(w));
  h = Math.max(1, Math.round(h));
  if (w > MAX_SIDE || h > MAX_SIDE || w * h > MAX_AREA) {
    throw new Error(`Per didelis paveikslėlis naršyklei (${w}×${h} px)`);
  }
  if (typeof OffscreenCanvas !== "undefined") {
    try {
      return new OffscreenCanvas(w, h);
    } catch {
      /* fallback */
    }
  }
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

export function ctxOf(c: AnyCanvas, readback = false): Ctx2D {
  const ctx = (readback ? c.getContext("2d", { willReadFrequently: true }) : c.getContext("2d")) as Ctx2D | null;
  if (!ctx) throw new Error("Nepavyko sukurti canvas (per didelis vaizdas arba trūksta atminties)");
  return ctx;
}

export function freeCanvas(c: AnyCanvas | null | undefined) {
  if (!c) return;
  try {
    c.width = 0;
    c.height = 0;
  } catch {
    /* ignore */
  }
}

export async function canvasToBlob(c: AnyCanvas, type: string, quality?: number): Promise<Blob> {
  if ("convertToBlob" in c) {
    return (c as OffscreenCanvas).convertToBlob({ type, quality });
  }
  return new Promise((res, rej) =>
    (c as HTMLCanvasElement).toBlob((b) => (b ? res(b) : rej(new Error("Nepavyko užkoduoti failo"))), type, quality)
  );
}

/**
 * Kokybiškas keitimas dydžio: mažinant – žingsniais per pusę (be aliasingo),
 * didinant – vienu žingsniu su aukšta interpoliacija.
 */
export function resample(
  src: CanvasImageSource,
  sw: number,
  sh: number,
  tw: number,
  th: number,
  bg?: string
): AnyCanvas {
  tw = Math.max(1, Math.round(tw));
  th = Math.max(1, Math.round(th));
  let cur: CanvasImageSource = src;
  let cw = sw;
  let ch = sh;
  const temps: AnyCanvas[] = [];
  while (cw >= tw * 2 || ch >= th * 2) {
    const nw = cw >= tw * 2 ? Math.ceil(cw / 2) : tw;
    const nh = ch >= th * 2 ? Math.ceil(ch / 2) : th;
    const t = makeCanvas(nw, nh);
    const tctx = ctxOf(t);
    tctx.imageSmoothingEnabled = true;
    tctx.imageSmoothingQuality = "high";
    tctx.drawImage(cur, 0, 0, cw, ch, 0, 0, nw, nh);
    temps.push(t);
    cur = t as unknown as CanvasImageSource;
    cw = nw;
    ch = nh;
  }
  const out = makeCanvas(tw, th);
  const ctx = ctxOf(out);
  if (bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, tw, th);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(cur, 0, 0, cw, ch, 0, 0, tw, th);
  temps.forEach(freeCanvas);
  return out;
}

export const nextFrame = () => new Promise<void>((r) => setTimeout(r, 0));

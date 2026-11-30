import type { Photo, PrintFormat } from "../types";
import { frameCm, isFit, rotSize } from "./geometry";
import { canvasToBlob, ctxOf, freeCanvas, makeCanvas, resample, nextFrame, MAX_AREA, MAX_SIDE } from "./canvas";
import type { AnyCanvas, Ctx2D } from "./canvas";
import { loadFull } from "./loaders";

export interface RenderOpts {
  strokeOn: boolean;
  strokeMm: number;
  strokeColor: string;
}

export interface Rendered {
  canvas: AnyCanvas;
  dpi: number;
  w: number;
  h: number;
  note?: string;
}

/** original -> pasuktas koordinačių keitimo matrica */
function rotMatrix(rot: number, W: number, H: number): [number, number, number, number, number, number] {
  switch (rot) {
    case 90:
      return [0, 1, -1, 0, H, 0];
    case 180:
      return [-1, 0, 0, -1, W, H];
    case 270:
      return [0, -1, 1, 0, 0, W];
    default:
      return [1, 0, 0, 1, 0, 0];
  }
}

function drawRotated(ctx: Ctx2D, img: CanvasImageSource, rot: number, W: number, H: number, tx: number, ty: number) {
  ctx.setTransform(1, 0, 0, 1, tx, ty);
  const m = rotMatrix(rot, W, H);
  ctx.transform(m[0], m[1], m[2], m[3], m[4], m[5]);
  ctx.drawImage(img, 0, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

function strokeInside(ctx: Ctx2D, x: number, y: number, w: number, h: number, t: number, color: string) {
  t = Math.max(1, Math.min(t, Math.floor(Math.min(w, h) / 2)));
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, t);
  ctx.fillRect(x, y + h - t, w, t);
  ctx.fillRect(x, y + t, t, h - 2 * t);
  ctx.fillRect(x + w - t, y + t, t, h - 2 * t);
}

function checkSize(w: number, h: number) {
  if (w > MAX_SIDE || h > MAX_SIDE || w * h > MAX_AREA) {
    throw new Error(
      `Failas per didelis naršyklei (${w}×${h} px, ${(w * h / 1e6).toFixed(0)} MP). Pasirinkite mažesnį formatą arba 300 dpi.`
    );
  }
}

export async function renderPhoto(photo: Photo, formats: PrintFormat[], opts: RenderOpts): Promise<Rendered> {
  const full = await loadFull(photo.source);
  try {
    const W = full.w;
    const H = full.h;
    const p = { ...photo, width: W, height: H };
    const { w: RW, h: RH } = rotSize(p);
    const fd = frameCm(p, formats);
    const white = "#ffffff";

    /* ---------- Įtalpinti (pilna nuotrauka + balti kraštai) ---------- */
    if (fd && isFit(p)) {
      const R = fd.w / fd.h;
      let cw: number;
      let ch: number;
      if (RW / RH >= R) {
        cw = RW;
        ch = Math.round(RW / R);
      } else {
        ch = RH;
        cw = Math.round(RH * R);
      }
      if (p.mode === "fit") {
        checkSize(cw, ch);
        const c = makeCanvas(cw, ch);
        const ctx = ctxOf(c);
        ctx.fillStyle = white;
        ctx.fillRect(0, 0, cw, ch);
        drawRotated(ctx, full.img, p.rot, W, H, Math.round((cw - RW) / 2), Math.round((ch - RH) / 2));
        return { canvas: c, dpi: Math.round(cw / (fd.w / 2.54)), w: cw, h: ch };
      }
      // real size + įtalpinti
      const dpi = p.dpi;
      const tw = Math.round((fd.w / 2.54) * dpi);
      const th = Math.round((fd.h / 2.54) * dpi);
      checkSize(tw, th);
      const k = Math.min(tw / RW, th / RH);
      const pw = Math.max(1, Math.round(RW * k));
      const ph = Math.max(1, Math.round(RH * k));
      const rotated = makeCanvas(RW, RH);
      drawRotated(ctxOf(rotated), full.img, p.rot, W, H, 0, 0);
      const scaled = resample(rotated as unknown as CanvasImageSource, RW, RH, pw, ph, white);
      freeCanvas(rotated);
      const out = makeCanvas(tw, th);
      const octx = ctxOf(out);
      octx.fillStyle = white;
      octx.fillRect(0, 0, tw, th);
      const ox = Math.round((tw - pw) / 2);
      const oy = Math.round((th - ph) / 2);
      octx.drawImage(scaled as unknown as CanvasImageSource, ox, oy);
      freeCanvas(scaled);
      if (opts.strokeOn) {
        strokeInside(octx, ox, oy, pw, ph, Math.round((opts.strokeMm / 25.4) * dpi), opts.strokeColor);
      }
      return { canvas: out, dpi, w: tw, h: th };
    }

    /* ---------- Kadravimas (laisvas / kadruoti / real size) ---------- */
    const c = p.crop;
    const sx = Math.min(RW - 1, Math.max(0, Math.round(c.x * RW)));
    const sy = Math.min(RH - 1, Math.max(0, Math.round(c.y * RH)));
    const sw = Math.max(1, Math.min(RW - sx, Math.round(c.w * RW)));
    const sh = Math.max(1, Math.min(RH - sy, Math.round(c.h * RH)));
    checkSize(sw, sh);
    const native = makeCanvas(sw, sh);
    const nctx = ctxOf(native);
    nctx.fillStyle = white;
    nctx.fillRect(0, 0, sw, sh);
    drawRotated(nctx, full.img, p.rot, W, H, -sx, -sy);

    if (p.mode === "real" && fd) {
      const dpi = p.dpi;
      const tw = Math.round((fd.w / 2.54) * dpi);
      const th = Math.round((fd.h / 2.54) * dpi);
      checkSize(tw, th);
      const out = tw === sw && th === sh ? native : resample(native as unknown as CanvasImageSource, sw, sh, tw, th, white);
      if (out !== native) freeCanvas(native);
      if (opts.strokeOn) {
        strokeInside(ctxOf(out), 0, 0, tw, th, Math.round((opts.strokeMm / 25.4) * dpi), opts.strokeColor);
      }
      return { canvas: out, dpi, w: tw, h: th };
    }

    const dpi = fd ? Math.round(sw / (fd.w / 2.54)) : 300;
    return { canvas: native, dpi: Math.max(1, dpi), w: sw, h: sh };
  } finally {
    full.dispose();
  }
}

/* ------------------------------------------------------------------ */
/* Kodavimas                                                           */
/* ------------------------------------------------------------------ */

export async function setJpegDpi(blob: Blob, dpi: number): Promise<Blob> {
  const head = new Uint8Array(await blob.slice(0, 32).arrayBuffer());
  if (head[0] !== 0xff || head[1] !== 0xd8) return blob;
  const d = Math.min(65535, Math.max(1, Math.round(dpi)));
  const hi = d >> 8;
  const lo = d & 255;
  if (head[2] === 0xff && head[3] === 0xe0 && head[6] === 0x4a && head[7] === 0x46) {
    head[13] = 1;
    head[14] = hi;
    head[15] = lo;
    head[16] = hi;
    head[17] = lo;
    return new Blob([head.subarray(0, 18), blob.slice(18)], { type: "image/jpeg" });
  }
  const app0 = new Uint8Array([0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 1, hi, lo, hi, lo, 0, 0]);
  return new Blob([head.subarray(0, 2), app0, blob.slice(2)], { type: "image/jpeg" });
}

/** 8 bitų RGB TIFF (be suspaudimo) su DPI metaduomenimis, rašomas juostomis (mažiau atminties) */
export async function encodeTiff(c: AnyCanvas, dpi: number): Promise<Blob> {
  const w = c.width;
  const h = c.height;
  const ctx = ctxOf(c);
  const rows = Math.max(1, Math.min(h, Math.floor(6_000_000 / (w * 3))));
  const n = Math.ceil(h / rows);
  const entries = 12;
  const ifdEnd = 8 + 2 + entries * 12 + 4;
  const offBps = ifdEnd;
  const offX = offBps + 6;
  const offY = offX + 8;
  const offStrips = offY + 8;
  const offCounts = offStrips + 4 * n;
  let dataStart = offCounts + 4 * n;
  if (dataStart % 2) dataStart++;

  const counts: number[] = [];
  for (let i = 0; i < n; i++) counts.push(Math.min(rows, h - i * rows) * w * 3);

  const head = new ArrayBuffer(dataStart);
  const dv = new DataView(head);
  dv.setUint16(0, 0x4949, true);
  dv.setUint16(2, 42, true);
  dv.setUint32(4, 8, true);
  let p = 8;
  dv.setUint16(p, entries, true);
  p += 2;
  const ent = (tag: number, type: number, count: number, val: number) => {
    dv.setUint16(p, tag, true);
    dv.setUint16(p + 2, type, true);
    dv.setUint32(p + 4, count, true);
    if (type === 3 && count === 1) dv.setUint16(p + 8, val, true);
    else dv.setUint32(p + 8, val, true);
    p += 12;
  };
  ent(256, 4, 1, w);
  ent(257, 4, 1, h);
  ent(258, 3, 3, offBps);
  ent(259, 3, 1, 1);
  ent(262, 3, 1, 2);
  ent(273, 4, n, n === 1 ? dataStart : offStrips);
  ent(277, 3, 1, 3);
  ent(278, 4, 1, rows);
  ent(279, 4, n, n === 1 ? counts[0] : offCounts);
  ent(282, 5, 1, offX);
  ent(283, 5, 1, offY);
  ent(296, 3, 1, 2);
  dv.setUint32(p, 0, true);
  for (let i = 0; i < 3; i++) dv.setUint16(offBps + i * 2, 8, true);
  const d = Math.round(dpi);
  dv.setUint32(offX, d, true);
  dv.setUint32(offX + 4, 1, true);
  dv.setUint32(offY, d, true);
  dv.setUint32(offY + 4, 1, true);
  let off = dataStart;
  for (let i = 0; i < n; i++) {
    dv.setUint32(offStrips + i * 4, off, true);
    dv.setUint32(offCounts + i * 4, counts[i], true);
    off += counts[i];
  }

  const parts: BlobPart[] = [head];
  for (let i = 0; i < n; i++) {
    const r = Math.min(rows, h - i * rows);
    const data = ctx.getImageData(0, i * rows, w, r).data;
    const out = new Uint8Array(w * r * 3);
    for (let s = 0, o = 0; s < data.length; s += 4, o += 3) {
      out[o] = data[s];
      out[o + 1] = data[s + 1];
      out[o + 2] = data[s + 2];
    }
    parts.push(out);
    if (i % 4 === 3) await nextFrame();
  }
  return new Blob(parts, { type: "image/tiff" });
}

export function safeName(s: string) {
  return s.replace(/[\\/:*?"<>|]+/g, "_").trim() || "foto";
}

export function outName(photo: Photo, ext: string) {
  const prefix = photo.qty > 1 ? `${photo.qty}x - ` : "";
  return `${prefix}${safeName(photo.name)}.${ext}`;
}

export async function exportPhoto(
  photo: Photo,
  formats: PrintFormat[],
  s: { outFmt: "jpg" | "tif"; jpgQuality: number } & RenderOpts
): Promise<{ blob: Blob; name: string; w: number; h: number; dpi: number }> {
  const r = await renderPhoto(photo, formats, s);
  try {
    let blob: Blob;
    if (s.outFmt === "jpg") {
      blob = await canvasToBlob(r.canvas, "image/jpeg", s.jpgQuality);
      blob = await setJpegDpi(blob, r.dpi);
    } else {
      blob = await encodeTiff(r.canvas, r.dpi);
    }
    return { blob, name: outName(photo, s.outFmt === "jpg" ? "jpg" : "tif"), w: r.w, h: r.h, dpi: r.dpi };
  } finally {
    freeCanvas(r.canvas);
  }
}

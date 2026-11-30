import type { Photo, PrintFormat, Rect } from "../types";

export const CUSTOM_ID = "custom";
export const FULL: Rect = { x: 0, y: 0, w: 1, h: 1 };

export const DEFAULT_FORMATS: PrintFormat[] = [
  { id: "10x15", name: "10×15 cm", w: 10, h: 15, builtin: true },
  { id: "15x21", name: "15×21 cm", w: 15, h: 21, builtin: true },
  { id: "a4", name: "A4", w: 21, h: 29.7, builtin: true },
  { id: "30x40", name: "30×40 cm", w: 30, h: 40, builtin: true },
  { id: "40x60", name: "40×60 cm", w: 40, h: 60, builtin: true },
  { id: "60x90", name: "60×90 cm", w: 60, h: 90, builtin: true },
];

export const fmtSize = (w: number, h: number) =>
  `${+w.toFixed(2)}×${+h.toFixed(2)} cm`;

export function rotSize(p: Pick<Photo, "width" | "height" | "rot">) {
  return p.rot % 180 ? { w: p.height, h: p.width } : { w: p.width, h: p.height };
}

/** Ar naudojamas kadro (crop) stačiakampis */
export function usesCrop(p: Photo) {
  return p.mode === "free" || p.mode === "crop" || (p.mode === "real" && !p.realFit);
}
/** Ar kadras su fiksuotomis proporcijomis */
export function isFixed(p: Photo) {
  return p.mode === "crop" || (p.mode === "real" && !p.realFit);
}
/** Ar rodomas pilnas vaizdas su baltais kraštais */
export function isFit(p: Photo) {
  return p.mode === "fit" || (p.mode === "real" && p.realFit);
}

/** Pasirinkto formato dydis cm, orientuotas pagal nuotrauką (stačia -> stačias, gulsčia -> gulsčias) */
export function frameCm(p: Photo, formats: PrintFormat[]): { w: number; h: number } | null {
  if (p.mode === "free") return null;
  let w: number;
  let h: number;
  if (p.formatId === CUSTOM_ID) {
    w = p.customW;
    h = p.customH;
  } else {
    const f = formats.find((x) => x.id === p.formatId);
    if (!f) return null;
    w = f.w;
    h = f.h;
  }
  if (!(w > 0 && h > 0)) return null;
  const long = Math.max(w, h);
  const short = Math.min(w, h);
  const { w: rw, h: rh } = rotSize(p);
  let landscape = rw >= rh;
  if (p.flip) landscape = !landscape;
  return landscape ? { w: long, h: short } : { w: short, h: long };
}

export function clampRect(r: Rect, minSize = 0.005): Rect {
  const w = Math.min(1, Math.max(minSize, r.w));
  const h = Math.min(1, Math.max(minSize, r.h));
  return {
    w,
    h,
    x: Math.min(1 - w, Math.max(0, r.x)),
    y: Math.min(1 - h, Math.max(0, r.y)),
  };
}

/** Didžiausias kadras su pasirinkta proporcija (ratio = plotis/aukštis) */
export function maxRect(rw: number, rh: number, ratio: number, cx = 0.5, cy = 0.5): Rect {
  let w = 1;
  let h = rw / (ratio * rh);
  if (h > 1) {
    h = 1;
    w = (ratio * rh) / rw;
  }
  return clampRect({ x: cx - w / 2, y: cy - h / 2, w, h });
}

/** Perskaičiuoja kadrą po režimo / formato / pasukimo pakeitimo */
export function reframe(p: Photo, formats: PrintFormat[]): Rect {
  if (!isFixed(p)) return p.crop;
  const fd = frameCm(p, formats);
  if (!fd) return p.crop;
  const { w: rw, h: rh } = rotSize(p);
  return maxRect(rw, rh, fd.w / fd.h, p.crop.x + p.crop.w / 2, p.crop.y + p.crop.h / 2);
}

export function rotateRect(r: Rect, dir: 1 | -1): Rect {
  if (dir === 1) return { x: 1 - (r.y + r.h), y: r.x, w: r.h, h: r.w };
  return { x: r.y, y: 1 - (r.x + r.w), w: r.h, h: r.w };
}

export function cropPx(p: Photo) {
  const { w: rw, h: rh } = rotSize(p);
  return { w: Math.max(1, Math.round(p.crop.w * rw)), h: Math.max(1, Math.round(p.crop.h * rh)) };
}

/** Peržiūros kadro proporcija */
export function frameAspect(p: Photo, formats: PrintFormat[]): number {
  const { w: rw, h: rh } = rotSize(p);
  if (isFit(p)) {
    const fd = frameCm(p, formats);
    if (fd) return fd.w / fd.h;
    return rw / rh;
  }
  const c = p.crop;
  return (c.w * rw) / (c.h * rh);
}

export const ZOOM_MAX = 16;

export function zoomOf(p: Photo, formats: PrintFormat[]): number {
  const { w: rw, h: rh } = rotSize(p);
  const fd = isFixed(p) ? frameCm(p, formats) : null;
  if (fd) {
    const base = maxRect(rw, rh, fd.w / fd.h);
    return Math.max(1, base.w / p.crop.w);
  }
  return Math.max(1, 1 / Math.max(p.crop.w, p.crop.h));
}

/** Naujas kadras pagal priartinimą z (1 = maksimalus kadras). Anchor – taškas kadre (0..1), kuris lieka vietoje */
export function zoomRect(
  p: Photo,
  formats: PrintFormat[],
  z: number,
  anchor = { fx: 0.5, fy: 0.5 }
): Rect {
  const { w: rw, h: rh } = rotSize(p);
  z = Math.min(ZOOM_MAX, Math.max(1, z));
  const c = p.crop;
  let w: number;
  let h: number;
  const fd = isFixed(p) ? frameCm(p, formats) : null;
  if (fd) {
    const base = maxRect(rw, rh, fd.w / fd.h);
    w = base.w / z;
    h = base.h / z;
  } else {
    const k = 1 / z / Math.max(c.w, c.h);
    w = c.w * k;
    h = c.h * k;
  }
  const ix = c.x + anchor.fx * c.w;
  const iy = c.y + anchor.fy * c.h;
  return clampRect({ x: ix - anchor.fx * w, y: iy - anchor.fy * h, w, h });
}

/** Efektyvi raiška (dpi) pasirinktam formatui */
export function effectiveDpi(p: Photo, formats: PrintFormat[]): number | null {
  const fd = frameCm(p, formats);
  if (!fd) return null;
  const { w: rw, h: rh } = rotSize(p);
  let wpx: number;
  if (isFit(p)) {
    const R = fd.w / fd.h;
    wpx = rw / rh >= R ? rw : rh * R;
  } else {
    wpx = cropPx(p).w;
  }
  return wpx / (fd.w / 2.54);
}

/** Kiek procentų nuotraukos nukertama arba kiek baltų kraštų pridedama */
export function areaInfo(p: Photo, formats: PrintFormat[]): { cutPct: number; padPct: number } {
  const { w: rw, h: rh } = rotSize(p);
  const fd = frameCm(p, formats);
  if (isFit(p) && fd) {
    const R = fd.w / fd.h;
    const photoR = rw / rh;
    const usedPct = photoR >= R ? photoR === R ? 1 : R / photoR : photoR / R;
    return { cutPct: 0, padPct: Math.max(0, (1 - usedPct) * 100) };
  }
  return { cutPct: Math.max(0, (1 - p.crop.w * p.crop.h) * 100), padPct: 0 };
}

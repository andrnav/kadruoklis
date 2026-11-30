import type { Analysis } from "../types";
import { ctxOf, makeCanvas, freeCanvas } from "./canvas";
import type { AnyCanvas } from "./canvas";

export type PrinterId = "noritsu" | "mimaki";
export type Level = "ideal" | "good" | "ok" | "low" | "bad";

export interface Tier {
  /** didžiausia ilgesnė kraštinė (cm), kuriai galioja eilutė */
  maxLong: number;
  ideal: number;
  good: number;
  ok: number;
  low: number;
}

export const PRINTER_NAMES: Record<PrinterId, string> = {
  noritsu: "Noritsu QSS-3701HD",
  mimaki: "Mimaki JV100-160 (eco-solvent)",
};

/**
 * Numatytosios rekomendacijos.
 * Noritsu QSS-3701HD: standartinė raiška 320 dpi (HD režimas – 640 dpi), todėl mažiems formatams idealu ≥300 dpi.
 * Mimaki JV100-160: spausdina 360–1200 dpi, bet vaizdui pakanka ~100–200 dpi pagal žiūrėjimo atstumą.
 */
export const DEFAULT_PROFILES: Record<PrinterId, Tier[]> = {
  noritsu: [
    { maxLong: 16, ideal: 300, good: 250, ok: 200, low: 150 },
    { maxLong: 22, ideal: 280, good: 230, ok: 180, low: 140 },
    { maxLong: 32, ideal: 250, good: 200, ok: 160, low: 120 },
    { maxLong: 10000, ideal: 200, good: 160, ok: 130, low: 100 },
  ],
  mimaki: [
    { maxLong: 70, ideal: 180, good: 150, ok: 120, low: 90 },
    { maxLong: 100, ideal: 150, good: 120, ok: 100, low: 75 },
    { maxLong: 160, ideal: 120, good: 100, ok: 80, low: 60 },
    { maxLong: 300, ideal: 100, good: 80, ok: 60, low: 45 },
    { maxLong: 100000, ideal: 72, good: 60, ok: 45, low: 30 },
  ],
};

export const LEVEL_META: Record<
  Level,
  { label: string; text: string; bg: string; ring: string; dot: string; hint: string }
> = {
  ideal: {
    label: "Puiki",
    text: "text-emerald-300",
    bg: "bg-emerald-500/15",
    ring: "ring-emerald-500/40",
    dot: "bg-emerald-400",
    hint: "Raiška idealiai tinka šiam formatui.",
  },
  good: {
    label: "Gera",
    text: "text-lime-300",
    bg: "bg-lime-500/15",
    ring: "ring-lime-500/40",
    dot: "bg-lime-400",
    hint: "Gera kokybė, skirtumo nepastebės.",
  },
  ok: {
    label: "Priimtina",
    text: "text-amber-300",
    bg: "bg-amber-500/15",
    ring: "ring-amber-500/40",
    dot: "bg-amber-400",
    hint: "Tinka, bet iš arti gali matytis smulkių detalių praradimas.",
  },
  low: {
    label: "Žema",
    text: "text-orange-300",
    bg: "bg-orange-500/15",
    ring: "ring-orange-500/40",
    dot: "bg-orange-400",
    hint: "Matysis pikseliai / minkštumas. Verta įspėti klientą.",
  },
  bad: {
    label: "Netinka",
    text: "text-red-300",
    bg: "bg-red-500/15",
    ring: "ring-red-500/40",
    dot: "bg-red-500",
    hint: "Per maža raiška šiam formatui. Spausdinti nerekomenduojama.",
  },
};

export function printerFor(wCm: number, hCm: number, thresholdCm: number): PrinterId {
  return Math.min(wCm, hCm) <= thresholdCm ? "noritsu" : "mimaki";
}

export function tierFor(printer: PrinterId, longCm: number, profiles: Record<PrinterId, Tier[]>): Tier {
  const list = [...profiles[printer]].sort((a, b) => a.maxLong - b.maxLong);
  return list.find((t) => longCm <= t.maxLong) ?? list[list.length - 1];
}

export interface QualityInfo {
  dpi: number;
  level: Level;
  printer: PrinterId;
  tier: Tier;
}

export function evaluate(
  dpi: number,
  wCm: number,
  hCm: number,
  profiles: Record<PrinterId, Tier[]>,
  thresholdCm: number
): QualityInfo {
  const printer = printerFor(wCm, hCm, thresholdCm);
  const tier = tierFor(printer, Math.max(wCm, hCm), profiles);
  const level: Level =
    dpi >= tier.ideal ? "ideal" : dpi >= tier.good ? "good" : dpi >= tier.ok ? "ok" : dpi >= tier.low ? "low" : "bad";
  return { dpi, level, printer, tier };
}

/* ------------------------------------------------------------------ */
/* Nuotraukos analizė                                                  */
/* ------------------------------------------------------------------ */

const STD_LUMA = [
  16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87,
  80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92,
  95, 98, 112, 100, 103, 99,
];
const ZIGZAG = [
  0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35,
  42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62,
  63,
];

/** Įvertina JPEG kokybę (1-100) iš kvantavimo lentelės */
export async function estimateJpegQuality(blob: Blob): Promise<number | undefined> {
  try {
    const buf = new Uint8Array(await blob.slice(0, 131072).arrayBuffer());
    if (buf[0] !== 0xff || buf[1] !== 0xd8) return undefined;
    let p = 2;
    while (p + 4 < buf.length) {
      if (buf[p] !== 0xff) {
        p++;
        continue;
      }
      const m = buf[p + 1];
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) {
        p += 2;
        continue;
      }
      const len = (buf[p + 2] << 8) | buf[p + 3];
      if (m === 0xda) break;
      if (m === 0xdb) {
        let q = p + 4;
        const end = p + 2 + len;
        while (q < end) {
          const pq = buf[q] >> 4;
          const tq = buf[q] & 15;
          q++;
          const table: number[] = [];
          for (let i = 0; i < 64; i++) {
            if (pq) {
              table.push((buf[q] << 8) | buf[q + 1]);
              q += 2;
            } else table.push(buf[q++]);
          }
          if (tq === 0) {
            let best = 100;
            let bestErr = Infinity;
            for (let qual = 1; qual <= 100; qual++) {
              const scale = qual < 50 ? 5000 / qual : 200 - qual * 2;
              let err = 0;
              for (let k = 0; k < 64; k++) {
                const v = Math.min(255, Math.max(1, Math.floor((STD_LUMA[ZIGZAG[k]] * scale + 50) / 100)));
                err += Math.abs(v - table[k]);
              }
              if (err < bestErr) {
                bestErr = err;
                best = qual;
              }
            }
            return best;
          }
        }
      }
      p += 2 + len;
    }
  } catch {
    /* ignore */
  }
  return undefined;
}

function tileStats(data: Uint8ClampedArray, T: number) {
  const g = new Float32Array(T * T);
  for (let i = 0, j = 0; i < data.length; i += 4, j++) {
    g[j] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }
  let s = 0;
  let s2 = 0;
  let n = 0;
  let nsum = 0;
  for (let y = 1; y < T - 1; y++) {
    for (let x = 1; x < T - 1; x++) {
      const i = y * T + x;
      const lap = g[i - T] + g[i + T] + g[i - 1] + g[i + 1] - 4 * g[i];
      s += lap;
      s2 += lap * lap;
      n++;
      const im =
        g[i - T - 1] + g[i - T + 1] + g[i + T - 1] + g[i + T + 1] -
        2 * (g[i - T] + g[i + T] + g[i - 1] + g[i + 1]) +
        4 * g[i];
      nsum += Math.abs(im);
    }
  }
  const mean = s / n;
  return {
    lapVar: s2 / n - mean * mean,
    noise: (Math.sqrt(Math.PI / 2) * nsum) / (6 * n),
  };
}

/** Pilna analizė: ryškumas ir triukšmas 1:1 plytelėse, ekspozicija iš miniatiūros */
export function analyzeImage(
  small: AnyCanvas,
  src: CanvasImageSource,
  w: number,
  h: number,
  bytes: number,
  jpegQ?: number
): Analysis {
  // --- ekspozicija
  const sctx = ctxOf(small);
  const id = sctx.getImageData(0, 0, small.width, small.height).data;
  const hist = new Array(64).fill(0);
  let sum = 0;
  let sum2 = 0;
  let dark = 0;
  let bright = 0;
  let sat = 0;
  const px = id.length / 4;
  for (let i = 0; i < id.length; i += 4) {
    const r = id[i];
    const g = id[i + 1];
    const b = id[i + 2];
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    hist[Math.min(63, l >> 2)]++;
    sum += l;
    sum2 += l * l;
    if (l < 8) dark++;
    if (l > 247) bright++;
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    sat += mx === 0 ? 0 : (mx - mn) / mx;
  }
  const meanLum = sum / px;
  const contrast = Math.sqrt(Math.max(0, sum2 / px - meanLum * meanLum));

  // --- ryškumas / triukšmas natyvioje raiškoje (3×3 plytelės)
  const T = Math.max(16, Math.min(256, Math.floor(Math.min(w, h) / 3)));
  const tc = makeCanvas(T, T);
  const tctx = ctxOf(tc, true);
  const laps: number[] = [];
  const noises: number[] = [];
  for (let gy = 0; gy < 3; gy++) {
    for (let gx = 0; gx < 3; gx++) {
      const sx = Math.max(0, Math.min(w - T, Math.round(((gx + 0.5) * w) / 3 - T / 2)));
      const sy = Math.max(0, Math.min(h - T, Math.round(((gy + 0.5) * h) / 3 - T / 2)));
      tctx.clearRect(0, 0, T, T);
      tctx.drawImage(src, sx, sy, T, T, 0, 0, T, T);
      const st = tileStats(tctx.getImageData(0, 0, T, T).data, T);
      laps.push(st.lapVar);
      noises.push(st.noise);
    }
  }
  freeCanvas(tc);
  laps.sort((a, b) => b - a);
  noises.sort((a, b) => a - b);

  return {
    sharp: laps[1] ?? laps[0] ?? 0,
    noise: noises[1] ?? noises[0] ?? 0,
    meanLum,
    darkPct: (dark / px) * 100,
    brightPct: (bright / px) * 100,
    contrast,
    saturation: (sat / px) * 100,
    hist: hist.map((v) => v / px),
    jpegQ,
    mp: (w * h) / 1e6,
    bytes,
  };
}

export type Sev = "good" | "warn" | "bad";

export interface Finding {
  key: string;
  label: string;
  value: string;
  sev: Sev;
  note?: string;
}

export function findings(a: Analysis): Finding[] {
  const out: Finding[] = [];
  out.push(
    a.sharp >= 100
      ? { key: "sharp", label: "Ryškumas", value: "Ryški", sev: "good" }
      : a.sharp >= 30
        ? { key: "sharp", label: "Ryškumas", value: "Šiek tiek minkšta", sev: "warn", note: "Galimas nežymus fokuso / judesio neryškumas." }
        : { key: "sharp", label: "Ryškumas", value: "Neryški", sev: "bad", note: "Nuotrauka greičiausiai išjudinta arba nefokusuota." }
  );
  out.push(
    a.noise < 2.5
      ? { key: "noise", label: "Triukšmas", value: "Mažas", sev: "good" }
      : a.noise < 6
        ? { key: "noise", label: "Triukšmas", value: "Vidutinis", sev: "warn", note: "Matomas ISO grūdėtumas." }
        : { key: "noise", label: "Triukšmas", value: "Didelis", sev: "bad", note: "Labai triukšminga nuotrauka (tamsa / aukštas ISO)." }
  );
  const exp =
    a.meanLum < 55
      ? { value: "Per tamsi", sev: "bad" as Sev }
      : a.meanLum < 80
        ? { value: "Tamsoka", sev: "warn" as Sev }
        : a.meanLum > 205
          ? { value: "Per šviesi", sev: "bad" as Sev }
          : a.meanLum > 185
            ? { value: "Šviesoka", sev: "warn" as Sev }
            : { value: "Normali", sev: "good" as Sev };
  out.push({ key: "exp", label: "Ekspozicija", value: `${exp.value} (${Math.round(a.meanLum)}/255)`, sev: exp.sev });
  if (a.darkPct > 12 || a.brightPct > 6) {
    out.push({
      key: "clip",
      label: "Nukirpti tonai",
      value: `šešėliai ${a.darkPct.toFixed(1)}% · šviesos ${a.brightPct.toFixed(1)}%`,
      sev: a.darkPct > 30 || a.brightPct > 15 ? "bad" : "warn",
      note: "Dalis detalių prarasta tamsiose arba šviesiose vietose.",
    });
  }
  if (a.contrast < 28) out.push({ key: "contrast", label: "Kontrastas", value: "Žemas (blyški nuotrauka)", sev: "warn" });
  if (a.jpegQ !== undefined) {
    out.push(
      a.jpegQ >= 85
        ? { key: "jpg", label: "JPEG suspaudimas", value: `≈ ${a.jpegQ}`, sev: "good" }
        : a.jpegQ >= 70
          ? { key: "jpg", label: "JPEG suspaudimas", value: `≈ ${a.jpegQ}`, sev: "warn", note: "Vidutinis suspaudimas (galimi artefaktai)." }
          : { key: "jpg", label: "JPEG suspaudimas", value: `≈ ${a.jpegQ}`, sev: "bad", note: "Stipriai suspausta (pvz. per messenger / socialinį tinklą)." }
    );
  }
  const bpp = a.bytes / (a.mp * 1e6);
  if (a.jpegQ !== undefined && bpp < 0.12 && a.mp > 1) {
    out.push({ key: "bpp", label: "Failo tankis", value: `${bpp.toFixed(2)} B/px`, sev: "warn", note: "Failas labai mažas pagal pikselių skaičių – detalių gali trūkti." });
  }
  return out;
}

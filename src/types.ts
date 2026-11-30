export type Mode = "free" | "crop" | "fit" | "real";
export type Rot = 0 | 90 | 180 | 270;
export type Dpi = 300 | 320;
export type OutFmt = "jpg" | "tif";
export type Layout = "grid" | "film";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PrintFormat {
  id: string;
  name: string;
  /** cm */
  w: number;
  /** cm */
  h: number;
  builtin?: boolean;
}

export type SourceKind = "image" | "tiff" | "pdf";

export interface Source {
  kind: SourceKind;
  blob: Blob;
  /** 1-based page for pdf, 0-based ifd index for tiff */
  page: number;
  /** pdf render scale (px per pt) */
  scale: number;
  sourceId: string;
}

export interface Analysis {
  sharp: number;
  noise: number;
  meanLum: number;
  darkPct: number;
  brightPct: number;
  contrast: number;
  saturation: number;
  hist: number[];
  jpegQ?: number;
  mp: number;
  bytes: number;
}

export interface AiItem {
  key: string;
  label: string;
  /** 0..1, higher = better */
  good: number;
}

export interface AiResult {
  items: AiItem[];
  score: number;
  at: number;
  model: string;
}

export interface Photo {
  id: string;
  name: string;
  origName: string;
  source: Source;
  width: number;
  height: number;
  bytes: number;
  thumb: string;
  view: string;
  rot: Rot;
  mode: Mode;
  formatId: string;
  customW: number;
  customH: number;
  dpi: Dpi;
  flip: boolean;
  realFit: boolean;
  crop: Rect;
  qty: number;
  analysis?: Analysis;
  ai?: AiResult;
}

export interface Prepared {
  name: string;
  origName: string;
  source: Source;
  width: number;
  height: number;
  bytes: number;
  thumb: Blob;
  view: Blob;
  analysis: Analysis;
}

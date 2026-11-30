import { memo, useEffect, useRef, useState } from "react";
import type { Photo } from "../types";
import { useStore } from "../store";
import { useSettings } from "../settings";
import { cn } from "../utils/cn";
import { clampRect, frameCm, isFit, isFixed, rotSize, usesCrop, zoomOf, zoomRect } from "../lib/geometry";

type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

function fitBox(a: number, cw: number, ch: number) {
  if (cw <= 0 || ch <= 0 || !isFinite(a) || a <= 0) return { w: 0, h: 0 };
  let w = cw;
  let h = cw / a;
  if (h > ch) {
    h = ch;
    w = ch * a;
  }
  return { w, h };
}

function useSize(ref: React.RefObject<HTMLElement | null>) {
  const [s, setS] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      setS((o) => (Math.abs(o.w - r.width) < 0.5 && Math.abs(o.h - r.height) < 0.5 ? o : { w: r.width, h: r.height }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return s;
}

/** Nuotrauka, pasukta CSS pagalba (pasukimas nekeičia pačių failų) */
function RotImg({ src, rot, w, h }: { src: string; rot: number; w: number; h: number }) {
  const swap = rot % 180 !== 0;
  return (
    <img
      src={src}
      alt=""
      draggable={false}
      decoding="async"
      style={{
        position: "absolute",
        left: "50%",
        top: "50%",
        width: swap ? h : w,
        height: swap ? w : h,
        maxWidth: "none",
        transform: `translate(-50%,-50%) rotate(${rot}deg)`,
        userSelect: "none",
        pointerEvents: "none",
      }}
    />
  );
}

const HANDLES: { h: Handle; style: React.CSSProperties; cursor: string; corner: boolean }[] = [
  { h: "nw", style: { left: 0, top: 0 }, cursor: "nwse-resize", corner: true },
  { h: "n", style: { left: "50%", top: 0 }, cursor: "ns-resize", corner: false },
  { h: "ne", style: { left: "100%", top: 0 }, cursor: "nesw-resize", corner: true },
  { h: "e", style: { left: "100%", top: "50%" }, cursor: "ew-resize", corner: false },
  { h: "se", style: { left: "100%", top: "100%" }, cursor: "nwse-resize", corner: true },
  { h: "s", style: { left: "50%", top: "100%" }, cursor: "ns-resize", corner: false },
  { h: "sw", style: { left: 0, top: "100%" }, cursor: "nesw-resize", corner: true },
  { h: "w", style: { left: 0, top: "50%" }, cursor: "ew-resize", corner: false },
];

interface Props {
  photo: Photo;
  src: string;
  view: "overlay" | "frame";
  interactive?: boolean;
  wheelZoom?: boolean;
  grid?: boolean;
  pad?: number;
  className?: string;
  onDoubleClick?: () => void;
}

type Drag =
  | { kind: "move"; sx: number; sy: number; r: Photo["crop"] }
  | { kind: "pan"; sx: number; sy: number; r: Photo["crop"]; bw: number; bh: number }
  | { kind: "resize"; h: Handle; r: Photo["crop"] };

function CropViewImpl({ photo, src, view, interactive, wheelZoom, grid, pad = 0, className, onDoubleClick }: Props) {
  const formats = useSettings((s) => s.formats);
  const strokeOn = useSettings((s) => s.strokeOn);
  const strokeMm = useSettings((s) => s.strokeMm);
  const strokeColor = useSettings((s) => s.strokeColor);
  const setCrop = useStore((s) => s.setCrop);
  const select = useStore((s) => s.select);

  const ref = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const size = useSize(ref);
  const drag = useRef<Drag | null>(null);
  const [dragging, setDragging] = useState(false);
  const latest = useRef({ photo, formats, view });
  latest.current = { photo, formats, view };

  const { w: rw, h: rh } = rotSize(photo);
  const fd = frameCm(photo, formats);
  const fixed = isFixed(photo);
  const crop = photo.crop;
  const aw = Math.max(0, size.w - pad * 2);
  const ah = Math.max(0, size.h - pad * 2);

  // Ratas pele – priartinimas
  useEffect(() => {
    const el = ref.current;
    if (!el || !interactive || !wheelZoom) return;
    const fn = (e: WheelEvent) => {
      const { photo: p, formats: f, view: v } = latest.current;
      if (!usesCrop(p)) return;
      e.preventDefault();
      const z = zoomOf(p, f);
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      let anchor = { fx: 0.5, fy: 0.5 };
      const b = boxRef.current?.getBoundingClientRect();
      if (b && b.width > 0) {
        const nx = clamp01((e.clientX - b.left) / b.width);
        const ny = clamp01((e.clientY - b.top) / b.height);
        anchor =
          v === "frame"
            ? { fx: nx, fy: ny }
            : { fx: clamp01((nx - p.crop.x) / p.crop.w), fy: clamp01((ny - p.crop.y) / p.crop.h) };
      }
      setCrop(p.id, zoomRect(p, f, z * factor, anchor));
    };
    el.addEventListener("wheel", fn, { passive: false });
    return () => el.removeEventListener("wheel", fn);
  }, [interactive, wheelZoom, setCrop]);

  const strokePx = (boxW: number) => {
    if (!fd || !strokeOn) return 0;
    return Math.max(1, (strokeMm / 10 / fd.w) * boxW);
  };

  /* ---------------- Įtalpinti (statinis vaizdas) ---------------- */
  if (isFit(photo)) {
    const aspect = fd ? fd.w / fd.h : rw / rh;
    const box = fitBox(aspect, aw, ah);
    const ib = fitBox(rw / rh, box.w, box.h);
    const sp = photo.mode === "real" ? strokePx(box.w) : 0;
    return (
      <div ref={ref} className={cn("flex h-full w-full items-center justify-center overflow-hidden", className)} onDoubleClick={onDoubleClick}>
        <div style={{ width: box.w, height: box.h }} className="relative shrink-0 overflow-hidden bg-white shadow-lg shadow-black/40">
          <div style={{ position: "absolute", left: (box.w - ib.w) / 2, top: (box.h - ib.h) / 2, width: ib.w, height: ib.h }}>
            <RotImg src={src} rot={photo.rot} w={ib.w} h={ib.h} />
            {sp > 0 && (
              <div className="pointer-events-none absolute inset-0" style={{ boxShadow: `inset 0 0 0 ${sp}px ${strokeColor}` }} />
            )}
          </div>
        </div>
      </div>
    );
  }

  const downSel = () => select(photo.id);

  /* ---------------- Rėmelis (rezultato vaizdas, tempiama nuotrauka) ---------------- */
  if (view === "frame") {
    const aspect = (crop.w * rw) / (crop.h * rh);
    const box = fitBox(aspect, aw, ah);
    const dw = box.w / crop.w;
    const dh = box.h / crop.h;
    const sp = photo.mode === "real" ? strokePx(box.w) : 0;
    const onDown = (e: React.PointerEvent) => {
      if (!interactive) return;
      downSel();
      e.preventDefault();
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      drag.current = { kind: "pan", sx: e.clientX, sy: e.clientY, r: { ...crop }, bw: box.w, bh: box.h };
      setDragging(true);
    };
    const onMove = (e: React.PointerEvent) => {
      const d = drag.current;
      if (!d || d.kind !== "pan") return;
      const x = d.r.x - ((e.clientX - d.sx) / d.bw) * d.r.w;
      const y = d.r.y - ((e.clientY - d.sy) / d.bh) * d.r.h;
      setCrop(photo.id, clampRect({ ...d.r, x, y }));
    };
    const onUp = () => {
      drag.current = null;
      setDragging(false);
    };
    return (
      <div ref={ref} className={cn("flex h-full w-full items-center justify-center overflow-hidden", className)} onDoubleClick={onDoubleClick}>
        <div
          ref={boxRef}
          style={{ width: box.w, height: box.h, touchAction: interactive ? "none" : undefined }}
          className={cn(
            "relative shrink-0 overflow-hidden bg-zinc-800 shadow-lg shadow-black/40",
            interactive && (dragging ? "cursor-grabbing" : "cursor-grab")
          )}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        >
          <div style={{ position: "absolute", left: -crop.x * dw, top: -crop.y * dh, width: dw, height: dh }}>
            <RotImg src={src} rot={photo.rot} w={dw} h={dh} />
          </div>
          {sp > 0 && <div className="pointer-events-none absolute inset-0" style={{ boxShadow: `inset 0 0 0 ${sp}px ${strokeColor}` }} />}
          {interactive && grid && <Thirds />}
        </div>
      </div>
    );
  }

  /* ---------------- Pilna nuotrauka su kadro rėmu ---------------- */
  const ib = fitBox(rw / rh, aw, ah);
  const ratio = fd ? fd.w / fd.h : 1;

  const onDownMove = (e: React.PointerEvent) => {
    if (!interactive) return;
    e.stopPropagation();
    e.preventDefault();
    downSel();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { kind: "move", sx: e.clientX, sy: e.clientY, r: { ...crop } };
    setDragging(true);
  };
  const onDownHandle = (e: React.PointerEvent, h: Handle) => {
    if (!interactive) return;
    e.stopPropagation();
    e.preventDefault();
    downSel();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { kind: "resize", h, r: { ...crop } };
    setDragging(true);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    const b = boxRef.current?.getBoundingClientRect();
    if (!d || !b || b.width === 0) return;
    if (d.kind === "move") {
      const x = d.r.x + (e.clientX - d.sx) / b.width;
      const y = d.r.y + (e.clientY - d.sy) / b.height;
      setCrop(photo.id, clampRect({ ...d.r, x, y }));
      return;
    }
    if (d.kind !== "resize") return;
    const nx = clamp01((e.clientX - b.left) / b.width);
    const ny = clamp01((e.clientY - b.top) / b.height);
    if (!fixed) {
      const min = 0.02;
      let { x, y } = d.r;
      let x2 = x + d.r.w;
      let y2 = y + d.r.h;
      if (d.h.includes("w")) x = Math.min(nx, x2 - min);
      if (d.h.includes("e")) x2 = Math.max(nx, x + min);
      if (d.h.includes("n")) y = Math.min(ny, y2 - min);
      if (d.h.includes("s")) y2 = Math.max(ny, y + min);
      setCrop(photo.id, { x, y, w: x2 - x, h: y2 - y });
    } else {
      const east = d.h.includes("e");
      const south = d.h.includes("s");
      const ax = east ? d.r.x : d.r.x + d.r.w;
      const ay = south ? d.r.y : d.r.y + d.r.h;
      const k = (ratio * rh) / rw;
      const wc = Math.max(Math.abs(nx - ax), Math.abs(ny - ay) * k);
      const availX = east ? 1 - ax : ax;
      const availY = south ? 1 - ay : ay;
      const w = Math.max(0.02, Math.min(wc, availX, availY * k));
      const h = w / k;
      setCrop(photo.id, { x: east ? ax : ax - w, y: south ? ay : ay - h, w, h });
    }
  };
  const onUp = () => {
    drag.current = null;
    setDragging(false);
  };

  return (
    <div
      ref={ref}
      className={cn("flex h-full w-full items-center justify-center overflow-hidden", className)}
      onDoubleClick={onDoubleClick}
    >
      <div
        ref={boxRef}
        style={{ width: ib.w, height: ib.h, touchAction: interactive ? "none" : undefined }}
        className="relative shrink-0 select-none"
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        <div className="absolute inset-0 overflow-hidden bg-zinc-800 shadow-lg shadow-black/40">
          <RotImg src={src} rot={photo.rot} w={ib.w} h={ib.h} />
          <div
            className="pointer-events-none absolute"
            style={{
              left: `${crop.x * 100}%`,
              top: `${crop.y * 100}%`,
              width: `${crop.w * 100}%`,
              height: `${crop.h * 100}%`,
              boxShadow: "0 0 0 9999px rgba(0,0,0,0.58)",
            }}
          />
        </div>
        <div
          className={cn("absolute border border-white/90", interactive && (dragging ? "cursor-grabbing" : "cursor-move"))}
          style={{
            left: `${crop.x * 100}%`,
            top: `${crop.y * 100}%`,
            width: `${crop.w * 100}%`,
            height: `${crop.h * 100}%`,
            boxShadow: "0 0 0 1px rgba(0,0,0,0.5)",
          }}
          onPointerDown={onDownMove}
        >
          {grid && <Thirds />}
          {interactive &&
            HANDLES.filter((h) => !fixed || h.corner).map((h) => (
              <div
                key={h.h}
                onPointerDown={(e) => onDownHandle(e, h.h)}
                className="absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
                style={{ ...h.style, cursor: h.cursor, touchAction: "none" }}
              >
                <span className={cn("block bg-white shadow ring-1 ring-black/60", h.corner ? "h-3 w-3" : "h-2.5 w-2.5 rounded-full")} />
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}

function Thirds() {
  return (
    <div className="pointer-events-none absolute inset-0">
      <div className="absolute inset-y-0 left-1/3 w-px bg-white/35" />
      <div className="absolute inset-y-0 left-2/3 w-px bg-white/35" />
      <div className="absolute inset-x-0 top-1/3 h-px bg-white/35" />
      <div className="absolute inset-x-0 top-2/3 h-px bg-white/35" />
    </div>
  );
}

export const CropView = memo(CropViewImpl);

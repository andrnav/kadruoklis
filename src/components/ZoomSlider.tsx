import { ZoomIn, ZoomOut } from "lucide-react";
import type { Photo } from "../types";
import { useSettings } from "../settings";
import { useStore } from "../store";
import { ZOOM_MAX, usesCrop, zoomOf, zoomRect } from "../lib/geometry";
import { IconBtn } from "./ui";
import { cn } from "../utils/cn";

export function ZoomSlider({ photo, className, showValue }: { photo: Photo; className?: string; showValue?: boolean }) {
  const formats = useSettings((s) => s.formats);
  const setCrop = useStore((s) => s.setCrop);
  const enabled = usesCrop(photo);
  const z = zoomOf(photo, formats);
  const set = (v: number) => setCrop(photo.id, zoomRect(photo, formats, v));
  return (
    <div className={cn("flex items-center gap-1", !enabled && "pointer-events-none opacity-30", className)}>
      <IconBtn title="Tolinti" className="h-6 w-6" onClick={() => set(z / 1.25)}>
        <ZoomOut className="h-3.5 w-3.5" />
      </IconBtn>
      {/* slider logaritminis, kad priartinimas būtų tolygus */}
      <input
        type="range"
        aria-label="Priartinimas"
        min={0}
        max={Math.log(ZOOM_MAX)}
        step={0.005}
        value={Math.log(z)}
        onChange={(e) => set(Math.exp(parseFloat(e.target.value)))}
        className="h-1 min-w-0 flex-1 cursor-pointer accent-sky-500"
      />
      <IconBtn title="Artinti" className="h-6 w-6" onClick={() => set(z * 1.25)}>
        <ZoomIn className="h-3.5 w-3.5" />
      </IconBtn>
      {showValue && <span className="w-10 text-right text-xs tabular-nums text-zinc-400">{Math.round(z * 100)}%</span>}
    </div>
  );
}

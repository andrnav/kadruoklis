import { memo } from "react";
import { Maximize2 } from "lucide-react";
import { useStore } from "../store";
import { cn } from "../utils/cn";
import { CropView } from "./CropView";
import { CUSTOM_ID, areaInfo, frameCm } from "../lib/geometry";
import { useSettings } from "../settings";
import { CustomSize, DpiToggle, FormatSelect, ModeSelect, PhotoActions, QtyStepper, RealFitToggle } from "./controls";
import { QualityBadge } from "./quality-ui";
import { ZoomSlider } from "./ZoomSlider";
import { IconBtn } from "./ui";

export const PhotoCard = memo(function PhotoCard({ id, index }: { id: string; index: number }) {
  const photo = useStore((s) => s.photos.find((p) => p.id === id));
  const selected = useStore((s) => s.selectedId === id);
  const select = useStore((s) => s.select);
  const openModal = useStore((s) => s.openModal);
  const formats = useSettings((s) => s.formats);
  if (!photo) return null;
  const area = areaInfo(photo, formats);
  const fd = frameCm(photo, formats);

  return (
    <article
      onPointerDownCapture={() => !selected && select(id)}
      className={cn(
        "flex flex-col overflow-hidden rounded-xl bg-zinc-900 ring-1 transition [contain-intrinsic-size:auto_470px] [content-visibility:auto]",
        selected ? "ring-2 ring-sky-500" : "ring-zinc-800 hover:ring-zinc-600"
      )}
    >
      <header className="flex items-center gap-2 px-3 pt-2.5 pb-1.5">
        <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-zinc-300">{index + 1}</span>
        <h3 className="min-w-0 flex-1 truncate text-sm font-medium text-zinc-100" title={photo.name}>
          {photo.qty > 1 && <span className="mr-1 text-sky-400">{photo.qty}x</span>}
          {photo.name}
        </h3>
        <span className="shrink-0 text-[11px] text-zinc-500">
          {photo.width}×{photo.height}
        </span>
        <IconBtn title="Atidaryti didelį langą (dvigubas paspaudimas)" className="h-6 w-6" onClick={() => openModal(id)}>
          <Maximize2 className="h-3.5 w-3.5" />
        </IconBtn>
      </header>

      <div className="mx-2 h-64 rounded-lg bg-zinc-950 sm:h-72" onDoubleClick={() => openModal(id)}>
        <CropView photo={photo} src={photo.thumb} view={photo.mode === "free" ? "overlay" : "frame"} interactive pad={8} />
      </div>

      <div className="px-3 pt-2">
        <ZoomSlider photo={photo} />
      </div>

      <div className="flex flex-col gap-2 px-3 pb-3 pt-1.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <QualityBadge photo={photo} />
          {fd && photo.mode !== "free" && (
            <span className="text-[11px] text-zinc-500">
              {+fd.w.toFixed(1)}×{+fd.h.toFixed(1)} cm
              {area.cutPct > 0.5 && ` · −${area.cutPct.toFixed(0)}%`}
              {area.padPct > 0.5 && ` · +${area.padPct.toFixed(0)}% balta`}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <ModeSelect photo={photo} />
          <FormatSelect photo={photo} />
        </div>
        {photo.formatId === CUSTOM_ID && photo.mode !== "free" && <CustomSize photo={photo} />}
        {photo.mode === "real" && (
          <div className="flex flex-wrap items-center gap-2">
            <DpiToggle photo={photo} />
            <RealFitToggle photo={photo} />
          </div>
        )}

        <div className="flex items-center justify-between gap-1">
          <PhotoActions photo={photo} />
          <QtyStepper photo={photo} compact />
        </div>
      </div>
    </article>
  );
});

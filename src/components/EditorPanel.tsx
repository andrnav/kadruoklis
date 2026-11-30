import { useEffect } from "react";
import { ChevronLeft, ChevronRight, Frame, Maximize, RotateCcw, ScanLine } from "lucide-react";
import type { Photo } from "../types";
import { useSettings } from "../settings";
import { useStore } from "../store";
import { ControlPanel } from "./controls";
import { CropView } from "./CropView";
import { QualityBadge, QualityPanel } from "./quality-ui";
import { ZoomSlider } from "./ZoomSlider";
import { IconBtn, Segmented } from "./ui";
import { FULL, isFixed, maxRect, rotSize, frameCm, usesCrop } from "../lib/geometry";

export function EditorPanel({
  photo,
  index,
  total,
  onPrev,
  onNext,
}: {
  photo: Photo;
  index: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
}) {
  const editorView = useSettings((s) => s.editorView);
  const formats = useSettings((s) => s.formats);
  const set = useSettings((s) => s.set);
  const setCrop = useStore((s) => s.setCrop);
  const view = photo.mode === "free" ? "overlay" : editorView;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA")) return;
      if (e.key === "ArrowLeft") onPrev();
      if (e.key === "ArrowRight") onNext();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onPrev, onNext]);

  const reset = () => {
    if (!usesCrop(photo)) return;
    const fd = isFixed(photo) ? frameCm(photo, formats) : null;
    if (fd) {
      const { w, h } = rotSize(photo);
      setCrop(photo.id, maxRect(w, h, fd.w / fd.h));
    } else setCrop(photo.id, FULL);
  };

  return (
    <div className="flex h-full min-h-0 flex-col lg:flex-row">
      <div className="flex min-h-[320px] min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-zinc-800 px-4 py-2">
          <div className="flex min-w-0 items-center gap-1">
            <IconBtn title="Ankstesnė (←)" onClick={onPrev} disabled={total < 2}>
              <ChevronLeft className="h-5 w-5" />
            </IconBtn>
            <span className="text-xs tabular-nums text-zinc-400">
              {index + 1} / {total}
            </span>
            <IconBtn title="Kita (→)" onClick={onNext} disabled={total < 2}>
              <ChevronRight className="h-5 w-5" />
            </IconBtn>
          </div>
          <h2 className="min-w-0 max-w-[40ch] truncate text-sm font-semibold text-white" title={photo.name}>
            {photo.name}
          </h2>
          <QualityBadge photo={photo} />
          <div className="ml-auto flex flex-wrap items-center gap-3">
            <ZoomSlider photo={photo} showValue className="w-56" />
            <IconBtn title="Atstatyti kadrą (maksimalus)" onClick={reset} disabled={!usesCrop(photo)}>
              <RotateCcw className="h-4 w-4" />
            </IconBtn>
            <Segmented<"overlay" | "frame">
              size="sm"
              value={view}
              onChange={(v) => set({ editorView: v })}
              options={[
                {
                  value: "overlay",
                  label: (
                    <span className="inline-flex items-center gap-1">
                      <Maximize className="h-3.5 w-3.5" /> Pilna
                    </span>
                  ),
                  title: "Visa nuotrauka su kadro rėmu",
                },
                {
                  value: "frame",
                  label: (
                    <span className="inline-flex items-center gap-1">
                      <Frame className="h-3.5 w-3.5" /> Rėmelis
                    </span>
                  ),
                  title: "Rezultato vaizdas – tempkite nuotrauką rėmelyje",
                },
              ]}
            />
          </div>
        </div>
        <div className="relative min-h-0 flex-1 bg-zinc-950">
          <CropView photo={photo} src={photo.view} view={view} interactive wheelZoom grid pad={16} />
          <div className="pointer-events-none absolute bottom-2 left-3 flex items-center gap-1.5 text-[11px] text-zinc-500">
            <ScanLine className="h-3 w-3" />
            {usesCrop(photo) ? "Tempkite kadrą / nuotrauką, ratukas – priartinimas" : "Įtalpinimo režime kadravimas nereikalingas"}
          </div>
        </div>
      </div>
      <aside className="w-full shrink-0 overflow-y-auto border-t border-zinc-800 bg-zinc-950/60 p-3 lg:w-[22rem] lg:border-l lg:border-t-0">
        <div className="flex flex-col gap-4">
          <ControlPanel photo={photo} variant="side" />
          <QualityPanel photo={photo} />
        </div>
      </aside>
    </div>
  );
}

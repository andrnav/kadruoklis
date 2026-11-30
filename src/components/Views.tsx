import { useCallback, useEffect, useRef } from "react";
import { useShallow } from "zustand/react/shallow";
import { X } from "lucide-react";
import { useStore } from "../store";
import { PhotoCard } from "./PhotoCard";
import { BarControls, QtyStepper } from "./controls";
import { CropView } from "./CropView";
import { EditorPanel } from "./EditorPanel";
import { QualityDot } from "./quality-ui";
import { IconBtn } from "./ui";
import { cn } from "../utils/cn";
import type { Photo } from "../types";

function useNav() {
  const ids = useStore(useShallow((s) => s.photos.map((p) => p.id)));
  const selectedId = useStore((s) => s.selectedId);
  const select = useStore((s) => s.select);
  const idx = Math.max(0, ids.indexOf(selectedId ?? ""));
  const go = useCallback(
    (d: number) => {
      if (!ids.length) return;
      select(ids[(idx + d + ids.length) % ids.length]);
    },
    [ids, idx, select]
  );
  return { ids, idx, go };
}

/* ------------------------------------------------------------------ */
/* Printbox tipo tinklelis                                             */
/* ------------------------------------------------------------------ */

export function GridView() {
  const ids = useStore(useShallow((s) => s.photos.map((p) => p.id)));
  const selected = useStore((s) => s.photos.find((p) => p.id === s.selectedId));
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 border-b border-zinc-800 bg-zinc-900/90">{selected && <BarControls photo={selected} />}</div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))" }}>
          {ids.map((id, i) => (
            <PhotoCard key={id} id={id} index={i} />
          ))}
        </div>
        <p className="py-6 text-center text-xs text-zinc-600">
          Tempkite nuotrauką kadre, kad pakeistumėte kadravimą · dvigubas paspaudimas atidaro didelį langą · failus galite numesti bet kur
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Lightroom tipo vaizdas: didelis langas + juosta apačioje            */
/* ------------------------------------------------------------------ */

function FilmItem({ photo, index, selected }: { photo: Photo; index: number; selected: boolean }) {
  const select = useStore((s) => s.select);
  const remove = useStore((s) => s.remove);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [selected]);
  return (
    <div
      ref={ref}
      role="button"
      tabIndex={0}
      onClick={() => select(photo.id)}
      onKeyDown={(e) => e.key === "Enter" && select(photo.id)}
      className={cn(
        "flex w-32 shrink-0 cursor-pointer flex-col gap-1 rounded-lg p-1.5 ring-1 transition",
        selected ? "bg-sky-500/10 ring-2 ring-sky-500" : "bg-zinc-900 ring-zinc-800 hover:ring-zinc-600"
      )}
    >
      <div className="h-24 rounded bg-zinc-950">
        <CropView photo={photo} src={photo.thumb} view="frame" pad={3} />
      </div>
      <div className="flex items-center gap-1.5 px-0.5 text-[11px] text-zinc-400">
        <QualityDot photo={photo} />
        <span className="tabular-nums">{index + 1}</span>
        {photo.qty > 1 && <span className="rounded bg-sky-600 px-1 font-semibold text-white">{photo.qty}x</span>}
        <span className="min-w-0 flex-1 truncate text-zinc-500" title={photo.name}>
          {photo.name}
        </span>
        <button
          type="button"
          title="Ištrinti"
          onClick={(e) => {
            e.stopPropagation();
            remove(photo.id);
          }}
          className="rounded p-0.5 text-zinc-500 hover:bg-red-600 hover:text-white"
        >
          <X className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}

function Filmstrip() {
  const photos = useStore((s) => s.photos);
  const selectedId = useStore((s) => s.selectedId);
  const sel = photos.find((p) => p.id === selectedId);
  return (
    <div className="shrink-0 border-t border-zinc-800 bg-zinc-900/80">
      <div className="flex gap-2 overflow-x-auto p-2">
        {photos.map((p, i) => (
          <FilmItem key={p.id} photo={p} index={i} selected={p.id === selectedId} />
        ))}
      </div>
      {sel && (
        <div className="flex items-center gap-3 border-t border-zinc-800 px-3 py-1 text-[11px] text-zinc-500">
          <span>
            {photos.length} nuotr. · iš viso {photos.reduce((a, p) => a + p.qty, 0)} vnt.
          </span>
          <span className="ml-auto flex items-center gap-2">
            Kiekis: <QtyStepper photo={sel} compact />
          </span>
        </div>
      )}
    </div>
  );
}

export function FilmView() {
  const { ids, idx, go } = useNav();
  const photo = useStore((s) => s.photos.find((p) => p.id === (s.selectedId ?? ids[0])));
  const onPrev = useCallback(() => go(-1), [go]);
  const onNext = useCallback(() => go(1), [go]);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1">
        {photo && <EditorPanel key={photo.id} photo={photo} index={idx} total={ids.length} onPrev={onPrev} onNext={onNext} />}
      </div>
      <Filmstrip />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Didelis langas (dvigubas paspaudimas tinklelyje)                    */
/* ------------------------------------------------------------------ */

export function EditorModal() {
  const modalId = useStore((s) => s.modalId);
  const openModal = useStore((s) => s.openModal);
  const ids = useStore(useShallow((s) => s.photos.map((p) => p.id)));
  const photo = useStore((s) => s.photos.find((p) => p.id === s.modalId));
  const idx = ids.indexOf(modalId ?? "");

  const go = useCallback(
    (d: number) => {
      if (!ids.length) return;
      openModal(ids[(Math.max(0, idx) + d + ids.length) % ids.length]);
    },
    [ids, idx, openModal]
  );
  const onPrev = useCallback(() => go(-1), [go]);
  const onNext = useCallback(() => go(1), [go]);

  useEffect(() => {
    if (!modalId) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && openModal(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalId, openModal]);

  if (!modalId || !photo) return null;
  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-zinc-950">
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-zinc-800 bg-zinc-900 px-4">
        <span className="text-sm font-semibold text-white">Nuotraukos peržiūra ir kadravimas</span>
        <div className="flex items-center gap-2 text-xs text-zinc-500">
          <span className="hidden sm:inline">← → keisti nuotrauką · Esc uždaryti</span>
          <IconBtn title="Uždaryti (Esc)" onClick={() => openModal(null)}>
            <X className="h-5 w-5" />
          </IconBtn>
        </div>
      </div>
      <div className="min-h-0 flex-1">
        <EditorPanel key={photo.id} photo={photo} index={Math.max(0, idx)} total={ids.length} onPrev={onPrev} onNext={onNext} />
      </div>
    </div>
  );
}

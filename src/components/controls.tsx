import { useState } from "react";
import {
  ArrowLeftRight,
  Download,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  Save,
  Trash2,
  Copy,
} from "lucide-react";
import type { Dpi, Mode, Photo } from "../types";
import { useSettings } from "../settings";
import { useStore } from "../store";
import { CUSTOM_ID, fmtSize } from "../lib/geometry";
import { cn } from "../utils/cn";
import { Btn, Field, IconBtn, Segmented, inputCls } from "./ui";

export const MODE_OPTIONS: { value: Mode; label: string; title: string }[] = [
  { value: "free", label: "Laisvas", title: "Laisvas kadravimas be proporcijų" },
  { value: "crop", label: "Kadruoti", title: "Apkirpimas pagal pasirinktą formatą" },
  { value: "fit", label: "Įtalpinti", title: "Pilna nuotrauka formate, pridedami balti kraštai" },
  { value: "real", label: "Real size", title: "Tikslus formato dydis su 320/300 dpi ir rėmeliu" },
];

export const MODE_LABEL: Record<Mode, string> = {
  free: "Laisvas",
  crop: "Kadruoti",
  fit: "Įtalpinti",
  real: "Real size",
};

export function QtyStepper({ photo, compact }: { photo: Photo; compact?: boolean }) {
  const setQty = useStore((s) => s.setQty);
  return (
    <div className="inline-flex items-center rounded-md bg-zinc-800 ring-1 ring-zinc-700">
      <IconBtn title="Mažiau vienetų" className="h-7 w-7" onClick={() => setQty(photo.id, photo.qty - 1)} disabled={photo.qty <= 1}>
        <Minus className="h-3.5 w-3.5" />
      </IconBtn>
      <input
        aria-label="Kiekis"
        value={photo.qty}
        onChange={(e) => setQty(photo.id, parseInt(e.target.value.replace(/\D/g, "") || "1", 10))}
        className={cn("bg-transparent text-center text-sm font-semibold text-white outline-none", compact ? "w-8" : "w-10")}
      />
      <IconBtn title="Daugiau vienetų" className="h-7 w-7" onClick={() => setQty(photo.id, photo.qty + 1)}>
        <Plus className="h-3.5 w-3.5" />
      </IconBtn>
    </div>
  );
}

export function FormatSelect({ photo, className }: { photo: Photo; className?: string }) {
  const formats = useSettings((s) => s.formats);
  const edit = useStore((s) => s.edit);
  return (
    <select
      value={photo.formatId}
      disabled={photo.mode === "free"}
      onChange={(e) => edit(photo.id, { formatId: e.target.value })}
      className={cn(inputCls, "min-w-0", className)}
      aria-label="Formatas"
    >
      {formats.map((f) => (
        <option key={f.id} value={f.id}>
          {f.name}
        </option>
      ))}
      <option value={CUSTOM_ID}>Pagal matmenis…</option>
    </select>
  );
}

export function ModeSelect({ photo, className }: { photo: Photo; className?: string }) {
  const edit = useStore((s) => s.edit);
  return (
    <select
      value={photo.mode}
      onChange={(e) => edit(photo.id, { mode: e.target.value as Mode })}
      className={cn(inputCls, "min-w-0", className)}
      aria-label="Kadravimo tipas"
    >
      {MODE_OPTIONS.map((m) => (
        <option key={m.value} value={m.value}>
          {m.label}
        </option>
      ))}
    </select>
  );
}

export function CustomSize({ photo }: { photo: Photo }) {
  const edit = useStore((s) => s.edit);
  const addFormat = useSettings((s) => s.addFormat);
  const notify = useStore((s) => s.notify);
  return (
    <div className="flex items-center gap-1.5">
      <input
        type="number"
        min={1}
        step="0.1"
        value={photo.customW}
        onChange={(e) => edit(photo.id, { customW: Math.max(0.1, parseFloat(e.target.value) || 0.1) })}
        className={cn(inputCls, "w-16")}
        aria-label="Plotis cm"
      />
      <span className="text-zinc-500">×</span>
      <input
        type="number"
        min={1}
        step="0.1"
        value={photo.customH}
        onChange={(e) => edit(photo.id, { customH: Math.max(0.1, parseFloat(e.target.value) || 0.1) })}
        className={cn(inputCls, "w-16")}
        aria-label="Aukštis cm"
      />
      <span className="text-xs text-zinc-500">cm</span>
      <IconBtn
        title="Išsaugoti šį formatą sąraše"
        onClick={() => {
          const id = addFormat(fmtSize(photo.customW, photo.customH).replace(" cm", " cm"), photo.customW, photo.customH);
          edit(photo.id, { formatId: id });
          notify("Formatas išsaugotas nustatymuose", "ok");
        }}
      >
        <Save className="h-4 w-4" />
      </IconBtn>
    </div>
  );
}

export function DpiToggle({ photo }: { photo: Photo }) {
  const edit = useStore((s) => s.edit);
  return (
    <Segmented<Dpi>
      size="sm"
      value={photo.dpi}
      onChange={(v) => edit(photo.id, { dpi: v })}
      options={[
        { value: 320, label: "320 dpi" },
        { value: 300, label: "300 dpi" },
      ]}
    />
  );
}

export function RealFitToggle({ photo }: { photo: Photo }) {
  const edit = useStore((s) => s.edit);
  return (
    <Segmented<string>
      size="sm"
      value={photo.realFit ? "fit" : "fill"}
      onChange={(v) => edit(photo.id, { realFit: v === "fit" })}
      options={[
        { value: "fill", label: "Užpildyti", title: "Kadruoti pagal formatą (be baltų kraštų)" },
        { value: "fit", label: "Įtalpinti", title: "Visa nuotrauka su baltais kraštais" },
      ]}
    />
  );
}

export function PhotoActions({ photo, hideDelete }: { photo: Photo; hideDelete?: boolean }) {
  const rotate = useStore((s) => s.rotate);
  const edit = useStore((s) => s.edit);
  const remove = useStore((s) => s.remove);
  const downloadOne = useStore((s) => s.downloadOne);
  return (
    <div className="flex items-center gap-0.5">
      <IconBtn title="Pasukti nuotrauką 90° į kairę" onClick={() => rotate(photo.id, -1)}>
        <RotateCcw className="h-4 w-4" />
      </IconBtn>
      <IconBtn title="Pasukti nuotrauką 90° į dešinę" onClick={() => rotate(photo.id, 1)}>
        <RotateCw className="h-4 w-4" />
      </IconBtn>
      <IconBtn
        title="Apversti kadro orientaciją (stačias ↔ gulsčias)"
        disabled={photo.mode === "free"}
        active={photo.flip}
        onClick={() => edit(photo.id, { flip: !photo.flip })}
      >
        <ArrowLeftRight className="h-4 w-4" />
      </IconBtn>
      <IconBtn title="Atsisiųsti šią nuotrauką" onClick={() => downloadOne(photo.id)}>
        <Download className="h-4 w-4" />
      </IconBtn>
      {!hideDelete && (
        <IconBtn title="Ištrinti nuotrauką" className="hover:bg-red-600" onClick={() => remove(photo.id)}>
          <Trash2 className="h-4 w-4" />
        </IconBtn>
      )}
    </div>
  );
}

/** Kompaktiška vienos eilės juosta tinklelio išdėstymui (fiksuoto aukščio – kad maketas nešokinėtų) */
export function BarControls({ photo }: { photo: Photo }) {
  const formats = useSettings((s) => s.formats);
  const edit = useStore((s) => s.edit);
  const applyAll = useStore((s) => s.applyAll);
  const count = useStore((s) => s.photos.length);
  const noFormat = photo.mode === "free";
  const chip = (active: boolean) =>
    cn(
      "shrink-0 rounded-md px-2.5 py-1 text-xs font-medium ring-1 transition disabled:cursor-not-allowed disabled:opacity-40",
      active ? "bg-sky-600 text-white ring-sky-500" : "bg-zinc-800 text-zinc-200 ring-zinc-700 hover:bg-zinc-700"
    );
  return (
    <div className="flex h-14 items-center gap-3 overflow-x-auto whitespace-nowrap px-4">
      <span className="max-w-[9rem] shrink-0 truncate text-xs text-zinc-400" title={photo.name}>
        Pasirinkta: <b className="text-zinc-100">{photo.name}</b>
      </span>
      <Segmented<Mode> size="sm" className="shrink-0" value={photo.mode} onChange={(v) => edit(photo.id, { mode: v })} options={MODE_OPTIONS} />
      <div className="flex shrink-0 items-center gap-1.5">
        {formats.map((f) => (
          <button
            key={f.id}
            type="button"
            disabled={noFormat}
            title={fmtSize(f.w, f.h)}
            onClick={() => edit(photo.id, { formatId: f.id })}
            className={chip(photo.formatId === f.id && !noFormat)}
          >
            {f.name}
          </button>
        ))}
        <button
          type="button"
          disabled={noFormat}
          onClick={() => edit(photo.id, { formatId: CUSTOM_ID })}
          className={chip(photo.formatId === CUSTOM_ID && !noFormat)}
        >
          Pagal matmenis
        </button>
      </div>
      {photo.formatId === CUSTOM_ID && !noFormat && <CustomSize photo={photo} />}
      {photo.mode === "real" && (
        <>
          <DpiToggle photo={photo} />
          <RealFitToggle photo={photo} />
        </>
      )}
      <Btn
        variant="primary"
        className="ml-auto h-8 shrink-0"
        onClick={() => applyAll(photo.id)}
        disabled={count < 2}
        title="Kadravimo tipą, formatą ir dpi pritaikyti visoms nuotraukoms"
      >
        <Copy className="h-4 w-4" /> Taikyti visoms
      </Btn>
    </div>
  );
}

/** Pagrindinis valdymo skydelis pasirinktai nuotraukai */
export function ControlPanel({ photo, variant }: { photo: Photo; variant: "bar" | "side" }) {
  const formats = useSettings((s) => s.formats);
  const edit = useStore((s) => s.edit);
  const rotate = useStore((s) => s.rotate);
  const rotateAll = useStore((s) => s.rotateAll);
  const applyAll = useStore((s) => s.applyAll);
  const remove = useStore((s) => s.remove);
  const downloadOne = useStore((s) => s.downloadOne);
  const count = useStore((s) => s.photos.length);
  const [confirm, setConfirm] = useState(false);
  const bar = variant === "bar";
  const noFormat = photo.mode === "free";

  return (
    <div className={cn(bar ? "flex flex-wrap items-end gap-x-5 gap-y-3" : "flex flex-col gap-4")}>
      <Field label="Kadravimo tipas">
        <Segmented<Mode>
          value={photo.mode}
          onChange={(v) => edit(photo.id, { mode: v })}
          options={MODE_OPTIONS}
          className={cn(!bar && "grid w-full grid-cols-2")}
          size="sm"
        />
      </Field>

      <Field label="Formatas" className={cn(bar && "max-w-full")}>
        <div className={cn("flex flex-wrap gap-1.5", noFormat && "opacity-40")}>
          {formats.map((f) => (
            <button
              key={f.id}
              type="button"
              disabled={noFormat}
              title={fmtSize(f.w, f.h)}
              onClick={() => edit(photo.id, { formatId: f.id })}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium ring-1 transition disabled:cursor-not-allowed",
                photo.formatId === f.id && !noFormat
                  ? "bg-sky-600 text-white ring-sky-500"
                  : "bg-zinc-800 text-zinc-200 ring-zinc-700 hover:bg-zinc-700"
              )}
            >
              {f.name}
            </button>
          ))}
          <button
            type="button"
            disabled={noFormat}
            onClick={() => edit(photo.id, { formatId: CUSTOM_ID })}
            className={cn(
              "rounded-md px-2.5 py-1 text-xs font-medium ring-1 transition disabled:cursor-not-allowed",
              photo.formatId === CUSTOM_ID && !noFormat
                ? "bg-sky-600 text-white ring-sky-500"
                : "bg-zinc-800 text-zinc-200 ring-zinc-700 hover:bg-zinc-700"
            )}
          >
            Pagal matmenis
          </button>
        </div>
        {photo.formatId === CUSTOM_ID && !noFormat && (
          <div className="mt-2">
            <CustomSize photo={photo} />
          </div>
        )}
        {noFormat && <p className="mt-1 text-[11px] text-zinc-500">Laisvas kadravimas – formatas nenaudojamas.</p>}
      </Field>

      {photo.mode === "real" && (
        <Field label="Real size">
          <div className="flex flex-wrap items-center gap-2">
            <DpiToggle photo={photo} />
            <RealFitToggle photo={photo} />
          </div>
          <p className="mt-1 text-[11px] text-zinc-500">Išsaugoma tiksliu formato dydžiu su pasirinktu dpi ir rėmeliu aplink nuotrauką.</p>
        </Field>
      )}

      <Field label="Pasukimas">
        <div className="flex flex-wrap items-center gap-1.5">
          <Btn className="h-8 px-2 text-xs" onClick={() => rotate(photo.id, -1)} title="Pasukti šią nuotrauką 90° į kairę">
            <RotateCcw className="h-3.5 w-3.5" /> 90°
          </Btn>
          <Btn className="h-8 px-2 text-xs" onClick={() => rotate(photo.id, 1)} title="Pasukti šią nuotrauką 90° į dešinę">
            <RotateCw className="h-3.5 w-3.5" /> 90°
          </Btn>
          <Btn
            className={cn("h-8 px-2 text-xs", photo.flip && "bg-sky-600 text-white ring-sky-500 hover:bg-sky-500")}
            disabled={noFormat}
            onClick={() => edit(photo.id, { flip: !photo.flip })}
            title="Apversti kadro orientaciją (stačias ↔ gulsčias)"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" /> Apversti kadrą
          </Btn>
        </div>
        {count > 1 && (
          <div className="mt-1.5 flex items-center gap-1.5 text-xs text-zinc-400">
            Visoms:
            <Btn className="h-7 px-2 text-xs" onClick={() => rotateAll(-1)} title="Pasukti visas 90° į kairę">
              <RotateCcw className="h-3 w-3" />
            </Btn>
            <Btn className="h-7 px-2 text-xs" onClick={() => rotateAll(1)} title="Pasukti visas 90° į dešinę">
              <RotateCw className="h-3 w-3" />
            </Btn>
          </div>
        )}
      </Field>

      <Field label="Kiekis gamybai">
        <div className="flex items-center gap-2">
          <QtyStepper photo={photo} />
          <span className="text-xs text-zinc-500">{photo.qty > 1 ? `failas: ${photo.qty}x - ${photo.name}` : "failo vardas nesikeičia"}</span>
        </div>
      </Field>

      <div className={cn("flex flex-wrap items-center gap-2", bar && "ml-auto")}>
        <Btn variant="primary" onClick={() => applyAll(photo.id)} disabled={count < 2} title="Kadravimo tipą, formatą ir dpi pritaikyti visoms nuotraukoms">
          <Copy className="h-4 w-4" /> Taikyti visoms
        </Btn>
        <Btn onClick={() => downloadOne(photo.id)} title="Atsisiųsti šią nuotrauką">
          <Download className="h-4 w-4" /> Atsisiųsti
        </Btn>
        <Btn
          variant={confirm ? "danger" : "default"}
          onClick={() => {
            if (confirm) {
              remove(photo.id);
              setConfirm(false);
            } else {
              setConfirm(true);
              setTimeout(() => setConfirm(false), 2500);
            }
          }}
        >
          <Trash2 className="h-4 w-4" /> {confirm ? "Patvirtinti" : "Ištrinti"}
        </Btn>
      </div>
    </div>
  );
}

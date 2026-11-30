import { useState } from "react";
import { Crop, Download, LayoutGrid, PanelBottom, Pencil, RotateCcw, RotateCw, Settings, Sparkles, Trash2, Upload } from "lucide-react";
import { useSettings } from "../settings";
import { useStore } from "../store";
import type { Layout, OutFmt } from "../types";
import { Btn, IconBtn, Segmented } from "./ui";

export function Toolbar({ onPick }: { onPick: () => void }) {
  const layout = useSettings((s) => s.layout);
  const outFmt = useSettings((s) => s.outFmt);
  const set = useSettings((s) => s.set);
  const count = useStore((s) => s.photos.length);
  const units = useStore((s) => s.photos.reduce((a, p) => a + p.qty, 0));
  const busy = useStore((s) => !!s.busy);
  const downloadZip = useStore((s) => s.downloadZip);
  const rotateAll = useStore((s) => s.rotateAll);
  const clear = useStore((s) => s.clear);
  const openSettings = useStore((s) => s.openSettings);
  const setRenameOpen = useStore((s) => s.setRenameOpen);
  const runAiAll = useStore((s) => s.runAiAll);
  const [confirm, setConfirm] = useState(false);

  return (
    <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-zinc-800 bg-zinc-900 px-3 py-2">
      <div className="mr-2 flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-sky-500 to-indigo-600 text-white">
          <Crop className="h-4 w-4" />
        </span>
        <div className="leading-tight">
          <h1 className="text-sm font-bold text-white">Foto kadravimas</h1>
          <p className="text-[11px] text-zinc-500">{count ? `${count} nuotr. · ${units} vnt.` : "kadravimas · kokybė · konvertavimas"}</p>
        </div>
      </div>

      <Btn variant="primary" onClick={onPick}>
        <Upload className="h-4 w-4" /> Įkelti nuotraukas
      </Btn>

      {count > 0 && (
        <>
          <Btn onClick={() => setRenameOpen(true)} title="Pervadinti visas nuotraukas: pavadinimas 0001, 0002…">
            <Pencil className="h-4 w-4" /> Pervadinti
          </Btn>
          <div className="flex items-center rounded-lg bg-zinc-800 ring-1 ring-zinc-700">
            <IconBtn title="Pasukti VISAS nuotraukas 90° į kairę" onClick={() => rotateAll(-1)}>
              <RotateCcw className="h-4 w-4" />
            </IconBtn>
            <span className="text-[11px] text-zinc-500">visos</span>
            <IconBtn title="Pasukti VISAS nuotraukas 90° į dešinę" onClick={() => rotateAll(1)}>
              <RotateCw className="h-4 w-4" />
            </IconBtn>
          </div>
          <Btn onClick={() => runAiAll()} disabled={busy} title="AI patikra visoms nuotraukoms">
            <Sparkles className="h-4 w-4" /> AI patikra
          </Btn>
        </>
      )}

      <div className="ml-auto flex flex-wrap items-center gap-2">
        <Segmented<Layout>
          size="sm"
          value={layout}
          onChange={(v) => set({ layout: v })}
          options={[
            {
              value: "grid",
              label: (
                <span className="inline-flex items-center gap-1">
                  <LayoutGrid className="h-3.5 w-3.5" /> Tinklelis
                </span>
              ),
              title: "Miniatiūrų tinklelis (kaip Printbox)",
            },
            {
              value: "film",
              label: (
                <span className="inline-flex items-center gap-1">
                  <PanelBottom className="h-3.5 w-3.5" /> Didelis langas
                </span>
              ),
              title: "Didelis langas ir nuotraukų juosta (kaip Lightroom)",
            },
          ]}
        />
        <Segmented<OutFmt>
          size="sm"
          value={outFmt}
          onChange={(v) => set({ outFmt: v })}
          options={[
            { value: "jpg", label: "JPG", title: "Išsaugoti JPG (aukščiausia kokybė)" },
            { value: "tif", label: "TIF", title: "Išsaugoti TIF 8 bit" },
          ]}
        />
        <Btn variant="primary" disabled={!count || busy} onClick={() => downloadZip()} title="Atsisiųsti visas nuotraukas ZIP formatu">
          <Download className="h-4 w-4" /> Atsisiųsti ZIP
        </Btn>
        {count > 0 && (
          <Btn
            variant={confirm ? "danger" : "ghost"}
            className="px-2"
            title="Išvalyti visas nuotraukas"
            onClick={() => {
              if (confirm) {
                clear();
                setConfirm(false);
              } else {
                setConfirm(true);
                setTimeout(() => setConfirm(false), 2500);
              }
            }}
          >
            <Trash2 className="h-4 w-4" />
            {confirm && "Išvalyti viską?"}
          </Btn>
        )}
        <IconBtn title="Nustatymai" onClick={() => openSettings()} className="h-9 w-9">
          <Settings className="h-5 w-5" />
        </IconBtn>
      </div>
    </header>
  );
}

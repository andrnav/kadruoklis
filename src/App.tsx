import { useRef } from "react";
import { FileImage, FileText, Gauge, Layers, Upload } from "lucide-react";
import { ACCEPT } from "./lib/loaders";
import { useSettings } from "./settings";
import { useStore } from "./store";
import { Toolbar } from "./components/Toolbar";
import { EditorModal, FilmView, GridView } from "./components/Views";
import { BusyBar, DropOverlay, RenameDialog, Toasts } from "./components/Overlays";
import { SettingsDialog } from "./components/SettingsDialog";

function EmptyState({ onPick }: { onPick: () => void }) {
  const tips = [
    { icon: <FileImage className="h-5 w-5" />, t: "JPG, PNG, TIFF, HEIC, WebP", d: "Originalai nesumažinami – kokybė išlieka." },
    { icon: <FileText className="h-5 w-5" />, t: "PDF su daug puslapių", d: "Kiekvienas puslapis tampa atskira nuotrauka, išsaugant įterptų vaizdų raišką." },
    { icon: <Layers className="h-5 w-5" />, t: "4 kadravimo tipai", d: "Laisvas, Kadruoti, Įtalpinti ir Real size (320 / 300 dpi su rėmeliu)." },
    { icon: <Gauge className="h-5 w-5" />, t: "Kokybės vertinimas", d: "dpi pagal Noritsu / Mimaki, ryškumas, triukšmas, ekspozicija ir AI patikra." },
  ];
  return (
    <div className="flex flex-1 items-center justify-center overflow-y-auto p-6">
      <div className="w-full max-w-3xl">
        <button
          type="button"
          onClick={onPick}
          className="group flex w-full flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-zinc-700 bg-zinc-900/50 px-6 py-14 text-center transition hover:border-sky-500 hover:bg-sky-500/5"
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-sky-600/20 text-sky-400 transition group-hover:scale-105">
            <Upload className="h-8 w-8" />
          </span>
          <span className="text-xl font-semibold text-white">Įkelkite nuotraukas kadruokliui</span>
          <span className="text-sm text-zinc-400">Spauskite čia arba numeskite failus (ar įklijuokite Ctrl+V) bet kurioje puslapio vietoje</span>
        </button>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {tips.map((t) => (
            <div key={t.t} className="flex gap-3 rounded-xl bg-zinc-900 p-4 ring-1 ring-zinc-800">
              <span className="mt-0.5 text-sky-400">{t.icon}</span>
              <div>
                <p className="text-sm font-semibold text-zinc-100">{t.t}</p>
                <p className="text-xs text-zinc-400">{t.d}</p>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-5 text-center text-xs text-zinc-500">
          Nuotraukos apdorojamos tik jūsų naršyklėje ir išlieka iki puslapio perkrovimo. Nustatymai bei formatai saugomi ilgalaikėje naršyklės atmintyje.
        </p>
      </div>
    </div>
  );
}

export default function App() {
  const input = useRef<HTMLInputElement>(null);
  const addFiles = useStore((s) => s.addFiles);
  const hasPhotos = useStore((s) => s.photos.length > 0);
  const layout = useSettings((s) => s.layout);
  const modalId = useStore((s) => s.modalId);
  const pick = () => input.current?.click();

  return (
    <div className="flex h-screen min-h-0 flex-col bg-zinc-950 text-zinc-100 antialiased">
      <Toolbar onPick={pick} />
      {!hasPhotos ? (
        <EmptyState onPick={pick} />
      ) : layout === "grid" ? (
        <GridView />
      ) : (
        <FilmView />
      )}
      {layout === "grid" && modalId && <EditorModal />}

      <input
        ref={input}
        type="file"
        multiple
        accept={ACCEPT}
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) addFiles(files);
        }}
      />
      <DropOverlay />
      <BusyBar />
      <Toasts />
      <SettingsDialog />
      <RenameDialog />
    </div>
  );
}

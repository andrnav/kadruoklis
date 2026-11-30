import { useEffect, useState } from "react";
import { CheckCircle2, Info, Loader2, TriangleAlert, UploadCloud } from "lucide-react";
import { useStore } from "../store";
import { Btn, Modal, inputCls } from "./ui";
import { cn } from "../utils/cn";

export function DropOverlay() {
  const addFiles = useStore((s) => s.addFiles);
  const [active, setActive] = useState(false);

  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth++;
      setActive(true);
    };
    const over = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    };
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setActive(false);
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setActive(false);
      const files = Array.from(e.dataTransfer?.files ?? []);
      if (files.length) addFiles(files);
    };
    const paste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []);
      if (files.length) {
        e.preventDefault();
        addFiles(files);
      }
    };
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (useStore.getState().photos.length > 0) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    window.addEventListener("paste", paste);
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
      window.removeEventListener("paste", paste);
      window.removeEventListener("beforeunload", beforeUnload);
    };
  }, [addFiles]);

  if (!active) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center bg-sky-950/80 backdrop-blur-sm">
      <div className="flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-sky-400 px-16 py-12 text-sky-100">
        <UploadCloud className="h-14 w-14" />
        <p className="text-xl font-semibold">Paleiskite failus čia</p>
        <p className="text-sm text-sky-200/80">Nuotraukos bus pridėtos eilės gale</p>
      </div>
    </div>
  );
}

export function BusyBar() {
  const busy = useStore((s) => s.busy);
  if (!busy) return null;
  const pct = busy.total ? Math.min(100, ((busy.done + 0.4) / busy.total) * 100) : 0;
  return (
    <div className="fixed bottom-4 right-4 z-[60] w-80 rounded-xl bg-zinc-900 p-3 shadow-2xl ring-1 ring-zinc-700">
      <div className="mb-2 flex items-center gap-2 text-sm text-zinc-100">
        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-sky-400" />
        <span className="min-w-0 flex-1 truncate" title={busy.label}>
          {busy.label}
        </span>
        <span className="text-xs tabular-nums text-zinc-400">
          {Math.min(busy.done + 1, busy.total)}/{busy.total}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded bg-zinc-800">
        <div className="h-full bg-sky-500 transition-all" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function Toasts() {
  const toasts = useStore((s) => s.toasts);
  return (
    <div className="pointer-events-none fixed bottom-4 left-1/2 z-[80] flex w-[min(92vw,34rem)] -translate-x-1/2 flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cn(
            "pointer-events-auto flex items-start gap-2 rounded-lg px-3 py-2 text-sm shadow-xl ring-1",
            t.kind === "error" ? "bg-red-950 text-red-100 ring-red-700" : t.kind === "ok" ? "bg-emerald-950 text-emerald-100 ring-emerald-700" : "bg-zinc-800 text-zinc-100 ring-zinc-600"
          )}
        >
          {t.kind === "error" ? <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> : t.kind === "ok" ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <Info className="mt-0.5 h-4 w-4 shrink-0" />}
          <span className="min-w-0 break-words">{t.msg}</span>
        </div>
      ))}
    </div>
  );
}

export function RenameDialog() {
  const open = useStore((s) => s.renameOpen);
  const setOpen = useStore((s) => s.setRenameOpen);
  const rename = useStore((s) => s.rename);
  const photos = useStore((s) => s.photos);
  const [text, setText] = useState("");
  const [start, setStart] = useState(1);
  const t = text.trim();
  const sample = (i: number) => `${t || "pavadinimas"} ${String(start + i).padStart(4, "0")}`;
  return (
    <Modal open={open} onClose={() => setOpen(false)} title="Pervadinti visas nuotraukas">
      <div className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-400">Pavadinimas</label>
          <input autoFocus className={cn(inputCls, "h-10 w-full")} value={text} onChange={(e) => setText(e.target.value)} placeholder="pvz. Vestuvės" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-400">Numeruoti nuo</label>
          <input type="number" min={0} className={cn(inputCls, "h-10 w-32")} value={start} onChange={(e) => setStart(Math.max(0, parseInt(e.target.value) || 0))} />
        </div>
        <div className="rounded-lg bg-zinc-800/70 p-3 text-sm text-zinc-300">
          <p className="mb-1 text-xs text-zinc-500">Pavyzdys ({photos.length} nuotr.):</p>
          {photos.slice(0, 3).map((p, i) => (
            <p key={p.id} className="truncate">
              <span className="text-zinc-500">{p.name}</span> → <b>{sample(i)}</b>
            </p>
          ))}
          {photos.length > 3 && <p className="text-zinc-500">…</p>}
        </div>
        <div className="flex justify-end gap-2">
          <Btn variant="ghost" onClick={() => setOpen(false)}>
            Atšaukti
          </Btn>
          <Btn
            variant="primary"
            disabled={!t || !photos.length}
            onClick={() => {
              rename(t, start);
              setOpen(false);
            }}
          >
            Pervadinti
          </Btn>
        </div>
      </div>
    </Modal>
  );
}

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, FolderOpen, HardDrive, LayoutGrid, Loader2, PanelBottom, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useSettings } from "../settings";
import { useStore } from "../store";
import { CUSTOM_ID, fmtSize } from "../lib/geometry";
import { PRINTER_NAMES } from "../lib/quality";
import type { PrinterId, Tier } from "../lib/quality";
import {
  clearBrowserModelCache,
  dirPermission,
  diskInfo,
  diskSupported,
  forgetDir,
  getDirHandle,
  loadModel,
  pickDir,
  unloadModel,
  useAi,
} from "../lib/ai";
import type { Dpi, Mode, OutFmt } from "../types";
import { cn } from "../utils/cn";
import { Btn, Field, IconBtn, Modal, Segmented, inputCls } from "./ui";
import { MODE_OPTIONS } from "./controls";

const TABS = [
  { id: "general", label: "Bendra" },
  { id: "formats", label: "Formatai" },
  { id: "quality", label: "Kokybės normos" },
  { id: "ai", label: "AI modelis" },
];

export function SettingsDialog() {
  const open = useStore((s) => s.settingsOpen);
  const tab = useStore((s) => s.settingsTab);
  const close = useStore((s) => s.closeSettings);
  const openSettings = useStore((s) => s.openSettings);
  return (
    <Modal open={open} onClose={close} title="Nustatymai" wide>
      <div className="mb-4 flex flex-wrap gap-1 border-b border-zinc-800 pb-3">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => openSettings(t.id)}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm font-medium transition",
              tab === t.id ? "bg-sky-600 text-white" : "text-zinc-300 hover:bg-zinc-800"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === "general" && <GeneralTab />}
      {tab === "formats" && <FormatsTab />}
      {tab === "quality" && <QualityTab />}
      {tab === "ai" && <AiTab />}
      <p className="mt-5 text-[11px] text-zinc-500">Nustatymai saugomi šioje naršyklėje (localStorage) ir išlieka kitą dieną. Nuotraukos saugomos tik šios sesijos metu.</p>
    </Modal>
  );
}

function GeneralTab() {
  const s = useSettings();
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Field label="Puslapio išdėstymas" className="md:col-span-2">
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            { id: "grid" as const, icon: <LayoutGrid className="h-6 w-6" />, title: "Tinklelis (kaip Printbox)", text: "Miniatiūrų tinklelis – kiekvieną nuotrauką galima kadruoti tiesiog ant jos. Dvigubas paspaudimas atidaro didelį langą." },
            { id: "film" as const, icon: <PanelBottom className="h-6 w-6" />, title: "Didelis langas + juosta (kaip Lightroom)", text: "Didelis redagavimo langas ir nuotraukų eilė apačioje su matomais pakeitimais miniatiūrose." },
          ].map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => s.set({ layout: l.id })}
              className={cn(
                "flex gap-3 rounded-xl p-3 text-left ring-1 transition",
                s.layout === l.id ? "bg-sky-600/15 ring-2 ring-sky-500" : "bg-zinc-800/60 ring-zinc-700 hover:bg-zinc-800"
              )}
            >
              <span className="text-sky-400">{l.icon}</span>
              <span>
                <span className="block text-sm font-semibold text-white">{l.title}</span>
                <span className="block text-xs text-zinc-400">{l.text}</span>
              </span>
            </button>
          ))}
        </div>
      </Field>

      <Field label="Išsaugojimo formatas">
        <Segmented<OutFmt>
          value={s.outFmt}
          onChange={(v) => s.set({ outFmt: v })}
          options={[
            { value: "jpg", label: "JPG" },
            { value: "tif", label: "TIF (8 bit)" },
          ]}
        />
        {s.outFmt === "jpg" && (
          <div className="mt-3">
            <div className="mb-1 flex justify-between text-xs text-zinc-400">
              <span>JPG kokybė</span>
              <b className="text-zinc-100">{Math.round(s.jpgQuality * 100)}%</b>
            </div>
            <input
              type="range"
              min={0.8}
              max={1}
              step={0.01}
              value={s.jpgQuality}
              onChange={(e) => s.set({ jpgQuality: parseFloat(e.target.value) })}
              className="w-full accent-sky-500"
            />
            <p className="mt-1 text-[11px] text-zinc-500">98% – praktiškai be nuostolių; 100% – didžiausias failas. Spalvų subdiskretizavimas išjungiamas ≥90%.</p>
          </div>
        )}
      </Field>

      <Field label="Numatytieji nustatymai naujoms nuotraukoms">
        <div className="flex flex-wrap items-center gap-2">
          <select className={inputCls} value={s.defMode} onChange={(e) => s.set({ defMode: e.target.value as Mode })}>
            {MODE_OPTIONS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
          <select className={inputCls} value={s.defFormatId} onChange={(e) => s.set({ defFormatId: e.target.value })}>
            {s.formats.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          <Segmented<Dpi>
            size="sm"
            value={s.defDpi}
            onChange={(v) => s.set({ defDpi: v })}
            options={[
              { value: 320, label: "320" },
              { value: 300, label: "300" },
            ]}
          />
        </div>
      </Field>

      <Field label="Real size rėmelis (outline)">
        <div className="flex flex-wrap items-center gap-3 text-sm text-zinc-200">
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" checked={s.strokeOn} onChange={(e) => s.set({ strokeOn: e.target.checked })} className="accent-sky-500" />
            Dėti rėmelį
          </label>
          <label className="inline-flex items-center gap-2">
            storis
            <input
              type="number"
              min={0.05}
              step={0.05}
              value={s.strokeMm}
              onChange={(e) => s.set({ strokeMm: Math.max(0.05, parseFloat(e.target.value) || 0.3) })}
              className={cn(inputCls, "w-20")}
            />
            mm
          </label>
          <label className="inline-flex items-center gap-2">
            spalva
            <input type="color" value={s.strokeColor} onChange={(e) => s.set({ strokeColor: e.target.value })} className="h-8 w-10 cursor-pointer rounded bg-transparent" />
          </label>
        </div>
        <p className="mt-1 text-[11px] text-zinc-500">Rėmelis piešiamas nuotraukos viduje, tik „Real size“ režime.</p>
      </Field>

      <Field label="Didelio lango numatytasis vaizdas">
        <Segmented<"overlay" | "frame">
          value={s.editorView}
          onChange={(v) => s.set({ editorView: v })}
          options={[
            { value: "overlay", label: "Pilna nuotrauka" },
            { value: "frame", label: "Rėmelis" },
          ]}
        />
      </Field>
    </div>
  );
}

function NumInput({ value, onChange, className, step = 0.1 }: { value: number; onChange: (v: number) => void; className?: string; step?: number }) {
  return (
    <input
      type="number"
      min={0}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value) || 0)}
      className={cn(inputCls, "w-20", className)}
    />
  );
}

function FormatsTab() {
  const formats = useSettings((s) => s.formats);
  const { updateFormat, removeFormat, moveFormat, addFormat, resetFormats } = useSettings.getState();
  const [name, setName] = useState("");
  const [w, setW] = useState(20);
  const [h, setH] = useState(30);
  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-400">
        Čia galite pridėti savo formatus, pakeisti jų eiliškumą (rodomi kadravimo skydelyje tokia pat tvarka) arba pašalinti nereikalingus. Matmenys centimetrais. Orientacija pritaikoma
        automatiškai pagal nuotrauką.
      </p>
      <ul className="space-y-1.5">
        {formats.map((f, i) => (
          <li key={f.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-zinc-800/60 p-2">
            <input className={cn(inputCls, "w-40")} value={f.name} onChange={(e) => updateFormat(f.id, { name: e.target.value })} />
            <NumInput value={f.w} onChange={(v) => updateFormat(f.id, { w: v })} />
            <span className="text-zinc-500">×</span>
            <NumInput value={f.h} onChange={(v) => updateFormat(f.id, { h: v })} />
            <span className="text-xs text-zinc-500">cm</span>
            <div className="ml-auto flex">
              <IconBtn title="Aukštyn" disabled={i === 0} onClick={() => moveFormat(f.id, -1)}>
                <ArrowUp className="h-4 w-4" />
              </IconBtn>
              <IconBtn title="Žemyn" disabled={i === formats.length - 1} onClick={() => moveFormat(f.id, 1)}>
                <ArrowDown className="h-4 w-4" />
              </IconBtn>
              <IconBtn title="Ištrinti formatą" className="hover:bg-red-600" onClick={() => removeFormat(f.id)}>
                <Trash2 className="h-4 w-4" />
              </IconBtn>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-zinc-700 p-2">
        <input className={cn(inputCls, "w-40")} placeholder="Pavadinimas" value={name} onChange={(e) => setName(e.target.value)} />
        <NumInput value={w} onChange={setW} />
        <span className="text-zinc-500">×</span>
        <NumInput value={h} onChange={setH} />
        <span className="text-xs text-zinc-500">cm</span>
        <Btn
          variant="primary"
          className="ml-auto h-8"
          disabled={!(w > 0 && h > 0)}
          onClick={() => {
            addFormat(name.trim() || fmtSize(w, h), w, h);
            setName("");
          }}
        >
          <Plus className="h-4 w-4" /> Pridėti
        </Btn>
      </div>
      <Btn variant="ghost" onClick={resetFormats}>
        <RefreshCw className="h-4 w-4" /> Atstatyti numatytuosius formatus
      </Btn>
      <p className="text-[11px] text-zinc-500">„Pagal matmenis“ ({CUSTOM_ID}) visada pasiekiamas kadravimo skydelyje, o ten įvestą dydį galima išsaugoti čia vienu paspaudimu.</p>
    </div>
  );
}

function TierTable({ printer }: { printer: PrinterId }) {
  const profiles = useSettings((s) => s.profiles);
  const set = useSettings((s) => s.set);
  const rows = profiles[printer];
  const update = (i: number, p: Partial<Tier>) => {
    const next = rows.map((r, j) => (j === i ? { ...r, ...p } : r));
    set({ profiles: { ...profiles, [printer]: next } });
  };
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead className="text-zinc-400">
          <tr>
            <th className="py-1 pr-2 font-medium">Ilgesnė kraštinė iki (cm)</th>
            <th className="px-1 font-medium text-emerald-300">Puiki ≥</th>
            <th className="px-1 font-medium text-lime-300">Gera ≥</th>
            <th className="px-1 font-medium text-amber-300">Priimtina ≥</th>
            <th className="px-1 font-medium text-orange-300">Žema ≥</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td className="py-1 pr-2">
                <NumInput value={r.maxLong} step={1} onChange={(v) => update(i, { maxLong: v })} />
              </td>
              {(["ideal", "good", "ok", "low"] as const).map((k) => (
                <td key={k} className="px-1">
                  <NumInput value={r[k]} step={5} className="w-16" onChange={(v) => update(i, { [k]: v })} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function QualityTab() {
  const thr = useSettings((s) => s.noritsuMaxCm);
  const set = useSettings((s) => s.set);
  const reset = useSettings((s) => s.resetProfiles);
  return (
    <div className="space-y-5">
      <p className="text-sm text-zinc-400">
        Efektyvi raiška (dpi) = kadro pikseliai ÷ formato plotis colliais. Vertinimas priklauso nuo spausdintuvo ir formato dydžio – didesnius atspaudus žiūrima iš toliau, todėl
        užtenka mažesnės raiškos. Noritsu QSS-3701HD natyviai spausdina 320 dpi (HD režimu iki 640 dpi), Mimaki JV100-160 spausdina 360–1200 dpi, bet vaizdui paprastai pakanka 100–200 dpi.
      </p>
      <Field label="Spausdintuvo pasirinkimas pagal plotį">
        <div className="flex items-center gap-2 text-sm text-zinc-200">
          Iki
          <NumInput value={thr} step={0.5} onChange={(v) => set({ noritsuMaxCm: v || 30.5 })} />
          cm pločio (trumpesnė kraštinė) – Noritsu, daugiau – Mimaki
        </div>
      </Field>
      {(["noritsu", "mimaki"] as PrinterId[]).map((p) => (
        <Field key={p} label={PRINTER_NAMES[p]}>
          <TierTable printer={p} />
        </Field>
      ))}
      <Btn variant="ghost" onClick={reset}>
        <RefreshCw className="h-4 w-4" /> Atstatyti numatytąsias normas
      </Btn>
    </div>
  );
}

function AiTab() {
  const ai = useSettings((s) => s.ai);
  const setAi = useSettings((s) => s.setAi);
  const st = useAi();
  const notify = useStore((s) => s.notify);
  const [info, setInfo] = useState<{ n: number; bytes: number } | null>(null);
  const [perm, setPerm] = useState<boolean | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (ai.storage !== "disk") {
        setInfo(null);
        setPerm(null);
        return;
      }
      const h = await getDirHandle();
      if (!h) {
        if (alive) setPerm(null);
        return;
      }
      const ok = await dirPermission(h, false);
      if (alive) setPerm(ok);
      const i = await diskInfo();
      if (alive) setInfo(i);
    })();
    return () => {
      alive = false;
    };
  }, [ai.storage, ai.dirName, tick, st.status]);

  const busy = st.status === "loading";
  return (
    <div className="space-y-5">
      <p className="text-sm text-zinc-400">
        AI patikra naudoja <b className="text-zinc-200">CLIP</b> modelį, veikiantį pačioje naršyklėje (nuotraukos niekur nesiunčiamos). Modelio failus galima atsisiųsti vieną kartą ir
        saugoti naršyklės talpykloje arba savo disko aplanke – kitą kartą jie bus užkrauti be papildomo siuntimosi. Modelio ir AI bibliotekos pirmam atsisiuntimui reikalingas internetas.
      </p>

      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Modelis (Hugging Face ID)">
          <input className={cn(inputCls, "w-full")} value={ai.modelId} onChange={(e) => setAi({ modelId: e.target.value.trim() })} />
          <p className="mt-1 text-[11px] text-zinc-500">Numatytasis: Xenova/clip-vit-base-patch32 (~90–150 MB). Taip pat tinka Xenova/clip-vit-base-patch16.</p>
        </Field>
        <Field label="Tikslumas / dydis">
          <Segmented<"q8" | "fp16" | "fp32">
            size="sm"
            value={ai.dtype}
            onChange={(v) => setAi({ dtype: v })}
            options={[
              { value: "q8", label: "q8 (mažiausias)" },
              { value: "fp16", label: "fp16" },
              { value: "fp32", label: "fp32 (didžiausias)" },
            ]}
          />
        </Field>
      </div>

      <Field label="Kur saugoti modelio failus">
        <div className="space-y-3">
          <Segmented<"browser" | "disk">
            value={ai.storage}
            onChange={(v) => setAi({ storage: v })}
            options={[
              { value: "browser", label: "Naršyklės talpykla" },
              { value: "disk", label: "Aplankas diske" },
            ]}
          />
          {ai.storage === "disk" && (
            <div className="rounded-xl bg-zinc-800/60 p-3 text-sm">
              {!diskSupported() ? (
                <p className="text-amber-300">Ši naršyklė nepalaiko aplanko pasirinkimo (naudokite Chrome arba Edge). Bus naudojama naršyklės talpykla.</p>
              ) : (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <HardDrive className="h-4 w-4 text-sky-400" />
                    {ai.dirName ? (
                      <span className="text-zinc-200">
                        Aplankas: <b>{ai.dirName}</b>
                        {info && (
                          <span className="ml-2 text-xs text-zinc-400">
                            {info.n} failų · {(info.bytes / 1048576).toFixed(0)} MB
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="text-zinc-400">Aplankas nepasirinktas</span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Btn
                      onClick={async () => {
                        try {
                          await pickDir();
                          setTick((t) => t + 1);
                          notify("Aplankas išsaugotas – prisimenamas kitam kartui", "ok");
                        } catch {
                          /* atšaukta */
                        }
                      }}
                    >
                      <FolderOpen className="h-4 w-4" /> {ai.dirName ? "Pakeisti aplanką…" : "Pasirinkti aplanką…"}
                    </Btn>
                    {ai.dirName && perm === false && (
                      <Btn
                        variant="primary"
                        onClick={async () => {
                          const h = await getDirHandle();
                          if (h) await dirPermission(h, true);
                          setTick((t) => t + 1);
                        }}
                      >
                        Suteikti prieigą
                      </Btn>
                    )}
                    {ai.dirName && (
                      <Btn
                        variant="ghost"
                        onClick={async () => {
                          await forgetDir();
                          setTick((t) => t + 1);
                        }}
                      >
                        Pamiršti aplanką
                      </Btn>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-500">
                    Aplanko nuoroda saugoma šios naršyklės duomenyse. Po naršyklės perkrovimo gali reikėti vieną kartą patvirtinti prieigą („Suteikti prieigą“).
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </Field>

      <div className="rounded-xl bg-zinc-800/60 p-3">
        <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-zinc-400">Būsena:</span>
          <b
            className={cn(
              st.status === "ready" ? "text-emerald-300" : st.status === "error" ? "text-red-300" : st.status === "loading" ? "text-sky-300" : "text-zinc-200"
            )}
          >
            {st.status === "ready" ? "paruoštas" : st.status === "loading" ? "kraunamas…" : st.status === "error" ? "klaida" : "neįkeltas"}
          </b>
          {ai.downloadedAt && <span className="text-xs text-zinc-500">paskutinį kartą įkeltas {new Date(ai.downloadedAt).toLocaleString("lt-LT")}</span>}
        </div>
        {(busy || st.status === "error") && (
          <div className="mb-2 space-y-1">
            {busy && (
              <div className="h-2 overflow-hidden rounded bg-zinc-900">
                <div className="h-full bg-sky-500 transition-all" style={{ width: `${Math.max(3, st.progress * 100)}%` }} />
              </div>
            )}
            <p className={cn("text-xs", st.status === "error" ? "text-red-300" : "text-zinc-400")}>{st.message}</p>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Btn
            variant="primary"
            disabled={busy}
            onClick={() => {
              loadModel().then(
                () => notify("AI modelis paruoštas", "ok"),
                () => {}
              );
            }}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {ai.downloadedAt ? "Užkrauti modelį" : "Atsisiųsti ir užkrauti modelį"}
          </Btn>
          {st.status === "ready" && (
            <Btn variant="ghost" onClick={unloadModel}>
              Išlaisvinti atmintį
            </Btn>
          )}
          {ai.storage === "browser" && (
            <Btn
              variant="ghost"
              onClick={async () => {
                await clearBrowserModelCache();
                notify("Naršyklės modelių talpykla išvalyta");
              }}
            >
              Išvalyti talpyklą
            </Btn>
          )}
        </div>
      </div>
    </div>
  );
}

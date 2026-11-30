import { useMemo } from "react";
import { Cpu, Loader2, Sparkles } from "lucide-react";
import type { Photo } from "../types";
import { useSettings } from "../settings";
import { useStore } from "../store";
import { useAi } from "../lib/ai";
import { areaInfo, cropPx, effectiveDpi, frameCm, isFit, maxRect, rotSize } from "../lib/geometry";
import { LEVEL_META, PRINTER_NAMES, evaluate, findings } from "../lib/quality";
import type { Level, QualityInfo } from "../lib/quality";
import { cn } from "../utils/cn";
import { Btn } from "./ui";

export function usePhotoQuality(photo: Photo): (QualityInfo & { fd: { w: number; h: number } }) | null {
  const formats = useSettings((s) => s.formats);
  const profiles = useSettings((s) => s.profiles);
  const thr = useSettings((s) => s.noritsuMaxCm);
  return useMemo(() => {
    const fd = frameCm(photo, formats);
    const dpi = effectiveDpi(photo, formats);
    if (!fd || dpi == null) return null;
    return { ...evaluate(dpi, fd.w, fd.h, profiles, thr), fd };
  }, [photo, formats, profiles, thr]);
}

export function LevelBadge({ level, children, title, className }: { level: Level; children: React.ReactNode; title?: string; className?: string }) {
  const m = LEVEL_META[level];
  return (
    <span
      title={title}
      className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-semibold ring-1", m.bg, m.text, m.ring, className)}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", m.dot)} />
      {children}
    </span>
  );
}

export function QualityBadge({ photo }: { photo: Photo }) {
  const q = usePhotoQuality(photo);
  if (!q) {
    const c = cropPx(photo);
    return (
      <span className="inline-flex items-center rounded-md bg-zinc-800 px-1.5 py-0.5 text-[11px] font-medium text-zinc-300 ring-1 ring-zinc-700">
        {photo.mode === "free" ? `${c.w}×${c.h} px` : "Pasirinkite formatą"}
      </span>
    );
  }
  const m = LEVEL_META[q.level];
  return (
    <LevelBadge
      level={q.level}
      title={`${PRINTER_NAMES[q.printer]}\nEfektyvi raiška: ${Math.round(q.dpi)} dpi\nIdealu nuo ${q.tier.ideal} dpi\n${m.hint}`}
    >
      {Math.round(q.dpi)} dpi · {m.label}
    </LevelBadge>
  );
}

export function QualityDot({ photo }: { photo: Photo }) {
  const q = usePhotoQuality(photo);
  return <span className={cn("inline-block h-2 w-2 shrink-0 rounded-full", q ? LEVEL_META[q.level].dot : "bg-zinc-600")} />;
}

function Hist({ hist }: { hist: number[] }) {
  const max = Math.max(...hist.map((v) => Math.sqrt(v)), 0.0001);
  return (
    <svg viewBox="0 0 64 24" preserveAspectRatio="none" className="h-12 w-full rounded bg-zinc-950 ring-1 ring-zinc-800">
      {hist.map((v, i) => (
        <rect key={i} x={i} y={24 - (Math.sqrt(v) / max) * 23} width={0.85} height={(Math.sqrt(v) / max) * 23} fill="#94a3b8" />
      ))}
    </svg>
  );
}

const sevDot = { good: "bg-emerald-400", warn: "bg-amber-400", bad: "bg-red-500" } as const;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl bg-zinc-900/70 p-3 ring-1 ring-zinc-800">
      <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">{title}</h3>
      {children}
    </section>
  );
}

export function QualityPanel({ photo }: { photo: Photo }) {
  const formats = useSettings((s) => s.formats);
  const profiles = useSettings((s) => s.profiles);
  const thr = useSettings((s) => s.noritsuMaxCm);
  const q = usePhotoQuality(photo);
  const area = areaInfo(photo, formats);
  const crop = cropPx(photo);
  const { w: rw, h: rh } = rotSize(photo);
  const a = photo.analysis;
  const items = a ? findings(a) : [];
  const runAi = useStore((s) => s.runAi);
  const openSettings = useStore((s) => s.openSettings);
  const ai = useAi();
  const aiBusy = ai.status === "loading";

  const table = useMemo(
    () =>
      formats.map((f) => {
        const long = Math.max(f.w, f.h);
        const short = Math.min(f.w, f.h);
        const landscape = rw >= rh;
        const fw = landscape ? long : short;
        const fh = landscape ? short : long;
        const m = maxRect(rw, rh, fw / fh);
        const dpi = (m.w * rw) / (fw / 2.54);
        return { f, dpi, q: evaluate(dpi, fw, fh, profiles, thr) };
      }),
    [formats, rw, rh, profiles, thr]
  );

  return (
    <div className="flex flex-col gap-3">
      <Section title="Tinkamumas spausdinti">
        {q ? (
          <div className="space-y-2">
            <div className="flex items-baseline justify-between">
              <div>
                <span className={cn("text-3xl font-bold tabular-nums", LEVEL_META[q.level].text)}>{Math.round(q.dpi)}</span>
                <span className="ml-1 text-sm text-zinc-400">dpi</span>
              </div>
              <LevelBadge level={q.level} className="text-xs">
                {LEVEL_META[q.level].label}
              </LevelBadge>
            </div>
            <p className="text-xs text-zinc-400">{LEVEL_META[q.level].hint}</p>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
              <dt className="text-zinc-500">Spausdintuvas</dt>
              <dd className="text-right text-zinc-200">{q.printer === "noritsu" ? "Noritsu QSS-3701HD" : "Mimaki JV100-160"}</dd>
              <dt className="text-zinc-500">Formatas</dt>
              <dd className="text-right text-zinc-200">
                {+q.fd.w.toFixed(1)}×{+q.fd.h.toFixed(1)} cm
              </dd>
              <dt className="text-zinc-500">Rekomenduojama</dt>
              <dd className="text-right text-zinc-200">
                ≥ {q.tier.ideal} (min. {q.tier.ok}) dpi
              </dd>
              <dt className="text-zinc-500">{isFit(photo) ? "Nuotrauka" : "Kadro pikseliai"}</dt>
              <dd className="text-right text-zinc-200">{isFit(photo) ? `${rw}×${rh}` : `${crop.w}×${crop.h}`} px</dd>
              {area.cutPct > 0.5 && (
                <>
                  <dt className="text-zinc-500">Nukertama</dt>
                  <dd className="text-right text-zinc-200">{area.cutPct.toFixed(0)} %</dd>
                </>
              )}
              {area.padPct > 0.5 && (
                <>
                  <dt className="text-zinc-500">Balti kraštai</dt>
                  <dd className="text-right text-zinc-200">{area.padPct.toFixed(0)} %</dd>
                </>
              )}
              {photo.mode === "real" && (
                <>
                  <dt className="text-zinc-500">Išsaugoma</dt>
                  <dd className="text-right text-zinc-200">
                    {Math.round((q.fd.w / 2.54) * photo.dpi)}×{Math.round((q.fd.h / 2.54) * photo.dpi)} px · {photo.dpi} dpi
                  </dd>
                </>
              )}
            </dl>
            {photo.mode === "real" && q.dpi < photo.dpi * 0.9 && (
              <p className="rounded-md bg-amber-500/10 p-2 text-xs text-amber-300">
                Šaltinio raiška ({Math.round(q.dpi)} dpi) mažesnė nei {photo.dpi} dpi – failas bus interpoliuotas (nauji detalių pikseliai nesukuriami).
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-1 text-xs text-zinc-400">
            <p>
              Laisvas kadras: <b className="text-zinc-200">{crop.w}×{crop.h} px</b> ({((crop.w * crop.h) / 1e6).toFixed(1)} MP)
            </p>
            <p>Pasirinkite kadravimo tipą ir formatą, kad matytumėte kokybės vertinimą.</p>
          </div>
        )}
      </Section>

      <Section title="Kokio dydžio galima spausdinti">
        <ul className="space-y-1">
          {table.map(({ f, dpi, q: tq }) => (
            <li key={f.id} className="flex items-center justify-between gap-2 text-xs">
              <span className="min-w-0 truncate text-zinc-300">
                {f.name}
                <span className="ml-1 text-zinc-500">{tq.printer === "noritsu" ? "Noritsu" : "Mimaki"}</span>
              </span>
              <LevelBadge level={tq.level}>
                {Math.round(dpi)} dpi · {LEVEL_META[tq.level].label}
              </LevelBadge>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[11px] text-zinc-500">Skaičiuojama iš visos nuotraukos (maksimalus kadras kiekvienam formatui).</p>
      </Section>

      {a && (
        <Section title="Nuotraukos analizė">
          <ul className="space-y-1.5">
            {items.map((f) => (
              <li key={f.key} className="text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-400">{f.label}</span>
                  <span className="flex items-center gap-1.5 text-zinc-100">
                    <span className={cn("h-2 w-2 rounded-full", sevDot[f.sev])} />
                    {f.value}
                  </span>
                </div>
                {f.note && <p className="mt-0.5 text-[11px] text-zinc-500">{f.note}</p>}
              </li>
            ))}
          </ul>
          <div className="mt-3">
            <div className="mb-1 flex justify-between text-[11px] text-zinc-500">
              <span>Šešėliai</span>
              <span>Histograma</span>
              <span>Šviesos</span>
            </div>
            <Hist hist={a.hist} />
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
            <dt className="text-zinc-500">Originalas</dt>
            <dd className="truncate text-right text-zinc-200" title={photo.origName}>
              {photo.origName}
            </dd>
            <dt className="text-zinc-500">Dydis</dt>
            <dd className="text-right text-zinc-200">
              {photo.width}×{photo.height} px
            </dd>
            <dt className="text-zinc-500">Megapikseliai</dt>
            <dd className="text-right text-zinc-200">{a.mp.toFixed(1)} MP</dd>
            <dt className="text-zinc-500">Failas</dt>
            <dd className="text-right text-zinc-200">{(a.bytes / 1048576).toFixed(2)} MB</dd>
          </dl>
          <p className="mt-2 text-[11px] text-zinc-500">Ryškumas ir triukšmas vertinami 1:1 raiška (9 vietos nuotraukoje) – įvertinimas orientacinis.</p>
        </Section>
      )}

      <Section title="AI patikra (CLIP)">
        {aiBusy && (
          <div className="mb-2 space-y-1">
            <div className="h-1.5 overflow-hidden rounded bg-zinc-800">
              <div className="h-full bg-sky-500 transition-all" style={{ width: `${Math.max(3, ai.progress * 100)}%` }} />
            </div>
            <p className="text-[11px] text-zinc-400">{ai.message}</p>
          </div>
        )}
        {ai.status === "error" && <p className="mb-2 rounded-md bg-red-500/10 p-2 text-xs text-red-300">{ai.message}</p>}
        {photo.ai ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-400">AI įvertinimas</span>
              <b className={cn("text-base", photo.ai.score >= 0.6 ? "text-emerald-300" : photo.ai.score >= 0.45 ? "text-amber-300" : "text-red-300")}>
                {Math.round(photo.ai.score * 100)} / 100
              </b>
            </div>
            {photo.ai.items.map((it) => (
              <div key={it.key} className="text-xs">
                <div className="mb-0.5 flex justify-between text-zinc-400">
                  <span>{it.label}</span>
                  <span className="tabular-nums text-zinc-200">{Math.round(it.good * 100)}%</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded bg-zinc-800">
                  <div
                    className={cn("h-full", it.good >= 0.6 ? "bg-emerald-400" : it.good >= 0.4 ? "bg-amber-400" : "bg-red-500")}
                    style={{ width: `${it.good * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          !aiBusy && <p className="mb-2 text-xs text-zinc-400">Greitas AI patikrinimas: ryškumas, triukšmas, ekspozicija, suspaudimo artefaktai.</p>
        )}
        <div className="mt-2 flex gap-2">
          <Btn variant="primary" className="h-8 flex-1 text-xs" disabled={aiBusy} onClick={() => runAi(photo.id)}>
            {aiBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            {photo.ai ? "Pakartoti" : "Tikrinti su AI"}
          </Btn>
          <Btn className="h-8 text-xs" onClick={() => openSettings("ai")} title="AI modelio nustatymai">
            <Cpu className="h-3.5 w-3.5" />
            Modelis
          </Btn>
        </div>
      </Section>
    </div>
  );
}

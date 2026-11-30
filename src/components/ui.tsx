import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "../utils/cn";

export function IconBtn({
  active,
  className,
  children,
  title,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      {...rest}
      className={cn(
        "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-zinc-300 transition",
        "hover:bg-zinc-700 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-500 disabled:pointer-events-none disabled:opacity-40",
        active && "bg-sky-600 text-white hover:bg-sky-500",
        className
      )}
    >
      {children}
    </button>
  );
}

export function Btn({
  variant = "default",
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "default" | "primary" | "danger" | "ghost" }) {
  return (
    <button
      type="button"
      {...rest}
      className={cn(
        "inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-medium transition",
        "focus-visible:outline-2 focus-visible:outline-sky-500 disabled:pointer-events-none disabled:opacity-40",
        variant === "default" && "bg-zinc-800 text-zinc-100 ring-1 ring-zinc-700 hover:bg-zinc-700",
        variant === "primary" && "bg-sky-600 text-white hover:bg-sky-500",
        variant === "danger" && "bg-red-600/90 text-white hover:bg-red-500",
        variant === "ghost" && "text-zinc-300 hover:bg-zinc-800",
        className
      )}
    >
      {children}
    </button>
  );
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  className,
  size = "md",
}: {
  value: T;
  options: { value: T; label: ReactNode; title?: string }[];
  onChange: (v: T) => void;
  className?: string;
  size?: "sm" | "md";
}) {
  return (
    <div className={cn("inline-flex rounded-lg bg-zinc-800 p-0.5 ring-1 ring-zinc-700", className)}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-md font-medium transition",
            size === "sm" ? "px-2 py-1 text-xs" : "px-3 py-1.5 text-sm",
            o.value === value ? "bg-sky-600 text-white shadow" : "text-zinc-300 hover:bg-zinc-700"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, children, className }: { label: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">{label}</div>
      {children}
    </div>
  );
}

export const inputCls =
  "h-8 rounded-md bg-zinc-800 px-2 text-sm text-zinc-100 ring-1 ring-zinc-700 outline-none focus:ring-sky-500 disabled:opacity-40";

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  wide?: boolean;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm" onMouseDown={onClose}>
      <div
        className={cn(
          "flex max-h-full w-full flex-col overflow-hidden rounded-2xl bg-zinc-900 shadow-2xl ring-1 ring-zinc-700",
          wide ? "max-w-4xl" : "max-w-lg"
        )}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3">
          <h2 className="text-base font-semibold text-white">{title}</h2>
          <IconBtn title="Uždaryti" onClick={onClose}>
            ✕
          </IconBtn>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

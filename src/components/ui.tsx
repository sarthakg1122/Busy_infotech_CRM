import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Info } from "lucide-react";

export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

// ------------------------------------------------------------------ buttons

type Variant = "primary" | "secondary" | "danger" | "ghost";
const VARIANTS: Record<Variant, string> = {
  primary: "bg-brand-600 text-white shadow-[0_1px_2px_rgba(37,87,230,0.35),inset_0_1px_0_rgba(255,255,255,0.12)] hover:bg-brand-700 disabled:bg-brand-600/50 disabled:shadow-none",
  secondary: "bg-white text-slate-700 border border-slate-200 shadow-[0_1px_2px_rgba(16,24,40,0.05)] hover:bg-slate-50 hover:border-slate-300 disabled:text-slate-400",
  danger: "bg-white text-rose-600 border border-slate-200 shadow-[0_1px_2px_rgba(16,24,40,0.05)] hover:bg-rose-50 hover:border-rose-200 disabled:opacity-50",
  ghost: "text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50",
};
const SIZES = { sm: "h-7 px-2.5 text-xs", md: "h-9 px-3.5 text-[13px]" };

export function buttonClass(variant: Variant = "secondary", size: keyof typeof SIZES = "md") {
  return cn(
    "inline-flex items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:active:scale-100",
    VARIANTS[variant],
    SIZES[size],
  );
}

export function Button({ variant = "secondary", size = "md", className, ...props }: ComponentProps<"button"> & { variant?: Variant; size?: keyof typeof SIZES }) {
  return <button type="button" {...props} className={cn(buttonClass(variant, size), className)} />;
}

export function LinkButton({ variant = "secondary", size = "md", className, ...props }: ComponentProps<typeof Link> & { variant?: Variant; size?: keyof typeof SIZES }) {
  return <Link {...props} className={cn(buttonClass(variant, size), className)} />;
}

// -------------------------------------------------------------------- cards

export function Card({ className, children, ...props }: ComponentProps<"div">) {
  return (
    <div {...props} className={cn("card", className)}>
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 px-5 pt-4 pb-3">
      <div className="min-w-0">
        <h2 className="text-[13px] font-semibold text-slate-900">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

/** Page title + one plain-English sentence saying what the page is for. */
export function PageHeader({ title, description, actions, eyebrow }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1.5 text-xs font-medium text-slate-500">{eyebrow}</div>}
        <h1 className="text-[22px] leading-tight font-semibold tracking-[-0.01em] break-words text-slate-900 sm:truncate">{title}</h1>
        {description && <div className="mt-1 text-[13px] text-slate-500">{description}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

// ------------------------------------------------------------------- badges

type Tone = "slate" | "blue" | "green" | "red" | "amber" | "violet" | "sky";
const TONES: Record<Tone, string> = {
  slate: "bg-slate-100 text-slate-700",
  blue: "bg-brand-50 text-brand-700",
  green: "bg-emerald-50 text-emerald-700",
  red: "bg-rose-50 text-rose-700",
  amber: "bg-amber-50 text-amber-800",
  violet: "bg-violet-50 text-violet-700",
  sky: "bg-sky-50 text-sky-700",
};

export function Badge({ tone = "slate", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex h-[22px] items-center gap-1.5 rounded-md px-2 text-xs font-medium whitespace-nowrap", TONES[tone], className)}>
      {children}
    </span>
  );
}

// ------------------------------------------------------------------ avatars

const AVATAR_COLORS = ["bg-sky-100 text-sky-700", "bg-violet-100 text-violet-700", "bg-amber-100 text-amber-800", "bg-emerald-100 text-emerald-700", "bg-rose-100 text-rose-700", "bg-indigo-100 text-indigo-700"];

export function initials(name: string) {
  return name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
}

/** Same person, same colour, everywhere. */
export function Avatar({ name, size = "sm" }: { name: string; size?: "xs" | "sm" | "md" }) {
  const hash = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const dims = size === "xs" ? "h-5 w-5 text-[9px]" : size === "sm" ? "h-6 w-6 text-[10px]" : "h-8 w-8 text-xs";
  return <span className={cn("inline-grid shrink-0 place-items-center rounded-full font-semibold", dims, AVATAR_COLORS[hash % AVATAR_COLORS.length])} aria-hidden>{initials(name)}</span>;
}

export function Person({ name, size = "sm" }: { name: string; size?: "xs" | "sm" | "md" }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <Avatar name={name} size={size} />
      <span className="truncate">{name}</span>
    </span>
  );
}

// -------------------------------------------------------------- explaining

/** A small, calm explanation of a rule, shown right where it applies. */
export function InfoNote({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn("flex items-start gap-1.5 text-xs leading-relaxed text-slate-500", className)}>
      <Info className="mt-px h-3.5 w-3.5 shrink-0 text-slate-400" />
      <span>{children}</span>
    </p>
  );
}

/** Label / value row for detail panels. */
export function PropertyRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,7.5rem)_1fr] items-center gap-3 px-5 py-2.5">
      <dt className="text-[13px] text-slate-500">{label}</dt>
      <dd className="min-w-0 text-[13px] text-slate-900">{children}</dd>
    </div>
  );
}

// ------------------------------------------------------------------- states

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      {icon && <div className="mb-4 grid h-11 w-11 place-items-center rounded-xl border border-slate-200 bg-white text-slate-400 shadow-sm">{icon}</div>}
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-[13px] text-slate-500">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-slate-200/60", className)} />;
}

export function Field({ label, htmlFor, hint, error, children }: { label: string; htmlFor: string; hint?: ReactNode; error?: string | null; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="label">
        {label}
      </label>
      {children}
      {error ? <p className="mt-1.5 text-xs text-rose-600">{error}</p> : hint ? <p className="mt-1.5 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

export function ErrorBanner({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return (
    <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-800">
      {message}
    </div>
  );
}

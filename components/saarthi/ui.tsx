"use client";

import type { ReactNode } from "react";
import type { Source } from "@/lib/saarthi/types";

/** A tappable suggestion. The chips are how most people will steer the chat. */
export function Chip({
  children,
  onClick,
  disabled,
  tone = "default",
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  tone?: "default" | "gold";
}) {
  const base =
    "rounded-full border px-3.5 py-1.5 text-sm transition disabled:cursor-not-allowed disabled:opacity-50";
  const tones = {
    default:
      "border-navy/15 bg-white text-navy hover:border-navy/35 hover:bg-cream",
    gold: "border-gold/50 bg-gold/10 text-navy hover:border-gold hover:bg-gold/20",
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`${base} ${tones[tone]}`}
    >
      {children}
    </button>
  );
}

/** A chip that goes somewhere, for official contacts and registration links. */
export function LinkChip({
  href,
  children,
  title,
}: {
  href: string;
  children: ReactNode;
  title?: string;
}) {
  return (
    <a
      href={href}
      target={href.startsWith("http") ? "_blank" : undefined}
      rel={href.startsWith("http") ? "noopener noreferrer" : undefined}
      title={title}
      className="rounded-full border border-navy/15 bg-white px-3.5 py-1.5 text-sm text-navy transition hover:border-navy/35 hover:bg-cream"
    >
      {children}
    </a>
  );
}

/**
 * Green for an allowlisted official domain, grey for everything else (§4.3).
 *
 * The `kind` comes from a server-side callback that checks the domain. This
 * component must never decide it for itself, and must never badge a source
 * green because the reply called it official.
 */
export function SourceBadge({ source }: { source: Source }) {
  const official = source.kind === "official";
  return (
    <a
      href={source.url}
      target="_blank"
      rel="noopener noreferrer"
      title={source.title || source.url}
      className={[
        "inline-flex max-w-full items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition",
        official
          ? "border-emerald-600/30 bg-emerald-50 text-emerald-900 hover:border-emerald-600/60"
          : "border-navy/15 bg-navy/[0.04] text-navy/70 hover:border-navy/30",
      ].join(" ")}
    >
      <span
        aria-hidden
        className={[
          "h-1.5 w-1.5 shrink-0 rounded-full",
          official ? "bg-emerald-600" : "bg-navy/40",
        ].join(" ")}
      />
      <span className="truncate">{source.domain}</span>
      <span className="sr-only">
        {official ? " (Official source)" : " (Web source)"}
      </span>
    </a>
  );
}

/** Required on every answer page (AGENTS.md, brand rules). */
export function Disclaimer() {
  return (
    <p className="text-xs leading-relaxed text-navy/55">
      AI guidance, not legal or immigration advice. Always confirm on the
      official source linked.
    </p>
  );
}

export function StaleBadge() {
  return (
    <span className="rounded border border-amber-600/30 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-amber-800">
      Needs redoing
    </span>
  );
}

export function ReadyBadge() {
  return (
    <span className="rounded border border-emerald-600/30 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-emerald-800">
      Ready
    </span>
  );
}

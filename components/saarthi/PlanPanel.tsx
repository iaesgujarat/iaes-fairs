"use client";

import {
  DELIVERABLE_LABELS,
  DELIVERABLE_ORDER,
  type CaseResponse,
} from "@/lib/saarthi/types";
import { ReadyBadge, StaleBadge } from "./ui";

/** Field names the case file uses, in words a student would recognise. */
const FIELD_LABELS: Record<string, string> = {
  marks_or_cgpa: "Marks / CGPA",
  highest_degree: "Degree",
  tests: "Test scores",
  field: "Field",
  work_experience_years: "Work experience",
  budget_inr_lakh: "Budget",
  liquid_funds_inr_lakh: "Funds in hand",
  family_constraints: "Family constraints",
  level: "Level",
  intake: "Intake",
  preferred_countries: "Countries",
};

function label(key: string): string {
  return FIELD_LABELS[key] ?? key.replace(/_/g, " ");
}

function valueText(value: unknown): string {
  if (value === null || value === undefined || value === "") return "-";
  if (Array.isArray(value)) return value.map((item) => valueText(item)).join(", ");
  if (typeof value === "object") {
    return Object.entries(value as Record<string, unknown>)
      .map(([key, inner]) => `${key.toUpperCase()} ${valueText(inner)}`)
      .join(", ");
  }
  return String(value);
}

export function PlanPanel({
  data,
  loading,
  onAsk,
}: {
  data: CaseResponse | null;
  loading: boolean;
  /** Put a question in the box, so the panel can start a flow. */
  onAsk: (question: string) => void;
}) {
  const progress = data?.progress;
  const entries = data
    ? [
        ...Object.entries(data.case_file.goal ?? {}),
        ...Object.entries(data.case_file.profile ?? {}),
      ].filter(([, value]) => value !== null && value !== undefined && value !== "")
    : [];

  return (
    <aside className="rounded-lg border border-navy/10 bg-cream/60 p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-serif text-lg font-semibold text-navy">My plan</h2>
        {progress ? (
          <span className="text-xs text-navy/60">
            {progress.ready_count} of {progress.total} ready
          </span>
        ) : null}
      </div>

      {progress ? (
        <div
          className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-navy/10"
          role="progressbar"
          aria-valuenow={progress.ready_count}
          aria-valuemin={0}
          aria-valuemax={progress.total}
          aria-label="Plan progress"
        >
          <div
            className="h-full rounded-full bg-gold transition-all"
            style={{
              width: `${(progress.ready_count / Math.max(1, progress.total)) * 100}%`,
            }}
          />
        </div>
      ) : null}

      <ul className="mt-4 space-y-1.5">
        {DELIVERABLE_ORDER.map((kind) => {
          const state = progress?.deliverables?.[kind];
          const status = state?.status ?? "not_started";
          return (
            <li
              key={kind}
              className="flex items-center justify-between gap-2 text-sm"
            >
              <span
                className={
                  status === "not_started" ? "text-navy/45" : "text-navy"
                }
              >
                {DELIVERABLE_LABELS[kind]}
              </span>
              {status === "current" ? <ReadyBadge /> : null}
              {status === "stale" ? <StaleBadge /> : null}
              {status === "not_started" ? (
                <span className="text-[11px] text-navy/35">Not started</span>
              ) : null}
            </li>
          );
        })}
      </ul>

      <div className="mt-5 border-t border-navy/10 pt-4">
        <p className="mb-2 text-[11px] uppercase tracking-wide text-navy/45">
          What Saarthi knows
        </p>
        {loading && !data ? (
          <p className="text-sm text-navy/50">Loading...</p>
        ) : entries.length ? (
          <dl className="space-y-1 text-sm">
            {entries.map(([key, value]) => (
              <div key={key} className="flex justify-between gap-3">
                <dt className="shrink-0 text-navy/55">{label(key)}</dt>
                <dd className="text-right text-navy">{valueText(value)}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="text-sm text-navy/55">
            Nothing yet. Tell Saarthi your level, field, intake and budget and
            it will start building this.
          </p>
        )}
      </div>

      {data?.missing?.length ? (
        <div className="mt-4 border-t border-navy/10 pt-4">
          <p className="mb-2 text-[11px] uppercase tracking-wide text-navy/45">
            Still needed
          </p>
          <div className="flex flex-wrap gap-1.5">
            {data.missing.slice(0, 6).map((field) => (
              <button
                key={field}
                type="button"
                onClick={() => onAsk(`My ${label(field).toLowerCase()} is `)}
                className="rounded-full border border-navy/15 bg-white px-2.5 py-1 text-xs text-navy/75 transition hover:border-navy/35"
              >
                {label(field)}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {data ? (
        <p className="mt-4 text-[11px] text-navy/45">
          {data.owner === "account"
            ? "Saved to your account."
            : "Saved in this browser only. Sign in to keep it."}
        </p>
      ) : null}
    </aside>
  );
}

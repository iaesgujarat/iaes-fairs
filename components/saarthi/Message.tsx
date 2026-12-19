"use client";

import { useState } from "react";
import { Markdown } from "@/lib/saarthi/markdown";
import { sendFeedback, settleAction } from "@/lib/saarthi/client";
import type { ChatTurn, PendingAction } from "@/lib/saarthi/types";
import { SourceBadge } from "./ui";

/**
 * A pending action, with the only buttons that can carry it out (§4.0).
 *
 * The tool created a row and returned needs_confirmation; nothing has happened
 * yet. A model saying "yes" is not confirmation - this click is.
 */
function PendingActionCard({ action }: { action: PendingAction }) {
  const [state, setState] = useState<"pending" | "working" | "done" | "cancelled">(
    "pending",
  );
  const [note, setNote] = useState<string | null>(null);

  const settle = async (decision: "confirm" | "cancel") => {
    setState("working");
    try {
      const { data } = await settleAction(action.action_id, decision);
      setState(decision === "confirm" ? "done" : "cancelled");
      const message =
        typeof data.message === "string"
          ? data.message
          : typeof data.case_ref === "string"
            ? `Your case reference is ${data.case_ref}.`
            : null;
      setNote(message);
    } catch {
      setState("pending");
      setNote("That didn't go through. Please try again.");
    }
  };

  const what =
    action.kind === "request_handover"
      ? `Put you in touch with an IAES counsellor${action.channel ? ` over ${action.channel}` : ""}`
      : action.kind === "email_my_plan"
        ? "Email your plan to your verified address"
        : action.kind.replace(/_/g, " ");

  return (
    <div className="mt-3 rounded-lg border border-gold/40 bg-gold/[0.07] p-3">
      <p className="text-sm font-medium text-navy">{what}</p>
      <p className="mt-1 text-xs text-navy/60">
        Nothing has happened yet. This only runs when you choose Confirm.
      </p>

      {state === "pending" || state === "working" ? (
        <div className="mt-2.5 flex gap-2">
          <button
            type="button"
            disabled={state === "working"}
            onClick={() => settle("confirm")}
            className="rounded-md bg-navy px-3 py-1.5 text-sm font-medium text-white transition hover:bg-navy-700 disabled:opacity-50"
          >
            {state === "working" ? "Working..." : "Confirm"}
          </button>
          <button
            type="button"
            disabled={state === "working"}
            onClick={() => settle("cancel")}
            className="rounded-md border border-navy/20 px-3 py-1.5 text-sm text-navy transition hover:bg-white disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
      ) : (
        <p className="mt-2 text-sm text-navy/75">
          {state === "done" ? "Done." : "Cancelled - nothing was sent."}
          {note ? ` ${note}` : ""}
        </p>
      )}
    </div>
  );
}

function Feedback({ turn }: { turn: ChatTurn }) {
  const [rating, setRating] = useState<1 | -1 | null>(turn.rating ?? null);
  const [showCorrection, setShowCorrection] = useState(false);
  const [correction, setCorrection] = useState("");
  const [sent, setSent] = useState(false);

  const interactionId = turn.payload?.interaction_id;
  if (!interactionId) return null;

  const rate = async (value: 1 | -1) => {
    setRating(value);
    await sendFeedback(interactionId, value).catch(() => undefined);
    // A thumbs down is the start of the eval loop, so ask what was wrong.
    if (value === -1) setShowCorrection(true);
  };

  const submitCorrection = async () => {
    await sendFeedback(interactionId, rating ?? -1, correction).catch(
      () => undefined,
    );
    setSent(true);
    setShowCorrection(false);
  };

  return (
    <div className="mt-2.5">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-label="This was helpful"
          aria-pressed={rating === 1}
          onClick={() => rate(1)}
          className={`rounded px-1.5 py-0.5 text-sm transition ${
            rating === 1 ? "bg-emerald-50 text-emerald-700" : "text-navy/40 hover:text-navy/70"
          }`}
        >
          &#128077;
        </button>
        <button
          type="button"
          aria-label="This was not helpful"
          aria-pressed={rating === -1}
          onClick={() => rate(-1)}
          className={`rounded px-1.5 py-0.5 text-sm transition ${
            rating === -1 ? "bg-amber-50 text-amber-800" : "text-navy/40 hover:text-navy/70"
          }`}
        >
          &#128078;
        </button>
        {sent ? (
          <span className="ml-1 text-xs text-navy/55">
            Thank you - a counsellor will look at this.
          </span>
        ) : null}
      </div>

      {showCorrection ? (
        <div className="mt-2">
          <label
            htmlFor={`correction-${interactionId}`}
            className="text-xs text-navy/65"
          >
            What should it have said?
          </label>
          <textarea
            id={`correction-${interactionId}`}
            value={correction}
            onChange={(event) => setCorrection(event.target.value.slice(0, 2000))}
            rows={3}
            className="mt-1 w-full rounded-md border border-navy/15 p-2 text-sm text-navy focus:border-navy/40 focus:outline-none"
            placeholder="Optional, but it is what gets the answer fixed."
          />
          <div className="mt-1.5 flex gap-2">
            <button
              type="button"
              onClick={submitCorrection}
              className="rounded-md bg-navy px-2.5 py-1 text-xs font-medium text-white hover:bg-navy-700"
            >
              Send
            </button>
            <button
              type="button"
              onClick={() => setShowCorrection(false)}
              className="rounded-md border border-navy/15 px-2.5 py-1 text-xs text-navy/70 hover:bg-cream"
            >
              Not now
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function Message({
  turn,
  status,
}: {
  turn: ChatTurn;
  /** The live status line, shown under a reply that is still being written. */
  status?: string | null;
}) {
  if (turn.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-navy px-4 py-2.5 text-[15px] leading-relaxed text-white">
          {turn.text}
        </div>
      </div>
    );
  }

  const sources = turn.payload?.sources ?? [];

  return (
    <div className="flex justify-start">
      <div className="max-w-[92%] rounded-2xl rounded-bl-sm border border-navy/10 bg-white px-4 py-3 shadow-card">
        {turn.failed ? (
          <p className="text-[15px] text-navy/80">{turn.text}</p>
        ) : turn.text ? (
          <Markdown text={turn.text} />
        ) : null}

        {status ? (
          <p className="mt-2 flex items-center gap-2 text-xs text-navy/55">
            <span
              aria-hidden
              className="h-1.5 w-1.5 animate-pulse rounded-full bg-gold"
            />
            {status}
          </p>
        ) : null}

        {sources.length ? (
          <div className="mt-3 border-t border-navy/[0.07] pt-2.5">
            <p className="mb-1.5 text-[11px] uppercase tracking-wide text-navy/45">
              Sources
            </p>
            <div className="flex flex-wrap gap-1.5">
              {sources.map((source) => (
                <SourceBadge key={source.url} source={source} />
              ))}
            </div>
          </div>
        ) : null}

        {(turn.payload?.pending_actions ?? []).map((action) => (
          <PendingActionCard key={action.action_id} action={action} />
        ))}

        {turn.payload ? <Feedback turn={turn} /> : null}
      </div>
    </div>
  );
}
